export interface ParsedStreamTrack {
  artist: string;
  title: string;
  album: string;
}

export interface LiveArtworkResult {
  artist?: string;
  album?: string;
  year?: string;
  genre?: string;
  coverUrl?: string;
  artistImageUrl?: string;
  artistBio?: string;
}

export function extractZenoMountKey(url: string): string {
  const m = String(url || '').match(/stream\.zeno\.fm\/([a-zA-Z0-9_-]+)/i);
  return m ? m[1] : 'wzcgaal0dnltv';
}

export function cleanClientMediaText(raw: string): string {
  return String(raw || '')
    .replace(/\.(mp3|m4a|aac|wav|flac|ogg|wma|opus)\b/gi, '')
    .replace(/^\s*\d{1,3}\s*[-._)]\s+/, '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\(\s*(official|audio|video|hd|hq|lyric|lyrics|remastered|remaster|ao vivo|live)\s*\)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseZenoStreamPayload(raw: string): ParsedStreamTrack {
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
        const qs =
          parsed.streamUrl.startsWith('&') || parsed.streamUrl.startsWith('?')
            ? parsed.streamUrl.slice(1)
            : parsed.streamUrl;
        const params = new URLSearchParams(qs);
        if (params.get('artist')) explicitArtist = params.get('artist')!.trim();
        if (!streamAlbum && params.get('album')) streamAlbum = params.get('album')!.trim();
      }
    }
  } catch {
    const match =
      raw.match(/"streamTitle"\s*:\s*"([^"]+)"/i) ||
      raw.match(/"title"\s*:\s*"([^"]+)"/i);
    const albumMatch =
      raw.match(/"streamAlbum"\s*:\s*"([^"]+)"/i) ||
      raw.match(/"album"\s*:\s*"([^"]+)"/i);
    if (match?.[1]) streamTitle = match[1].trim();
    if (albumMatch?.[1]) streamAlbum = albumMatch[1].trim();
  }

  const cleaned = cleanClientMediaText(streamTitle);
  const cleanedAlbum = cleanClientMediaText(streamAlbum);

  if (!cleaned) {
    return { artist: '', title: '', album: cleanedAlbum };
  }

  // Split by hyphen, en-dash, or em-dash surrounded by spaces
  const parts = cleaned
    .split(/\s+[-–—]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    // Handle patterns like "1985 - Queen - Radio Ga Ga"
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
    artist: explicitArtist || 'Rádio Intercontinental V8',
    title: cleaned,
    album: cleanedAlbum,
  };
}

function summarizeExtractClient(extract?: string): string | undefined {
  if (!extract || typeof extract !== 'string') return undefined;
  const clean = extract.replace(/\s+/g, ' ').trim();
  if (!clean) return undefined;
  const sentences = clean.match(/[^.!?]+[.!?]+/g);
  const joined = sentences ? sentences.slice(0, 2).join(' ').trim() : clean;
  return joined.length > 260 ? `${joined.slice(0, 257).trim()}...` : joined;
}

/**
 * Fetches artwork + album + artist bio.
 * Uses backend /api/stream/artwork (which also accesses Deezer) when present,
 * and seamlessly falls back to CORS-open iTunes + Wikipedia PT/EN APIs directly
 * from the browser so static GitHub Pages / Vite builds also display full artist & album data.
 */
export async function fetchTrackArtworkAndBio(
  artist: string,
  title: string,
  backendAvailable: boolean | null
): Promise<LiveArtworkResult> {
  const cleanArtist = cleanClientMediaText(artist);
  const cleanTitle = cleanClientMediaText(title);
  if (!cleanArtist && !cleanTitle) return {};

  const result: LiveArtworkResult = {};

  // 1. Try backend endpoint first if available (includes Deezer high-res artist portraits)
  if (backendAvailable !== false) {
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(
        `/api/stream/artwork?artist=${encodeURIComponent(cleanArtist)}&title=${encodeURIComponent(cleanTitle)}`,
        { signal: ctrl.signal }
      );
      window.clearTimeout(timer);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data && (data.coverUrl || data.artistImageUrl || data.album || data.artistBio)) {
          return data;
        }
      }
    } catch {
      // Fall through to browser-native CORS APIs (iTunes + Wikipedia)
    }
  }

  const isGeneric =
    cleanArtist.toLowerCase().includes('intercontinental') ||
    cleanArtist.toLowerCase().includes('motor sound') ||
    cleanArtist.toLowerCase().includes('ouvinte');
  if (isGeneric) return result;

  // 2. Direct CORS-open iTunes Search + Wikipedia PT/EN fallback (works even on GitHub Pages)
  const cleanQueryTerm = cleanTitle
    .replace(/\b(19\d{2}|20\d{2})\b\s*[-–]\s*/g, '')
    .replace(/\s*[-–]\s*\b(19\d{2}|20\d{2})\b/g, '')
    .trim();

  const itunesQueries = [
    cleanArtist && cleanQueryTerm ? `${cleanArtist} ${cleanQueryTerm}` : '',
    cleanQueryTerm && cleanQueryTerm.length >= 4 ? cleanQueryTerm : '',
  ].filter(Boolean);

  const itunesPromise = (async () => {
    for (const q of itunesQueries) {
      try {
        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 3000);
        const resp = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=2`,
          { signal: ctrl.signal }
        );
        window.clearTimeout(timer);
        if (!resp.ok) continue;
        const json = await resp.json();
        const hit = json?.results?.[0];
        if (hit) {
          if (!result.artist && hit.artistName) result.artist = String(hit.artistName).trim();
          if (!result.album && hit.collectionName) result.album = String(hit.collectionName).trim();
          if (!result.year && hit.releaseDate) result.year = String(hit.releaseDate).slice(0, 4);
          if (!result.genre && hit.primaryGenreName) result.genre = String(hit.primaryGenreName).trim();
          if (!result.coverUrl && typeof hit.artworkUrl100 === 'string') {
            result.coverUrl = hit.artworkUrl100
              .replace('100x100bb', '600x600bb')
              .replace('http://', 'https://');
          }
          break;
        }
      } catch {
        // Try next query
      }
    }
  })();

  const wikiPromise = (async () => {
    const primaryArtist = cleanArtist.split(/feat\.|ft\.|,|&|\/|;/i)[0].trim();
    if (!primaryArtist || primaryArtist.length < 2) return;
    for (const host of ['pt.wikipedia.org', 'en.wikipedia.org']) {
      try {
        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 2500);
        const slug = encodeURIComponent(primaryArtist.replace(/\s+/g, '_'));
        const resp = await fetch(`https://${host}/api/rest_v1/page/summary/${slug}`, {
          signal: ctrl.signal,
        });
        window.clearTimeout(timer);
        if (!resp.ok) continue;
        const json = await resp.json();
        if (json?.type === 'disambiguation') continue;
        const thumb = json?.thumbnail?.source || json?.originalimage?.source;
        if (!result.artistImageUrl && typeof thumb === 'string' && thumb.startsWith('http')) {
          result.artistImageUrl = thumb;
        }
        if (!result.artistBio && typeof json?.extract === 'string') {
          result.artistBio = summarizeExtractClient(json.extract);
        }
        if (result.artistImageUrl && result.artistBio) break;
      } catch {
        // Try next wiki host
      }
    }
  })();

  await Promise.all([itunesPromise, wikiPromise]);
  return result;
}
