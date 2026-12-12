import React, { useMemo, useState } from 'react';
import { Track } from '../types/smartAudio';
import { TRACK_CATALOG } from '../data/trackCatalog';
import { audioEngine } from '../utils/audioEngine';
import {
  Disc3,
  Heart,
  ListMusic,
  Play,
  Search,
  Shuffle,
  Volume2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';

interface Props {
  currentTrack: Track;
  isPlaying: boolean;
  likedTrackIds: string[];
  onPlayTrack: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  className?: string;
}

const GENRE_FILTERS = [
  { id: 'ALL', label: 'TODAS' },
  { id: 'LIKED', label: '❤️ FAVORITAS' },
  { id: 'Euro Dance', label: 'EURO DANCE' },
  { id: 'Synthwave', label: 'SYNTHWAVE' },
  { id: 'Phonk', label: 'PHONK BASS' },
  { id: 'Classic Rock', label: 'ROCK V8' },
  { id: 'Lo-Fi', label: 'LO-FI' },
  { id: 'Chillstep', label: 'CHILL BOSSA' },
];

export const TrackCatalogPanel: React.FC<Props> = ({
  currentTrack,
  isPlaying,
  likedTrackIds,
  onPlayTrack,
  onToggleLike,
  className = '',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('ALL');

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TRACK_CATALOG.filter((track) => {
      const matchesFilter =
        selectedFilter === 'ALL'
          ? true
          : selectedFilter === 'LIKED'
          ? likedTrackIds.includes(track.id)
          : track.genre.toLowerCase().includes(selectedFilter.toLowerCase());

      if (!matchesFilter) return false;
      if (!q) return true;

      return (
        track.title.toLowerCase().includes(q) ||
        track.artist.toLowerCase().includes(q) ||
        track.genre.toLowerCase().includes(q) ||
        (track.album || '').toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedFilter, likedTrackIds]);

  const handlePlayRandom = () => {
    const pool = filteredTracks.length > 0 ? filteredTracks : TRACK_CATALOG;
    const candidates = pool.filter((t) => t.id !== currentTrack.id);
    const chosen = candidates.length > 0
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : pool[0];
    audioEngine.playTouchSound('switch');
    onPlayTrack(chosen);
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className={`blue-lcd-screen p-3.5 sm:p-4 flex flex-col gap-3 ${className}`}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 lcd-header-badge z-20 relative">
        <span className="flex items-center gap-1.5 lcd-text-cyan font-bold">
          <ListMusic className="w-3.5 h-3.5 text-amber-400" />
          <span>[ LCD-09: CATÁLOGO & FILA DE FAIXAS V8 ]</span>
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-mono-tech text-sky-300">
            {filteredTracks.length} / {TRACK_CATALOG.length} FAIXAS
          </span>
          <button
            type="button"
            onClick={handlePlayRandom}
            className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-cyan-500/20 to-purple-500/25 hover:from-cyan-500/35 hover:to-purple-500/40 text-cyan-200 border border-cyan-400/60 text-[9px] font-black font-mono-tech uppercase flex items-center gap-1 cursor-pointer transition-all active:scale-95"
            title="Sortear uma faixa aleatória do catálogo"
          >
            <Shuffle className="w-3 h-3 text-amber-300" />
            <span>ALEATÓRIA</span>
          </button>
        </div>
      </div>

      {/* Search + Filter Chips */}
      <div className="flex flex-col gap-2 z-20 relative">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-cyan-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar música, artista, álbum ou gênero..."
            aria-label="Buscar música no catálogo"
            className="w-full bg-[#000b1d] border border-[#004b99] focus:border-cyan-400 rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-sky-400/60 font-mono-tech focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 p-1 text-sky-400 hover:text-white cursor-pointer"
              aria-label="Limpar busca"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
          {GENRE_FILTERS.map((filter) => {
            const active = selectedFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => {
                  audioEngine.playTouchSound('tick');
                  setSelectedFilter(filter.id);
                }}
                className={`shrink-0 px-2.5 py-1.5 min-h-[32px] rounded-lg text-[9px] font-mono-tech font-black uppercase border transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-black border-white shadow-[0_0_10px_rgba(0,240,255,0.5)]'
                    : 'bg-[#00142e] text-sky-300 border-[#003d73] hover:border-cyan-400/70 hover:text-white'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Track Rows */}
      <div className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto pr-1 z-20 relative">
        {filteredTracks.length === 0 ? (
          <div className="py-8 text-center text-xs font-mono-tech text-sky-300/70 bg-[#000c1e]/70 rounded-xl border border-[#003366]">
            Nenhuma faixa encontrada para "{searchQuery}".
          </div>
        ) : (
          filteredTracks.map((track) => {
            const isCurrent = currentTrack.id === track.id;
            const isLiked = likedTrackIds.includes(track.id);
            const trackColor = track.color || '#00f0ff';

            return (
              <motion.div
                key={track.id}
                whileTap={{ scale: 0.99 }}
                className={`group flex items-center justify-between gap-2.5 p-2 sm:p-2.5 rounded-xl border transition-all ${
                  isCurrent
                    ? 'bg-[#002352]/95 border-cyan-400 shadow-[0_0_14px_rgba(0,240,255,0.28)]'
                    : 'bg-[#001026]/85 border-[#003875] hover:border-cyan-400/60 hover:bg-[#00193a]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playTouchSound('switch');
                    onPlayTrack(track);
                  }}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {/* Track Badge / Animated Bars */}
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border relative overflow-hidden"
                    style={{
                      borderColor: isCurrent ? trackColor : '#004b99',
                      background: isCurrent
                        ? `linear-gradient(135deg, ${trackColor}33, #000c1e)`
                        : '#000c1e',
                    }}
                  >
                    {isCurrent && isPlaying ? (
                      <div className="flex items-end gap-0.5 h-4">
                        {[0, 1, 2, 3].map((b) => (
                          <span
                            key={b}
                            className="w-1 h-full rounded-full animate-eq-bar"
                            style={{
                              backgroundColor: trackColor,
                              animationDelay: `${b * 0.14}s`,
                            }}
                          />
                        ))}
                      </div>
                    ) : isCurrent ? (
                      <Volume2 className="w-4 h-4 text-cyan-300" />
                    ) : (
                      <Play className="w-4 h-4 text-sky-300 group-hover:text-cyan-300 transition-colors fill-current" />
                    )}
                  </div>

                  {/* Title & Artist */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs sm:text-[13px] font-bold truncate font-display ${
                          isCurrent ? 'text-white' : 'text-sky-100 group-hover:text-white'
                        }`}
                      >
                        {track.title}
                      </span>
                      {isCurrent && (
                        <span className="shrink-0 text-[8px] font-mono-tech font-black px-1.5 py-0.5 rounded bg-cyan-400 text-black uppercase">
                          NO AR
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono-tech text-sky-300/80 truncate">
                      <span className="truncate text-cyan-300">{track.artist}</span>
                      <span className="text-sky-600">•</span>
                      <span className="hidden sm:inline truncate text-sky-400">{track.genre}</span>
                      <span className="hidden sm:inline text-sky-600">•</span>
                      <span className="text-amber-300 font-bold shrink-0">{track.bpm} BPM</span>
                    </div>
                  </div>
                </button>

                {/* Duration & Like Action */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="hidden xs:inline-flex items-center gap-1 text-[10px] font-mono-tech text-sky-300/75 px-1.5">
                    <Disc3 className="w-3 h-3 text-sky-400/70" />
                    {formatDuration(track.duration)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleLike(track.id)}
                    aria-label={isLiked ? `Remover ${track.title} dos favoritos` : `Curtir ${track.title}`}
                    className={`min-w-[38px] min-h-[38px] rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                      isLiked
                        ? 'bg-rose-500/25 border-rose-400 text-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.35)]'
                        : 'bg-[#00142e] border-[#003d73] text-sky-400/70 hover:text-rose-300 hover:border-rose-400/60'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
};
