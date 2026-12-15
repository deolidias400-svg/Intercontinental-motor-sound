import React, { useState, useEffect, useCallback, useRef } from 'react';
import { CockpitTheme, PlayerLayoutMode, RadioStation, EQProfile, TelemetryData } from './types';
import { Track, UserPreferences } from './types/smartAudio';
import { RADIO_STATIONS } from './data/radioStations';
import { TRACK_CATALOG } from './data/trackCatalog';
import { DRIVE_PROFILES } from './components/DriveProfiles';
import { audioEngine } from './utils/audioEngine';
import {
  getStoredPreferences,
  savePreferences,
} from './utils/recommendationEngine';

import { AiEqualizerModal } from './components/AiEqualizerModal';
import { AudioTranscriberModal } from './components/AudioTranscriberModal';
import { ExportSessionModal } from './components/ExportSessionModal';
import { AppDownloadModal } from './components/AppDownloadModal';
import { ConnectivityModal } from './components/ConnectivityModal';
import { MetallicSunPlayer, SolarTabId } from './components/MetallicSunPlayer';
import {
  fetchActiveListenerCount,
  getOrCreateListenerSessionId,
  incrementGlobalListenerCountOnce,
  subscribeGlobalListenerStats,
  upsertListenerSession,
} from './utils/listenerStatsService';
import {
  classifyTrackByMetadata,
  DetectedMusicStyle,
  refineClassificationWithAudio,
} from './utils/musicClassifier';
import {
  extractZenoMountKey,
  fetchTrackArtworkAndBio,
  parseZenoStreamPayload,
} from './utils/streamMetadataClient';
import androidImg from './assets/images/android_presenter_1791154832821.jpg';

