import { useId } from 'react'

export function BrandMark({ size = 40 }: { size?: number }) {
  const gradId = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6e5ce6" />
          <stop offset="100%" stopColor="#4536b8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gradId})`} />
      <path d="M16 9H39L50 20V51A4 4 0 0 1 46 55H16A4 4 0 0 1 12 51V13A4 4 0 0 1 16 9Z" fill="#FFFFFF" fillOpacity="0.16" />
      <path d="M39 9V17.5A2.5 2.5 0 0 0 41.5 20H50L39 9Z" fill="#FFFFFF" fillOpacity="0.32" />
      <path d="M17 19C17 17.3431 18.3431 16 20 16H23.5C25.1569 16 26.5 17.3431 26.5 19V37.5H32.5C34.1569 37.5 35.5 38.8431 35.5 40.5V44C35.5 45.6569 34.1569 47 32.5 47H20C18.3431 47 17 45.6569 17 44V19Z" fill="#FFFFFF" />
      <circle cx="41.8" cy="43" r="3.9" fill="#4ADE80" />
    </svg>
  )
}

export function Brand({ size = 40 }: { size?: number }) {
  return (
    <>
      <BrandMark size={size} />
      <div className="brand-word">lenep<span>.</span></div>
    </>
  )
}
