import { useId } from 'react'

export function BrandMark({ size = 40 }: { size?: number }) {
  const gradId = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6e5ce6" />
          <stop offset="100%" stopColor="#4c3ec0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gradId})`} />
      <path d="M19 11H38.5L48 20.5V50A3 3 0 0 1 45 53H19A3 3 0 0 1 16 50V14A3 3 0 0 1 19 11Z" fill="#FFFFFF" />
      <path d="M38.5 11V18.5A2 2 0 0 0 40.5 20.5H48L38.5 11Z" fill="#D5CCFA" />
      <rect x="21" y="21" width="13" height="3.2" rx="1.6" fill="#C9C1EB" />
      <rect x="20" y="29" width="24" height="9" rx="2.5" fill="#EBE5FF" />
      <rect x="20" y="29" width="3.6" height="9" rx="1.6" fill="#5447C6" />
      <rect x="26" y="32" width="14" height="3" rx="1.5" fill="#5447C6" />
      <rect x="21" y="43" width="18" height="3.2" rx="1.6" fill="#C9C1EB" />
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
