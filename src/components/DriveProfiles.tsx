import React from 'react';
import { EQProfile } from '../types';
import { Sliders, Sparkles } from 'lucide-react';
import { audioEngine } from '../utils/audioEngine';

interface Props {
  currentProfile: EQProfile;
  onSelectProfile: (profile: EQProfile) => void;
  onOpenAiEqualizer: () => void;
}

export const DRIVE_PROFILES: (EQProfile & {
  activeColor: string;
  baseBorder: string;
  baseText: string;
  acousticDesc: string;
})[] = [
  {
    id: 'NORMAL',
    name: 'NORMAL FLAT',
    label: 'NORMAL',
    lowGain: 0,
    midGain: 0,
    highGain: 0,
    subBassGain: 0,
    presenceGain: 0,
    reverbWet: 0,
    accentColor: 'text-cyan-400',
    rpmBoost: 0,
    activeColor: 'bg-cyan-500 text-black border-cyan-200 shadow-[0_0_12px_#00f0ff]',
    baseBorder: 'border-cyan-500/40',
    baseText: 'text-cyan-300',
    acousticDesc: 'Som original balanceado de estúdio',
  },
  {
    id: 'BASS',
    name: 'SUPER BASS V8',
    label: 'BASS',
    lowGain: 8,
    midGain: -2.5,
    highGain: 3,
    subBassGain: 11,
    presenceGain: 1.5,
    reverbWet: 0.04,
    accentColor: 'text-red-400',
    rpmBoost: 1800,
    activeColor: 'bg-red-500 text-white border-red-200 shadow-[0_0_15px_#ef4444]',
    baseBorder: 'border-red-500/45',
    baseText: 'text-rose-300',
    acousticDesc: 'Sub-graves 85Hz +11dB e impacto pesado',
  },
  {
    id: 'STADIUM',
    name: 'STADIUM ARENA',
    label: 'STADIUM',
    lowGain: 4,
    midGain: -1.5,
    highGain: 5.5,
    subBassGain: 5,
    presenceGain: 4.5,
    reverbWet: 0.58,
    accentColor: 'text-amber-300',
    rpmBoost: 1100,
    activeColor: 'bg-amber-400 text-black border-amber-200 shadow-[0_0_15px_#fbbf24]',
    baseBorder: 'border-amber-500/45',
    baseText: 'text-amber-300',
    acousticDesc: 'Reverb espacial de estádio e palco ao vivo',
  },
  {
    id: 'SOFT',
    name: 'SOFT WARM',
    label: 'SOFT',
    lowGain: 3,
    midGain: -2,
    highGain: -6.5,
    subBassGain: 2,
    presenceGain: -4,
    reverbWet: 0.08,
    accentColor: 'text-emerald-300',
    rpmBoost: -300,
    activeColor: 'bg-emerald-500 text-black border-emerald-200 shadow-[0_0_12px_#10b981]',
    baseBorder: 'border-emerald-500/45',
    baseText: 'text-emerald-300',
    acousticDesc: 'Agudos suaves e graves quentes confortáveis',
  },
  {
    id: 'VOICE',
    name: 'VOICE CRISTAL',
    label: 'VOICE',
    lowGain: -6,
    midGain: 6.5,
    highGain: 2,
    subBassGain: -10,
    presenceGain: 8.5,
    reverbWet: 0,
    accentColor: 'text-yellow-200',
    rpmBoost: -150,
    activeColor: 'bg-yellow-400 text-black border-yellow-100 shadow-[0_0_12px_#facc15]',
    baseBorder: 'border-yellow-500/45',
    baseText: 'text-yellow-300',
    acousticDesc: 'Destaque vocal e locução cristalina',
  },
  {
    id: 'SPORT',
    name: 'RACING AMBER',
    label: 'RACING',
    lowGain: 7,
    midGain: -2,
    highGain: 5,
    subBassGain: 6,
    presenceGain: 3,
    reverbWet: 0.1,
    accentColor: 'text-orange-300',
    rpmBoost: 1200,
    activeColor: 'bg-orange-500 text-black border-orange-200 shadow-[0_0_12px_#f97316]',
    baseBorder: 'border-orange-500/40',
    baseText: 'text-orange-300',
    acousticDesc: 'Curva em V esportiva para estrada',
  },
  {
    id: 'TURBO',
    name: 'V8 MAX OVERDRIVE',
    label: 'V8 MAX',
    lowGain: 10,
    midGain: 0,
    highGain: 6,
    subBassGain: 10,
    presenceGain: 4,
    reverbWet: 0.18,
    accentColor: 'text-rose-400',
    rpmBoost: 2000,
    activeColor: 'bg-rose-600 text-white border-rose-200 shadow-[0_0_15px_#e11d48]',
    baseBorder: 'border-rose-500/40',
    baseText: 'text-rose-300',
    acousticDesc: 'Pressão acústica máxima no cockpit',
  },
  {
    id: 'NIGHT',
    name: 'TUNNEL CLUB',
    label: 'TUNNEL',
    lowGain: 5,
    midGain: -3,
    highGain: 7,
    subBassGain: 6,
    presenceGain: 3,
    reverbWet: 0.28,
    accentColor: 'text-pink-300',
    rpmBoost: 800,
    activeColor: 'bg-pink-500 text-black border-pink-200 shadow-[0_0_12px_#ec4899]',
    baseBorder: 'border-pink-500/40',
    baseText: 'text-pink-300',
    acousticDesc: 'Clima noturno de pista com eco leve',
  },
];

