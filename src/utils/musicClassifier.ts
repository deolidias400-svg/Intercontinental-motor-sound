import { CockpitTheme, TelemetryData } from '../types';
import { Track } from '../types/smartAudio';

export type MusicStyleCategory =
  | 'SOFT'
  | 'HARD'
  | 'FLASHBACK'
  | 'DANCE'
  | 'PHONK'
  | 'CLASSIC'
  | 'VOICE'
  | 'POP';

export interface DetectedMusicStyle {
  id: MusicStyleCategory;
  label: string;
  shortLabel: string;
  colorLabel: string;
  reason: string;
  source: 'metadata' | 'audio' | 'hybrid';
  confidence: number;
  recommendedTheme: CockpitTheme;
  recommendedHue: number;
  recommendedProfileId: string;
  accentHex: string;
  badgeClass: string;
}

interface StylePreset {
  id: MusicStyleCategory;
  label: string;
  shortLabel: string;
  colorLabel: string;
  recommendedTheme: CockpitTheme;
  recommendedHue: number;
  recommendedProfileId: string;
  accentHex: string;
  badgeClass: string;
}

const STYLE_PRESETS: Record<MusicStyleCategory, StylePreset> = {
  SOFT: {
    id: 'SOFT',
    label: 'SOFT / SUAVE & BALADA',
    shortLabel: 'SOFT',
    colorLabel: 'Verde Esmeralda',
    recommendedTheme: 'green-racing',
    recommendedHue: 145,
    recommendedProfileId: 'SOFT',
    accentHex: '#10b981',
    badgeClass: 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200',
  },
  HARD: {
    id: 'HARD',
    label: 'HARD / ROCK & ALTA ENERGIA',
    shortLabel: 'HARD',
    colorLabel: 'Vermelho Volcano',
    recommendedTheme: 'volcano',
    recommendedHue: 0,
    recommendedProfileId: 'BASS',
    accentHex: '#ff4d3b',
    badgeClass: 'bg-red-500/20 border-red-400/75 text-red-200',
  },
  FLASHBACK: {
    id: 'FLASHBACK',
    label: 'FLASHBACK / RETRÔ 70s-90s',
    shortLabel: 'FLASHBACK',
    colorLabel: 'Rosa Sunset',
    recommendedTheme: 'synthwave-sunset',
    recommendedHue: 320,
    recommendedProfileId: 'STADIUM',
    accentHex: '#fb7185',
    badgeClass: 'bg-rose-500/20 border-rose-400/70 text-rose-200',
  },
  PHONK: {
    id: 'PHONK',
    label: 'PHONK / GRAVE EXTREMO',
    shortLabel: 'PHONK',
    colorLabel: 'Amarelo Cyber',
    recommendedTheme: 'cyberpunk',
    recommendedHue: 45,
    recommendedProfileId: 'TURBO',
    accentHex: '#facc15',
    badgeClass: 'bg-yellow-500/20 border-yellow-400/75 text-yellow-200',
  },
  DANCE: {
    id: 'DANCE',
    label: 'DANCE / ELETRÔNICA CLUB',
    shortLabel: 'DANCE',
    colorLabel: 'Roxo Neon',
    recommendedTheme: 'purple-neon',
    recommendedHue: 285,
    recommendedProfileId: 'STADIUM',
    accentHex: '#e879f9',
    badgeClass: 'bg-fuchsia-500/20 border-fuchsia-400/75 text-fuchsia-200',
  },
  CLASSIC: {
    id: 'CLASSIC',
    label: 'CLÁSSICOS / MPB & SOUL',
    shortLabel: 'CLÁSSICO',
    colorLabel: 'Ouro Imperial',
    recommendedTheme: 'gold-luxury',
    recommendedHue: 38,
    recommendedProfileId: 'NORMAL',
    accentHex: '#fbbf24',
    badgeClass: 'bg-amber-500/20 border-amber-400/75 text-amber-200',
  },
  VOICE: {
    id: 'VOICE',
    label: 'VOZ / LOCUÇÃO & ACÚSTICO',
    shortLabel: 'VOZ',
    colorLabel: 'Titânio Gelo',
    recommendedTheme: 'chrome',
    recommendedHue: 200,
    recommendedProfileId: 'VOICE',
    accentHex: '#7dd3fc',
    badgeClass: 'bg-sky-500/20 border-sky-300/70 text-sky-100',
  },
  POP: {
    id: 'POP',
    label: 'POP / MIX INTERCONTINENTAL',
    shortLabel: 'POP MIX',
    colorLabel: 'Azul Cobalto',
    recommendedTheme: 'default',
    recommendedHue: 0,
    recommendedProfileId: 'NORMAL',
    accentHex: '#00f0ff',
    badgeClass: 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200',
  },
};

