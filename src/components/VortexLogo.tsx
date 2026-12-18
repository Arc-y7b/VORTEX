"use client";

interface VortexLogoProps {
  size?: number;
  variant?: "icon" | "full";
  className?: string;
}

export function VortexLogo({
  size = 38,
  variant = "icon",
  className = "",
}: VortexLogoProps) {
  if (variant === "full") {
    return (
      <img
        src="/vortex-logo.jpg"
        alt="VORTEX"
        width={size}
        height={size}
        className={`rounded-2xl object-cover border border-cyan-400/25 shadow-[0_0_24px_rgba(6,182,212,0.3)] shrink-0 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <img
      src="/vortex-icon.png"
      alt="VORTEX logo"
      width={size}
      height={size}
      className={`rounded-xl object-cover border border-cyan-400/30 shadow-[0_0_16px_rgba(6,182,212,0.4)] shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
