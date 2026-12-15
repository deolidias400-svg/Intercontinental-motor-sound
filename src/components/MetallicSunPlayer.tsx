import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Cast,
  Disc3,
  Download,
  ExternalLink,
  FileJson,
  Flame,
  Gauge,
  Headphones,
  Heart,
  Info,
  LayoutGrid,
  Lightbulb,
  ListMusic,
  Loader2,
  Mic,
  Monitor,
  Palette,
  Play,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Square,
  User,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CockpitTheme,
  EQProfile,
  PlayerLayoutMode,
  RadioStation,
  TelemetryData,
} from '../types';
import { Track, UserPreferences } from '../types/smartAudio';
import { audioEngine } from '../utils/audioEngine';
import { AudioVisualizer } from './AudioVisualizer';
import { NowPlayingCard } from './NowPlayingCard';
import { CockpitControls } from './CockpitControls';
import { TelemetryGauges } from './TelemetryGauges';
import { TrackCatalogPanel } from './TrackCatalogPanel';
import { CORE_EQ_IDS, DRIVE_PROFILES, DriveProfiles } from './DriveProfiles';
import { VoiceControlModule } from './VoiceControlModule';
import { MusicChatbotRobot } from './MusicChatbotRobot';
import { GreenLcdTripComputer } from './GreenLcdTripComputer';
import { AndroidElectronicMarquee } from './AndroidElectronicMarquee';
import { CockpitFooter } from './CockpitFooter';
import { IgnitionEvent, V8IgnitionCanvas } from './V8IgnitionCanvas';
import { V8EngineLogo } from './V8EngineLogo';
import { ReactiveLedBorder } from './ReactiveLedBorder';
import { DetectedMusicStyle } from '../utils/musicClassifier';

const THEME_LED_HEX: Record<CockpitTheme, string> = {
  default: '#00f0ff',
  'gold-luxury': '#fbbf24',
  volcano: '#ff4d3b',
  'green-racing': '#10b981',
  'purple-neon': '#e879f9',
  cyberpunk: '#facc15',
  'synthwave-sunset': '#fb7185',
  chrome: '#7dd3fc',
  metal: '#38bdf8',
  dark: '#cbd5e1',
};

export type SolarTabId =
  | 'spectrum'
  | 'controls'
  | 'telemetry'
  | 'catalog'
  | 'profiles'
  | 'copilot'
  | 'cockpit';

