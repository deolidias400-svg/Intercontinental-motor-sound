import React from 'react';

interface Props {
  isPlaying: boolean;
  isNitro: boolean;
}

export const V8EngineLogo: React.FC<Props> = ({ isPlaying, isNitro }) => {
  const strokeDuration = isNitro ? '0.24s' : '0.46s';
  const cycleDuration = isNitro ? '0.48s' : '0.92s';
  const rumbleDuration = isNitro ? '0.09s' : '0.18s';
  const puffDuration = isNitro ? '0.75s' : isPlaying ? '1.2s' : '2.6s';

  return (
    <div
      className="relative flex items-center justify-center w-20 h-16 sm:w-24 sm:h-[72px] shrink-0 select-none"
      aria-hidden="true"
      title={
        isNitro
          ? 'Motor V8 Ciclo Otto Turbo Nitro em Potência Máxima'
          : isPlaying
          ? 'Motor V8 Ciclo Otto em Funcionamento'
          : 'Logotipo Motor V8 Ciclo Otto'
      }
    >
      {/* Exhaust smoke & V8 sparks rising from twin exhaust pipes */}
      <div className="absolute -right-1 top-0 w-12 h-11 pointer-events-none overflow-visible">
        <span
          className={`exhaust-smoke-puff absolute left-1 bottom-3 w-3 h-3 rounded-full blur-[1px] ${
            isNitro
              ? 'bg-gradient-to-tr from-orange-500/90 via-amber-300/80 to-slate-200/70'
              : isPlaying
              ? 'bg-slate-200/85'
              : 'bg-slate-300/45'
          }`}
          style={{ animationDuration: puffDuration, animationDelay: '0s' }}
        />
        <span
          className={`exhaust-smoke-puff absolute left-3 bottom-4 w-3.5 h-3.5 rounded-full blur-[1.5px] ${
            isNitro
              ? 'bg-gradient-to-tr from-red-500/85 via-amber-200/75 to-slate-300/65'
              : isPlaying
              ? 'bg-cyan-100/75'
              : 'bg-slate-300/35'
          }`}
          style={{
            animationDuration: puffDuration,
            animationDelay: `calc(${puffDuration} * 0.25)`,
          }}
        />
        <span
          className={`exhaust-smoke-puff absolute left-0.5 bottom-3.5 w-2.5 h-2.5 rounded-full blur-[1px] ${
            isPlaying ? 'bg-slate-200/80' : 'bg-slate-300/35'
          }`}
          style={{
            animationDuration: puffDuration,
            animationDelay: `calc(${puffDuration} * 0.5)`,
          }}
        />
        <span
          className={`exhaust-smoke-puff absolute left-2 bottom-2.5 w-3.5 h-3.5 rounded-full blur-[2px] ${
            isNitro
              ? 'bg-gradient-to-tr from-sky-400/70 via-slate-300/65 to-white/40'
              : isPlaying
              ? 'bg-slate-300/65'
              : 'bg-slate-400/25'
          }`}
          style={{
            animationDuration: puffDuration,
            animationDelay: `calc(${puffDuration} * 0.75)`,
          }}
        />

        {(isPlaying || isNitro) && (
          <>
            <span
              className={`exhaust-spark-fleck absolute left-1.5 bottom-4 h-[2px] rounded-full ${
                isNitro
                  ? 'w-3.5 bg-gradient-to-r from-white via-amber-300 to-orange-500 shadow-[0_0_6px_#fb923c]'
                  : 'w-2.5 bg-gradient-to-r from-white via-amber-300 to-amber-500 shadow-[0_0_5px_#fbbf24]'
              }`}
              style={{
                animationDuration: isNitro ? '0.38s' : '0.68s',
                animationDelay: '0s',
              }}
            />
            <span
              className={`exhaust-spark-fleck absolute left-3 bottom-3 h-[2px] rounded-full ${
                isNitro
                  ? 'w-3 bg-gradient-to-r from-white via-cyan-300 to-sky-500 shadow-[0_0_6px_#38bdf8]'
                  : 'w-2 bg-gradient-to-r from-white via-yellow-200 to-orange-400 shadow-[0_0_4px_#fde047]'
              }`}
              style={{
                animationDuration: isNitro ? '0.42s' : '0.74s',
                animationDelay: '0.18s',
              }}
            />
            <span
              className={`exhaust-spark-fleck absolute left-1 bottom-2.5 h-[1.5px] rounded-full ${
                isNitro
                  ? 'w-3 bg-gradient-to-r from-yellow-100 via-orange-400 to-red-500 shadow-[0_0_6px_#ef4444]'
                  : 'w-2 bg-gradient-to-r from-cyan-100 via-amber-200 to-orange-500'
              }`}
              style={{
                animationDuration: isNitro ? '0.34s' : '0.62s',
                animationDelay: '0.34s',
              }}
            />
          </>
        )}
      </div>

      {/* Crisp High-Detail Cutaway Otto-Cycle V8 Engine SVG */}
      <svg
        viewBox="0 0 112 84"
        shapeRendering="geometricPrecision"
        className={`w-full h-full drop-shadow-[0_3px_10px_rgba(0,240,255,0.42)] ${
          isPlaying ? 'engine-rumble' : ''
        }`}
        style={isPlaying ? { animationDuration: rumbleDuration } : undefined}
      >
        <defs>
          <linearGradient id="ottoChrome" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id="ottoBlock" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="55%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#090d16" />
          </linearGradient>
          <linearGradient id="ottoPistonMetal" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="50%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
          <radialGradient id="ottoSparkCore" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor={isNitro ? '#fb7185' : '#fde047'} />
            <stop offset="100%" stopColor={isNitro ? '#ef4444' : '#f97316'} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Twin Chrome Exhaust Headers */}
        <path
          d="M72 28 C84 26, 91 18, 99 12"
          fill="none"
          stroke="url(#ottoChrome)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M74 37 C86 35, 93 27, 102 21"
          fill="none"
          stroke="url(#ottoChrome)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <ellipse cx="99.5" cy="11.5" rx="2.8" ry="2" fill="#090d16" stroke="#f8fafc" strokeWidth="1.2" />
        <ellipse cx="102.5" cy="20.5" rx="2.8" ry="2" fill="#090d16" stroke="#f8fafc" strokeWidth="1.2" />
        {(isPlaying || isNitro) && (
          <g className="nitro-flame-flicker">
            <path
              d={isNitro ? 'M99.5 11.5 L110 5 L105 13 Z' : 'M99.5 11.5 L106 7.5 L103 12.5 Z'}
              fill={isNitro ? '#fb923c' : '#38bdf8'}
              opacity="0.92"
            />
            <path
              d={isNitro ? 'M102.5 20.5 L111 14.5 L107 22 Z' : 'M102.5 20.5 L108.5 16.8 L106 21.5 Z'}
              fill={isNitro ? '#38bdf8' : '#fbbf24'}
              opacity="0.9"
            />
            <circle cx="100.5" cy="10.8" r={isNitro ? '3.4' : '2'} fill={isNitro ? '#fde047' : '#7dd3fc'} opacity="0.95" />
            <circle cx="103.5" cy="19.8" r={isNitro ? '3.4' : '2'} fill={isNitro ? '#fb7185' : '#fde047'} opacity="0.95" />
          </g>
        )}

        {/* Engine Outer Metallic Block & Cylinder Head Housing */}
        <path
          d="M12 20 L84 20 L88 60 L78 72 L18 72 L8 60 Z"
          fill="url(#ottoBlock)"
          stroke="url(#ottoChrome)"
          strokeWidth="2.2"
        />

        {/* Supercharger / Intake Valve Rail on Top */}
        <rect x="16" y="7" width="64" height="13" rx="3.5" fill="url(#ottoChrome)" stroke="#0f172a" strokeWidth="1.5" />
        <rect x="21" y="10" width="54" height="5" rx="1.5" fill="#0f172a" />
        <rect
          x="23"
          y="11.4"
          width="50"
          height="2.2"
          rx="1"
          fill={isNitro ? '#ef4444' : isPlaying ? '#00f0ff' : '#64748b'}
        />

        {/* 4 Cutaway Otto-Cycle Cylinders (1: Intake, 2: Compression, 3: Power/Spark, 4: Exhaust) */}
        {[0, 1, 2, 3].map((idx) => {
          const cx = 24 + idx * 16;
          const isPhaseA = idx === 0 || idx === 3;
          const sparkDelay =
            idx === 0
              ? '0s'
              : idx === 2
              ? `calc(${cycleDuration} * 0.25)`
              : idx === 3
              ? `calc(${cycleDuration} * 0.5)`
              : `calc(${cycleDuration} * 0.75)`;

          return (
            <g key={idx}>
              {/* Cylinder Bore Wall */}
              <rect
                x={cx - 6.2}
                y="23"
                width="12.4"
                height="29"
                rx="2"
                fill="#050912"
                stroke="#64748b"
                strokeWidth="1.3"
              />

              {/* Spark Plug Tip at Top of Cylinder */}
              <rect x={cx - 1.5} y="19" width="3" height="4.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.7" />

              {/* Otto Combustion Flash (Fires in 4-stroke firing order 1-3-4-2 when running) */}
              {isPlaying && (
                <ellipse
                  cx={cx}
                  cy="27"
                  rx="4.8"
                  ry="4"
                  fill="url(#ottoSparkCore)"
                  className="otto-spark"
                  style={{
                    animationDuration: cycleDuration,
                    animationDelay: sparkDelay,
                  }}
                />
              )}

              {/* Moving Piston & Connecting Rod */}
              <g
                className={isPlaying ? (isPhaseA ? 'otto-piston-a' : 'otto-piston-b') : ''}
                style={
                  isPlaying
                    ? {
                        animationDuration: strokeDuration,
                        animationDelay: isPhaseA ? '0s' : `calc(${strokeDuration} * 0.15)`,
                      }
                    : {
                        transform: idx % 2 === 0 ? 'translateY(-3px)' : 'translateY(3px)',
                      }
                }
              >
                {/* Connecting Rod */}
                <line
                  x1={cx}
                  y1="38"
                  x2={cx}
                  y2="54"
                  stroke="#cbd5e1"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                {/* Piston Head + Compression Rings */}
                <rect
                  x={cx - 5}
                  y="30"
                  width="10"
                  height="9"
                  rx="1.5"
                  fill="url(#ottoPistonMetal)"
                  stroke="#0f172a"
                  strokeWidth="1"
                />
                <line x1={cx - 4.5} y1="32.5" x2={cx + 4.5} y2="32.5" stroke="#0f172a" strokeWidth="0.9" />
                <line x1={cx - 4.5} y1="34.5" x2={cx + 4.5} y2="34.5" stroke="#0f172a" strokeWidth="0.9" />
                <circle cx={cx} cy="37" r="1.2" fill="#0f172a" />
              </g>
            </g>
          );
        })}

        {/* Bottom Crankcase Sump + Rotating Crankshaft Bar & Timing Pulley */}
        <rect x="16" y="54" width="64" height="14" rx="4" fill="#0b1120" stroke="#94a3b8" strokeWidth="1.4" />
        <line x1="20" y1="61" x2="76" y2="61" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" />

        {/* Left Spinning Crank Pulley */}
        <g
          className={isPlaying ? 'animate-spin' : ''}
          style={{
            transformOrigin: '24px 61px',
            animationDuration: isNitro ? '0.32s' : '0.7s',
          }}
        >
          <circle cx="24" cy="61" r="6" fill="url(#ottoChrome)" stroke="#0f172a" strokeWidth="1.2" />
          <line x1="24" y1="56" x2="24" y2="66" stroke="#0f172a" strokeWidth="1.5" />
          <line x1="19" y1="61" x2="29" y2="61" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="24" cy="61" r="2" fill={isNitro ? '#fbbf24' : '#00f0ff'} />
        </g>

        {/* Crisp V8 Badge */}
        <rect x="44" y="56" width="28" height="10" rx="2.5" fill="#020617" stroke={isNitro ? '#fbbf24' : '#00f0ff'} strokeWidth="1" />
        <text
          x="58"
          y="63.6"
          textAnchor="middle"
          fontSize="7"
          fontWeight="900"
          fontFamily="Orbitron, monospace"
          fill={isNitro ? '#fbbf24' : '#00f0ff'}
        >
          V8 OTTO
        </text>
      </svg>
    </div>
  );
};
