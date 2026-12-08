import type { Category } from '../api/types'

interface IconProps { size?: number; className?: string }
const svg = (size: number, className: string | undefined, children: React.ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
    {children}
  </svg>
)

export function CategoryIcon({ category, size = 24, className }: IconProps & { category: Category }) {
  switch (category) {
    case 'tiles':
      return svg(size, className, <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="8" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /></>)
    case 'wood':
      return svg(size, className, <><path d="M3 8h14l4 4-4 4H3z" /><ellipse cx="5" cy="12" rx="2" ry="4" /><path d="M10 10.5h5M9 13.5h6" /></>)
    case 'metal':
      return svg(size, className, <><path d="M4 7h16M4 12h16M4 17h16" /><path d="M4 5v4M4 10v4M4 15v4M20 5v4M20 10v4M20 15v4" /></>)
    default:
      return svg(size, className, <><path d="M12 3 3 7.5 12 12l9-4.5z" /><path d="M3 7.5V16.5L12 21l9-4.5V7.5" /><path d="M12 12v9" /></>)
  }
}

export const IconPin = ({ size = 18 }: IconProps) => svg(size, undefined, <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>)
export const IconBuilding = ({ size = 18 }: IconProps) => svg(size, undefined, <><path d="M4 21V5l8-2v18M12 8l8 2v11M3 21h18" /><path d="M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2" /></>)
export const IconArrow = ({ size = 20 }: IconProps) => svg(size, undefined, <path d="M5 12h14M13 6l6 6-6 6" />)
export const IconBack = ({ size = 20 }: IconProps) => svg(size, undefined, <path d="M19 12H5M11 6l-6 6 6 6" />)
export const IconRefresh = ({ size = 18 }: IconProps) => svg(size, undefined, <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>)
export const IconCopy = ({ size = 16 }: IconProps) => svg(size, undefined, <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></>)
export const IconCheck = ({ size = 16 }: IconProps) => svg(size, undefined, <path d="m5 12 5 5 9-10" />)
export const IconPlus = ({ size = 20 }: IconProps) => svg(size, undefined, <path d="M12 5v14M5 12h14" />)
export const IconSoundOn = ({ size = 22 }: IconProps) => svg(size, undefined, <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>)
export const IconSoundOff = ({ size = 22 }: IconProps) => svg(size, undefined, <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="m17 9 5 6M22 9l-5 6" /></>)
export const IconReplay = ({ size = 20 }: IconProps) => svg(size, undefined, <><path d="M4 12a8 8 0 1 0 2.3-5.7" /><path d="M4 4v5h5" /></>)
export const IconLedger = ({ size = 22 }: IconProps) => svg(size, undefined, <><rect x="3" y="4" width="7" height="7" rx="1.5" /><rect x="14" y="4" width="7" height="7" rx="1.5" /><rect x="8.5" y="14" width="7" height="7" rx="1.5" /><path d="M10 7.5h4M6.5 11v1.5h11V11M12 12.5V14" /></>)
export const IconShield = ({ size = 22 }: IconProps) => svg(size, undefined, <><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>)
export const IconTruck = ({ size = 22 }: IconProps) => svg(size, undefined, <><path d="M2 16V7h11v9M13 10h4l4 4v2h-8" /><circle cx="6.5" cy="17.5" r="2" /><circle cx="17" cy="17.5" r="2" /></>)
