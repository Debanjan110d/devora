'use client';

export function DevoraMark({ className = 'h-7 w-7', badge = false }) {
  if (badge) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl bg-[var(--brand-plate-bg)] text-[var(--brand-plate-fg)] shadow-sm ring-1 ring-[var(--border-subtle)] ${className}`}
      >
        <DevoraMarkSvg className="h-[62%] w-[62%]" />
      </span>
    );
  }
  return <DevoraMarkSvg className={className} />;
}

export function DevoraMarkSvg({ className = 'h-7 w-7' }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M11 11 H56 Q65 11 71 17 L89 37 Q93 43 93 50 Q93 57 89 63 L71 83 Q65 89 56 89 H26 L38 74 H54 Q60 74 64 69 L72 58 Q74 54 74 50 Q74 46 72 42 L64 31 Q60 27 54 27 H31 Z" />
      <path d="M24 41 H52 L39 55 L14.5 79 L19.5 53 Z" />
    </svg>
  );
}

export default function DevoraLogo({
  showWordmark = true,
  showTagline = false,
  badge = false,
  size = 'md',
  className = ''
}) {
  const iconSizes = {
    sm: 'h-7 w-7',
    md: 'h-8 w-8',
    lg: 'h-11 w-11'
  };
  const titleSizes = {
    sm: 'text-sm tracking-[0.14em]',
    md: 'text-base tracking-[0.15em]',
    lg: 'text-2xl tracking-[0.16em]'
  };

  return (
    <span className={`inline-flex items-center gap-3 select-none ${className}`}>
      <DevoraMark badge={badge} className={iconSizes[size] || iconSizes.md} />
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span
            style={{ fontFamily: 'var(--font-display), var(--font-sans), sans-serif' }}
            className={`font-bold uppercase text-current ${titleSizes[size] || titleSizes.md}`}
          >
            DEVOR&#923;
          </span>
          {showTagline && (
            <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.24em] text-[var(--text-muted)]">
              CODE. GROW. REPEAT.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
