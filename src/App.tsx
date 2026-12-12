import React, { useState, useEffect, useCallback, useRef } from 'react';
import { CockpitTheme, RadioStation, EQProfile, TelemetryData } from './types';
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
import { MetallicSunPlayer, SolarTabId } from './components/MetallicSunPlayer';
import androidImg from './assets/images/android_presenter_1791154832821.jpg';

import {
  Activity,
  Bot,
  Gauge,
  ListMusic,
  Radio,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export default function App() {
  // Theme state
  const [currentTheme, setCurrentTheme] = useState<CockpitTheme>('default');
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
  const [userPreferences, setUserPreferences] = useState<UserPreferences>(getStoredPreferences());

  // AI Modal, Transcriber Modal, Export Modal & PWA Download Modal
  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);
  const [isTranscriberOpen, setIsTranscriberOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState<boolean>(false);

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

  // Restore saved theme on initial mount
  useEffect(() => {
    const saved = localStorage.getItem('cockpit-theme') as CockpitTheme;
    if (saved) {
      handleSelectTheme(saved);
    }
  }, []);

  // Polling de metadados do streaming ao vivo (nome da música, cantor e disco)
  useEffect(() => {
    let isCancelled = false;

    const fetchLiveStreamMetadata = async () => {
      try {
        const res = await fetch('/api/stream/live-metadata');
        if (!res.ok) return;
        const data = await res.json();
        if (isCancelled) return;

        if (data && data.title && data.artist) {
          setCurrentTrack((prev) => {
            if (customAudioName) return prev;
            if (prev.title === data.title && prev.artist === data.artist) return prev;
            return {
              ...prev,
              title: data.title,
              artist: data.artist,
              album: data.album || prev.album,
              genre: data.genre || prev.genre,
              bitrate: data.bitrate || prev.bitrate,
            };
          });
        }
      } catch (err) {
        // Fallback silencioso
      }
    };

    fetchLiveStreamMetadata();
    const interval = setInterval(fetchLiveStreamMetadata, 14000);

    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, [customAudioName]);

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
    setCurrentTheme(theme);
    if (theme === 'default') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    localStorage.setItem('cockpit-theme', theme);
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
    };

    updateTelemetry();
    const intervalId = window.setInterval(updateTelemetry, 80);

    return () => window.clearInterval(intervalId);
  }, [isPlaying, isNitro, currentProfile, currentTrack.bpm, volume]);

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

  // Audio Playback Handlers - Ignição Instantânea
  const handlePlay = useCallback((trackToPlay?: Track) => {
    audioEngine.init();
    const audioEl = audioEngine.getAudioElement();
    if (!audioEl) return;

    setIsConnecting(true);

    const targetTrack = trackToPlay || currentTrack;
    if (trackToPlay) {
      setCustomAudioName(null);
      setCurrentTrack(trackToPlay);
      if (audioEl.src !== trackToPlay.url) {
        audioEl.src = trackToPlay.url;
      }
    } else {
      const neededSrc = targetTrack.url || currentStation.url;
      if (!audioEl.src || audioEl.src === window.location.href || audioEl.src !== neededSrc) {
        audioEl.src = neededSrc;
      }
    }

    audioEngine.setVolume(volume / 100);
    audioEngine.setEqualizer(currentProfile.lowGain, currentProfile.midGain, currentProfile.highGain);
    audioEngine.setNitro(isNitro);

    const playPromise = audioEl.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          setIsPlaying(true);
          setIsConnecting(false);
          recordPlayInHistory(targetTrack);
        })
        .catch((err) => {
          console.warn('Play error, retrying unmuted:', err);
          audioEl.muted = false;
          audioEl.play()
            .then(() => {
              setIsPlaying(true);
              setIsConnecting(false);
              recordPlayInHistory(targetTrack);
            })
            .catch(() => {
              setIsConnecting(false);
            });
        });
    } else {
      setIsPlaying(true);
      setIsConnecting(false);
      recordPlayInHistory(targetTrack);
    }
  }, [currentTrack, currentStation.url, volume, currentProfile, isNitro, recordPlayInHistory]);

  const handleStop = useCallback(() => {
    const audioEl = audioEngine.getAudioElement();
    if (audioEl) {
      audioEl.pause();
    }
    setIsPlaying(false);
    setIsConnecting(false);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      audioEngine.playEngineShutdownSound();
      handleStop();
    } else {
      audioEngine.playIgnitionSound();
      handlePlay();
    }
  }, [isPlaying, handlePlay, handleStop]);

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

  const handleToggleNitro = useCallback(() => {
    setIsNitro((prev) => {
      const nextNitro = !prev;
      audioEngine.setNitro(nextNitro);
      return nextNitro;
    });
  }, []);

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
    setCurrentProfile(profile);
    audioEngine.setEqualizer(profile.lowGain, profile.midGain, profile.highGain);
  };

  const handleSelectStation = (station: RadioStation) => {
    setCurrentStation(station);
    setCustomAudioName(null);

    const audioEl = audioEngine.getAudioElement();
    if (audioEl) {
      audioEl.src = station.url;
      if (isPlaying) {
        audioEl.play().catch((e) => console.warn(e));
      }
    }
  };

  const handleCustomAudioFile = (file: File) => {
    audioEngine.init();
    const objectUrl = URL.createObjectURL(file);
    const audioEl = audioEngine.getAudioElement();
    if (audioEl) {
      audioEl.src = objectUrl;
      setCustomAudioName(file.name);
      audioEl.play().then(() => setIsPlaying(true));
    }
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
        const p = DRIVE_PROFILES.find((x) => x.id === 'STOCK');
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
    <div className="solar-deep-space min-h-screen w-full flex flex-col items-center justify-center p-2 sm:p-4 pb-20 lg:pb-6 selection:bg-amber-400 selection:text-black relative overflow-x-hidden">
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
                ? 'radial-gradient(circle at 50% 45%, rgba(239,68,68,0.22) 0%, rgba(2,5,13,0.9) 65%, #010308 100%)'
                : isPlaying
                ? `radial-gradient(circle at 50% 45%, rgba(245,158,11,${0.1 + telemetry.bass * 0.0016}) 0%, rgba(2,5,13,0.9) 65%, #010308 100%)`
                : 'radial-gradient(circle at 50% 45%, rgba(0,80,180,0.16) 0%, rgba(2,5,13,0.94) 68%, #010308 100%)',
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
            className="fixed top-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-950/95 border border-amber-400 text-amber-200 font-mono-tech font-black text-xs shadow-[0_0_20px_rgba(251,191,36,0.45)] pointer-events-none"
          >
            {shortcutHud}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ENTIRE PLAYER UNIFIED INSIDE ONE GIANT METALLIC SUN / PLANET */}
      <div className="w-full max-w-[1280px] relative z-10 flex items-center justify-center">
        <MetallicSunPlayer
          activeTab={solarTab}
          onSelectTab={setSolarTab}
          currentTheme={currentTheme}
          onSelectTheme={handleSelectTheme}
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
        />
      </div>

      {/* MOBILE BOTTOM NAVIGATION DOCK (< lg) */}
      <nav
        aria-label="Navegação solar rápida"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#030712]/95 backdrop-blur-md border-t border-amber-400/40 shadow-[0_-6px_24px_rgba(0,0,0,0.8)] grid grid-cols-5 items-center px-1"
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
    </div>
  );
}
