import React from 'react'

/** Drive marks, drawn in the same hand as the setlist marks: 24px grid, 1.5 stroke, round caps. */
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

const STAR =
  'm12 3.5 2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.85 6.75 19.6l1-5.8L3.5 9.7l5.9-.9z'

export const MarkStar = ({ className, filled }: P & { filled?: boolean }) => (
  <svg {...base} className={className}>
    <path d={STAR} fill={filled ? 'currentColor' : 'none'} />
  </svg>
)

export const MarkFile = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z" />
    <path d="M14 3v5h5" />
  </svg>
)

export const MarkHistory = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v4h4" />
    <path d="M12 7.5V12l3 2" />
  </svg>
)

export const MarkSelect = ({
  className,
  checked
}: P & { checked?: boolean }) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="9" fill={checked ? 'currentColor' : 'none'} />
    {checked && <path d="m8 12.5 2.75 2.75L16 10" stroke="white" />}
  </svg>
)

export const MarkMove = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h3l2 2.5h6A2.5 2.5 0 0 1 20 10v6.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" />
    <path d="M10 13h5m-2-2 2 2-2 2" />
  </svg>
)

export const MarkRestore = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
)

export const MarkLeft = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m15 5-7 7 7 7" />
  </svg>
)

export const MarkRight = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m9 5 7 7-7 7" />
  </svg>
)

export const MarkSearch = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="m15 15 5 5" />
  </svg>
)

export const MarkChevron = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
  </svg>
)

export const MarkBack = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M19 12H5.5M11 6l-6 6 6 6" />
  </svg>
)

export const MarkLink = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
  </svg>
)

export const MarkMore = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="5.5" cy="12" r="1.25" fill="currentColor" />
    <circle cx="12" cy="12" r="1.25" fill="currentColor" />
    <circle cx="18.5" cy="12" r="1.25" fill="currentColor" />
  </svg>
)