import {
  Activity,
  Bot,
  Gauge,
  ListMusic,
  Radio,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

const THEME_LAYOUT_MAP: Record<CockpitTheme, PlayerLayoutMode> = {
  default: 'cockpit',
  'gold-luxury': 'split',
  volcano: 'rack',
  'purple-neon': 'stage-top',
  'green-racing': 'split',
  cyberpunk: 'stage-top',
  'synthwave-sunset': 'cockpit',
  chrome: 'cockpit',
  metal: 'rack',
  dark: 'rack',
};

export default function App() {
  // Theme & Layout state
  const [currentTheme, setCurrentTheme] = useState<CockpitTheme>('default');
  const [layoutMode, setLayoutMode] = useState<PlayerLayoutMode>('cockpit');
  const [themeHue, setThemeHue] = useState<number>(0);

  // Active solar core tab & ambient Android stage
  const [solarTab, setSolarTab] = useState<SolarTabId>('spectrum');
  const [showAndroidStage, setShowAndroidStage] = useState<boolean>(() => {
    const saved = localStorage.getItem('cockpit-android-stage');
    return saved !== 'false';
  });
  const [shortcutHud, setShortcutHud] = useState<string | null>(null);
  const shortcutTimeoutRef = useRef<number | null>(null);

  // Playback & Audio state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [isNitro, setIsNitro] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(80);
  const lastNonZeroVolumeRef = useRef<number>(80);
  const [currentStation, setCurrentStation] = useState<RadioStation>(RADIO_STATIONS[0]);
  const [currentProfile, setCurrentProfile] = useState<EQProfile>(DRIVE_PROFILES[0]);
  const [customAudioName, setCustomAudioName] = useState<string | null>(null);

  // Track state with clear default metadata (Música, Cantor, Disco)
  const [currentTrack, setCurrentTrack] = useState<Track>(() => ({
    ...TRACK_CATALOG[0],
    title: 'Intercontinental V8 Speed Anthem',
    artist: 'Motor Sound All-Stars',
    album: 'Disco Master V8 / Edição Especial',
  }));
  const [autoThemeEnabled, setAutoThemeEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('cockpit-auto-theme');
    return saved !== 'false';
  });
  const [detectedStyle, setDetectedStyle] = useState<DetectedMusicStyle>(() =>
    classifyTrackByMetadata({
      ...TRACK_CATALOG[0],
      title: 'Intercontinental V8 Speed Anthem',
      artist: 'Motor Sound All-Stars',
      album: 'Disco Master V8 / Edição Especial',
    })
  );
  const detectedStyleRef = useRef<DetectedMusicStyle>(detectedStyle);
  const currentThemeRef = useRef<CockpitTheme>(currentTheme);
  const autoThemeEnabledRef = useRef<boolean>(autoThemeEnabled);
  const audioAvgRef = useRef<{ bass: number; mid: number; high: number; samples: number }>({
    bass: 0,
    mid: 0,
    high: 0,
    samples: 0,
  });
  const lastAutoAudioCheckRef = useRef<number>(0);
  const lastAutoStyleKeyRef = useRef<string>('');
  const [userPreferences, setUserPreferences] = useState<UserPreferences>(getStoredPreferences());
  const [ignitionEvent, setIgnitionEvent] = useState<{
    id: number;
    origin?: { x: number; y: number };
    mode?: 'ignition' | 'nitro';
  }>({ id: 0 });
  const [isSearchingTrackInfo, setIsSearchingTrackInfo] = useState<boolean>(false);
  const [trackSearchError, setTrackSearchError] = useState<string | null>(null);
  const trackInfoCacheRef = useRef<
    Map<
      string,
      {
        artist: string;
        album: string;
        year?: string;
        coverUrl?: string;
        artistImageUrl?: string;
        listenerInfo?: string;
        sources?: { title: string; uri: string }[];
      }
    >
  >(new Map());
  const artworkAttemptedRef = useRef<Set<string>>(new Set());

  // AI Modal, Transcriber Modal, Export Modal, Download Modal & Connectivity Modal
  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);
  const [isTranscriberOpen, setIsTranscriberOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState<boolean>(false);
  const [isConnectivityOpen, setIsConnectivityOpen] = useState<boolean>(false);
  const [isPureStreamMode, setIsPureStreamMode] = useState<boolean>(false);

  // Firebase Audience Telemetry (ouvindo agora / total já escutaram)
  const [liveListeners, setLiveListeners] = useState<number>(1);
  const [totalListeners, setTotalListeners] = useState<number>(1);
  const [isStatsLoading, setIsStatsLoading] = useState<boolean>(true);
  const listenerSessionIdRef = useRef<string>(getOrCreateListenerSessionId());

  // Real-time Telemetry
  const [telemetry, setTelemetry] = useState<TelemetryData>({
    bass: 0,
    mid: 0,
    high: 0,
    psi: 0,
    rpm: 0,
    speed: 0,
    hp: 100,
    isNitro: false,
  });

  const showShortcutToast = useCallback((label: string) => {
    setShortcutHud(label);
    if (shortcutTimeoutRef.current) window.clearTimeout(shortcutTimeoutRef.current);
    shortcutTimeoutRef.current = window.setTimeout(() => {
      setShortcutHud(null);
    }, 1400);
  }, []);

  useEffect(() => {
    return () => {
      if (shortcutTimeoutRef.current) window.clearTimeout(shortcutTimeoutRef.current);
    };
  }, []);

  // Sync refs for telemetry loop
  useEffect(() => {
    detectedStyleRef.current = detectedStyle;
  }, [detectedStyle]);

  useEffect(() => {
    currentThemeRef.current = currentTheme;
  }, [currentTheme]);

  useEffect(() => {
    autoThemeEnabledRef.current = autoThemeEnabled;
  }, [autoThemeEnabled]);

  const applyAdaptiveThemeColors = useCallback((theme: CockpitTheme, hue?: number) => {
    setCurrentTheme(theme);
    if (theme === 'default') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    localStorage.setItem('cockpit-theme', theme);
    if (typeof hue === 'number') {
      setThemeHue(hue);
    }
  }, []);

  // Restore saved theme & layout on initial mount
  useEffect(() => {
    const savedTheme = localStorage.getItem('cockpit-theme') as CockpitTheme | null;
    const savedLayout = localStorage.getItem('cockpit-layout') as PlayerLayoutMode | null;

    if (savedTheme) {
      setCurrentTheme(savedTheme);
      if (savedTheme === 'default') {
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', savedTheme);
      }
    }

    if (
      savedLayout === 'cockpit' ||
      savedLayout === 'split' ||
      savedLayout === 'stage-top' ||
      savedLayout === 'rack'
    ) {
      setLayoutMode(savedLayout);
    } else if (savedTheme && THEME_LAYOUT_MAP[savedTheme]) {
      setLayoutMode(THEME_LAYOUT_MAP[savedTheme]);
    }
  }, []);

  // Classificação automática inteligente por metadados da faixa + mudança de cor adaptativa
  useEffect(() => {
    const metaStyle = classifyTrackByMetadata(currentTrack, customAudioName);
    setDetectedStyle(metaStyle);
    detectedStyleRef.current = metaStyle;

    // Reset rolling acoustic window on new track
    audioAvgRef.current = { bass: 0, mid: 0, high: 0, samples: 0 };
    lastAutoAudioCheckRef.current = 0;

    if (!autoThemeEnabled) return;

    const trackKey = `${(currentTrack.artist || '').trim().toLowerCase()}::${(customAudioName || currentTrack.title || '').trim().toLowerCase()}::${metaStyle.id}`;
    const isInitialPlaceholder =
      (currentTrack.artist || '').toLowerCase().includes('motor sound') &&
      metaStyle.id === 'POP';

    if (isInitialPlaceholder) return;

    if (currentThemeRef.current !== metaStyle.recommendedTheme) {
      applyAdaptiveThemeColors(metaStyle.recommendedTheme, metaStyle.recommendedHue);
      if (lastAutoStyleKeyRef.current !== trackKey) {
        lastAutoStyleKeyRef.current = trackKey;
        showShortcutToast(`IA DETECTOU: ${metaStyle.shortLabel} • Cor ${metaStyle.colorLabel}`);
      }
    } else if (lastAutoStyleKeyRef.current !== trackKey) {
      lastAutoStyleKeyRef.current = trackKey;
      setThemeHue(metaStyle.recommendedHue);
    }
  }, [
    currentTrack,
    customAudioName,
    autoThemeEnabled,
    applyAdaptiveThemeColors,
    showShortcutToast,
  ]);

  const handleLookupTrackInfo = useCallback(
    async (overrideTrack?: Track, forceRefresh = false) => {
      const target = overrideTrack || currentTrack;
      const title = (overrideTrack ? overrideTrack.title : customAudioName || target.title || '').trim();
      const artist = (target.artist || '').trim();
      const cacheKey = `${artist.toLowerCase()}::${title.toLowerCase()}`;

      if (!forceRefresh && trackInfoCacheRef.current.has(cacheKey)) {
        const cached = trackInfoCacheRef.current.get(cacheKey)!;
        setCurrentTrack((prev) => ({
          ...prev,
          artist: cached.artist || prev.artist,
          album: cached.album || prev.album,
          year: cached.year || prev.year,
          coverUrl: cached.coverUrl || prev.coverUrl,
          artistImageUrl: cached.artistImageUrl || prev.artistImageUrl,
          listenerInfo: cached.listenerInfo || prev.listenerInfo,
          trivia: cached.listenerInfo || prev.trivia,
          groundingSources: cached.sources,
        }));
        setTrackSearchError(null);
        return;
      }

      setIsSearchingTrackInfo(true);
      setTrackSearchError(null);

      try {
        const res = await fetch('/api/ai/track-search-info', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            artist,
            album: target.album,
            stationName: currentStation.name,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Não foi possível buscar informações do artista e álbum.');
        }

        const resolved = {
          artist: data.artist || artist,
          album: data.album || target.album || 'Single / Rádio Ao Vivo',
          year: data.year || undefined,
          coverUrl: data.coverUrl || undefined,
          artistImageUrl: data.artistImageUrl || undefined,
          listenerInfo: data.listenerInfo || data.rawText || undefined,
          sources: Array.isArray(data.sources) ? data.sources : [],
        };

        trackInfoCacheRef.current.set(cacheKey, resolved);

        setCurrentTrack((prev) => ({
          ...prev,
          artist: resolved.artist || prev.artist,
          album: resolved.album || prev.album,
          year: resolved.year || prev.year,
          coverUrl: resolved.coverUrl || prev.coverUrl,
          artistImageUrl: resolved.artistImageUrl || prev.artistImageUrl,
          listenerInfo: resolved.listenerInfo,
          trivia: resolved.listenerInfo || prev.trivia,
          groundingSources: resolved.sources,
        }));
      } catch (err: any) {
        setTrackSearchError(err?.message || 'Erro ao consultar Google Search.');
      } finally {
        setIsSearchingTrackInfo(false);
      }
    },
    [currentTrack, customAudioName, currentStation.name]
  );

  // Busca automática de foto do artista, capa do álbum e biografia (Express + fallback direto iTunes/Wikipedia para GitHub)
  useEffect(() => {
    const title = (customAudioName || currentTrack.title || '').trim();
    const artist = (currentTrack.artist || '').trim();
    if (!artist || artist.toLowerCase().includes('motor sound') || artist.toLowerCase().includes('ouvinte')) {
      return;
    }
    const key = `${artist.toLowerCase()}::${title.toLowerCase()}`;
    if (artworkAttemptedRef.current.has(key)) return;
    if (currentTrack.coverUrl && currentTrack.artistImageUrl && currentTrack.listenerInfo) return;

    artworkAttemptedRef.current.add(key);
    let cancelled = false;

    fetchTrackArtworkAndBio(artist, title, audioEngine.getBackendAvailable())
      .then((art) => {
        if (cancelled || !art) return;
        if (!art.coverUrl && !art.artistImageUrl && !art.album && !art.artistBio) return;
        setCurrentTrack((prev) => {
          if ((prev.artist || '').trim().toLowerCase() !== artist.toLowerCase()) return prev;
          return {
            ...prev,
            coverUrl: art.coverUrl || prev.coverUrl,
            artistImageUrl: art.artistImageUrl || prev.artistImageUrl,
            album:
              art.album && (!prev.album || prev.album.includes('Rádio Ao Vivo') || prev.album.includes('Transmissão Ao Vivo'))
                ? art.album
                : prev.album,
            year: art.year || prev.year,
            genre: art.genre || prev.genre,
            listenerInfo: prev.listenerInfo || art.artistBio || prev.listenerInfo,
            trivia: prev.trivia || art.artistBio || prev.trivia,
          };
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [currentTrack.artist, currentTrack.title, currentTrack.coverUrl, currentTrack.artistImageUrl, currentTrack.listenerInfo, customAudioName]);

  // Metadados ao vivo em tempo real via Zeno EventSource (funciona também em deploy estático GitHub) + enriquecimento do servidor
  useEffect(() => {
    if (customAudioName) return;

    let isCancelled = false;
    const zenoKey = extractZenoMountKey(currentStation.url);
    let sse: EventSource | null = null;

    const applyIncomingTrack = (incoming: {
      title: string;
      artist: string;
      album?: string;
      year?: string;
      coverUrl?: string;
      artistImageUrl?: string;
      artistBio?: string;
      genre?: string;
      bitrate?: string;
      isRealStreamMetadata?: boolean;
    }) => {
      if (isCancelled || !incoming.title || !incoming.artist) return;
      const cacheKey = `${incoming.artist.toLowerCase()}::${incoming.title.toLowerCase()}`;
      const cachedInfo = trackInfoCacheRef.current.get(cacheKey);

      setCurrentTrack((prev) => {
        const prevIsGeneric =
          prev.artist.toLowerCase().includes('motor sound') ||
          prev.artist.toLowerCase().includes('intercontinental');
        if (incoming.isRealStreamMetadata === false && !prevIsGeneric) {
          return prev;
        }

        const trackChanged = prev.title !== incoming.title || prev.artist !== incoming.artist;
        const changed =
          trackChanged ||
          (incoming.album && prev.album !== incoming.album) ||
          (incoming.coverUrl && prev.coverUrl !== incoming.coverUrl) ||
          (incoming.artistImageUrl && prev.artistImageUrl !== incoming.artistImageUrl) ||
          (incoming.artistBio && prev.listenerInfo !== incoming.artistBio);
        if (!changed && (!cachedInfo || prev.album === cachedInfo.album)) return prev;

        return {
          ...prev,
          title: incoming.title,
          artist: cachedInfo?.artist || incoming.artist,
          album: cachedInfo?.album || incoming.album || (trackChanged ? 'Transmissão Ao Vivo • Rádio V8' : prev.album),
          year: cachedInfo?.year || incoming.year || (trackChanged ? undefined : prev.year),
          coverUrl: cachedInfo?.coverUrl || incoming.coverUrl || (trackChanged ? undefined : prev.coverUrl),
          artistImageUrl:
            cachedInfo?.artistImageUrl || incoming.artistImageUrl || (trackChanged ? undefined : prev.artistImageUrl),
          genre: incoming.genre || prev.genre,
          bitrate: incoming.bitrate || prev.bitrate,
          listenerInfo:
            cachedInfo?.listenerInfo ||
            incoming.artistBio ||
            (trackChanged ? undefined : prev.listenerInfo),
          trivia:
            cachedInfo?.listenerInfo ||
            incoming.artistBio ||
            (trackChanged ? undefined : prev.trivia),
          groundingSources: cachedInfo?.sources || (trackChanged ? undefined : prev.groundingSources),
        };
      });
    };

    // 1. Conexão SSE direta em tempo real com a Zeno.fm (sub-segundo e 100% compatível com GitHub Pages)
    if (typeof EventSource !== 'undefined') {
      try {
        sse = new EventSource(`https://api.zeno.fm/mounts/metadata/subscribe/${encodeURIComponent(zenoKey)}`);
        sse.onmessage = (ev) => {
          if (isCancelled || !ev?.data) return;
          const parsed = parseZenoStreamPayload(ev.data);
          if (parsed.title && parsed.artist) {
            applyIncomingTrack({
              title: parsed.title,
              artist: parsed.artist,
              album: parsed.album || undefined,
              isRealStreamMetadata: true,
            });
          }
        };
      } catch {
        // Fallback para endpoint do servidor abaixo
      }
    }

    // 2. Consulta inicial + polling leve apenas quando o servidor Express estiver disponível
    const fetchLiveStreamMetadata = async () => {
      try {
        const hasBackend = await audioEngine.probeBackend();
        if (!hasBackend || isCancelled) return;
        const res = await fetch(`/api/stream/live-metadata?zenoKey=${encodeURIComponent(zenoKey)}`);
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) return;
        const data = await res.json();
        if (isCancelled) return;

        if (data && data.title && data.artist) {
          applyIncomingTrack(data);
        }
      } catch {
        // Silencioso (EventSource direto continua ativo)
      }
    };

    fetchLiveStreamMetadata();
    const interval = window.setInterval(fetchLiveStreamMetadata, 20000);

    return () => {
      isCancelled = true;
      window.clearInterval(interval);
      if (sse) {
        try {
          sse.close();
        } catch {}
      }
    };
  }, [customAudioName, currentStation.url]);

  const sessionBootstrappedRef = useRef<boolean>(false);
  const latestPresenceRef = useRef<{ stationId: string; isPlaying: boolean }>({
    stationId: currentStation.id,
    isPlaying,
  });

  useEffect(() => {
    latestPresenceRef.current = { stationId: currentStation.id, isPlaying };
  }, [currentStation.id, isPlaying]);

  // Firebase: Registrar sessão única, contar ouvintes ao vivo e total acumulado
  useEffect(() => {
    let cancelled = false;
    const sessionId = listenerSessionIdRef.current;

    const unsubscribeTotal = subscribeGlobalListenerStats((total) => {
      if (!cancelled) {
        setTotalListeners(total);
        setIsStatsLoading(false);
      }
    });

    const bootstrapSession = async () => {
      try {
        await incrementGlobalListenerCountOnce();
      } catch {
        // Structured error already emitted by handleFirestoreError
      }
      try {
        await upsertListenerSession({
          sessionId,
          stationId: latestPresenceRef.current.stationId,
          isActive: true,
          isPlaying: latestPresenceRef.current.isPlaying,
        });
        sessionBootstrappedRef.current = true;
        const count = await fetchActiveListenerCount();
        if (!cancelled) {
          setLiveListeners(count);
          setIsStatsLoading(false);
        }
      } catch {
        if (!cancelled) setIsStatsLoading(false);
      }
    };

    bootstrapSession();

    const heartbeatTimer = window.setInterval(async () => {
      try {
        await upsertListenerSession({
          sessionId,
          stationId: latestPresenceRef.current.stationId,
          isActive: true,
          isPlaying: latestPresenceRef.current.isPlaying,
        });
        const count = await fetchActiveListenerCount();
        if (!cancelled) setLiveListeners(count);
      } catch {
        // Keep current count on transient failure
      }
    }, 60000);

    const handlePageHide = () => {
      upsertListenerSession({
        sessionId,
        stationId: latestPresenceRef.current.stationId,
        isActive: false,
        isPlaying: false,
      }).catch(() => {});
    };

    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('pagehide', handlePageHide);
      unsubscribeTotal();
    };
  }, []);

  // Atualizar status de reprodução/estação na sessão ativa após o bootstrap inicial
  useEffect(() => {
    if (!sessionBootstrappedRef.current) return;
    const sessionId = listenerSessionIdRef.current;
    upsertListenerSession({
      sessionId,
      stationId: currentStation.id,
      isActive: true,
      isPlaying,
    })
      .then(() => fetchActiveListenerCount())
      .then((count) => setLiveListeners(count))
      .catch(() => {});
  }, [currentStation.id, isPlaying]);

  // Sons de clique em todos os botões do player (como em um sistema operacional)
  useEffect(() => {
    const handleGlobalButtonClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement)?.closest('button, [role="button"], input[type="range"]');
      if (!target) return;

      const text = target.textContent?.toLowerCase() || '';
      if (
        text.includes('ignição') ||
        text.includes('stop ■') ||
        text.includes('acelerar motor') ||
        text.includes('amando a rádio') ||
        text.includes('curtindo a rádio')
      ) {
        return;
      }

      audioEngine.playTouchSound('click');
    };

    window.addEventListener('click', handleGlobalButtonClick, true);
    return () => {
      window.removeEventListener('click', handleGlobalButtonClick, true);
    };
  }, []);

  const handleSelectTheme = (theme: CockpitTheme) => {
    if (autoThemeEnabledRef.current) {
      setAutoThemeEnabled(false);
      localStorage.setItem('cockpit-auto-theme', 'false');
      showShortcutToast('Tema manual ativado (Cor Auto IA pausada)');
    }
    setCurrentTheme(theme);
    if (theme === 'default') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    localStorage.setItem('cockpit-theme', theme);

    const nextLayout = THEME_LAYOUT_MAP[theme] || 'cockpit';
    setLayoutMode(nextLayout);
    localStorage.setItem('cockpit-layout', nextLayout);
  };

  const handleToggleAutoTheme = useCallback(() => {
    setAutoThemeEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('cockpit-auto-theme', String(next));
      if (next) {
        const currentStyle = detectedStyleRef.current;
        applyAdaptiveThemeColors(currentStyle.recommendedTheme, currentStyle.recommendedHue);
        showShortcutToast(`COR AUTO IA ATIVADA: ${currentStyle.shortLabel} (${currentStyle.colorLabel})`);
      } else {
        showShortcutToast('COR AUTO IA PAUSADA (Tema Manual)');
      }
      return next;
    });
  }, [applyAdaptiveThemeColors, showShortcutToast]);

  const handleApplyDetectedStyleProfile = useCallback(() => {
    const profileId = detectedStyleRef.current.recommendedProfileId;
    const target = DRIVE_PROFILES.find((p) => p.id === profileId);
    if (target) {
      audioEngine.init();
      setCurrentProfile(target);
      audioEngine.setEqualizer(target.lowGain, target.midGain, target.highGain, {
        subBass: target.subBassGain,
        presence: target.presenceGain,
        reverbWet: target.reverbWet,
        presetId: target.id,
      });
      showShortcutToast(`EQ AJUSTADO PARA ${detectedStyleRef.current.shortLabel}: ${target.label}`);
    }
  }, [showShortcutToast]);

  const handleSelectLayout = (mode: PlayerLayoutMode) => {
    setLayoutMode(mode);
    localStorage.setItem('cockpit-layout', mode);
  };

  const handleToggleAndroidStage = () => {
    setShowAndroidStage((prev) => {
      const next = !prev;
      localStorage.setItem('cockpit-android-stage', String(next));
      return next;
    });
  };

  // Throttled telemetry loop (~12.5fps) so React never blocks 60fps Canvas spectrum analyzers
  useEffect(() => {
    if (!isPlaying) {
      setTelemetry({
        bass: 0,
        mid: 0,
        high: 0,
        psi: 0,
        rpm: 0,
        speed: 0,
        hp: isNitro ? 140 : 100,
        isNitro,
      });
      return;
    }

    const updateTelemetry = () => {
      const { bass: calcBass, mid: calcMid, high: calcHigh } =
        audioEngine.getLiveBandMetrics(
          true,
          currentTrack.bpm || 128,
          isNitro,
          volume
        );

      const calcRpm = Math.min(
        8800,
        Math.max(
          1200,
          Math.round(1800 + calcMid * 45 + (isNitro ? 2200 : 0) + currentProfile.rpmBoost)
        )
      );

      const calcPsi = Math.min(
        2.8,
        Math.max(0.2, Number(((calcBass / 100) * 1.8 + (isNitro ? 0.8 : 0.2)).toFixed(1)))
      );

      const calcSpeed = Math.min(
        360,
        Math.max(80, Math.round(90 + calcHigh * 2.1 + (isNitro ? 80 : 0)))
      );

      setTelemetry({
        bass: calcBass,
        mid: calcMid,
        high: calcHigh,
        psi: calcPsi,
        rpm: calcRpm,
        speed: calcSpeed,
        hp: isNitro ? 140 : 100,
        isNitro,
      });

      // Amostragem acústica suave (~4.5s) para detectar estilo por energia sonora quando metadado é genérico
      const buf = audioAvgRef.current;
      if (buf.samples === 0) {
        buf.bass = calcBass;
        buf.mid = calcMid;
        buf.high = calcHigh;
      } else {
        buf.bass = buf.bass * 0.9 + calcBass * 0.1;
        buf.mid = buf.mid * 0.9 + calcMid * 0.1;
        buf.high = buf.high * 0.9 + calcHigh * 0.1;
      }
      buf.samples += 1;

      const now = Date.now();
      if (buf.samples >= 45 && now - lastAutoAudioCheckRef.current >= 4500) {
        lastAutoAudioCheckRef.current = now;
        const refined = refineClassificationWithAudio(detectedStyleRef.current, buf, true);
        if (
          refined.id !== detectedStyleRef.current.id ||
          refined.source !== detectedStyleRef.current.source ||
          refined.reason !== detectedStyleRef.current.reason
        ) {
          const styleChanged = refined.id !== detectedStyleRef.current.id;
          detectedStyleRef.current = refined;
          setDetectedStyle(refined);

          if (
            autoThemeEnabledRef.current &&
            styleChanged &&
            currentThemeRef.current !== refined.recommendedTheme
          ) {
            applyAdaptiveThemeColors(refined.recommendedTheme, refined.recommendedHue);
            showShortcutToast(`SOM AO VIVO: ${refined.shortLabel} • Cor ${refined.colorLabel}`);
          }
        }
      }
    };

    updateTelemetry();
    const intervalId = window.setInterval(updateTelemetry, 80);

    return () => window.clearInterval(intervalId);
  }, [isPlaying, isNitro, currentProfile, currentTrack.bpm, volume, applyAdaptiveThemeColors, showShortcutToast]);

  // Pre-aquecer a conexão do streaming para que o botão de ignição toque instantaneamente
  useEffect(() => {
    audioEngine.warmUp(currentStation.url);

    const handleFirstGesture = () => {
      audioEngine.warmUp(currentStation.url);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('touchstart', handleFirstGesture, { once: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
    };
  }, [currentStation.url]);

  const recordPlayInHistory = useCallback((track: Track) => {
    const playTimestamp = new Date().toISOString();

    setUserPreferences((prev) => {
      const newGenres = { ...prev.favoriteGenres };
      newGenres[track.genre] = (newGenres[track.genre] || 0) + 1;

      const newMoods = { ...prev.favoriteMoods };
      newMoods[track.mood] = (newMoods[track.mood] || 0) + 1;

      const newActs = { ...prev.favoriteActivities };
      newActs[track.activity] = (newActs[track.activity] || 0) + 1;

      const updated: UserPreferences = {
        ...prev,
        playedHistory: [
          ...prev.playedHistory.slice(-40),
          { trackId: track.id, playedAt: playTimestamp, completed: true },
        ],
        favoriteGenres: newGenres,
        favoriteMoods: newMoods,
        favoriteActivities: newActs,
      };

      savePreferences(updated);
      return updated;
    });
  }, []);

  const triggerV8Ignition = useCallback(
    (origin?: { x: number; y: number }, mode: 'ignition' | 'nitro' = 'ignition') => {
      setIgnitionEvent((prev) => ({
        id: prev.id + 1,
        origin,
        mode,
      }));
    },
    []
  );

  const playAttemptIdRef = useRef<number>(0);

  // Audio Playback Handlers - Ignição Instantânea via Proxy Same-Origin + Fallback Direto
  const handlePlay = useCallback(async (trackToPlay?: Track, origin?: { x: number; y: number }) => {
    const attemptId = ++playAttemptIdRef.current;
    audioEngine.init();
    triggerV8Ignition(origin, 'ignition');
    setIsConnecting(true);

    const targetTrack = trackToPlay || currentTrack;
    let neededSrc = currentStation.url || targetTrack.url;
    if (trackToPlay) {
      setCustomAudioName(null);
      setCurrentTrack(trackToPlay);
      neededSrc = trackToPlay.url;
    } else if (customAudioName) {
      neededSrc = targetTrack.url;
    } else {
      neededSrc = currentStation.url || targetTrack.url;
    }

    audioEngine.setVolume(volume / 100);
    audioEngine.setEqualizer(currentProfile.lowGain, currentProfile.midGain, currentProfile.highGain, {
      subBass: currentProfile.subBassGain,
      presence: currentProfile.presenceGain,
      reverbWet: currentProfile.reverbWet,
      presetId: currentProfile.id,
    });
    audioEngine.setNitro(isNitro);

    const result = await audioEngine.startPlayback(neededSrc);
    if (attemptId !== playAttemptIdRef.current) {
      return;
    }

    if (result.ok) {
      setIsPlaying(true);
      setIsConnecting(false);
      recordPlayInHistory(targetTrack);
    } else {
      setIsPlaying(false);
      setIsConnecting(false);
      showShortcutToast('⚠️ Não foi possível iniciar a rádio. Tente novamente.');
      console.warn('Playback failed:', result.error);
    }
  }, [
    currentTrack,
    currentStation.url,
    customAudioName,
    volume,
    currentProfile,
    isNitro,
    recordPlayInHistory,
    triggerV8Ignition,
    showShortcutToast,
  ]);

  const handleStop = useCallback(() => {
    playAttemptIdRef.current += 1;
    audioEngine.stopPlayback();
    setIsPlaying(false);
    setIsConnecting(false);
  }, []);

  const handleTogglePlay = useCallback((origin?: { x: number; y: number }) => {
    if (isPlaying || isConnecting) {
      audioEngine.playEngineShutdownSound();
      handleStop();
    } else {
      audioEngine.playIgnitionSound();
      handlePlay(undefined, origin);
    }
  }, [isPlaying, isConnecting, handlePlay, handleStop]);

  const handleNextTrack = useCallback(() => {
    const curIdx = TRACK_CATALOG.findIndex((t) => t.id === currentTrack.id);
    const nextTrack = TRACK_CATALOG[(curIdx + 1) % TRACK_CATALOG.length];
    handlePlay(nextTrack);
  }, [currentTrack.id, handlePlay]);

  const handlePrevTrack = useCallback(() => {
    const curIdx = TRACK_CATALOG.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = (curIdx - 1 + TRACK_CATALOG.length) % TRACK_CATALOG.length;
    const prevTrack = TRACK_CATALOG[prevIdx];
    handlePlay(prevTrack);
  }, [currentTrack.id, handlePlay]);

  const handleVolumeChange = useCallback((newVol: number) => {
    const clamped = Math.max(0, Math.min(100, newVol));
    if (clamped > 0) lastNonZeroVolumeRef.current = clamped;
    setVolume(clamped);
    audioEngine.setVolume(clamped / 100);
  }, []);

  const handleToggleNitro = useCallback(
    (origin?: { x: number; y: number }) => {
      const nextNitro = !isNitro;
      setIsNitro(nextNitro);
      audioEngine.setNitro(nextNitro);
      if (nextNitro) {
        triggerV8Ignition(origin, 'nitro');
      }
    },
    [isNitro, triggerV8Ignition]
  );

  // Global keyboard shortcuts (Space, Arrows, N, M)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
        showShortcutToast(isPlaying ? '■ MOTOR DESLIGADO (ESPAÇO)' : '▶ IGNIÇÃO ACIONADA (ESPAÇO)');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextTrack();
        showShortcutToast('⏭ PRÓXIMA FAIXA (→)');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevTrack();
        showShortcutToast('⏮ FAIXA ANTERIOR (←)');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const nextVol = Math.min(100, volume + 5);
        handleVolumeChange(nextVol);
        showShortcutToast(`🔊 VOLUME ${nextVol}% (↑)`);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextVol = Math.max(0, volume - 5);
        handleVolumeChange(nextVol);
        showShortcutToast(`🔉 VOLUME ${nextVol}% (↓)`);
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (!isNitro) audioEngine.playNitroBlast();
        handleToggleNitro();
        showShortcutToast(!isNitro ? '🔥 NITRO STAGE 2 ATIVADO (N)' : '❄️ NITRO DESATIVADO (N)');
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        if (volume > 0) {
          handleVolumeChange(0);
          showShortcutToast('🔇 ÁUDIO MUTADO (M)');
        } else {
          const restored = lastNonZeroVolumeRef.current || 80;
          handleVolumeChange(restored);
          showShortcutToast(`🔊 ÁUDIO RESTAURADO ${restored}% (M)`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleTogglePlay,
    handleNextTrack,
    handlePrevTrack,
    handleVolumeChange,
    handleToggleNitro,
    showShortcutToast,
    isPlaying,
    isNitro,
    volume,
  ]);

  const handleSelectProfile = (profile: EQProfile) => {
    audioEngine.init();
    setCurrentProfile(profile);
    audioEngine.setEqualizer(profile.lowGain, profile.midGain, profile.highGain, {
      subBass: profile.subBassGain,
      presence: profile.presenceGain,
      reverbWet: profile.reverbWet,
      presetId: profile.id,
    });
  };

  const handleSelectStation = (station: RadioStation) => {
    setCurrentStation(station);
    setCustomAudioName(null);
    setCurrentTrack((prev) => ({
      ...prev,
      url: station.url,
    }));
    audioEngine.setStreamSource(station.url);

    if (isPlaying) {
      const attemptId = ++playAttemptIdRef.current;
      setIsConnecting(true);
      audioEngine.startPlayback(station.url).then((res) => {
        if (attemptId !== playAttemptIdRef.current) return;
        setIsConnecting(false);
        setIsPlaying(res.ok);
        if (!res.ok) {
          showShortcutToast('⚠️ Estação indisponível no momento.');
        }
      });
    }
  };

  const handleTogglePureStreamMode = (enabled: boolean) => {
    setIsPureStreamMode(enabled);
    audioEngine.setPureStreamMode(enabled);
    if (!enabled) {
      audioEngine.setEqualizer(currentProfile.lowGain, currentProfile.midGain, currentProfile.highGain, {
        subBass: currentProfile.subBassGain,
        presence: currentProfile.presenceGain,
        reverbWet: currentProfile.reverbWet,
        presetId: currentProfile.id,
      });
    }
  };

  const handleCustomAudioFile = (file: File) => {
    const attemptId = ++playAttemptIdRef.current;
    audioEngine.init();
    const objectUrl = URL.createObjectURL(file);
    const baseName = file.name.replace(/\.[^/.]+$/, '').trim();
    setCustomAudioName(baseName);
    if (baseName.includes(' - ')) {
      const parts = baseName.split(' - ');
      const parsedArtist = parts[0].trim();
      const parsedTitle = parts.slice(1).join(' - ').trim();
      setCurrentTrack((prev) => ({
        ...prev,
        url: objectUrl,
        title: parsedTitle || baseName,
        artist: parsedArtist || 'Artista Local',
        album: 'Arquivo Local do Ouvinte',
        groundingSources: undefined,
      }));
    } else {
      setCurrentTrack((prev) => ({
        ...prev,
        url: objectUrl,
        title: baseName,
        artist: 'Áudio do Ouvinte',
        album: 'Arquivo Local do Ouvinte',
        groundingSources: undefined,
      }));
    }
    audioEngine.playIgnitionSound();
    triggerV8Ignition(undefined, 'ignition');
    setIsConnecting(true);
    audioEngine.startPlayback(objectUrl).then((res) => {
      if (attemptId !== playAttemptIdRef.current) return;
      setIsConnecting(false);
      setIsPlaying(res.ok);
    });
  };

  const handleLikeTrack = (trackId: string) => {
    audioEngine.playTouchSound('toggle');
    setUserPreferences((prev) => {
      const isAlreadyLiked = prev.likedTrackIds.includes(trackId);
      const newLiked = isAlreadyLiked
        ? prev.likedTrackIds.filter((id) => id !== trackId)
        : [...prev.likedTrackIds, trackId];

      const newDisliked = prev.dislikedTrackIds.filter((id) => id !== trackId);

      const trk = TRACK_CATALOG.find((t) => t.id === trackId);
      const newGenres = { ...prev.favoriteGenres };
      if (trk && !isAlreadyLiked) {
        newGenres[trk.genre] = (newGenres[trk.genre] || 0) + 3;
      }

      const updated: UserPreferences = {
        ...prev,
        likedTrackIds: newLiked,
        dislikedTrackIds: newDisliked,
        favoriteGenres: newGenres,
      };

      savePreferences(updated);
      return updated;
    });
  };

  const handleExecuteVoiceAction = (action: string, payload?: any) => {
    switch (action) {
      case 'PLAY':
        if (!isPlaying) handlePlay();
        break;
      case 'PAUSE':
        if (isPlaying) handleStop();
        break;
      case 'NEXT':
        handleNextTrack();
        break;
      case 'PREV':
        handlePrevTrack();
        break;
      case 'VOLUME_UP':
        handleVolumeChange(Math.min(100, volume + 15));
        break;
      case 'VOLUME_DOWN':
        handleVolumeChange(Math.max(0, volume - 15));
        break;
      case 'SET_VOLUME':
        if (typeof payload?.volumeTarget === 'number') {
          handleVolumeChange(payload.volumeTarget);
        }
        break;
      case 'TOGGLE_NITRO':
      case 'ENABLE_NITRO':
        if (!isNitro) {
          setIsNitro(true);
          audioEngine.setNitro(true);
          audioEngine.playNitroBlast();
          triggerV8Ignition(undefined, 'nitro');
        }
        break;
      case 'DISABLE_NITRO':
        if (isNitro) {
          setIsNitro(false);
          audioEngine.setNitro(false);
        }
        break;
      case 'PLAY_SEARCH':
        if (payload?.query) {
          const q = payload.query.toLowerCase();
          const match = TRACK_CATALOG.find(
            (t) =>
              t.title.toLowerCase().includes(q) ||
              t.artist.toLowerCase().includes(q) ||
              t.genre.toLowerCase().includes(q)
          );
          if (match) {
            handlePlay(match);
          }
        }
        break;
      case 'SET_EQ_TURBO': {
        const p = DRIVE_PROFILES.find((x) => x.id === 'TURBO');
        if (p) handleSelectProfile(p);
        break;
      }
      case 'SET_EQ_SPORT': {
        const p = DRIVE_PROFILES.find((x) => x.id === 'SPORT');
        if (p) handleSelectProfile(p);
        break;
      }
      case 'SET_EQ_CRUISE': {
        const p = DRIVE_PROFILES.find((x) => x.id === 'NORMAL') || DRIVE_PROFILES[0];
        if (p) handleSelectProfile(p);
        break;
      }
      case 'REV_ENGINE':
        audioEngine.playRevSound();
        break;
      default:
        break;
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-start p-2.5 sm:p-5 pb-20 lg:pb-8 selection:bg-cyan-500 selection:text-black relative overflow-x-hidden">
      {/* Ambient Dynamic Android Stage Backdrop (when enabled) */}
      {showAndroidStage && (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
          <img
            src={androidImg}
            alt=""
            aria-hidden="true"
            className={`w-full h-full object-cover object-top transition-opacity duration-700 ${
              isPlaying ? 'opacity-[0.14] animate-android-stage' : 'opacity-[0.07]'
            }`}
          />
          <div
            className="absolute inset-0 transition-all duration-500"
            style={{
              background: isNitro
                ? 'radial-gradient(circle at 50% 25%, rgba(239,68,68,0.22) 0%, rgba(0,8,20,0.88) 70%, #00050d 100%)'
                : isPlaying
                ? `radial-gradient(circle at 50% 25%, rgba(0,240,255,${0.1 + telemetry.bass * 0.0018}) 0%, rgba(0,8,20,0.88) 70%, #00050d 100%)`
                : 'radial-gradient(circle at 50% 25%, rgba(0,80,180,0.16) 0%, rgba(0,8,20,0.92) 70%, #00050d 100%)',
            }}
          />
        </div>
      )}

      {/* Shortcut HUD Feedback Toast */}
      <AnimatePresence>
        {shortcutHud && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.16 }}
            className="fixed top-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-[#00183b]/95 border border-cyan-400 text-cyan-200 font-mono-tech font-black text-xs shadow-[0_0_20px_rgba(0,240,255,0.45)] pointer-events-none"
          >
            {shortcutHud}
          </motion.div>
        )}
      </AnimatePresence>

      {/* PLAYER PRINCIPAL */}
      <div className="w-full max-w-[1160px] relative z-10 flex items-center justify-center">
        <MetallicSunPlayer
          activeTab={solarTab}
          onSelectTab={setSolarTab}
          currentTheme={currentTheme}
          onSelectTheme={handleSelectTheme}
          layoutMode={layoutMode}
          onSelectLayout={handleSelectLayout}
          themeHue={themeHue}
          onSelectHue={setThemeHue}
          isPlaying={isPlaying}
          isConnecting={isConnecting}
          isNitro={isNitro}
          volume={volume}
          telemetry={telemetry}
          currentTrack={currentTrack}
          currentStation={currentStation}
          currentProfile={currentProfile}
          customAudioName={customAudioName}
          userPreferences={userPreferences}
          showAndroidStage={showAndroidStage}
          onToggleAndroidStage={handleToggleAndroidStage}
          onTogglePlay={handleTogglePlay}
          onPlay={handlePlay}
          onStop={handleStop}
          onNextTrack={handleNextTrack}
          onPrevTrack={handlePrevTrack}
          onVolumeChange={handleVolumeChange}
          onToggleNitro={handleToggleNitro}
          onSelectStation={handleSelectStation}
          onCustomAudioFile={handleCustomAudioFile}
          onSelectProfile={handleSelectProfile}
          onLikeTrack={handleLikeTrack}
          onExecuteVoiceAction={handleExecuteVoiceAction}
          onOpenAiEqualizer={() => setIsAiModalOpen(true)}
          onOpenTranscriber={() => setIsTranscriberOpen(true)}
          onOpenExport={() => setIsExportModalOpen(true)}
          onOpenDownloadApp={() => setIsDownloadModalOpen(true)}
          onOpenConnectivity={() => setIsConnectivityOpen(true)}
          isPureStreamMode={isPureStreamMode}
          detectedStyle={detectedStyle}
          autoThemeEnabled={autoThemeEnabled}
          onToggleAutoTheme={handleToggleAutoTheme}
          onApplyDetectedStyleProfile={handleApplyDetectedStyleProfile}
          liveListeners={liveListeners}
          totalListeners={totalListeners}
          isStatsLoading={isStatsLoading}
          isSearchingTrackInfo={isSearchingTrackInfo}
          trackSearchError={trackSearchError}
          onLookupTrackInfo={() => handleLookupTrackInfo(undefined, true)}
          ignitionEvent={ignitionEvent}
          onPlayWithOrigin={(origin) => handlePlay(undefined, origin)}
          onTogglePlayWithOrigin={(origin) => handleTogglePlay(origin)}
          onToggleNitroWithOrigin={(origin) => handleToggleNitro(origin)}
        />
      </div>

      {/* MOBILE BOTTOM NAVIGATION DOCK (< lg) */}
      <nav
        aria-label="Navegação rápida do player"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#000b1d]/95 backdrop-blur-md border-t border-[#0055aa] shadow-[0_-6px_24px_rgba(0,0,0,0.8)] grid grid-cols-5 items-center px-1"
      >
        {[
          { id: 'spectrum' as SolarTabId, label: 'Espectro', icon: Activity },
          { id: 'controls' as SolarTabId, label: 'Rádio', icon: Radio },
          { id: 'telemetry' as SolarTabId, label: 'Motor', icon: Gauge },
          { id: 'catalog' as SolarTabId, label: 'Faixas', icon: ListMusic },
          { id: 'copilot' as SolarTabId, label: 'Robô IA', icon: Bot },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = solarTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('switch');
                setSolarTab(tab.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 font-mono-tech transition-colors cursor-pointer ${
                active ? 'text-amber-300 font-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[9px] uppercase tracking-tight">{tab.label}</span>
              {active && <span className="w-4 h-0.5 rounded-full bg-amber-300 shadow-[0_0_6px_#fbbf24]" />}
            </button>
          );
        })}
      </nav>

      {/* AI SMART EQUALIZER MODAL EM BLUE LCD */}
      <AiEqualizerModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        onApplyProfile={(newProfile, hue) => {
          handleSelectProfile(newProfile);
          if (hue !== undefined) setThemeHue(hue);
          setIsAiModalOpen(false);
        }}
      />

      {/* AUDIO TRANSCRIBER MODAL WITH GEMINI 3.5 TRANSCRIBE */}
      <AudioTranscriberModal
        isOpen={isTranscriberOpen}
        onClose={() => setIsTranscriberOpen(false)}
        onExecuteCommand={(commandText) => {
          handleExecuteVoiceAction('PLAY_SEARCH', { query: commandText });
        }}
        onSendToChatbot={(message) => {
          handleExecuteVoiceAction('VOICE_RAW', { query: message });
        }}
      />

      {/* EXPORT TRACK METADATA & SESSION LOGS MODAL (.JSON) */}
      <ExportSessionModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isNitro={isNitro}
        volume={volume}
        currentProfile={currentProfile}
        currentStation={currentStation}
        telemetry={telemetry}
        userPreferences={userPreferences}
      />

      {/* PWA APP DOWNLOAD & INSTALLATION MODAL */}
      <AppDownloadModal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
      />

      {/* CONNECTIVITY HUB MODAL (CAST, WI-FI, BLUETOOTH, AUDIO OUTPUTS & PURE STREAM) */}
      <ConnectivityModal
        isOpen={isConnectivityOpen}
        onClose={() => setIsConnectivityOpen(false)}
        isPureStreamMode={isPureStreamMode}
        onTogglePureStreamMode={handleTogglePureStreamMode}
      />
    </div>
  );
}
