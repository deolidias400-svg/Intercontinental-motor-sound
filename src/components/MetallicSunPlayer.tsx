import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Disc3,
  Download,
  FileJson,
  Flame,
  Gauge,
  Heart,
  ListMusic,
  Mic,
  Monitor,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CockpitTheme, EQProfile, RadioStation, TelemetryData } from '../types';
import { Track, UserPreferences } from '../types/smartAudio';
import { audioEngine } from '../utils/audioEngine';
import { AudioVisualizer } from './AudioVisualizer';
import { NowPlayingCard } from './NowPlayingCard';
import { CockpitControls } from './CockpitControls';
import { TelemetryGauges } from './TelemetryGauges';
import { TrackCatalogPanel } from './TrackCatalogPanel';
import { DriveProfiles } from './DriveProfiles';
import { VoiceControlModule } from './VoiceControlModule';
import { MusicChatbotRobot } from './MusicChatbotRobot';
import { GreenLcdTripComputer } from './GreenLcdTripComputer';
import { AndroidElectronicMarquee } from './AndroidElectronicMarquee';
import { CockpitFooter } from './CockpitFooter';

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

const THEME_OPTIONS: { id: CockpitTheme; label: string }[] = [
  { id: 'default', label: 'COBALT BLUE' },
  { id: 'gold-luxury', label: 'GOLD SOLAR' },
  { id: 'volcano', label: 'VOLCANO RED' },
  { id: 'green-racing', label: 'GREEN RACING' },
  { id: 'purple-neon', label: 'PURPLE NEON' },
  { id: 'synthwave-sunset', label: 'SYNTH SUNSET' },
  { id: 'chrome', label: 'CYAN MATRIX' },
  { id: 'dark', label: 'DARK CARBON' },
];

interface Props {
  activeTab: SolarTabId;
  onSelectTab: (tab: SolarTabId) => void;
  currentTheme: CockpitTheme;
  onSelectTheme: (theme: CockpitTheme) => void;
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
}

const CORONA_BANDS = 96;

const SolarCoronaSpectrum: React.FC<{
  isPlaying: boolean;
  isNitro: boolean;
  bpm: number;
  volume: number;
}> = ({ isPlaying, isNitro, bpm, volume }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bandsRef = useRef<Float32Array>(new Float32Array(CORONA_BANDS));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 1040;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    let animId: number;
    const renderCorona = (now: number) => {
      animId = requestAnimationFrame(renderCorona);
      if (canvas.offsetParent === null) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const baseR = 452;
      const bands = bandsRef.current;

      audioEngine.getSpectrumBands(bands, CORONA_BANDS, isPlaying, bpm, isNitro, volume);

      const rot = isPlaying ? now * 0.0002 : 0;

      for (let i = 0; i < CORONA_BANDS; i++) {
        const angle = (i / CORONA_BANDS) * Math.PI * 2 - Math.PI / 2 + rot;
        const level = bands[i];
        const rayLen = isPlaying
          ? 8 + level * 54
          : 5 + Math.sin(now * 0.002 + i * 0.35) * 3;

        const x1 = cx + Math.cos(angle) * baseR;
        const y1 = cy + Math.sin(angle) * baseR;
        const x2 = cx + Math.cos(angle) * (baseR + rayLen);
        const y2 = cy + Math.sin(angle) * (baseR + rayLen);

        if (isNitro) {
          ctx.strokeStyle =
            level > 0.72 ? '#fef08a' : level > 0.4 ? '#fb923c' : '#ef4444';
        } else {
          ctx.strokeStyle =
            level > 0.72 ? '#fef08a' : level > 0.4 ? '#fbbf24' : '#38bdf8';
        }
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    };

    animId = requestAnimationFrame(renderCorona);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, isNitro, bpm, volume]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="hidden md:block absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[830px] h-[830px] lg:w-[980px] lg:h-[980px] xl:w-[1030px] xl:h-[1030px] pointer-events-none z-0"
    />
  );
};

