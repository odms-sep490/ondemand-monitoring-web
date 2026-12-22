import type { Tr } from '../objects/draft'
import { ServiceIllustration } from '../objectServices/ServiceIllustration'

function SitePlan({ code }: { code: string }) {
  return (
    <>
      <rect width="96" height="68" fill="#d1efdc" />
      <path d="M-3 37H99M50 -3V72" stroke="white" strokeWidth="8" />
      <rect x="7" y="7" width="32" height="19" rx="3" fill="#6c9fde" />
      <rect x="61" y="10" width="25" height="15" rx="2" fill="#5ba989" />
      <rect x="60" y="46" width="29" height="15" rx="3" fill="#8cb4e8" />
      <circle cx="17" cy="52" r="8" fill="#389674" />
      <circle cx="31" cy="54" r="6" fill="#66bc81" />
      {code === 'GEN02' && (
        <path
          d="M4 18V4H18M78 4H92V18M4 50V64H18M78 64H92V50"
          stroke="#205699"
          strokeWidth="3"
          fill="none"
        />
      )}
      {code === 'GEN03' && (
        <rect
          x="3"
          y="3"
          width="40"
          height="27"
          rx="4"
          fill="#126dfb"
          fillOpacity=".28"
          stroke="#135bc2"
          strokeDasharray="4 2"
          strokeWidth="2"
        />
      )}
      {code === 'GEN04' && (
        <g>
          <ellipse cx="47" cy="48" rx="12" ry="5" fill="#3674c6" opacity=".3" />
          <path
            d="M47 48Q32 32 32 24a15 15 0 1 1 30 0Q62 32 47 48"
            fill="#e56536"
            stroke="white"
            strokeWidth="2"
          />
          <circle cx="47" cy="24" r="6" fill="white" />
        </g>
      )}
    </>
  )
}

export function TaskIllustration({
  code,
  service,
  tr,
}: {
  code: string
  service: string
  tr: Tr
}) {
  if (['GEN02', 'GEN03', 'GEN04'].includes(code))
    return (
      <svg className="osp-scene" viewBox="0 0 96 68" aria-hidden="true">
        <SitePlan code={code} />
      </svg>
    )
  if (code === 'GEN06')
    return <ServiceIllustration code="EXTERIOR_INSPECTION" tr={tr} />
  if (!['GEN05', 'GEN07', 'GEN08'].includes(code))
    return <ServiceIllustration code={service} tr={tr} />
  return (
    <span className="ck-scene" aria-hidden="true">
      <ServiceIllustration code={service} tr={tr} />
      <svg viewBox="0 0 28 28" width="28" height="28">
        <circle
          cx="14"
          cy="14"
          r="13"
          fill={code === 'GEN07' ? '#16835e' : '#1e63bd'}
          stroke="white"
          strokeWidth="2"
        />
        {code === 'GEN08' ? (
          <path d="M11 7L21 14L11 21Z" fill="white" />
        ) : code === 'GEN07' ? (
          <path
            d="M7 14L12 19L21 9"
            stroke="white"
            strokeWidth="3"
            fill="none"
          />
        ) : (
          <path
            d="M7 19L14 8L21 19ZM14 13V15M14 16V17"
            stroke="white"
            strokeWidth="1.5"
            fill="none"
          />
        )}
      </svg>
    </span>
  )
}