function normalizeText(value: unknown): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasAnyKeyword(haystack: string, keywords: string[]): string | null {
  for (const kw of keywords) {
    if (haystack.includes(kw)) return kw;
  }
  return null;
}

export function getPresetForStyle(
  id: MusicStyleCategory,
  reason: string,
  source: DetectedMusicStyle['source'],
  confidence: number
): DetectedMusicStyle {
  return {
    ...STYLE_PRESETS[id],
    reason,
    source,
    confidence,
  };
}

export function classifyTrackByMetadata(
  track: Track,
  customAudioName?: string | null
): DetectedMusicStyle {
  const title = normalizeText(customAudioName || track.title);
  const artist = normalizeText(track.artist);
  const album = normalizeText(track.album);
  const genre = normalizeText(track.genre);
  const mood = normalizeText(track.mood);
  const info = normalizeText(track.listenerInfo || track.trivia);

  const combined = `${genre} ${title} ${artist} ${album} ${info} ${mood}`;
  const numericYear =
    typeof track.year === 'number'
      ? track.year
      : Number(String(track.year || '').match(/(19\d{2}|20\d{2})/)?.[1] || 0);

  // 1. HARD / ROCK / METAL / HIGH ENERGY
  const hardMatch = hasAnyKeyword(combined, [
    'hard rock',
    'hardcore',
    'heavy metal',
    'metal',
    'punk',
    'grunge',
    'rock',
    'hrd',
    'hard',
    'ac/dc',
    'metallica',
    'iron maiden',
    'guns n',
    'led zeppelin',
    'scorpions',
    'bon jovi',
    'van halen',
    'deep purple',
    'disturbed',
    'linkin park',
    'evanescence',
    'guitarra pesada',
  ]);
  if (hardMatch || track.mood === 'Agressivo') {
    return getPresetForStyle(
      'HARD',
      hardMatch
        ? `Faixa identificada como Hard/Rock (${hardMatch.toUpperCase()})`
        : 'Perfil de alta intensidade e impacto sonoro',
      'metadata',
      90
    );
  }

  // 2. PHONK / GRAVES PESADOS / DRIFT / TRAP
  const phonkMatch = hasAnyKeyword(combined, [
    'phonk',
    'drift',
    'subwoofer',
    'bass boost',
    'trap',
    'brazilian phonk',
    'funk',
    'hip hop',
    'rap',
    'dubstep',
  ]);
  if (phonkMatch || (track.bpm >= 145 && genre.includes('electro'))) {
    return getPresetForStyle(
      'PHONK',
      phonkMatch
        ? `Batida de grave intenso detectada (${phonkMatch.toUpperCase()})`
        : `Ritmo acelerado (${track.bpm} BPM) com foco em sub-graves`,
      'metadata',
      89
    );
  }

  // 3. SOFT / ROMÂNTICA / LO-FI / CHILL / BALADA
  const softMatch = hasAnyKeyword(combined, [
    'soft',
    'balada',
    'ballad',
    'romantic',
    'amor',
    'emocionar',
    'chill',
    'lofi',
    'lo-fi',
    'ambient',
    'relax',
    'suave',
    'lento',
    'slow',
    'seresta',
    'piano',
    'bossa nova',
    'easy listening',
    'air supply',
    'celine dion',
    'lionel richie',
    'roxette',
    'carpenters',
    'bee gees',
  ]);
  if (softMatch || track.mood === 'Relaxante' || (track.bpm > 0 && track.bpm <= 96)) {
    return getPresetForStyle(
      'SOFT',
      softMatch
        ? `Estilo suave/romântico identificado (${softMatch.toUpperCase()})`
        : `Andamento calmo (${track.bpm} BPM) ideal para audição relaxante`,
      'metadata',
      88
    );
  }

  // 4. FLASHBACK / 70s / 80s / 90s / SYNTHWAVE / DISCO
  const flashbackMatch = hasAnyKeyword(combined, [
    'flashback',
    'flash back',
    'anos 70',
    'anos 80',
    'anos 90',
    '70s',
    '80s',
    '90s',
    'retro',
    'synthwave',
    'outrun',
    'disco',
    'italo disco',
    'antigas',
    'internacionais',
    'abba',
    'modern talking',
    'a-ha',
    'duran duran',
    'tears for fears',
    'depeche mode',
    'pet shop boys',
    'cyndi lauper',
  ]);
  if (flashbackMatch || (numericYear >= 1955 && numericYear <= 1999)) {
    return getPresetForStyle(
      'FLASHBACK',
      numericYear >= 1955 && numericYear <= 1999
        ? `Clássico retrô de ${numericYear} reconhecido`
        : `Repertório Flashback / Retrô detectado`,
      'metadata',
      86
    );
  }

  // 5. DANCE / ELETRÔNICA / CLUB / EURODANCE / HOUSE
  const danceMatch = hasAnyKeyword(combined, [
    'dance',
    'eurodance',
    'house',
    'techno',
    'trance',
    'edm',
    'eletronica',
    'electronic',
    'club',
    'remix',
    'dj',
    'synth',
    'future',
    'cyber',
  ]);
  if (danceMatch || track.mood === 'Eufórico' || track.activity === 'Festa') {
    return getPresetForStyle(
      'DANCE',
      danceMatch
        ? `Batida Dance / Eletrônica (${danceMatch.toUpperCase()})`
        : 'Clima de pista e energia contínua',
      'metadata',
      85
    );
  }

  // 6. CLÁSSICOS / MPB / JAZZ / SOUL / SAMBA
  const classicMatch = hasAnyKeyword(combined, [
    'jazz',
    'soul',
    'blues',
    'mpb',
    'samba',
    'pagode',
    'sertanejo',
    'classico',
    'classic',
    'gold',
    'motown',
    'sinatra',
    'elvis',
    'beatles',
    'roberto carlos',
  ]);
  if (classicMatch) {
    return getPresetForStyle(
      'CLASSIC',
      `Acervo clássico / MPB / Soul (${classicMatch.toUpperCase()})`,
      'metadata',
      84
    );
  }

  // 7. VOZ / LOCUÇÃO / PODCAST / NOTÍCIAS
  const voiceMatch = hasAnyKeyword(combined, [
    'voice',
    'voz',
    'locucao',
    'podcast',
    'entrevista',
    'noticia',
    'vinheta',
    'falado',
    'acustico',
    'acoustic',
  ]);
  if (voiceMatch) {
    return getPresetForStyle(
      'VOICE',
      `Foco em voz / locução clara (${voiceMatch.toUpperCase()})`,
      'metadata',
      84
    );
  }

  // 8. DEFAULT / POP / GENÉRICO (pode ser refinado pelo áudio em tempo real)
  return getPresetForStyle(
    'POP',
    artist.includes('motor sound') || artist.includes('intercontinental')
      ? 'Aguardando faixa ao vivo ou análise acústica do som'
      : `Estilo Pop / Variedades (${track.genre || 'Rádio Ao Vivo'})`,
    'metadata',
    62
  );
}

