import React from 'react'

/**
 * Setlist marks, drawn in the same hand as `components/home/marks.tsx`: one
 * stroke weight, round caps, 24px grid. Drawn at 1.5 because these sit at
 * 16 to 20px inside controls, where 1.25 goes faint.
 */
type P = { className?: string }

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true
}

export const MarkTrack = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M9 18V6l10-2v12" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="16.5" cy="16" r="2.5" />
  </svg>
)

export const MarkScreen = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="4.5" width="18" height="12" rx="2" />
    <path d="M9 20.5h6M12 16.5v4" />
  </svg>
)

export const MarkMic = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
)

export const MarkChevron = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m6 9 6 6 6-6" />
  </svg>
)

export const MarkBack = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m15 5-7 7 7 7" />
  </svg>
)

export const MarkPlus = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const MarkUp = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
)

export const MarkGrip = ({ className }: P) => (
  <svg {...base} className={className}>
    <path
      d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"
      strokeWidth={2.5}
    />
  </svg>
)

export const MarkDown = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </svg>
)

export const MarkBin = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4.5 7h15M10 7V4.5h4V7M6.5 7l1 13h9l1-13" />
  </svg>
)

export const MarkCheck = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
)

export const MarkUpload = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 16V4M7 9l5-5 5 5M4.5 20h15" />
  </svg>
)

export const MarkDownload = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 4v12M7 11l5 5 5-5M4.5 20h15" />
  </svg>
)

export const MarkPlay = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M7.5 5v14l11-7z" />
  </svg>
)

export const MarkClose = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
)

export const MarkPrint = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M7 9V3.5h10V9M7 17H4.5v-8h15v8H17" />
    <rect x="7" y="14" width="10" height="6.5" rx="1" />
  </svg>
)

export const MarkAlert = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5v.01" />
  </svg>
)

export const MarkPause = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M8.5 5v14M15.5 5v14" strokeWidth={2.5} />
  </svg>
)

export const MarkPrev = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 5v14M18 5.5v13L8.5 12z" />
  </svg>
)

export const MarkNext = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M18 5v14M6 5.5v13l9.5-6.5z" />
  </svg>
)

/** Saved on this device: plays with no internet. */
export const MarkSaved = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.5 2.75 2.75L16 10" />
  </svg>
)

export const MarkOffline = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M3.5 9a13 13 0 0 1 5-2.6M15.5 6.4a13 13 0 0 1 5 2.6M6.5 12.5a8 8 0 0 1 3-1.7M17.5 12.5a8 8 0 0 0-1.6-1.1M9.5 16a3.5 3.5 0 0 1 5 0M12 19.5h.01M4 4l16 16" />
  </svg>
)
