import React from 'react';

interface Props {
  isPlaying: boolean;
  isNitro: boolean;
}

export const V8EngineLogo: React.FC<Props> = ({ isPlaying, isNitro }) => {
  const rumbleDuration = isNitro ? '0.09s' : '0.18s';
  const puffDuration = isNitro ? '0.85s' : isPlaying ? '1.35s' : '2.4s';

  return (
    <div
      className="relative flex items-center justify-center w-14 h-11 sm:w-16 sm:h-12 shrink-0 select-none"
      aria-hidden="true"
      title={
        isNitro
          ? 'Motor V8 Turbo Nitro Ativo'
          : isPlaying
          ? 'Motor V8 em Funcionamento'
          : 'Logotipo Motor V8 Intercontinental'
      }
    >
      {/* Animated Exhaust Smoke Puffs rising from exhaust tips */}
      <div className="absolute -right-1 top-0.5 w-8 h-8 pointer-events-none overflow-visible">
        <span
          className={`exhaust-smoke-puff absolute left-1 bottom-2 w-2.5 h-2.5 rounded-full blur-[1px] ${
            isNitro
              ? 'bg-gradient-to-tr from-orange-500/80 via-amber-300/70 to-slate-200/60'
              : 'bg-slate-200/70'
          }`}
          style={{ animationDuration: puffDuration, animationDelay: '0s' }}
        />
        <span
          className={`exhaust-smoke-puff absolute left-2.5 bottom-3 w-3 h-3 rounded-full blur-[1.5px] ${
            isNitro
              ? 'bg-gradient-to-tr from-red-500/75 via-amber-200/65 to-slate-300/55'
              : 'bg-cyan-100/60'
          }`}
          style={{
            animationDuration: puffDuration,
            animationDelay: `calc(${puffDuration} * 0.33)`,
          }}
        />
        <span
          className="exhaust-smoke-puff absolute left-0.5 bottom-2.5 w-2 h-2 rounded-full bg-slate-300/65 blur-[1px]"
          style={{
            animationDuration: puffDuration,
            animationDelay: `calc(${puffDuration} * 0.66)`,
          }}
        />
      </div>

      {/* Engine Block SVG */}
      <svg
        viewBox="0 0 80 62"
        className={`w-full h-full drop-shadow-[0_2px_8px_rgba(0,240,255,0.35)] ${
          isPlaying ? 'engine-rumble' : ''
        }`}
        style={isPlaying ? { animationDuration: rumbleDuration } : undefined}
      >
        <defs>
          <linearGradient id="v8Chrome" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="45%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <linearGradient id="v8Block" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="55%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient id="v8GlowAccent" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={isNitro ? '#ef4444' : '#00f0ff'} />
            <stop offset="100%" stopColor={isNitro ? '#fbbf24' : '#38bdf8'} />
          </linearGradient>
        </defs>

        {/* Twin Exhaust Manifold Pipes exiting top-right */}
        <path
          d="M46 25 C56 24, 60 18, 67 13"
          fill="none"
          stroke="url(#v8Chrome)"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M48 33 C58 32, 63 26, 70 21"
          fill="none"
          stroke="url(#v8Chrome)"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Exhaust tips + subtle flame core when playing/nitro */}
        <ellipse cx="67.5" cy="12.5" rx="2.2" ry="1.6" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1" />
        <ellipse cx="70.5" cy="20.5" rx="2.2" ry="1.6" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1" />
        {(isPlaying || isNitro) && (
          <>
            <circle cx="68.5" cy="11.5" r={isNitro ? '2.6' : '1.4'} fill={isNitro ? '#fb923c' : '#38bdf8'} opacity="0.85" />
            <circle cx="71.5" cy="19.5" r={isNitro ? '2.6' : '1.4'} fill={isNitro ? '#fbbf24' : '#38bdf8'} opacity="0.85" />
          </>
        )}

        {/* Left & Right V-Cylinder Heads */}
        <polygon points="10,24 26,13 33,21 17,33" fill="url(#v8Chrome)" stroke="#0f172a" strokeWidth="1.2" />
        <polygon points="52,24 36,13 29,21 45,33" fill="url(#v8Chrome)" stroke="#0f172a" strokeWidth="1.2" />

        {/* Valve cover glow strips */}
        <line x1="14" y1="22" x2="25" y2="15" stroke="url(#v8GlowAccent)" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="48" y1="22" x2="37" y2="15" stroke="url(#v8GlowAccent)" strokeWidth="2.2" strokeLinecap="round" />

        {/* Top Supercharger Blower & Intake Scoop */}
        <rect x="23" y="8" width="16" height="9" rx="2.5" fill="url(#v8Chrome)" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="25" y="10.5" width="12" height="3.2" rx="1" fill="#0f172a" />
        <rect x="26" y="11.3" width="10" height="1.6" rx="0.8" fill={isNitro ? '#ef4444' : '#00f0ff'} />

        {/* Main V8 Crankcase Block */}
        <path
          d="M15 28 L47 28 L50 47 L42 54 L20 54 L12 47 Z"
          fill="url(#v8Block)"
          stroke="url(#v8Chrome)"
          strokeWidth="1.6"
        />

        {/* Oil Pan Bottom */}
        <rect x="19" y="51" width="24" height="5" rx="2" fill="#0f172a" stroke="#64748b" strokeWidth="1" />

        {/* Front Pulley & Timing Belt */}
        <rect x="27" y="17" width="8" height="24" rx="3" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
        <circle cx="31" cy="21" r="3.6" fill="url(#v8Chrome)" stroke="#0f172a" strokeWidth="1" />
        <g
          className={isPlaying ? 'animate-spin' : ''}
          style={{
            transformOrigin: '31px 39px',
            animationDuration: isNitro ? '0.4s' : '0.9s',
          }}
        >
          <circle cx="31" cy="39" r="6.8" fill="url(#v8Chrome)" stroke="#0f172a" strokeWidth="1.2" />
          <line x1="31" y1="33" x2="31" y2="45" stroke="#0f172a" strokeWidth="1.5" />
          <line x1="25" y1="39" x2="37" y2="39" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="31" cy="39" r="2.2" fill={isNitro ? '#fbbf24' : '#00f0ff'} />
        </g>

        {/* V8 Badge on Block Side */}
        <text
          x="17.5"
          y="44"
          fontSize="7.5"
          fontWeight="900"
          fontFamily="Orbitron, monospace"
          fill={isNitro ? '#fbbf24' : '#00f0ff'}
        >
          V8
        </text>
      </svg>
    </div>
  );
};