export function refineClassificationWithAudio(
  baseStyle: DetectedMusicStyle,
  avgTelemetry: Pick<TelemetryData, 'bass' | 'mid' | 'high'>,
  isPlaying: boolean
): DetectedMusicStyle {
  if (!isPlaying) return baseStyle;

  const { bass, mid, high } = avgTelemetry;
  // Ignorar silêncio ou leitura ainda inicial
  if (bass + mid + high < 28) return baseStyle;

  // Se já temos alta confiança pelos metadados (ex: Flashback 1972 ou Hard Rock), apenas enriquecemos se compatível
  if (baseStyle.confidence >= 84) {
    return {
      ...baseStyle,
      source: 'hybrid',
    };
  }

  // Análise acústica ao vivo para faixas genéricas / rádio ao vivo sem tag explícita
  if (bass >= 66 && bass - mid >= 12) {
    return getPresetForStyle(
      'PHONK',
      `Análise de áudio ao vivo: sub-graves fortes (${Math.round(bass)}%)`,
      'audio',
      82
    );
  }

  if (bass >= 56 && high >= 45) {
    return getPresetForStyle(
      'HARD',
      `Análise de áudio ao vivo: impacto forte (Graves ${Math.round(bass)}% / Agudos ${Math.round(high)}%)`,
      'audio',
      81
    );
  }

  if (bass <= 40 && high <= 40 && mid <= 54) {
    return getPresetForStyle(
      'SOFT',
      `Análise de áudio ao vivo: dinâmica suave e calma`,
      'audio',
      80
    );
  }

  if (mid >= bass + 11 && mid >= high + 9) {
    return getPresetForStyle(
      'VOICE',
      `Análise de áudio ao vivo: destaque nítido em médios/vocais`,
      'audio',
      79
    );
  }

  if (high >= 48 && bass >= 44) {
    return getPresetForStyle(
      'DANCE',
      `Análise de áudio ao vivo: ritmo pulsante e agudos brilhantes`,
      'audio',
      78
    );
  }

  return baseStyle;
}
