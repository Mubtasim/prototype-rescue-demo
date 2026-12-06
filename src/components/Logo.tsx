export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
        <circle cx="16" cy="16" r="15" className="fill-accent" />
        <circle cx="16" cy="13" r="6" className="fill-primary" opacity="0.85" />
        <path d="M6 23c3-3 7-4 10-4s7 1 10 4" className="stroke-primary" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      <span className="font-display text-xl tracking-tight">Lumen Yoga</span>
    </span>
  );
}