export const CORE_EQ_IDS = ['NORMAL', 'BASS', 'STADIUM', 'SOFT', 'VOICE'] as const;

export const DriveProfiles: React.FC<Props> = ({
  currentProfile,
  onSelectProfile,
  onOpenAiEqualizer,
}) => {
  const activeMeta = DRIVE_PROFILES.find((p) => p.id === currentProfile.id);

  return (
    <div className="blue-lcd-screen p-4 flex flex-col gap-3">
      <div className="flex flex-wrap justify-between items-center gap-2 lcd-header-badge z-20 relative">
        <span className="flex items-center gap-1.5 lcd-text-cyan font-bold">
          <Sliders className="w-3.5 h-3.5 text-amber-400" /> [ LCD-06: EQUALIZADOR DSP & PERFIS SONOROS ]
        </span>
        <span className="text-[10px] font-mono-tech text-sky-300">
          DSP ATIVO: <strong className="text-amber-300 font-bold">{currentProfile.name}</strong> (BASS:{' '}
          {currentProfile.lowGain > 0 ? `+${currentProfile.lowGain}` : currentProfile.lowGain}dB | MID:{' '}
          {currentProfile.midGain > 0 ? `+${currentProfile.midGain}` : currentProfile.midGain}dB | TREBLE:{' '}
          {currentProfile.highGain > 0 ? `+${currentProfile.highGain}` : currentProfile.highGain}dB
          {currentProfile.reverbWet ? ` | STADIUM REVERB ${Math.round(currentProfile.reverbWet * 100)}%` : ''})
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2 bg-[#001026]/90 p-2.5 rounded-xl border border-[#004b99] z-20 relative">
        {DRIVE_PROFILES.map((profile) => {
          const isSelected = currentProfile.id === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => {
                audioEngine.playTouchSound('switch');
                onSelectProfile(profile);
              }}
              title={profile.acousticDesc}
              className={`min-h-[44px] py-2 px-2 rounded-lg text-[10px] font-black uppercase font-mono-tech transition-all border cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                isSelected
                  ? `${profile.activeColor} scale-[1.03] font-black`
                  : `bg-[#001738] ${profile.baseText} ${profile.baseBorder} hover:scale-[1.02] hover:text-white`
              }`}
            >
              <span>{profile.label}</span>
              <span className={`text-[8px] font-normal ${isSelected ? 'opacity-80' : 'opacity-60'}`}>
                {profile.reverbWet && profile.reverbWet >= 0.4
                  ? 'ARENA 3D'
                  : `${profile.lowGain >= 0 ? '+' : ''}${profile.lowGain}/${profile.midGain >= 0 ? '+' : ''}${profile.midGain}/${profile.highGain >= 0 ? '+' : ''}${profile.highGain}`}
              </span>
            </button>
          );
        })}

        {/* AI SMART AUTO-TUNE PROFILE BUTTON */}
        <button
          type="button"
          onClick={() => {
            audioEngine.playTouchSound('toggle');
            onOpenAiEqualizer();
          }}
          className="min-h-[44px] bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-500 hover:from-purple-500 hover:to-cyan-400 text-white py-2 px-2 rounded-lg text-[10px] font-black uppercase font-mono-tech transition-all border border-purple-300 flex items-center justify-center gap-1 shadow-[0_0_15px_rgba(168,85,247,0.5)] hover:scale-[1.03] cursor-pointer"
        >
          <Sparkles className="w-3 h-3 text-amber-300 animate-spin" />
          <span>AFINAR IA</span>
        </button>
      </div>

      {activeMeta && (
        <div className="text-[10px] font-mono-tech text-sky-200/90 px-2.5 py-1.5 rounded-lg bg-[#001026]/80 border border-[#003b7a] z-20 relative">
          <strong className="text-amber-300 uppercase">CURVA ACÚSTICA:</strong> {activeMeta.acousticDesc}
        </div>
      )}
    </div>
  );
};
