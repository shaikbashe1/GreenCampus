// Campus blocks with a leaf growing from them. The word is part of the logo, so it is always readable.
export function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-lg font-bold ${className}`}>
      <svg viewBox="0 0 38 38" className="size-8" aria-hidden="true">
        <rect x="1" y="20" width="16" height="17" rx="2.5" fill="currentColor" opacity="0.75" />
        <rect x="1" y="7" width="16" height="10" rx="2.5" fill="currentColor" opacity="0.4" />
        <rect x="20" y="27" width="17" height="10" rx="2.5" fill="currentColor" opacity="0.4" />
        <path d="M20 24C20 11 25.5 3 37 1c0 14-5.5 22-17 23Z" fill="currentColor" />
      </svg>
      GreenCampus
    </span>
  )
}
