import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

    // Increase JSON body limit for base64 audio payload
    app.use(express.json({ limit: '50mb' }));
    app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Initialize Gemini API client on the server
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      hasApiKey: !!process.env.GEMINI_API_KEY,
      system: 'INTERCONTINENTAL MOTOR SOUND V8 AI COCKPIT',
      timestamp: new Date().toISOString(),
    });
  });

  interface MediaLookupResult {
    artist?: string;
    album?: string;
    year?: string;
    genre?: string;
    coverUrl?: string;
    artistImageUrl?: string;
    artistBio?: string;
  }

  const albumLookupCache = new Map<string, { data: MediaLookupResult; expiresAt: number }>();
  const trackSearchCache = new Map<string, any>();

  function cleanMediaText(raw: string): string {
    return String(raw || '')
      .replace(/\.(mp3|m4a|aac|wav|flac|ogg|wma|opus)\b/gi, '')
      .replace(/^\s*\d{1,3}\s*[-._)]\s+/, '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\(\s*(official|audio|video|hd|hq|lyric|lyrics|remastered|remaster|ao vivo|live)\s*\)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanSearchTerm(raw: string): string {
    return cleanMediaText(raw)
      .replace(/\b(19\d{2}|20\d{2})\b\s*[-–]\s*/g, '')
      .replace(/\s*[-–]\s*\b(19\d{2}|20\d{2})\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function summarizeExtract(extract?: string): string | undefined {
    if (!extract || typeof extract !== 'string') return undefined;
    const clean = extract.replace(/\s+/g, ' ').trim();
    if (!clean) return undefined;
    const sentences = clean.match(/[^.!?]+[.!?]+/g);
    const joined = sentences ? sentences.slice(0, 2).join(' ').trim() : clean;
    return joined.length > 260 ? `${joined.slice(0, 257).trim()}...` : joined;
  }

  async function fetchWikiArtistInfo(
    artist: string
  ): Promise<{ artistImageUrl?: string; artistBio?: string }> {
    const clean = cleanSearchTerm(artist);
    if (
      !clean ||
      clean.length < 2 ||
      clean.toLowerCase().includes('intercontinental') ||
      clean.toLowerCase().includes('motor sound') ||
      clean.toLowerCase().includes('all-stars')
    ) {
      return {};
    }

    const candidates = Array.from(
      new Set([clean, clean.split(/feat\.|ft\.|,|&|\/|;/i)[0].trim()].filter((c) => c.length >= 2))
    );
    const hosts = ['pt.wikipedia.org', 'en.wikipedia.org'];
    let bestImg: string | undefined;
    let bestBio: string | undefined;

    const trySummary = async (host: string, pageTitle: string) => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1800);
      try {
        const slug = encodeURIComponent(pageTitle.replace(/\s+/g, '_'));
        const resp = await fetch(`https://${host}/api/rest_v1/page/summary/${slug}`, {
          signal: ctrl.signal,
          headers: {
            'User-Agent': 'IntercontinentalMotorSoundV8/1.0 (https://zeno.fm)',
            Accept: 'application/json',
          },
        });
        if (!resp.ok) return;
        const json: any = await resp.json();
        if (json?.type === 'disambiguation') return;
        const thumb = json?.thumbnail?.source || json?.originalimage?.source;
        if (!bestImg && typeof thumb === 'string' && thumb.startsWith('http')) {
          bestImg = thumb;
        }
        if (!bestBio && typeof json?.extract === 'string') {
          bestBio = summarizeExtract(json.extract);
        }
      } catch {
        // Ignore transient wiki error
      } finally {
        clearTimeout(t);
      }
    };

    for (const candidate of candidates) {
      for (const host of hosts) {
        await trySummary(host, candidate);
        if (bestImg && bestBio) return { artistImageUrl: bestImg, artistBio: bestBio };
      }
    }

    // Fallback: Wikipedia search API only when page title matches the artist name closely
    for (const host of hosts) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1800);
      try {
        const q = encodeURIComponent(candidates[0]);
        const searchResp = await fetch(
          `https://${host}/w/api.php?action=query&list=search&srsearch=${q}&format=json&srlimit=2`,
          {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'IntercontinentalMotorSoundV8/1.0 (https://zeno.fm)' },
          }
        );
        if (searchResp.ok) {
          const sJson: any = await searchResp.json();
          const firstTitle = String(sJson?.query?.search?.[0]?.title || '').trim();
          const normCand = candidates[0].toLowerCase();
          const normTitle = firstTitle.replace(/\s*\([^)]*\)\s*/g, '').trim().toLowerCase();
          if (
            firstTitle &&
            (normTitle === normCand || normTitle.includes(normCand) || normCand.includes(normTitle))
          ) {
            await trySummary(host, firstTitle);
          }
        }
      } catch {
        // Ignore search failure
      } finally {
        clearTimeout(t);
      }
      if (bestImg && bestBio) break;
    }

    return { artistImageUrl: bestImg, artistBio: bestBio };
  }

  function isValidMediaImageUrl(url: unknown): url is string {
    if (typeof url !== 'string' || !url.startsWith('http')) return false;
    // Deezer returns ".../images/artist//1000x1000..." or ".../images/cover//..." when no image exists
    if (/\/images\/(artist|cover)\/\/\d+x\d+/i.test(url)) return false;
    return true;
  }

  async function lookupMediaArtwork(
    artist: string,
    title: string
  ): Promise<MediaLookupResult> {
    const cleanArtist = cleanSearchTerm(artist);
    const cleanTitle = cleanSearchTerm(title);
    if (!cleanArtist && !cleanTitle) return {};

    const cacheKey = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
    const cached = albumLookupCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const result: MediaLookupResult = {};
    const isGenericStation =
      cleanArtist.toLowerCase().includes('intercontinental') ||
      cleanArtist.toLowerCase().includes('motor sound all-stars') ||
      cleanArtist.toLowerCase().includes('rádio v8');

    if (!isGenericStation) {
      const deezerPromise = (async () => {
        const queries = [
          cleanArtist && cleanTitle ? `${cleanArtist} ${cleanTitle}` : '',
          cleanTitle && cleanTitle.length >= 4 ? cleanTitle : '',
          cleanArtist && cleanArtist.length >= 3 ? cleanArtist : '',
        ].filter(Boolean);

        for (const qText of queries) {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 2200);
          try {
            const resp = await fetch(
              `https://api.deezer.com/search?q=${encodeURIComponent(qText)}&limit=3`,
              { signal: ctrl.signal }
            );
            if (resp.ok) {
              const json: any = await resp.json();
              const hit = json?.data?.[0];
              if (hit) {
                if (!result.album && hit.album?.title) {
                  result.album = String(hit.album.title).trim();
                }
                const cover =
                  hit.album?.cover_xl || hit.album?.cover_big || hit.album?.cover_medium;
                if (!result.coverUrl && isValidMediaImageUrl(cover)) {
                  result.coverUrl = cover;
                }
                const artistPic =
                  hit.artist?.picture_xl || hit.artist?.picture_big || hit.artist?.picture_medium;
                if (!result.artistImageUrl && isValidMediaImageUrl(artistPic)) {
                  result.artistImageUrl = artistPic;
                }
                if (!result.artist && hit.artist?.name) {
                  result.artist = String(hit.artist.name).trim();
                }
                break;
              }
            }
          } catch {
            // Try next query
          } finally {
            clearTimeout(t);
          }
        }
      })();

      const itunesPromise = (async () => {
        const queries = [
          cleanArtist && cleanTitle ? `${cleanArtist} ${cleanTitle}` : '',
          cleanTitle && cleanTitle.length >= 4 ? cleanTitle : '',
        ].filter(Boolean);

        for (const qText of queries) {
          const itunesController = new AbortController();
          const itunesTimeout = setTimeout(() => itunesController.abort(), 2200);
          try {
            const itunesRes = await fetch(
              `https://itunes.apple.com/search?term=${encodeURIComponent(qText)}&entity=song&limit=2`,
              { signal: itunesController.signal }
            );
            if (itunesRes.ok) {
              const itunesData: any = await itunesRes.json();
              const hit = itunesData?.results?.[0];
              if (hit) {
                if (!result.album && hit.collectionName) {
                  result.album = String(hit.collectionName).trim();
                }
                if (!result.year && hit.releaseDate) {
                  result.year = String(hit.releaseDate).slice(0, 4);
                }
                if (!result.genre && hit.primaryGenreName) {
                  result.genre = String(hit.primaryGenreName).trim();
                }
                if (!result.coverUrl && typeof hit.artworkUrl100 === 'string') {
                  result.coverUrl = hit.artworkUrl100
                    .replace('100x100bb', '600x600bb')
                    .replace('http://', 'https://');
                }
                break;
              }
            }
          } catch {
            // Silent fallback
          } finally {
            clearTimeout(itunesTimeout);
          }
        }
      })();

      const wikiPromise = fetchWikiArtistInfo(cleanArtist).then((wiki) => {
        if (wiki.artistImageUrl && !result.artistImageUrl) {
          result.artistImageUrl = wiki.artistImageUrl;
        }
        if (wiki.artistBio) {
          result.artistBio = wiki.artistBio;
        }
      });

      await Promise.all([deezerPromise, itunesPromise, wikiPromise]);

      // If artist bio still empty but Deezer resolved a cleaner artist name, fetch Wikipedia bio for that name
      if (!result.artistBio && result.artist && result.artist.toLowerCase() !== cleanArtist.toLowerCase()) {
        const wiki2 = await fetchWikiArtistInfo(result.artist);
        if (wiki2.artistBio) result.artistBio = wiki2.artistBio;
        if (!result.artistImageUrl && wiki2.artistImageUrl) {
          result.artistImageUrl = wiki2.artistImageUrl;
        }
      }

      const hasAnyData = Boolean(
        result.coverUrl || result.artistImageUrl || result.album || result.artistBio
      );
      albumLookupCache.set(cacheKey, {
        data: result,
        expiresAt: Date.now() + (hasAnyData ? 30 * 60_000 : 2 * 60_000),
      });
    }

    return result;
  }

  function parseStreamMetadataPayload(raw: string): {
    artist: string;
    title: string;
    album: string;
  } {
    let streamTitle = '';
    let streamAlbum = '';
    let explicitArtist = '';

    try {
      const jsonStart = raw.indexOf('{');
      if (jsonStart >= 0) {
        const parsed = JSON.parse(raw.slice(jsonStart));
        streamTitle = String(parsed?.streamTitle || parsed?.title || '').trim();
        streamAlbum = String(parsed?.streamAlbum || parsed?.album || '').trim();
        if (typeof parsed?.streamUrl === 'string' && parsed.streamUrl) {
          const qs = parsed.streamUrl.startsWith('&') || parsed.streamUrl.startsWith('?')
            ? parsed.streamUrl.slice(1)
            : parsed.streamUrl;
          const params = new URLSearchParams(qs);
          if (params.get('artist')) explicitArtist = params.get('artist')!.trim();
          if (!streamAlbum && params.get('album')) streamAlbum = params.get('album')!.trim();
        }
      }
    } catch {
      const match = raw.match(/"streamTitle"\s*:\s*"([^"]+)"/i) || raw.match(/"title"\s*:\s*"([^"]+)"/i);
      const albumMatch = raw.match(/"streamAlbum"\s*:\s*"([^"]+)"/i) || raw.match(/"album"\s*:\s*"([^"]+)"/i);
      if (match?.[1]) streamTitle = match[1].trim();
      if (albumMatch?.[1]) streamAlbum = albumMatch[1].trim();
    }

    const cleaned = cleanMediaText(streamTitle);
    const cleanedAlbum = cleanMediaText(streamAlbum);

    if (!cleaned) {
      return { artist: '', title: '', album: cleanedAlbum };
    }

    const parts = cleaned
      .split(/\s+[-–—]\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length >= 2) {
      if (/^(19\d{2}|20\d{2})$/.test(parts[0]) && parts.length >= 3) {
        return {
          artist: explicitArtist || parts[1],
          title: `${parts.slice(2).join(' - ')} (${parts[0]})`,
          album: cleanedAlbum,
        };
      }
      return {
        artist: explicitArtist || parts[0],
        title: parts.slice(1).join(' - '),
        album: cleanedAlbum,
      };
    }

    return {
      artist: explicitArtist || 'Intercontinental V8 Stream',
      title: cleaned,
      album: cleanedAlbum,
    };
  }

  async function readIcyStreamFallback(zenoKey: string): Promise<{
    artist: string;
    title: string;
    album: string;
  }> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2800);
    try {
      const resp = await fetch(`https://stream.zeno.fm/${zenoKey}`, {
        signal: ctrl.signal,
        headers: {
          'Icy-MetaData': '1',
          'User-Agent': 'Mozilla/5.0 (compatible; IntercontinentalCockpit/2.0)',
        },
      });
      const metaint = Number(resp.headers.get('icy-metaint') || '0');
      if (!resp.ok || !resp.body || !metaint) return { artist: '', title: '', album: '' };

      const reader = resp.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      const limitBytes = metaint + 512;

      while (total < limitBytes) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        chunks.push(value);
        total += value.length;
      }
      await reader.cancel().catch(() => {});

      if (total <= metaint) return { artist: '', title: '', album: '' };
      const buf = Buffer.concat(chunks);
      const metaLen = buf[metaint] * 16;
      if (metaLen <= 0 || metaint + 1 + metaLen > buf.length) {
        return { artist: '', title: '', album: '' };
      }
      const metaStr = buf.subarray(metaint + 1, metaint + 1 + metaLen).toString('utf8').replace(/\0+$/, '');
      const stMatch = metaStr.match(/StreamTitle='([^']*)'/i);
      const rawTitle = stMatch?.[1]?.trim() || '';
      if (!rawTitle) return { artist: '', title: '', album: '' };

      return parseStreamMetadataPayload(JSON.stringify({ streamTitle: rawTitle }));
    } catch {
      return { artist: '', title: '', album: '' };
    } finally {
      clearTimeout(timer);
      ctrl.abort();
    }
  }

  // Dedicated Artwork & Artist Bio Endpoint (Album Cover + Artist Portrait + Bio)
  app.get('/api/stream/artwork', async (req, res) => {
    try {
      const artist = typeof req.query.artist === 'string' ? req.query.artist : '';
      const title = typeof req.query.title === 'string' ? req.query.title : '';
      const info = await lookupMediaArtwork(artist, title);
      res.json(info);
    } catch {
      res.json({});
    }
  });

  // Live Streaming ICY & Mount Metadata for Zeno.fm stations
  app.get('/api/stream/live-metadata', async (req, res) => {
    try {
      const requestedKey = typeof req.query.zenoKey === 'string' ? req.query.zenoKey.replace(/[^a-zA-Z0-9_-]/g, '') : '';
      const zenoKey = requestedKey || 'wzcgaal0dnltv';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);

      let detectedTitle = '';
      let detectedArtist = '';
      let detectedAlbum = '';
      let detectedYear = '';
      let detectedGenre = '';
      let detectedCoverUrl = '';
      let detectedArtistImageUrl = '';
      let detectedArtistBio = '';

      try {
        const zenoRes = await fetch(`https://api.zeno.fm/mounts/metadata/subscribe/${zenoKey}`, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; IntercontinentalCockpit/2.0)',
            'Accept': 'text/event-stream, application/json',
          },
        });

        if (zenoRes.ok && zenoRes.body) {
          const reader = zenoRes.body.getReader();
          const decoder = new TextDecoder();
          let buffered = '';

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffered += decoder.decode(value, { stream: true });

            const dataLineMatch = buffered.match(/data:\s*(\{[^\n]+\})/);
            if (dataLineMatch && dataLineMatch[1]) {
              const parsed = parseStreamMetadataPayload(dataLineMatch[1]);
              if (parsed.title) {
                detectedArtist = parsed.artist;
                detectedTitle = parsed.title;
                if (parsed.album) detectedAlbum = parsed.album;
                await reader.cancel().catch(() => {});
                break;
              }
            }

            if (buffered.length > 4096) {
              await reader.cancel().catch(() => {});
              break;
            }
          }
        }
      } catch {
        // Timeout or aborted SSE stream falls back to ICY below
      } finally {
        clearTimeout(timeout);
        controller.abort();
      }

      if (!detectedTitle) {
        const icy = await readIcyStreamFallback(zenoKey);
        if (icy.title) {
          detectedTitle = icy.title;
          detectedArtist = icy.artist;
          if (!detectedAlbum && icy.album) detectedAlbum = icy.album;
        }
      }

      if (detectedTitle && detectedArtist) {
        const enriched = await lookupMediaArtwork(detectedArtist, detectedTitle);
        if (!detectedAlbum && enriched.album) detectedAlbum = enriched.album;
        if (!detectedYear && enriched.year) detectedYear = enriched.year;
        if (!detectedGenre && enriched.genre) detectedGenre = enriched.genre;
        if (enriched.coverUrl) detectedCoverUrl = enriched.coverUrl;
        if (enriched.artistImageUrl) detectedArtistImageUrl = enriched.artistImageUrl;
        if (enriched.artistBio) detectedArtistBio = enriched.artistBio;

        return res.json({
          status: 'live_stream',
          title: detectedTitle,
          artist: detectedArtist,
          album: detectedAlbum || 'Transmissão Ao Vivo • Rádio V8',
          year: detectedYear || undefined,
          coverUrl: detectedCoverUrl || undefined,
          artistImageUrl: detectedArtistImageUrl || undefined,
          artistBio: detectedArtistBio || undefined,
          hasExplicitAlbum: Boolean(detectedAlbum),
          isRealStreamMetadata: true,
          genre: detectedGenre || 'Automotive & V8 Dance / High Speed Hits',
          station: 'INTERCONTINENTAL MOTOR SOUND',
          bitrate: '320 Kbps HQ Lossless',
          isLiveBroadcast: true,
        });
      }

      return res.json({
        status: 'broadcast_active',
        title: 'Intercontinental V8 Speed Anthem',
        artist: 'Motor Sound All-Stars',
        album: 'Disco Master V8 / Edição Especial',
        hasExplicitAlbum: true,
        isRealStreamMetadata: false,
        genre: 'Automotive & V8 Dance / High Speed Hits',
        station: 'INTERCONTINENTAL MOTOR SOUND',
        bitrate: '320 Kbps HQ Lossless',
        isLiveBroadcast: true,
      });
    } catch (e) {
      res.json({
        status: 'standby',
        title: 'Intercontinental V8 Speed Anthem',
        artist: 'Motor Sound All-Stars',
        album: 'Disco Master V8 / Edição Especial',
        hasExplicitAlbum: true,
        isRealStreamMetadata: false,
        genre: 'Automotive & V8 Dance / High Speed Hits',
        station: 'INTERCONTINENTAL MOTOR SOUND',
        bitrate: '320 Kbps HQ Lossless',
        isLiveBroadcast: true,
      });
    }
  });

  // 0.4 Shared Ring-Buffer Live Radio Audio Relay (instant <300ms playback start + zero CORS blocks + pure MP3 frames)
  interface LiveStationRelay {
    url: string;
    contentType: string;
    ringChunks: Buffer[];
    ringBytes: number;
    clients: Set<express.Response>;
    controller: AbortController | null;
    idleTimer: NodeJS.Timeout | null;
    startingPromise: Promise<boolean> | null;
  }

  const MAX_RELAY_RING_BYTES = 112 * 1024;
  const stationRelayMap = new Map<string, LiveStationRelay>();

  function validateAllowedStreamUrl(rawUrl: string): URL | null {
    const fallbackZenoUrl = 'https://stream.zeno.fm/wzcgaal0dnltv';
    const targetInput = rawUrl || fallbackZenoUrl;
    try {
      const parsed = new URL(targetInput);
      const host = parsed.hostname.toLowerCase();
      const allowed =
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        (host === 'stream.zeno.fm' ||
          host.endsWith('.zeno.fm') ||
          host.endsWith('.surfernetwork.com'));
      return allowed ? parsed : null;
    } catch {
      return null;
    }
  }

  function findMp3FrameOffset(buf: Buffer): number {
    const limit = Math.min(buf.length - 4, 2400);
    for (let i = 0; i < limit; i++) {
      if (
        buf[i] === 0xff &&
        (buf[i + 1] & 0xe0) === 0xe0 &&
        (buf[i + 1] & 0x06) !== 0x00 &&
        (buf[i + 2] & 0xf0) !== 0xf0 &&
        (buf[i + 2] & 0x0c) !== 0x0c
      ) {
        return i;
      }
    }
    return 0;
  }

  function scheduleRelayIdleShutdown(relay: LiveStationRelay) {
    if (relay.idleTimer) clearTimeout(relay.idleTimer);
    relay.idleTimer = setTimeout(() => {
      if (relay.clients.size === 0) {
        relay.controller?.abort();
        relay.controller = null;
        relay.ringChunks = [];
        relay.ringBytes = 0;
        relay.startingPromise = null;
      }
    }, 30_000);
  }

  async function ensureRelayActive(targetUrl: string): Promise<LiveStationRelay | null> {
    let relay = stationRelayMap.get(targetUrl);
    if (!relay) {
      relay = {
        url: targetUrl,
        contentType: 'audio/mpeg',
        ringChunks: [],
        ringBytes: 0,
        clients: new Set(),
        controller: null,
        idleTimer: null,
        startingPromise: null,
      };
      stationRelayMap.set(targetUrl, relay);
    }

    if (relay.idleTimer) {
      clearTimeout(relay.idleTimer);
      relay.idleTimer = null;
    }

    if (relay.controller && !relay.controller.signal.aborted) {
      return relay;
    }

    if (relay.startingPromise) {
      const ok = await relay.startingPromise;
      return ok ? relay : null;
    }

    const activeRelay = relay;
    activeRelay.startingPromise = (async () => {
      const ctrl = new AbortController();
      activeRelay.controller = ctrl;
      try {
        const upstream = await fetch(targetUrl, {
          method: 'GET',
          redirect: 'follow',
          signal: ctrl.signal,
          headers: {
            'User-Agent': 'IntercontinentalMotorSoundV8/1.0',
            Accept: 'audio/mpeg, audio/*, */*',
          },
        });

        if (!upstream.ok || !upstream.body) {
          ctrl.abort();
          activeRelay.controller = null;
          return false;
        }

        activeRelay.contentType = upstream.headers.get('content-type') || 'audio/mpeg';
        const reader = upstream.body.getReader();

        // Pump stream asynchronously into ring buffer + active listeners
        (async () => {
          try {
            while (!ctrl.signal.aborted) {
              const { value, done } = await reader.read();
              if (done || !value) break;
              const chunk = Buffer.from(value);

              activeRelay.ringChunks.push(chunk);
              activeRelay.ringBytes += chunk.length;
              while (activeRelay.ringBytes > MAX_RELAY_RING_BYTES && activeRelay.ringChunks.length > 1) {
                const removed = activeRelay.ringChunks.shift();
                if (removed) activeRelay.ringBytes -= removed.length;
              }

              for (const clientRes of Array.from(activeRelay.clients)) {
                if (clientRes.writableEnded || clientRes.destroyed) {
                  activeRelay.clients.delete(clientRes);
                  continue;
                }
                try {
                  clientRes.write(chunk);
                } catch {
                  activeRelay.clients.delete(clientRes);
                }
              }
            }
          } catch {
            // Upstream ended or aborted
          } finally {
            reader.cancel().catch(() => {});
            activeRelay.controller = null;
            activeRelay.startingPromise = null;
            for (const clientRes of Array.from(activeRelay.clients)) {
              if (!clientRes.writableEnded) {
                try {
                  clientRes.end();
                } catch {}
              }
            }
            activeRelay.clients.clear();
          }
        })();

        return true;
      } catch {
        ctrl.abort();
        activeRelay.controller = null;
        return false;
      } finally {
        activeRelay.startingPromise = null;
      }
    })();

    const ok = await activeRelay.startingPromise;
    return ok ? activeRelay : null;
  }

  app.get('/api/stream/prewarm', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsedUrl = validateAllowedStreamUrl(rawUrl);
    if (!parsedUrl) {
      return res.status(400).json({ ok: false });
    }
    const relay = await ensureRelayActive(parsedUrl.toString());
    if (relay && relay.clients.size === 0) {
      scheduleRelayIdleShutdown(relay);
    }
    res.json({ ok: Boolean(relay), bufferedBytes: relay?.ringBytes || 0 });
  });

  app.get('/api/stream/audio', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsedUrl = validateAllowedStreamUrl(rawUrl);
    if (!parsedUrl) {
      return res.status(403).json({ error: 'Host de streaming não autorizado ou URL inválida.' });
    }

    const relay = await ensureRelayActive(parsedUrl.toString());
    if (!relay) {
      return res.status(502).json({ error: 'Falha ao conectar ao stream da rádio.' });
    }

    res.status(200);
    res.setHeader('Content-Type', relay.contentType || 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Immediately burst up to 96KB of clean frame-aligned MP3 audio so browser starts playing in <300ms
    if (relay.ringChunks.length > 0) {
      const combined = Buffer.concat(relay.ringChunks);
      const offset = findMp3FrameOffset(combined);
      const initialBurst = offset > 0 ? combined.subarray(offset) : combined;
      if (initialBurst.length > 0) {
        res.write(initialBurst);
      }
    }

    relay.clients.add(res);

    const onDisconnect = () => {
      relay.clients.delete(res);
      if (relay.clients.size === 0) {
        scheduleRelayIdleShutdown(relay);
      }
    };

    req.on('close', onDisconnect);
    res.on('close', onDisconnect);
  });

  // 0.5 Listener Info & Discography Lookup via Google Search Grounding (gemini-4-hydrogen)
  app.post('/api/ai/track-search-info', async (req, res) => {
    try {
      const { title, artist, album, stationName } = req.body || {};
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'Chave da API Gemini não configurada no servidor.',
        });
      }

      const cleanTitle = String(title || '').trim();
      const cleanArtist = String(artist || '').trim();
      const cleanAlbum = String(album || '').trim();

      if (!cleanTitle && !cleanArtist) {
        return res.status(400).json({
          error: 'Informe ao menos o título da música ou o nome do artista.',
        });
      }

      const cacheKey = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
      if (trackSearchCache.has(cacheKey)) {
        return res.json(trackSearchCache.get(cacheKey));
      }

      const queryContext = [
        cleanTitle ? `Música: "${cleanTitle}"` : '',
        cleanArtist ? `Artista: "${cleanArtist}"` : '',
        cleanAlbum ? `Álbum atual: "${cleanAlbum}"` : '',
        stationName ? `Estação/Rádio: "${stationName}"` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const prompt = `Pesquise no Google informações reais e atualizadas sobre esta faixa musical para exibir aos ouvintes da rádio:
${queryContext}

Responda em português do Brasil seguindo EXATAMENTE este formato de 4 linhas (se algum dado não existir publicamente para uma faixa original/estação, informe claramente sem inventar):
ARTISTA: <nome completo ou confirmado do artista/banda>
ALBUM: <nome oficial do álbum, EP, single ou coletânea>
ANO: <ano de lançamento>
RESUMO: <resumo objetivo em 2 frases sobre o artista, o álbum e uma curiosidade real para os ouvintes>`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const rawText = (response.text || '').trim();
      const artistMatch = rawText.match(/^ARTISTA:\s*(.+)$/im);
      const albumMatch = rawText.match(/^ALBUM:\s*(.+)$/im);
      const yearMatch = rawText.match(/^ANO:\s*(.+)$/im);
      const summaryMatch = rawText.match(/^RESUMO:\s*([\s\S]+)$/im);

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const seenUris = new Set<string>();
      const sources: { title: string; uri: string }[] = [];
      for (const chunk of rawChunks) {
        const uri = chunk?.web?.uri;
        if (uri && !seenUris.has(uri)) {
          seenUris.add(uri);
          sources.push({
            title: chunk.web?.title || uri,
            uri,
          });
        }
      }

      const resolvedArtist = artistMatch?.[1]?.trim() || cleanArtist || 'Artista não identificado';
      const artwork = await lookupMediaArtwork(resolvedArtist, cleanTitle);

      const payload = {
        artist: resolvedArtist,
        album: albumMatch?.[1]?.trim() || artwork.album || cleanAlbum || 'Single / Rádio Ao Vivo',
        year: yearMatch?.[1]?.trim() || artwork.year || '',
        coverUrl: artwork.coverUrl || undefined,
        artistImageUrl: artwork.artistImageUrl || undefined,
        listenerInfo: summaryMatch?.[1]?.trim() || artwork.artistBio || rawText,
        rawText,
        sources,
        modelUsed: 'gemini-4-hydrogen',
      };

      trackSearchCache.set(cacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      let status = Number(error?.status) || 500;
      let readableError = error?.message || 'Falha ao consultar informações do artista e álbum no Google Search.';
      try {
        const parsedErr = JSON.parse(readableError);
        if (parsedErr?.error?.code) status = Number(parsedErr.error.code);
        if (parsedErr?.error?.message) readableError = parsedErr.error.message;
      } catch {
        // Plain string error
      }
      if (status === 429) {
        console.warn('Quota Gemini (429) atingida em /api/ai/track-search-info.');
        return res.status(429).json({
          error:
            'Limite de cota da API Gemini (429) atingido para busca no Google. Verifique a chave/plano em Settings > Secrets ou tente novamente mais tarde.',
        });
      }
      console.warn('Falha em /api/ai/track-search-info:', readableError);
      res.status(status).json({
        error: readableError,
      });
    }
  });

  // 1. I-CON Copilot & Music AI Chatbot
  app.post('/api/ai/copilot-chat', async (req, res) => {
    try {
      const { message, telemetry, currentTrack } = req.body;
      const prompt = `
O usuário no cockpit LCD do Intercontinental Motor Sound diz: "${message || 'Fale sobre a música atual ou dê uma curiosidade musical'}"

Faixa em reprodução:
- Título: ${currentTrack?.title || 'Intercontinental V8 Anthem'}
- Artista: ${currentTrack?.artist || 'Motor Sound All-Stars'}
- Gênero: ${currentTrack?.genre || 'Euro Dance / Automotive'}
- BPM: ${currentTrack?.bpm || 132}
- Mood: ${currentTrack?.mood || 'Eufórico'}

Telemetria do cockpit LCD:
- RPM: ${telemetry?.rpm ?? 3500}
- Velocidade: ${telemetry?.speed ?? 120} KM/H
- Turbo PSI: ${telemetry?.psi ?? 1.2} bar
- Graves: ${telemetry?.bass ?? 50}% | Médios: ${telemetry?.mid ?? 45}% | Agudos: ${telemetry?.high ?? 60}%
- Nitro: ${telemetry?.isNitro ? 'ATIVO' : 'DESLIGADO'}

Você é o I-CON, o robô assistente e Chatbot Inteligente de Música do player LCD Intercontinental Motor Sound!
Você é uma enciclopédia viva de música, história dos gêneros (Eurodance, Synthwave, Rock, Phonk, Eletrônica, etc.), teoria musical, curiosidades de bandas, produção de áudio, frequências automotivas e recomendações sonoras.

Instruções:
- Seja extremamente inteligente, musical, dinâmico e empático.
- Responda de forma envolvente, rica em conhecimento musical, mantendo tom de co-piloto robótico futurista em português.
- Se o usuário pedir para tocar algo, acelerar, mudar equalização ou pausar, determine em 'suggestedAction'.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Você é o co-piloto I-CON, um chatbot robótico com IA apaixonado por música, produção musical, engenharia de áudio e alta performance automotiva. Responda com conhecimento profundo sobre música, artistas, ritmos e técnicas de som.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Resposta rica e inteligente do robô I-CON sobre música e cockpit.',
              },
              speechText: {
                type: Type.STRING,
                description: 'Versão concisa para leitura em voz alta.',
              },
              suggestedAction: {
                type: Type.STRING,
                description:
                  'Ação recomendada no cockpit: PLAY, PAUSE, NEXT, PREV, ENABLE_NITRO, DISABLE_NITRO, SET_EQ_TURBO, SET_EQ_SPORT, SET_EQ_ECO, SET_EQ_CRUISE, SET_EQ_URBAN, REV_ENGINE, NONE',
              },
              vibe: {
                type: Type.STRING,
                description: 'Humor musical do robô: MUSICOLOGIST, RACING, HYPER, CHILL, ANALYZING, PARTY',
              },
              musicalTrivia: {
                type: Type.STRING,
                description: 'Uma curiosidade rápida sobre música ou sobre o gênero em questão.',
              },
            },
            required: ['reply', 'speechText', 'suggestedAction', 'vibe'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (error: any) {
      console.error('Erro no copilot-chat:', error);
      res.status(500).json({
        reply:
          'Sintonizando frequências musicais! O som automotivo e as batidas de alta velocidade mantêm a ressonância perfeita.',
        speechText: 'Sintonizando frequências musicais! Vamos falar de música e acelerar.',
        suggestedAction: 'NONE',
        vibe: 'MUSICOLOGIST',
        musicalTrivia: 'O sintetizador Roland Juno-106 definiu o som clássico do Synthwave e do Eurodance dos anos 80 e 90.',
        error: error.message,
      });
    }
  });

  // 2. Co-Pilot Text-To-Speech (Gemini TTS)
  app.post('/api/ai/copilot-tts', async (req, res) => {
    try {
      const { text, voice } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Texto não fornecido para síntese' });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.slice(0, 300),
                speechMetadata: {
                  style: 'Futuristic enthusiastic automotive robot co-pilot and radio host',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice || 'Fenrir' },
            },
          },
        },
      });

      const audioBase64 =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!audioBase64) {
        return res.status(500).json({ error: 'Nenhum áudio gerado pelo modelo TTS' });
      }

      res.json({
        audioBase64,
        mimeType: 'audio/pcm;rate=24000',
        sampleRate: 24000,
      });
    } catch (error: any) {
      console.error('Erro no copilot-tts:', error);
      res.status(500).json({
        error: error.message,
        fallbackToWebSpeech: true,
      });
    }
  });

  // 2.3 Audio Transcription with gemini-3.5-transcribe
  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType, prompt } = req.body;
      if (!audioBase64) {
        return res.status(400).json({ error: 'Nenhum áudio em base64 fornecido para transcrição' });
      }

      // Clean base64 string if it contains data URI prefix
      const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');

      const audioPart = {
        inlineData: {
          mimeType: mimeType || 'audio/webm',
          data: cleanBase64,
        },
      };

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            audioPart,
            { text: prompt || 'Transcreva com fidelidade e exatidão tudo o que foi falado no áudio em português.' },
          ],
        },
      });

      const transcript = response.text || '';
      res.json({
        transcript: transcript.trim(),
        modelUsed: 'gemini-3.5-transcribe',
        timestamp: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('Erro no endpoint de transcrição (gemini-3.5-transcribe):', error);
      res.status(500).json({
        error: error.message || 'Falha ao processar a transcrição de áudio',
        modelUsed: 'gemini-3.5-transcribe',
      });
    }
  });

  // 2.5 Voice Command Interpreter with Gemini AI
  app.post('/api/ai/voice-command', async (req, res) => {
    try {
      const { transcript, currentStatus } = req.body;
      if (!transcript) {
        return res.status(400).json({ error: 'Transcrição de voz não fornecida' });
      }

      const prompt = `
O usuário falou o seguinte comando de voz no player/cockpit do Intercontinental Motor Sound:
"${transcript}"

Status atual:
- Reproduzindo áudio: ${currentStatus?.isPlaying ? 'SIM' : 'NÃO'}
- Volume atual: ${currentStatus?.volume ?? 80}%
- Modo Nitro: ${currentStatus?.isNitro ? 'LIGADO' : 'DESLIGADO'}
- Música/Estação atual: "${currentStatus?.currentTrackTitle ?? 'Intercontinental V8 Anthem'}"

Você deve interpretar a intenção do comando de voz e mapear para uma ação precisa do player.
Possíveis ações (action):
- PLAY: tocar música, despausar, dar play, ligar som, ignição
- PAUSE: pausar, parar, stop, desligar motor
- NEXT: próxima música, avançar, pular
- PREV: música anterior, voltar
- VOLUME_UP: aumentar volume, subir som, mais alto
- VOLUME_DOWN: diminuir volume, abaixar som, mais baixo
- SET_VOLUME: definir volume específico (especifique volumeTarget de 0 a 100)
- TOGGLE_NITRO: ligar nitro, acelerar, desligar nitro, overdrive
- PLAY_SEARCH: tocar música ou artista específico (especifique query)
- MUTE: silenciar, mutar
- UNMUTE: desmutar, restaurar som
- GEN_PLAYLIST: criar playlist rápida baseada no pedido (especifique playlistCriteria)
- UNKNOWN: comando não compreendido
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Você é o interpretador neural de comandos por voz do cockpit do player Intercontinental Motor Sound. Extraia a intenção com exatidão e responda em JSON estrito.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              action: {
                type: Type.STRING,
                description:
                  'Ação mapeada: PLAY, PAUSE, NEXT, PREV, VOLUME_UP, VOLUME_DOWN, SET_VOLUME, TOGGLE_NITRO, PLAY_SEARCH, MUTE, UNMUTE, GEN_PLAYLIST, UNKNOWN',
              },
              volumeTarget: {
                type: Type.NUMBER,
                description: 'Valor de volume desejado (0 a 100), se aplicável.',
              },
              query: {
                type: Type.STRING,
                description: 'Termo de busca de música ou artista falado pelo usuário.',
              },
              playlistCriteria: {
                type: Type.STRING,
                description: 'Critério ou prompt para playlist pedido na voz.',
              },
              spokenFeedback: {
                type: Type.STRING,
                description: 'Frase curta e carismática em português confirmando a execução da ação pelo robô I-CON.',
              },
            },
            required: ['action', 'spokenFeedback'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (error: any) {
      console.error('Erro no voice-command:', error);
      // Fallback local simples para resiliência
      const lower = (req.body.transcript || '').toLowerCase();
      let action = 'UNKNOWN';
      let spokenFeedback = 'Comando recebido pelo cockpit!';
      if (lower.includes('tocar') || lower.includes('play') || lower.includes('iniciar')) {
        action = 'PLAY';
        spokenFeedback = 'Iniciando áudio imediatamente!';
      } else if (lower.includes('pausar') || lower.includes('parar') || lower.includes('stop')) {
        action = 'PAUSE';
        spokenFeedback = 'Áudio pausado.';
      } else if (lower.includes('próxima') || lower.includes('proxima') || lower.includes('pular') || lower.includes('avançar')) {
        action = 'NEXT';
        spokenFeedback = 'Avançando para a próxima faixa!';
      } else if (lower.includes('aumentar') || lower.includes('mais alto')) {
        action = 'VOLUME_UP';
        spokenFeedback = 'Volume aumentado!';
      } else if (lower.includes('diminuir') || lower.includes('mais baixo')) {
        action = 'VOLUME_DOWN';
        spokenFeedback = 'Volume reduzido.';
      }

      res.json({ action, spokenFeedback });
    }
  });

  // 2.6 Dynamic Smart AI Playlist Generator
  app.post('/api/ai/generate-playlist', async (req, res) => {
    try {
      const { mood, activity, genre, prompt: userPrompt, userPreferences } = req.body;

      const aiPrompt = `
Gere uma playlist dinâmica e inteligente para o player de alta performance Intercontinental Motor Sound.

Critérios fornecidos:
- Humor (Mood): ${mood || 'Não especificado'}
- Atividade (Activity): ${activity || 'Não especificado'}
- Gênero Musical: ${genre || 'Não especificado'}
- Prompt livre do usuário: "${userPrompt || 'Playlist de alta octanagem'}"
- Gêneros favoritos no histórico do usuário: ${JSON.stringify(userPreferences?.favoriteGenres || {})}

Retorne um conceito de playlist empolgante, com título atraente, descrição envolvente, uma cor de tema em hex e uma seleção de IDs de faixas compatíveis (use os IDs de catálogo disponíveis: trk-1, trk-2, trk-3, trk-4, trk-5, trk-6, trk-7, trk-8, trk-9, trk-10, trk-11, trk-12). Selecione entre 4 a 7 faixas que melhor se encaixam no tema.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: aiPrompt,
        config: {
          systemInstruction:
            'Você é um curador musical e DJ inteligente especializado em playlists dinâmicas de alta performance automotiva, corridas e foco.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: 'Título marcante da playlist',
              },
              description: {
                type: Type.STRING,
                description: 'Descrição imersiva de 1 a 2 frases',
              },
              color: {
                type: Type.STRING,
                description: 'Cor hexadecimal marcante para a capa da playlist (ex: #ffb700, #00f0ff, #ff0055, #39ff14)',
              },
              selectedTrackIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Lista de IDs selecionados do catálogo (ex: ["trk-1", "trk-2", "trk-7"])',
              },
              curatorNote: {
                type: Type.STRING,
                description: 'Nota do curador IA sobre por que essa combinação foi montada',
              },
            },
            required: ['title', 'description', 'color', 'selectedTrackIds', 'curatorNote'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (error: any) {
      console.error('Erro no generate-playlist:', error);
      res.status(500).json({
        title: 'V8 Pulse Dynamics',
        description: 'Faixas de alta energia e torque selecionadas pelo assistente inteligente.',
        color: '#ffb700',
        selectedTrackIds: ['trk-1', 'trk-2', 'trk-3', 'trk-7', 'trk-11'],
        curatorNote: 'Seleção dinâmica de emergência ativada com sucesso.',
      });
    }
  });

  // 2.7 AI Music Recommendation Assistant
  app.post('/api/ai/recommendations', async (req, res) => {
    try {
      const { userPreferences, currentTrackId } = req.body;

      const prompt = `
Analise o perfil de audição do usuário e sugira recomendações musicais inteligentes:
- Curtidas: ${JSON.stringify(userPreferences?.likedTrackIds || [])}
- Descurtidas: ${JSON.stringify(userPreferences?.dislikedTrackIds || [])}
- Puladas (Skipped): ${JSON.stringify(userPreferences?.skippedTrackIds || [])}
- Gêneros mais ouvidos: ${JSON.stringify(userPreferences?.favoriteGenres || {})}
- Humores preferidos: ${JSON.stringify(userPreferences?.favoriteMoods || {})}
- Faixa atual: ${currentTrackId || 'trk-1'}

Dentre o catálogo disponível com IDs: trk-1, trk-2, trk-3, trk-4, trk-5, trk-6, trk-7, trk-8, trk-9, trk-10, trk-11, trk-12.
Escolha as 4 melhores faixas e dê uma justificativa personalizada para cada uma com base nas preferências e histórico.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Você é o motor de recomendação inteligente do player Intercontinental Motor Sound. Explique o porquê de cada recomendação com base no perfil do usuário.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    trackId: { type: Type.STRING },
                    score: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                  },
                  required: ['trackId', 'score', 'reason'],
                },
              },
              profileInsight: {
                type: Type.STRING,
                description: 'Resumo de 1 frase do perfil de gosto musical do usuário gerado pela IA.',
              },
            },
            required: ['recommendations', 'profileInsight'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (error: any) {
      console.error('Erro no recommendations:', error);
      res.status(500).json({
        recommendations: [
          { trackId: 'trk-2', score: 95, reason: 'Excelente sinergia com o seu gosto por sintetizadores e alta velocidade.' },
          { trackId: 'trk-1', score: 90, reason: 'O hino V8 principal do player.' },
          { trackId: 'trk-11', score: 88, reason: 'Ritmo acelerado perfeito para condução esportiva.' },
        ],
        profileInsight: 'Perfil dinâmico focado em energia de condução e batidas eletrônicas.',
      });
    }
  });

  // 3. AI Dynamic Equalizer & Drive Profile Generator
  app.post('/api/ai/smart-equalizer', async (req, res) => {
    try {
      const { prompt } = req.body;
      const userPrompt = prompt || 'Máxima imersão V8 nasfalto seco';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Crie uma equalização automotiva acústica precisa para a seguinte condição ou estilo musical: "${userPrompt}".
Calcule os ganhos em dB para Low Shelf (Sub-graves a 320Hz), Peaking (Médios a 1000Hz) e High Shelf (Agudos a 3200Hz).
Também sugira RPM sonoro, pressão de turbo PSI e uma cor temática do painel em rotação de matriz (hue de 0 a 360).`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: {
                type: Type.STRING,
                description: 'Nome curto do perfil de pilotagem acústica em letras maiúsculas',
              },
              description: {
                type: Type.STRING,
                description: 'Descrição rápida de 1 frase do perfil sonoro gerado pela IA',
              },
              lowGain: {
                type: Type.NUMBER,
                description: 'Ganho de graves em dB (-12 a +14)',
              },
              midGain: {
                type: Type.NUMBER,
                description: 'Ganho de médios em dB (-10 a +10)',
              },
              highGain: {
                type: Type.NUMBER,
                description: 'Ganho de agudos em dB (-10 a +12)',
              },
              rpmTarget: {
                type: Type.NUMBER,
                description: 'Alvo de RPM estimado (1500 a 8500)',
              },
              turboPsi: {
                type: Type.NUMBER,
                description: 'Pressão de turbo PSI recomendada (0.4 a 2.6)',
              },
              hue: {
                type: Type.NUMBER,
                description: 'Matiz de cor para os mostradores (0 a 360)',
              },
              aiCommentary: {
                type: Type.STRING,
                description: 'Comentário breve do robô I-CON sobre a nova afinação acústica',
              },
            },
            required: [
              'name',
              'description',
              'lowGain',
              'midGain',
              'highGain',
              'rpmTarget',
              'turboPsi',
              'hue',
              'aiCommentary',
            ],
          },
        },
      });

      const data = JSON.parse(response.text || '{}');
      res.json(data);
    } catch (error: any) {
      console.error('Erro no smart-equalizer:', error);
      res.status(500).json({
        name: 'AI CUSTOM V8',
        description: 'Equalização dinâmica de alta pressão e resposta rápida',
        lowGain: 8,
        midGain: 2,
        highGain: 6,
        rpmTarget: 6200,
        turboPsi: 1.8,
        hue: 45,
        aiCommentary: 'Afinação agressiva ativada! Curva de torque sonoro balanceada.',
      });
    }
  });

  // 4. Live Audio & Telemetry AI Diagnostics Scan
  app.post('/api/ai/telemetry-scan', async (req, res) => {
    try {
      const { bass, mid, high, isPlaying, isNitro, activeStationOrFilm } = req.body;

      const scanPrompt = `
Faça uma leitura de telemetria audiófila rápida do cockpit:
- Status de Reprodução: ${isPlaying ? 'MOTOR EM CURSO' : 'STANDBY'}
- Energia de Sub-Bass: ${bass}%
- Densidade Vocal / Médios: ${mid}%
- Brilho de Agudos: ${high}%
- Modo Nitro: ${isNitro ? 'LIGADO (+40% HP)' : 'DESLIGADO'}
- Fonte de Mídia: ${activeStationOrFilm || 'Rádio Intercontinental Motor Sound'}

Gere um diagnóstico de telemetria futurista de 2 frases e uma recomendação de pilotagem acústica.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: scanPrompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnostic: {
                type: Type.STRING,
                description: 'Diagnóstico rápido da telemetria de áudio',
              },
              drivingAdvice: {
                type: Type.STRING,
                description: 'Dica de condução sonora para o piloto',
              },
              soundHorsepower: {
                type: Type.NUMBER,
                description: 'Potência calculada em HP sonoro (ex: 450 a 1150)',
              },
              gForceEstimate: {
                type: Type.STRING,
                description: 'Estimativa de força G sonora (ex: 1.4G)',
              },
            },
            required: ['diagnostic', 'drivingAdvice', 'soundHorsepower', 'gForceEstimate'],
          },
        },
      });

      res.json(JSON.parse(response.text || '{}'));
    } catch (error: any) {
      console.error('Erro no telemetry-scan:', error);
      res.json({
        diagnostic: 'Ressonância sonora em 100% de coerência. Frequências no pico ideal.',
        drivingAdvice: 'Mantenha aceleração constante e aproveite a curva de graves.',
        soundHorsepower: 850,
        gForceEstimate: '1.2G',
      });
    }
  });

  // Production vs Development Vite setup
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    // Create Vite server in middleware mode for hot development
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`🚀 Cockpit Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
