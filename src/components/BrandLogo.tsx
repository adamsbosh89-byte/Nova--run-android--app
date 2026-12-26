export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
      <svg
        width={compact ? 24 : 28}
        height={compact ? 24 : 28}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="8" className="fill-zinc-950 dark:fill-[#141418]" />
        <path d="M8.5 10h5.2l6.6 8-6.6 8H8.5l6.6-8-6.6-8Z" className="fill-white" />
        <path d="M16.4 10h5.2l6.6 8-6.6 8h-5.2l6.6-8-6.6-8Z" fill="#B8FF00" />
      </svg>
      <span
        className="font-display text-xl font-extrabold tracking-wide text-zinc-950 dark:text-white"
        style={{ letterSpacing: '0.04em' }}
      >
        NOVA <span className="text-lime-700 dark:text-[#B8FF00]">RUN</span>
      </span>
    </span>
  );
}

export function StatRing({
  progress,
  size = 44,
  strokeWidth = 4,
  color = '#B8FF00',
}: {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="text-zinc-200 dark:text-zinc-800"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        className="transition-[stroke-dashoffset] duration-300"
      />
    </svg>
  );
}