export const MetallicSunPlayer: React.FC<Props> = ({
  activeTab,
  onSelectTab,
  currentTheme,
  onSelectTheme,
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
}) => {
  const [clock, setClock] = useState('');
  const lastVolRef = useRef(80);
  const chamberRef = useRef<HTMLDivElement | null>(null);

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

  return (
    <div className="relative w-full overflow-hidden flex items-center justify-center py-2 sm:py-6 lg:py-12">
      {/* Outer Tilted Brushed Titanium Solar Ring on Desktop */}
      <div
        aria-hidden="true"
        className="hidden md:block absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[920px] lg:w-[1090px] xl:w-[1150px] h-[250px] lg:h-[290px] rounded-[100%] border-[3px] pointer-events-none z-0 transition-all duration-700"
        style={{
          transform: 'translate(-50%, -50%) rotate(-12deg)',
          borderColor: isNitro
            ? 'rgba(251, 146, 60, 0.42)'
            : 'rgba(251, 191, 36, 0.34)',
          boxShadow: isNitro
            ? '0 0 36px rgba(239, 68, 68, 0.35), inset 0 0 24px rgba(251, 191, 36, 0.2)'
            : '0 0 30px rgba(245, 158, 11, 0.22), inset 0 0 20px rgba(0, 240, 255, 0.14)',
        }}
      />

      {/* 60fps 360-degree Solar Corona Spectrum Rays */}
      <SolarCoronaSpectrum
        isPlaying={isPlaying}
        isNitro={isNitro}
        bpm={currentTrack.bpm || 128}
        volume={volume}
      />

      {/* THE GIANT METALLIC SUN / PLANET SPHERE */}
      <main
        aria-label="Sol Metálico Gigante Motor Sound"
        className={`relative z-10 w-full max-w-[940px] md:w-[750px] md:h-[750px] lg:w-[880px] lg:h-[880px] xl:w-[920px] xl:h-[920px] rounded-[36px] md:rounded-full border-[3px] flex flex-col items-center justify-between p-3 sm:p-5 md:p-8 overflow-hidden transition-all duration-700 ${
          isNitro
            ? 'metallic-sun-sphere-nitro border-amber-300/80'
            : 'metallic-sun-sphere border-amber-200/60'
        }`}
      >
        {/* Brushed Metallic Specular Texture Overlay */}
        <div className="absolute inset-0 metallic-brushed-bands pointer-events-none md:rounded-full" />

        {/* Subtle Inner Solar Horizon Halo */}
        <div
          className="absolute inset-2 md:rounded-full border pointer-events-none transition-colors duration-700"
          style={{
            borderColor: isNitro
              ? 'rgba(251, 146, 60, 0.32)'
              : 'rgba(253, 224, 71, 0.24)',
          }}
        />

        {/* TOP CURVED SOLAR CROWN (INSIDE THE TOP ARC OF THE SUN) */}
        <header className="relative z-20 w-full md:w-[62%] flex flex-col items-center text-center gap-1.5 shrink-0 pt-0.5 md:pt-2">
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-[9px] font-mono-tech font-black uppercase tracking-widest">
            <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-amber-300/50 text-amber-200 flex items-center gap-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  isPlaying
                    ? isNitro
                      ? 'bg-red-500 animate-ping'
                      : 'bg-amber-300 animate-pulse'
                    : 'bg-sky-400'
                }`}
              />
              {isPlaying ? (isNitro ? 'SUPERNOVA NITRO 🔥' : 'SOL METÁLICO ATIVO') : 'SOL METÁLICO V8'}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-950/75 border border-cyan-400/40 text-cyan-200 hidden sm:inline">
              {clock || '00:00:00'} • {currentStation.name}
            </span>
          </div>

          <h1 className="text-base sm:text-xl md:text-2xl font-display font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-yellow-300 to-cyan-200 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
            INTERCONTINENTAL • SOL METÁLICO
          </h1>

          {/* Compact Utility Buttons inside the Solar Crown */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('toggle');
                onToggleAndroidStage();
              }}
              className={`px-2 py-1 rounded-lg border text-[8px] sm:text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer transition-all ${
                showAndroidStage
                  ? 'bg-cyan-500/25 border-cyan-300 text-cyan-100'
                  : 'bg-slate-950/80 border-slate-500/50 text-slate-300'
              }`}
            >
              <Sparkles className="w-3 h-3 text-cyan-300" />
              PALCO
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('toggle');
                onOpenTranscriber();
              }}
              className="px-2 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-400/60 text-rose-200 text-[8px] sm:text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer"
            >
              <Mic className="w-3 h-3" /> VOZ IA
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('click');
                onOpenExport();
              }}
              className="px-2 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-400/60 text-amber-200 text-[8px] sm:text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer"
            >
              <FileJson className="w-3 h-3" /> .JSON
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('switch');
                onOpenDownloadApp();
              }}
              className="px-2 py-1 rounded-lg bg-sky-950/80 hover:bg-sky-900 border border-sky-400/60 text-sky-200 text-[8px] sm:text-[9px] font-mono-tech font-black uppercase flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" /> APP
            </button>
          </div>
        </header>

        {/* SAFE INSCRIBED SOLAR COMMAND CHAMBER (CONTAINS ALL FUNCTIONS INSIDE THE SPHERE) */}
        <div className="relative z-20 w-full md:w-[76%] lg:w-[75%] md:h-[69%] flex-1 my-2 solar-inner-chamber rounded-2xl md:rounded-[34px] border border-amber-200/35 shadow-[inset_0_0_32px_rgba(0,0,0,0.85),0_10px_30px_rgba(0,0,0,0.7)] flex flex-col overflow-hidden">
          {/* 1. SOLAR HEART CONTROL DECK (ALWAYS ACCESSIBLE INSIDE THE SUN) */}
          <div className="p-2.5 sm:p-3 border-b border-amber-300/20 bg-slate-950/75 flex flex-col gap-2 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Track identity */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-9 h-9 rounded-full border-2 border-amber-300/80 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.45)] ${
                    isPlaying ? 'animate-spin' : ''
                  }`}
                  style={{
                    background:
                      'radial-gradient(circle at 30% 25%, #fef08a 0%, #d97706 60%, #1c1002 100%)',
                    animationDuration: '4s',
                  }}
                >
                  <Disc3 className="w-4 h-4 text-slate-950" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-display font-black text-white truncate">
                    {customAudioName || currentTrack.title}
                  </div>
                  <div className="text-[10px] font-mono-tech text-amber-200/90 truncate">
                    {currentTrack.artist} • {currentTrack.bpm} BPM
                  </div>
                </div>
              </div>

              {/* Core Transport & Nitro */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playTouchSound('click');
                    onPrevTrack();
                  }}
                  aria-label="Faixa anterior"
                  className="w-9 h-9 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-500/60 hover:border-amber-300 text-white flex items-center justify-center cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pausar música' : 'Tocar música'}
                  className={`px-3 h-9 rounded-full border-2 font-mono-tech font-black text-[10px] uppercase flex items-center gap-1.5 cursor-pointer transition-all ${
                    isPlaying
                      ? 'bg-gradient-to-r from-red-600 to-rose-700 border-rose-200 text-white shadow-[0_0_16px_rgba(239,68,68,0.8)]'
                      : isConnecting
                      ? 'bg-amber-400 border-white text-black animate-pulse'
                      : 'bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 border-white text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.7)]'
                  }`}
                >
                  {isConnecting ? (
                    <Zap className="w-3.5 h-3.5 fill-current" />
                  ) : isPlaying ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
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
                  className="w-9 h-9 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-500/60 hover:border-amber-300 text-white flex items-center justify-center cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playTouchSound('heavy');
                    if (!isNitro) audioEngine.playNitroBlast();
                    onToggleNitro();
                  }}
                  aria-pressed={isNitro}
                  className={`px-2.5 h-9 rounded-full border font-mono-tech font-black text-[10px] uppercase flex items-center gap-1 cursor-pointer transition-all ${
                    isNitro
                      ? 'bg-gradient-to-r from-red-600 to-amber-500 border-amber-200 text-white shadow-[0_0_16px_#ff3b00] animate-pulse'
                      : 'bg-slate-900 border-amber-400/50 text-amber-300 hover:border-amber-300'
                  }`}
                  title="Ativar / desativar Nitro Overdrive"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isNitro ? 'NITRO ON' : 'NITRO'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onLikeTrack(currentTrack.id)}
                  aria-label="Curtir faixa"
                  className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition-all ${
                    isLiked
                      ? 'bg-rose-600 border-rose-200 text-white shadow-[0_0_12px_#ff0055]'
                      : 'bg-slate-900 border-slate-600 text-rose-300 hover:border-rose-400'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>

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

            {/* 2. INTERNAL SOLAR FUNCTION ORBS (ALL PLAYER FUNCTIONS INSIDE THE SUN) */}
            <div
              role="tablist"
              aria-label="Funções internas do Sol Metálico"
              className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-0.5"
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
                    className={`shrink-0 min-h-[38px] px-2.5 py-1.5 rounded-xl border flex items-center gap-2 cursor-pointer transition-all ${
                      active
                        ? 'bg-slate-900 border-white text-white shadow-[0_0_16px_rgba(251,191,36,0.38)] scale-[1.02]'
                        : 'bg-slate-950/80 border-slate-700/80 text-slate-300 hover:border-amber-300/60 hover:text-white'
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
                    <span className="text-[9px] font-mono-tech font-black uppercase tracking-wider whitespace-nowrap">
                      {node.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. INTERNAL SCROLLABLE SOLAR MODULE VIEWPORT */}
          <div
            ref={chamberRef}
            className="flex-1 overflow-y-auto p-2.5 sm:p-3.5 space-y-3"
          >
            {/* Active Function Header Strip inside Sun */}
            <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-950/75 border border-slate-700/70 text-[9px] font-mono-tech uppercase">
              <span className="font-black flex items-center gap-1.5" style={{ color: activeNode.accentHex }}>
                <span
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{ backgroundColor: activeNode.accentHex }}
                />
                NÚCLEO ATIVO: {activeNode.label}
              </span>
              <span className="text-slate-300">{activeNode.subtitle}</span>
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
                  />
                  {/* Quick Station + EQ preview inside Spectrum tab for effortless control */}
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
                    onAskCopilotAboutTrack={(track) => {
                      onExecuteVoiceAction('PLAY_SEARCH', {
                        query: `${track.title} ${track.artist}`,
                      });
                    }}
                  />
                  <CockpitControls
                    isPlaying={isPlaying}
                    onPlay={() => onPlay()}
                    onStop={onStop}
                    onNextTrack={onNextTrack}
                    onPrevTrack={onPrevTrack}
                    volume={volume}
                    onVolumeChange={onVolumeChange}
                    isNitro={isNitro}
                    onToggleNitro={onToggleNitro}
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
                  {/* Theme selector inside the sun */}
                  <div className="blue-lcd-screen p-3">
                    <div className="text-[9px] font-mono-tech font-black text-cyan-300 uppercase mb-2">
                      PALETA DO COCKPIT & SOL METÁLICO
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {THEME_OPTIONS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            audioEngine.playTouchSound('switch');
                            onSelectTheme(t.id);
                          }}
                          className={`px-2.5 py-1.5 rounded text-[9px] font-mono-tech font-bold uppercase border cursor-pointer transition-all ${
                            currentTheme === t.id
                              ? 'bg-amber-400 text-black border-white shadow-[0_0_10px_#fbbf24]'
                              : 'bg-slate-900 text-sky-200 border-slate-600 hover:border-cyan-400'
                          }`}
                        >
                          {t.label}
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
        </div>

        {/* BOTTOM CURVED SOLAR TELEMETRY ARC (INSIDE THE BOTTOM DOME OF THE SUN) */}
        <footer className="relative z-20 w-full md:w-[58%] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[9px] sm:text-[10px] font-mono-tech text-amber-100/90 pb-0.5 md:pb-1 shrink-0">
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
            <strong className={isNitro ? 'text-red-300' : 'text-amber-300'}>
              {telemetry.hp}% HP
            </strong>
          </span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden sm:inline text-slate-300/80">
            ESPAÇO Play • N Nitro • M Mudo
          </span>
        </footer>
      </main>
    </div>
  );
};
