import type { CSSProperties } from 'react';

/**
 * The Zekimo mark: a round "o" whose ring is open at the top right, with a small drop
 * passing through the gap — a word soaking in (osmosis), with a second drop on its way.
 */
export function OsmoMark({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true" focusable="false">
      {/* ring, open at about one o'clock */}
      <path
        d="M 84.8 40.7 A 36 36 0 1 1 43.8 14.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
      />
      {/* the drop passing through the gap */}
      <circle cx="68.3" cy="21.3" r="10" fill="var(--osmo-logo-drop, #FFB547)" />
      {/* the next one on its way in */}
      <circle cx="77.9" cy="6.1" r="5" fill="var(--osmo-logo-drop, #FFB547)" opacity="0.75" />
    </svg>
  );
}

/** Wordmark: "zekim" in the brand type, with the mark as the final "o". */
export function OsmoWordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`osmo-wordmark inline-flex items-baseline ${className}`} aria-label="Zekimo" role="img">
      <span aria-hidden="true">zekim</span>
      <OsmoMark className="osmo-wordmark-mark" />
    </span>
  );
}