interface SolarFunctionNode {
  id: SolarTabId;
  label: string;
  subtitle: string;
  accentHex: string;
  orbGradient: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const SOLAR_NODES: SolarFunctionNode[] = [
  {
    id: 'spectrum',
    label: 'ESPECTRO 60FPS',
    subtitle: 'Analisador FFT',
    accentHex: '#00f0ff',
    orbGradient: 'radial-gradient(circle at 30% 25%, #ffffff 0%, #67e8f9 28%, #0369a1 72%, #082f49 100%)',
    icon: Activity,
  },
  {
    id: 'controls',
    label: 'RÁDIO & MIX',
    subtitle: 'Canais & Faixa',
    accentHex: '#fbbf24',
    orbGradient: 'radial-gradient(circle at 30% 25%, #fef9c3 0%, #fbbf24 30%, #92400e 72%, #1c1002 100%)',
    icon: Radio,
  },
  {
    id: 'telemetry',
    label: 'MOTOR & TOP 3',
    subtitle: 'RPM, Turbo & Voltas',
    accentHex: '#fb923c',
    orbGradient: 'radial-gradient(circle at 30% 25%, #ffedd5 0%, #f97316 30%, #9a3412 72%, #1f0a03 100%)',
    icon: Gauge,
  },
  {
    id: 'catalog',
    label: 'DISCOTECA V8',
    subtitle: '12 Faixas & Curtidas',
    accentHex: '#c084fc',
    orbGradient: 'radial-gradient(circle at 30% 25%, #faf5ff 0%, #d8b4fe 28%, #6b21a8 72%, #1e0836 100%)',
    icon: ListMusic,
  },
  {
    id: 'profiles',
    label: 'PERFIS & IA EQ',
    subtitle: 'Equalizador DSP',
    accentHex: '#34d399',
    orbGradient: 'radial-gradient(circle at 30% 25%, #ecfdf5 0%, #6ee7b7 28%, #047857 72%, #022c22 100%)',
    icon: Sliders,
  },
  {
    id: 'copilot',
    label: 'ROBÔ I-CON',
    subtitle: 'IA Chat & Voz',
    accentHex: '#f472b6',
    orbGradient: 'radial-gradient(circle at 30% 25%, #fff1f2 0%, #f9a8d4 28%, #9d174d 72%, #2a0616 100%)',
    icon: Bot,
  },
  {
    id: 'cockpit',
    label: 'LCD & TEMAS',
    subtitle: 'Andróide & Cores',
    accentHex: '#38bdf8',
    orbGradient: 'radial-gradient(circle at 30% 25%, #f0f9ff 0%, #7dd3fc 28%, #1d4ed8 72%, #0f172a 100%)',
    icon: Monitor,
  },
];

const THEME_OPTIONS: {
  id: CockpitTheme;
  label: string;
  shortLabel: string;
  swatch: string;
  layoutHint: string;
}[] = [
  {
    id: 'default',
    label: 'COBALT BLUE',
    shortLabel: 'COBALT',
    swatch: 'linear-gradient(135deg, #00f0ff, #004b99)',
    layoutHint: 'Clássico',
  },
  {
    id: 'gold-luxury',
    label: 'GOLD IMPERIAL',
    shortLabel: 'GOLD',
    swatch: 'linear-gradient(135deg, #fde047, #b45309)',
    layoutHint: 'Split',
  },
  {
    id: 'volcano',
    label: 'VOLCANO RED',
    shortLabel: 'VOLCANO',
    swatch: 'linear-gradient(135deg, #ff4d3b, #991b1b)',
    layoutHint: 'Rack',
  },
  {
    id: 'green-racing',
    label: 'MATRIX GT',
    shortLabel: 'MATRIX',
    swatch: 'linear-gradient(135deg, #10b981, #065f46)',
    layoutHint: 'Split',
  },
  {
    id: 'purple-neon',
    label: 'NEON CLUB',
    shortLabel: 'NEON',
    swatch: 'linear-gradient(135deg, #e879f9, #6b21a8)',
    layoutHint: 'Palco',
  },
  {
    id: 'cyberpunk',
    label: 'CYBER YELLOW',
    shortLabel: 'CYBER',
    swatch: 'linear-gradient(135deg, #facc15, #22d3ee)',
    layoutHint: 'Palco',
  },
  {
    id: 'synthwave-sunset',
    label: 'SYNTH SUNSET',
    shortLabel: 'SUNSET',
    swatch: 'linear-gradient(135deg, #fb7185, #fb923c)',
    layoutHint: 'Clássico',
  },
  {
    id: 'chrome',
    label: 'TITANIUM CHROME',
    shortLabel: 'TITANIUM',
    swatch: 'linear-gradient(135deg, #e2e8f0, #38bdf8)',
    layoutHint: 'Clássico',
  },
  {
    id: 'dark',
    label: 'DARK CARBON',
    shortLabel: 'CARBON',
    swatch: 'linear-gradient(135deg, #cbd5e1, #1e293b)',
    layoutHint: 'Rack',
  },
];

const LAYOUT_OPTIONS: { id: PlayerLayoutMode; label: string }[] = [
  { id: 'cockpit', label: 'CLÁSSICO' },
  { id: 'split', label: 'SPLIT 2-COL' },
  { id: 'stage-top', label: 'PALCO TOPO' },
  { id: 'rack', label: 'RACK PRO' },
];

interface Props {
  activeTab: SolarTabId;
  onSelectTab: (tab: SolarTabId) => void;
  currentTheme: CockpitTheme;
  onSelectTheme: (theme: CockpitTheme) => void;
  layoutMode: PlayerLayoutMode;
  onSelectLayout: (mode: PlayerLayoutMode) => void;
  themeHue: number;
  onSelectHue: (hue: number) => void;
  isPlaying: boolean;
  isConnecting: boolean;
  isNitro: boolean;
  volume: number;
  telemetry: TelemetryData;
  currentTrack: Track;
  currentStation: RadioStation;
  currentProfile: EQProfile;
  customAudioName: string | null;
  userPreferences: UserPreferences;
  showAndroidStage: boolean;
  onToggleAndroidStage: () => void;
  onTogglePlay: () => void;
  onPlay: (track?: Track) => void;
  onStop: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleNitro: () => void;
  onSelectStation: (st: RadioStation) => void;
  onCustomAudioFile: (file: File) => void;
  onSelectProfile: (p: EQProfile) => void;
  onLikeTrack: (id: string) => void;
  onExecuteVoiceAction: (action: string, payload?: any) => void;
  onOpenAiEqualizer: () => void;
  onOpenTranscriber: () => void;
  onOpenExport: () => void;
  onOpenDownloadApp: () => void;
  onOpenConnectivity: () => void;
  isPureStreamMode?: boolean;
  detectedStyle?: DetectedMusicStyle;
  autoThemeEnabled?: boolean;
  onToggleAutoTheme?: () => void;
  onApplyDetectedStyleProfile?: () => void;
  liveListeners?: number;
  totalListeners?: number;
  isStatsLoading?: boolean;
  isSearchingTrackInfo?: boolean;
  trackSearchError?: string | null;
  onLookupTrackInfo?: () => void;
  ignitionEvent: IgnitionEvent;
  onPlayWithOrigin?: (origin?: { x: number; y: number }) => void;
  onTogglePlayWithOrigin?: (origin?: { x: number; y: number }) => void;
  onToggleNitroWithOrigin?: (origin?: { x: number; y: number }) => void;
}

export const MetallicSunPlayer: React.FC<Props> = ({
  activeTab,
  onSelectTab,
  currentTheme,
  onSelectTheme,
  layoutMode,
  onSelectLayout,
  themeHue,
  onSelectHue,
  isPlaying,
  isConnecting,
  isNitro,
  volume,
  telemetry,
  currentTrack,
  currentStation,
  currentProfile,
  customAudioName,
  userPreferences,
  showAndroidStage,
  onToggleAndroidStage,
  onTogglePlay,
  onPlay,
  onStop,
  onNextTrack,
  onPrevTrack,
  onVolumeChange,
  onToggleNitro,
  onSelectStation,
  onCustomAudioFile,
  onSelectProfile,
  onLikeTrack,
  onExecuteVoiceAction,
  onOpenAiEqualizer,
  onOpenTranscriber,
  onOpenExport,
  onOpenDownloadApp,
  onOpenConnectivity,
  isPureStreamMode = false,
  detectedStyle,
  autoThemeEnabled = true,
  onToggleAutoTheme,
  onApplyDetectedStyleProfile,
  liveListeners = 1,
  totalListeners = 1,
  isStatsLoading = false,
  isSearchingTrackInfo = false,
  trackSearchError = null,
  onLookupTrackInfo,
  ignitionEvent,
  onPlayWithOrigin,
  onTogglePlayWithOrigin,
  onToggleNitroWithOrigin,
}) => {
  const [clock, setClock] = useState('');
  const [showListenerCard, setShowListenerCard] = useState(false);
  const [coverImgError, setCoverImgError] = useState(false);
  const [artistImgError, setArtistImgError] = useState(false);
  const [reactiveLedsEnabled, setReactiveLedsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cockpit-reactive-leds') !== 'false';
    } catch {
      return true;
    }
  });
  const lastVolRef = useRef(80);
  const chamberRef = useRef<HTMLDivElement | null>(null);
  const playerCasingRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setCoverImgError(false);
  }, [currentTrack.coverUrl]);

  useEffect(() => {
    setArtistImgError(false);
  }, [currentTrack.artistImageUrl, currentTrack.coverUrl]);

  useEffect(() => {
    const update = () => {
      setClock(new Date().toTimeString().split(' ')[0]);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleMuteToggle = () => {
    audioEngine.playTouchSound('toggle');
    if (volume > 0) {
      lastVolRef.current = volume;
      onVolumeChange(0);
    } else {
      onVolumeChange(lastVolRef.current || 80);
    }
  };

  const activeNode = SOLAR_NODES.find((n) => n.id === activeTab) || SOLAR_NODES[0];
  const isLiked = userPreferences.likedTrackIds.includes(currentTrack.id);
  const coreEqProfiles = CORE_EQ_IDS.map((id) =>
    DRIVE_PROFILES.find((p) => p.id === id)
  ).filter((p): p is (typeof DRIVE_PROFILES)[number] => Boolean(p));

  const casingRadiusClass =
    layoutMode === 'rack'
      ? '!rounded-lg'
      : currentTheme === 'gold-luxury'
      ? '!rounded-3xl'
      : '!rounded-2xl';

  const transportDeckBlock = (
    <div
      className={`p-3 sm:p-4 theme-deck-surface flex flex-col gap-2.5 ${
        layoutMode === 'split'
          ? 'border-b lg:border-b-0 lg:border-r lg:col-span-5'
          : layoutMode === 'stage-top'
          ? 'border-t'
          : layoutMode === 'rack'
          ? 'border rounded-lg'
          : 'border-b'
      }`}
    >
      {/* 1. VITRINE DIRETA NA INTERFACE: CAPA DO ÁLBUM, FOTO DO ARTISTA, MÚSICA, ÁLBUM E DADOS DO ARTISTA */}
      <div className="flex flex-col gap-2.5 w-full">
        <div className="flex items-start gap-3 sm:gap-3.5 w-full">
          {/* Album Cover + Artist Portrait Badge */}
          <div className="relative shrink-0 mt-0.5 pb-1 pr-2">
            {currentTrack.coverUrl && !coverImgError ? (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-amber-300 overflow-hidden shadow-[0_0_18px_rgba(251,191,36,0.5)] relative bg-slate-950">
                <img
                  src={currentTrack.coverUrl}
                  alt={`Capa do álbum ${currentTrack.album || currentTrack.title}`}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverImgError(true)}
                  className="w-full h-full object-cover"
                />
                {isPlaying && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-amber-300/95 border border-slate-950 flex items-center justify-center shadow"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping" />
                  </span>
                )}
              </div>
            ) : (
              <div
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-amber-300 flex items-center justify-center shadow-[0_0_14px_rgba(251,191,36,0.45)] ${
                  isPlaying ? 'animate-pulse' : ''
                }`}
                style={{
                  background:
                    'radial-gradient(circle at 30% 25%, #fef08a 0%, #d97706 60%, #1c1002 100%)',
                }}
              >
                <Disc3 className={`w-8 h-8 text-slate-950 ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '4s' }} />
              </div>
            )}

            {/* Artist Portrait Overlapping Medallion */}
            {(currentTrack.artistImageUrl || currentTrack.coverUrl) && !artistImgError ? (
              <img
                src={currentTrack.artistImageUrl || currentTrack.coverUrl}
                alt={`Foto de ${currentTrack.artist}`}
                referrerPolicy="no-referrer"
                onError={() => setArtistImgError(true)}
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full object-cover border-2 border-cyan-300 shadow-[0_0_12px_rgba(0,240,255,0.65)] bg-slate-900 absolute -bottom-1 right-0"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-cyan-950 border-2 border-cyan-400/80 flex items-center justify-center shadow-[0_0_10px_rgba(0,240,255,0.4)] absolute -bottom-1 right-0"
              >
                <User className="w-4 h-4 text-cyan-200" />
              </span>
            )}
          </div>

          {/* Direct Track, Artist & Album Metadata */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/50 text-[9px] font-mono-tech font-black uppercase text-amber-300">
                {isPlaying ? 'NO AR AGORA' : 'FAIXA ATUAL'}
              </span>
              {currentTrack.genre && (
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[9px] font-mono-tech font-bold text-cyan-200 truncate max-w-[210px]">
                  {currentTrack.genre}
                </span>
              )}
              <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-[9px] font-mono-tech font-bold text-amber-200">
                {currentTrack.bpm} BPM
              </span>
            </div>

            <div className="text-base sm:text-lg font-display font-black text-white leading-tight break-words">
              {customAudioName || currentTrack.title}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-mono-tech">
              <div className="px-2.5 py-1.5 rounded-lg bg-black/45 border border-cyan-400/30 flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-black text-cyan-300 uppercase shrink-0">ARTISTA:</span>
                <strong className="text-white truncate" title={currentTrack.artist}>
                  {currentTrack.artist}
                </strong>
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-black/45 border border-emerald-400/30 flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-black text-emerald-300 uppercase shrink-0">ÁLBUM:</span>
                <strong className="text-emerald-100 truncate" title={currentTrack.album || 'Transmissão Ao Vivo'}>
                  {currentTrack.album || 'Transmissão Ao Vivo • Rádio V8'}
                  {currentTrack.year ? ` (${currentTrack.year})` : ''}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* IA DETECTORA DE ESTILO MUSICAL & COR ADAPTATIVA */}
        {detectedStyle && (
          <div className="rounded-xl bg-black/55 border border-white/15 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-mono-tech font-black uppercase flex items-center gap-1.5 shrink-0 ${detectedStyle.badgeClass}`}
              >
                <span
                  className="w-2 h-2 rounded-full animate-pulse shrink-0"
                  style={{
                    backgroundColor: detectedStyle.accentHex,
                    boxShadow: `0 0 8px ${detectedStyle.accentHex}`,
                  }}
                />
                <span>ESTILO: {detectedStyle.label}</span>
              </span>
              <span className="text-[11px] font-sans text-sky-100/90 leading-snug">
                {detectedStyle.reason}
                {autoThemeEnabled && (
                  <strong className="text-amber-300 font-mono-tech text-[10px] ml-1.5">
                    • Cor {detectedStyle.colorLabel}
                  </strong>
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {onApplyDetectedStyleProfile &&
                currentProfile.id !== detectedStyle.recommendedProfileId && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playTouchSound('switch');
                      onApplyDetectedStyleProfile();
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-400/60 text-amber-200 text-[9px] font-mono-tech font-black uppercase cursor-pointer transition-all"
                    title={`Aplicar equalizador ${detectedStyle.recommendedProfileId} sugerido para ${detectedStyle.shortLabel}`}
                  >
                    EQ {detectedStyle.recommendedProfileId}
                  </button>
                )}
              {onToggleAutoTheme && (
                <button
                  type="button"
                  aria-pressed={autoThemeEnabled}
                  onClick={() => {
                    audioEngine.playTouchSound('toggle');
                    onToggleAutoTheme();
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[9px] font-mono-tech font-black uppercase flex items-center gap-1.5 cursor-pointer transition-all ${
                    autoThemeEnabled
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                      : 'bg-slate-900 border-white/25 text-slate-300 hover:border-white/60 hover:text-white'
                  }`}
                  title="Alternar mudança automática de cor do player conforme o tipo de música"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>{autoThemeEnabled ? 'COR AUTO: ON' : 'COR AUTO: OFF'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Direct Artist & Album Info Strip visible right on main interface */}
        {(currentTrack.listenerInfo || currentTrack.trivia || onLookupTrackInfo) && (
          <div className="rounded-xl bg-[#000b1d]/85 border border-cyan-500/35 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="font-sans text-xs text-sky-100/95 leading-snug line-clamp-2 flex-1">
              <strong className="font-mono-tech text-[10px] text-amber-300 uppercase mr-1.5">
                DADOS DO ARTISTA:
              </strong>
              {currentTrack.listenerInfo ||
                currentTrack.trivia ||
                `Sintonizado em ${currentStation.name} — ${currentTrack.bitrate || 'HQ Stereo'}.`}
            </p>
            {onLookupTrackInfo && (
              <button
                type="button"
                disabled={isSearchingTrackInfo}
                onClick={() => {
                  audioEngine.playTouchSound('click');
                  onLookupTrackInfo();
                }}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-400/60 text-cyan-200 text-[9px] font-mono-tech font-black uppercase flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 self-start sm:self-center"
                title="Pesquisar mais informações no Google Search"
              >
                {isSearchingTrackInfo ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Search className="w-3 h-3" />
                )}
                <span>{isSearchingTrackInfo ? 'BUSCANDO...' : 'BUSCAR DADOS'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2. CONTROLES DE IGNIÇÃO E NAVEGAÇÃO (SEMPRE ABAIXO DE ARTISTA & ÁLBUM, ALTA NITIDEZ) */}
      <div
        role="group"
        aria-label="Controles principais do player"
        className="w-full flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/10"
      >
        <button
          type="button"
          onClick={() => {
            audioEngine.playTouchSound('click');
            onPrevTrack();
          }}
          aria-label="Faixa anterior"
          title="Faixa anterior"
          className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 border-2 border-sky-300/80 hover:border-white text-white shadow-[0_3px_10px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.22)] flex items-center justify-center cursor-pointer transition-all"
        >
          <SkipBack className="w-4 h-4 stroke-[2.5]" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const origin = {
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            };
            if (onTogglePlayWithOrigin) {
              onTogglePlayWithOrigin(origin);
            } else {
              onTogglePlay();
            }
          }}
          aria-label={isPlaying ? 'Parar música' : 'Acionar ignição e tocar música'}
          className={`min-h-[44px] px-4 sm:px-5 flex-1 sm:flex-none rounded-xl border-2 font-mono-tech font-black text-xs tracking-wide uppercase flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-all ${
            isPlaying
              ? 'bg-gradient-to-b from-red-500 to-rose-700 border-white text-white shadow-[0_0_20px_rgba(239,68,68,0.85),inset_0_1px_0_rgba(255,255,255,0.35)]'
              : isConnecting
              ? 'bg-amber-300 border-white text-slate-950 animate-pulse shadow-[0_0_16px_rgba(251,191,36,0.9)]'
              : 'bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-500 border-white text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.8),inset_0_1px_0_rgba(255,255,255,0.65)] hover:brightness-105'
          }`}
        >
          {isConnecting ? (
            <Zap className="w-4 h-4 fill-current stroke-[2.5]" />
          ) : isPlaying ? (
            <Square className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current" />
          )}
          <span>{isPlaying ? 'STOP' : 'IGNIÇÃO'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            audioEngine.playTouchSound('click');
            onNextTrack();
          }}
          aria-label="Próxima faixa"
          title="Próxima faixa"
          className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 border-2 border-sky-300/80 hover:border-white text-white shadow-[0_3px_10px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.22)] flex items-center justify-center cursor-pointer transition-all"
        >
          <SkipForward className="w-4 h-4 stroke-[2.5]" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const origin = {
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            };
            audioEngine.playTouchSound('heavy');
            if (!isNitro) audioEngine.playNitroBlast();
            if (onToggleNitroWithOrigin) {
              onToggleNitroWithOrigin(origin);
            } else {
              onToggleNitro();
            }
          }}
          aria-pressed={isNitro}
          className={`min-h-[44px] px-3 rounded-xl border-2 font-mono-tech font-black text-[11px] uppercase flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all ${
            isNitro
              ? 'bg-gradient-to-b from-red-500 to-amber-600 border-white text-white shadow-[0_0_18px_#ff3b00] animate-pulse'
              : 'bg-slate-800/95 hover:bg-slate-700 border-amber-400 text-amber-200 hover:border-white hover:text-white shadow-[0_3px_10px_rgba(0,0,0,0.7)]'
          }`}
          title="Ativar / desativar Nitro Overdrive"
        >
          <Flame className="w-4 h-4 stroke-[2.2]" />
          <span>{isNitro ? 'NITRO ON' : 'NITRO'}</span>
        </button>

        <button
          type="button"
          onClick={() => onLikeTrack(currentTrack.id)}
          aria-label="Curtir faixa"
          title="Curtir faixa"
          className={`min-w-[44px] min-h-[44px] px-3 rounded-xl border-2 flex items-center justify-center cursor-pointer active:scale-95 transition-all ${
            isLiked
              ? 'bg-rose-600 border-white text-white shadow-[0_0_16px_#ff0055]'
              : 'bg-slate-800/95 hover:bg-slate-700 border-rose-400 text-rose-200 hover:border-white hover:text-white shadow-[0_3px_10px_rgba(0,0,0,0.7)]'
          }`}
        >
          <Heart className={`w-4 h-4 stroke-[2.3] ${isLiked ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => {
            audioEngine.playTouchSound('toggle');
            setShowListenerCard((prev) => !prev);
          }}
          aria-expanded={showListenerCard}
          className={`min-h-[44px] px-3 rounded-xl border-2 font-mono-tech font-black text-[11px] uppercase flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all ${
            showListenerCard
              ? 'bg-cyan-500 border-white text-slate-950 shadow-[0_0_16px_rgba(0,240,255,0.75)]'
              : 'bg-slate-800/95 hover:bg-slate-700 border-cyan-400 text-cyan-200 hover:border-white hover:text-white shadow-[0_3px_10px_rgba(0,0,0,0.7)]'
          }`}
          title="Ver informações de Artista e Álbum para os ouvintes"
        >
          {isSearchingTrackInfo ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Info className="w-4 h-4 stroke-[2.3]" />
          )}
          <span>OUVINTES</span>
        </button>

        <button
          type="button"
          onClick={() => {
            audioEngine.playTouchSound('switch');
            onOpenConnectivity();
          }}
          className={`min-h-[44px] px-3 rounded-xl border-2 font-mono-tech font-black text-[11px] uppercase flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all ${
            isPureStreamMode
              ? 'bg-emerald-500 border-white text-slate-950 shadow-[0_0_16px_rgba(52,211,153,0.7)]'
              : 'bg-slate-800/95 hover:bg-slate-700 border-sky-300 text-sky-100 hover:border-white shadow-[0_3px_10px_rgba(0,0,0,0.7)]'
          }`}
          title="Conectar Google Cast, Caixas Wi-Fi, Bluetooth ou Saídas de Áudio"
        >
          <Cast className="w-4 h-4 stroke-[2.3]" />
          <span>CONECTAR</span>
        </button>
      </div>

      {/* LISTENER INFO STRIP (ARTIST, ALBUM, PHOTOS & GOOGLE SEARCH GROUNDING) */}
      {showListenerCard && (
        <div className="rounded-xl bg-[#000b1d]/95 border border-cyan-500/50 p-3 text-xs font-mono-tech space-y-2 shadow-[inset_0_0_16px_rgba(0,240,255,0.12)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#003b7a] pb-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {(currentTrack.artistImageUrl || currentTrack.coverUrl) && !artistImgError && (
                <img
                  src={currentTrack.artistImageUrl || currentTrack.coverUrl}
                  alt={currentTrack.artist}
                  referrerPolicy="no-referrer"
                  onError={() => setArtistImgError(true)}
                  className="w-10 h-10 rounded-full object-cover border-2 border-cyan-400 shrink-0 bg-slate-900"
                />
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] min-w-0">
                <span className="text-cyan-300 font-bold">
                  ARTISTA: <strong className="text-white">{currentTrack.artist}</strong>
                </span>
                <span className="text-emerald-300 font-bold">
                  ÁLBUM: <strong className="text-white">{currentTrack.album || 'Single / Rádio Ao Vivo'}</strong>
                  {currentTrack.year ? ` (${currentTrack.year})` : ''}
                </span>
              </div>
            </div>
            {onLookupTrackInfo && (
              <button
                type="button"
                disabled={isSearchingTrackInfo}
                onClick={() => {
                  audioEngine.playTouchSound('click');
                  onLookupTrackInfo();
                }}
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-400/70 text-cyan-200 text-[9px] font-black uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSearchingTrackInfo ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Search className="w-3 h-3" />
                )}
                {isSearchingTrackInfo ? 'BUSCANDO...' : 'BUSCAR NO GOOGLE'}
              </button>
            )}
          </div>

          {trackSearchError && (
            <div className="text-[11px] text-rose-300 bg-rose-950/50 border border-rose-500/40 rounded-lg px-2.5 py-1.5">
              {trackSearchError}
            </div>
          )}

          {(currentTrack.listenerInfo || currentTrack.trivia) && (
            <p className="font-sans text-xs text-sky-100 leading-relaxed">
              {currentTrack.listenerInfo || currentTrack.trivia}
            </p>
          )}

          {currentTrack.groundingSources && currentTrack.groundingSources.length > 0 && (
            <div className="pt-1.5 border-t border-[#003366] flex flex-wrap items-center gap-2">
              <span className="text-[9px] text-amber-300 font-bold uppercase">
                Fontes Google Search:
              </span>
              {currentTrack.groundingSources.slice(0, 4).map((src) => (
                <a
                  key={src.uri}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#00183b] hover:bg-[#002860] border border-cyan-500/40 text-[9px] text-cyan-200 hover:text-white transition-colors max-w-[220px] truncate"
                >
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{src.title}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compact Volume Strip */}
      <div className="flex items-center gap-2 text-[10px] font-mono-tech">
        <button
          type="button"
          onClick={handleMuteToggle}
          aria-label={volume === 0 ? 'Restaurar volume' : 'Mutar áudio'}
          className="text-amber-300 hover:text-white cursor-pointer shrink-0"
        >
          {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          aria-label="Controle de volume"
          className="w-full accent-amber-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
        />
        <span className="text-amber-200 font-black w-9 text-right shrink-0">
          {volume}%
        </span>
      </div>

      {/* EQUALIZADOR ACÚSTICO DSP DIRETO NO PLAYER (NORMAL | BASS | STADIUM | SOFT | VOICE) */}
      <div
        role="group"
        aria-label="Modos de equalização de som"
        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/35 border border-white/10"
      >
        <div className="flex items-center gap-1.5 text-[9px] font-mono-tech font-black uppercase text-amber-300">
          <Sliders className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span>SOM DSP:</span>
          <span className="text-white hidden sm:inline">{currentProfile.name}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {coreEqProfiles.map((eq) => {
            const active = currentProfile.id === eq.id;
            return (
              <button
                key={eq.id}
                type="button"
                aria-pressed={active}
                title={eq.acousticDesc}
                onClick={() => {
                  audioEngine.playTouchSound('switch');
                  onSelectProfile(eq);
                }}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[9px] font-mono-tech font-black uppercase cursor-pointer transition-all ${
                  active
                    ? `${eq.activeColor} scale-[1.04]`
                    : `bg-slate-950/75 ${eq.baseText} ${eq.baseBorder} hover:text-white hover:border-white/50`
                }`}
              >
                {eq.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              audioEngine.playTouchSound('toggle');
              onOpenAiEqualizer();
            }}
            title="Abrir afinador de Equalizador IA"
            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-purple-400/70 bg-gradient-to-r from-purple-700/80 to-cyan-700/80 hover:from-purple-600 hover:to-cyan-600 text-white text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer transition-all"
          >
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>IA EQ</span>
          </button>
        </div>
      </div>

      {/* 2. FUNCTION SELECTOR TABS */}
      <div
        role="tablist"
        aria-label="Funções do player"
        className={`flex items-center gap-1.5 pt-0.5 ${
          layoutMode === 'split'
            ? 'overflow-x-auto lg:overflow-x-visible lg:flex-wrap scrollbar-none'
            : 'overflow-x-auto scrollbar-none'
        }`}
      >
        {SOLAR_NODES.map((node) => {
          const Icon = node.icon;
          const active = activeTab === node.id;
          return (
            <button
              key={node.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('switch');
                onSelectTab(node.id);
                if (chamberRef.current) chamberRef.current.scrollTop = 0;
              }}
              className={`shrink-0 min-h-[38px] px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition-all ${
                active
                  ? 'bg-white/15 border-cyan-300 text-white shadow-[0_0_14px_rgba(0,240,255,0.28)] scale-[1.02]'
                  : 'bg-black/35 border-white/15 text-sky-200 hover:border-cyan-400/70 hover:text-white'
              }`}
            >
              <span
                className="w-5 h-5 rounded-full border border-white/60 flex items-center justify-center shrink-0"
                style={{
                  background: node.orbGradient,
                  boxShadow: active ? `0 0 10px ${node.accentHex}` : undefined,
                }}
              >
                <Icon className="w-3 h-3 text-white" />
              </span>
              <span className="text-[9px] sm:text-[10px] font-mono-tech font-black uppercase tracking-wider whitespace-nowrap">
                {node.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const moduleViewportBlock = (
    <div
      ref={chamberRef}
      className={`p-3 sm:p-4 lg:p-5 space-y-3 theme-viewport-surface ${
        layoutMode === 'split' ? 'lg:col-span-7' : layoutMode === 'rack' ? 'rounded-lg border border-white/10' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/45 border border-white/15 text-[9px] font-mono-tech uppercase">
        <span className="font-black flex items-center gap-1.5" style={{ color: activeNode.accentHex }}>
          <span
            className="w-2 h-2 rounded-full animate-pulse"
            style={{ backgroundColor: activeNode.accentHex }}
          />
          MÓDULO ATIVO: {activeNode.label}
        </span>
        <span className="text-sky-200/80">
          {activeNode.subtitle} • EQ: <strong className="text-amber-300">{currentProfile.label}</strong>
        </span>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'spectrum' && (
          <motion.div
            key="tab-spectrum"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-3"
          >
            <AudioVisualizer
              isPlaying={isPlaying}
              isNitro={isNitro}
              themeHue={themeHue}
              bpm={currentTrack.bpm || 128}
              volume={volume}
              ignitionPulse={ignitionEvent.id}
            />
            <div className="grid grid-cols-3 gap-2 text-center font-mono-tech">
              <div className="p-2 rounded-xl bg-slate-950/80 border border-cyan-500/35">
                <div className="text-[8px] text-cyan-300">GRAVES (BASS)</div>
                <div className="text-sm font-black text-white">{telemetry.bass}%</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-950/80 border border-amber-500/35">
                <div className="text-[8px] text-amber-300">MÉDIOS (MID)</div>
                <div className="text-sm font-black text-white">{telemetry.mid}%</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-950/80 border border-rose-500/35">
                <div className="text-[8px] text-rose-300">AGUDOS (HIGH)</div>
                <div className="text-sm font-black text-white">{telemetry.high}%</div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'controls' && (
          <motion.div
            key="tab-controls"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-3"
          >
            <NowPlayingCard
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              isNitro={isNitro}
              isLiked={isLiked}
              onToggleLike={() => onLikeTrack(currentTrack.id)}
              onTogglePlay={onTogglePlay}
              onOpenExport={onOpenExport}
              customAudioName={customAudioName}
              isSearchingTrackInfo={isSearchingTrackInfo}
              trackSearchError={trackSearchError}
              onLookupTrackInfo={onLookupTrackInfo}
              onAskCopilotAboutTrack={(track) => {
                onExecuteVoiceAction('PLAY_SEARCH', {
                  query: `${track.title} ${track.artist}`,
                });
              }}
            />
            <CockpitControls
              isPlaying={isPlaying}
              onPlay={(origin) => (onPlayWithOrigin ? onPlayWithOrigin(origin) : onPlay())}
              onStop={onStop}
              onNextTrack={onNextTrack}
              onPrevTrack={onPrevTrack}
              volume={volume}
              onVolumeChange={onVolumeChange}
              isNitro={isNitro}
              onToggleNitro={onToggleNitroWithOrigin || onToggleNitro}
              currentStation={currentStation}
              onSelectStation={onSelectStation}
              onCustomAudioFile={onCustomAudioFile}
              currentTrack={currentTrack}
              isLiked={isLiked}
              onToggleLike={() => onLikeTrack(currentTrack.id)}
              onOpenDownloadApp={onOpenDownloadApp}
              isConnecting={isConnecting}
            />
          </motion.div>
        )}

        {activeTab === 'telemetry' && (
          <motion.div
            key="tab-telemetry"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            <TelemetryGauges telemetry={telemetry} isPlaying={isPlaying} />
          </motion.div>
        )}

        {activeTab === 'catalog' && (
          <motion.div
            key="tab-catalog"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            <TrackCatalogPanel
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedTrackIds={userPreferences.likedTrackIds}
              onPlayTrack={(track) => onPlay(track)}
              onToggleLike={onLikeTrack}
            />
          </motion.div>
        )}

        {activeTab === 'profiles' && (
          <motion.div
            key="tab-profiles"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            <DriveProfiles
              currentProfile={currentProfile}
              onSelectProfile={onSelectProfile}
              onOpenAiEqualizer={onOpenAiEqualizer}
            />
          </motion.div>
        )}

        {activeTab === 'copilot' && (
          <motion.div
            key="tab-copilot"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-3"
          >
            <VoiceControlModule
              isPlaying={isPlaying}
              volume={volume}
              isNitro={isNitro}
              currentTrackTitle={`${currentTrack.title} - ${currentTrack.artist}`}
              onExecuteAction={onExecuteVoiceAction}
              onOpenTranscriber={onOpenTranscriber}
            />
            <MusicChatbotRobot
              telemetry={telemetry}
              isPlaying={isPlaying}
              isNitro={isNitro}
              onExecuteAction={onExecuteVoiceAction}
              currentTrack={currentTrack}
            />
          </motion.div>
        )}

        {activeTab === 'cockpit' && (
          <motion.div
            key="tab-cockpit"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-3"
          >
            <div className="blue-lcd-screen p-3">
              <div className="text-[9px] font-mono-tech font-black text-cyan-300 uppercase mb-2">
                PALETA DO COCKPIT & LAYOUT DO PLAYER
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playTouchSound('switch');
                      onSelectTheme(t.id);
                    }}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded text-[9px] font-mono-tech font-bold uppercase border cursor-pointer transition-all flex items-center gap-1.5 ${
                      currentTheme === t.id
                        ? 'bg-amber-400 text-black border-white shadow-[0_0_10px_#fbbf24]'
                        : 'bg-slate-900 text-sky-200 border-slate-600 hover:border-cyan-400'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/70 shrink-0"
                      style={{ background: t.swatch }}
                    />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                {LAYOUT_OPTIONS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playTouchSound('switch');
                      onSelectLayout(l.id);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded text-[9px] font-mono-tech font-black uppercase border cursor-pointer transition-all ${
                      layoutMode === l.id
                        ? 'bg-cyan-400 text-black border-white'
                        : 'bg-slate-950 text-sky-200 border-slate-700 hover:border-cyan-400'
                    }`}
                  >
                    LAYOUT {l.label}
                  </button>
                ))}
              </div>
            </div>

            <GreenLcdTripComputer
              currentTheme={currentTheme}
              isPlaying={isPlaying}
              isNitro={isNitro}
              volume={volume}
              currentProfile={currentProfile}
              currentTrack={currentTrack}
              stationName={currentStation.name}
              bitrate={currentTrack.bitrate || '320 KBPS'}
            />

            <AndroidElectronicMarquee isPlaying={isPlaying} isNitro={isNitro} />

            <CockpitFooter currentHue={themeHue} onSelectHue={onSelectHue} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  const ledAccentHex =
    autoThemeEnabled && detectedStyle
      ? detectedStyle.accentHex
      : THEME_LED_HEX[currentTheme] || '#00f0ff';

  const handleToggleReactiveLeds = () => {
    setReactiveLedsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('cockpit-reactive-leds', String(next));
      } catch {}
      return next;
    });
  };

  return (
    <main
      ref={playerCasingRef}
      aria-label="Player Intercontinental Motor Sound"
      className={`blue-lcd-casing ${casingRadiusClass} w-full max-w-[1160px] mx-auto p-[8px] sm:p-[10px] flex flex-col overflow-hidden relative transition-all duration-500 ${
        isNitro
          ? 'border-red-500/80 shadow-[0_20px_60px_rgba(0,0,0,0.95),0_0_38px_rgba(239,68,68,0.45)]'
          : 'shadow-[0_20px_60px_rgba(0,0,0,0.92),0_0_28px_rgba(0,240,255,0.2)]'
      }`}
    >
      {/* REACTIVE BASS-SYNC PERIMETER LED LIGHT PANEL */}
      <ReactiveLedBorder
        isPlaying={isPlaying}
        isNitro={isNitro}
        enabled={reactiveLedsEnabled}
        bpm={currentTrack.bpm || 128}
        volume={volume}
        accentHex={ledAccentHex}
        containerRef={playerCasingRef}
      />

      <V8IgnitionCanvas
        ignitionEvent={ignitionEvent}
        isNitro={isNitro}
        isPlaying={isPlaying}
        containerRef={playerCasingRef}
      />

      {/* INNER CHASSIS SHELL FRAMED BY REACTIVE LED BEZEL */}
      <div className="rounded-[12px] overflow-hidden flex flex-col w-full border border-white/10 relative z-10">
        {/* TOP THEME SIGNATURE ACCENT BAR */}
        <div className="h-1.5 w-full theme-accent-bar shrink-0" />

        {/* TOP PLAYER HEADER */}
        <header className="px-3 sm:px-5 py-3 border-b theme-header-surface flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-col min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[9px] font-mono-tech font-black uppercase tracking-widest">
              <span className="px-2 py-0.5 rounded bg-black/45 border border-cyan-400/50 text-cyan-200 flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isPlaying
                      ? isNitro
                        ? 'bg-red-500 animate-ping'
                        : 'bg-emerald-400 animate-pulse'
                      : 'bg-sky-400'
                  }`}
                />
                {isPlaying ? (isNitro ? 'NITRO OVERDRIVE 🔥' : 'AO VIVO • HQ STEREO') : 'PLAYER V8 STANDBY'}
              </span>
              <span className="px-2 py-0.5 rounded bg-black/35 border border-white/15 text-sky-200 hidden sm:inline">
                {clock || '00:00:00'} • {currentStation.name}
              </span>
              <span
                className="px-2 py-0.5 rounded bg-emerald-950/75 border border-emerald-400/45 text-emerald-200 flex items-center gap-1.5"
                title="Audiência em tempo real registrada no banco de dados da rádio"
              >
                <Headphones className="w-3 h-3 text-emerald-300 shrink-0" />
                <span>
                  {isStatsLoading ? '...' : liveListeners} OUVINDO
                </span>
                <span className="text-emerald-400/70">•</span>
                <Users className="w-3 h-3 text-amber-300 shrink-0" />
                <span className="text-amber-200">
                  {isStatsLoading ? '...' : totalListeners.toLocaleString('pt-BR')} TOTAL
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 mt-1 min-w-0">
              <V8EngineLogo isPlaying={isPlaying} isNitro={isNitro} />
              <h1 className="text-base sm:text-xl md:text-2xl font-display font-black tracking-tight lcd-text-cyan truncate">
                INTERCONTINENTAL • MOTOR SOUND V8
              </h1>
            </div>
          </div>

          {/* Utility Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('switch');
                onOpenConnectivity();
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-cyan-950/90 hover:bg-cyan-900 border border-cyan-300/80 text-cyan-100 text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer shadow-[0_0_10px_rgba(0,240,255,0.2)]"
            >
              <Cast className="w-3.5 h-3.5 text-cyan-300" /> CONECTAR
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('toggle');
                onToggleAndroidStage();
              }}
              className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer transition-all ${
                showAndroidStage
                  ? 'bg-cyan-500/25 border-cyan-300 text-cyan-100'
                  : 'bg-black/40 border-white/20 text-sky-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              PALCO
            </button>
            <button
              type="button"
              aria-pressed={reactiveLedsEnabled}
              onClick={() => {
                audioEngine.playTouchSound('toggle');
                handleToggleReactiveLeds();
              }}
              title="Ligar / desligar luzes LED reativas na borda do player"
              className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer transition-all ${
                reactiveLedsEnabled
                  ? 'bg-amber-400/25 border-amber-300 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                  : 'bg-black/40 border-white/20 text-slate-300 hover:text-white'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
              LEDS
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('toggle');
                onOpenTranscriber();
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-400/60 text-rose-200 text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" /> VOZ IA
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('click');
                onOpenExport();
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-400/60 text-amber-200 text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" /> .JSON
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('switch');
                onOpenDownloadApp();
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-sky-950/80 hover:bg-sky-900 border border-sky-400/60 text-sky-200 text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> APP
            </button>
          </div>
        </div>

        {/* ALWAYS-VISIBLE THEME SWATCHES & LAYOUT MODE BAR */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
          {/* Theme Palette Swatches */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none max-w-full">
            <span className="text-[9px] font-mono-tech font-black uppercase text-amber-300 flex items-center gap-1 shrink-0 mr-0.5">
              <Palette className="w-3.5 h-3.5 text-cyan-300" />
              TEMAS:
            </span>
            {onToggleAutoTheme && (
              <button
                type="button"
                aria-pressed={autoThemeEnabled}
                onClick={() => {
                  audioEngine.playTouchSound('toggle');
                  onToggleAutoTheme();
                }}
                title="Cor automática inteligente conforme o estilo musical (Soft, Hard, Flashback...)"
                className={`shrink-0 min-h-[32px] px-2 py-1 rounded-lg border text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer transition-all ${
                  autoThemeEnabled
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 shadow-[0_0_10px_rgba(16,185,129,0.35)]'
                    : 'bg-black/35 border-white/20 text-slate-300 hover:border-white/50 hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3 text-emerald-300 shrink-0" />
                <span>AUTO</span>
              </button>
            )}
            {THEME_OPTIONS.map((t) => {
              const active = currentTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  title={`${t.label} (Layout ${t.layoutHint})`}
                  onClick={() => {
                    audioEngine.playTouchSound('switch');
                    onSelectTheme(t.id);
                  }}
                  className={`shrink-0 min-h-[32px] px-2 py-1 rounded-lg border text-[9px] font-mono-tech font-black uppercase flex items-center gap-1.5 cursor-pointer transition-all ${
                    active
                      ? 'bg-white/15 border-white text-white shadow-[0_0_12px_rgba(255,255,255,0.35)] scale-[1.03]'
                      : 'bg-black/35 border-white/15 text-sky-200 hover:border-white/50 hover:text-white'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-white/75 shrink-0"
                    style={{ background: t.swatch }}
                  />
                  <span>{t.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Layout Mode Switcher */}
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            <span className="text-[9px] font-mono-tech font-black uppercase text-cyan-300 flex items-center gap-1 shrink-0 mr-0.5">
              <LayoutGrid className="w-3.5 h-3.5" />
              LAYOUT:
            </span>
            {LAYOUT_OPTIONS.map((l) => {
              const active = layoutMode === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    audioEngine.playTouchSound('switch');
                    onSelectLayout(l.id);
                  }}
                  className={`shrink-0 min-h-[32px] px-2 py-1 rounded-lg border text-[9px] font-mono-tech font-black uppercase cursor-pointer transition-all ${
                    active
                      ? 'bg-amber-400 border-white text-black shadow-[0_0_10px_rgba(251,191,36,0.55)]'
                      : 'bg-black/35 border-white/15 text-sky-200 hover:border-cyan-400/70 hover:text-white'
                  }`}
                >
                  {l.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>
      {/* PLAYER COMMAND CHAMBER - ADAPTIVE 4 LAYOUTS */}
      <div className="w-full flex flex-col">
        {layoutMode === 'split' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {transportDeckBlock}
            {moduleViewportBlock}
          </div>
        ) : layoutMode === 'stage-top' ? (
          <div className="flex flex-col">
            {moduleViewportBlock}
            {transportDeckBlock}
          </div>
        ) : layoutMode === 'rack' ? (
          <div className="flex flex-col gap-2.5 p-2 sm:p-3 bg-black/45">
            {transportDeckBlock}
            <div className="h-2 rounded-full bg-gradient-to-r from-slate-800 via-white/20 to-slate-800 border border-white/15 flex items-center justify-between px-3">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span className="text-[7px] font-mono-tech uppercase tracking-[0.25em] text-white/60">
                RACK CHASSIS V8 • {currentProfile.label} DSP
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            </div>
            {moduleViewportBlock}
          </div>
        ) : (
          <div className="flex flex-col">
            {transportDeckBlock}
            {moduleViewportBlock}
          </div>
        )}

        {/* BOTTOM TELEMETRY & AUDIENCE BAR */}
        <footer className="px-3 sm:px-5 py-2.5 border-t theme-footer-surface flex flex-wrap items-center justify-center sm:justify-between gap-x-4 gap-y-1.5 text-[10px] font-mono-tech text-sky-200/90">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span>
              RPM: <strong className="text-white">{isPlaying ? telemetry.rpm : 0}</strong>
            </span>
            <span>•</span>
            <span>
              TURBO: <strong className="text-cyan-300">{isPlaying ? telemetry.psi : '0.0'} PSI</strong>
            </span>
            <span>•</span>
            <span>
              POTÊNCIA:{' '}
              <strong className={isNitro ? 'text-red-400' : 'text-amber-300'}>
                {telemetry.hp}% HP
              </strong>
            </span>
            <span>•</span>
            <span className="text-emerald-300">
              OUVINDO AGORA: <strong className="text-white">{isStatsLoading ? '...' : liveListeners}</strong>
            </span>
            <span>•</span>
            <span className="text-amber-200">
              JÁ ESCUTARAM: <strong className="text-white">{isStatsLoading ? '...' : totalListeners.toLocaleString('pt-BR')}</strong>
            </span>
          </div>
          <span className="hidden lg:inline text-sky-300/80">
            ESPAÇO Play/Pause • ←/→ Faixa • ↑/↓ Volume • N Nitro • M Mudo
          </span>
        </footer>
        </div>
      </div>
    </main>
  );
};
