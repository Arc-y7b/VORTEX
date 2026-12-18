"use client";

export function VortexLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 drop-shadow-[0_0_12px_rgba(6,182,212,0.55)]"
    >
      <defs>
        <linearGradient id="vortexGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="55%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="12"
        fill="rgba(10, 15, 28, 0.9)"
        stroke="url(#vortexGrad)"
        strokeWidth="2"
      />
      <path
        d="M14 14L24 34L34 14"
        stroke="url(#vortexGrad)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19 14L24 24L29 14"
        stroke="#e0f2fe"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.85"
      />
      <circle cx="24" cy="34" r="2.5" fill="#22d3ee" />
    </svg>
  );
}
