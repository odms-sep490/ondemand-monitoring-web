import { serviceExample } from './serviceExamples'
import type { Tr } from '../objects/draft'

function Tree({
  x,
  y,
  pine = false,
}: {
  x: number
  y: number
  pine?: boolean
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0V-13" stroke="#396b61" strokeWidth="2.5" />
      {pine ? (
        <path d="M0 -30L-10 -9H10ZM0 -21L-12 -5H12Z" fill="#248569" />
      ) : (
        <g fill="#43a77c">
          <circle cy="-14" r="9" />
          <circle cx="-3" cy="-18" r="6" fill="#79c88c" />
        </g>
      )}
    </g>
  )
}
function Scene({ code }: { code: string }) {
  switch (code) {
    case 'AREA_MONITORING':
      return (
        <>
          <path
            d="M5 37L46 18L92 35L49 62Z"
            fill="#8bd1ac"
            stroke="#16725d"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
          <path
            d="M26 47L52 35L69 46"
            stroke="white"
            fill="none"
            strokeWidth="5"
          />
          <path d="M35 23H57V40H35Z" fill="#fff" />
          <path d="M30 25L46 13L62 25Z" fill="#3576cb" />
          <path d="M43 40V31H50V40" fill="#7aaae4" />
          <Tree x={72} y={40} />
        </>
      )
    case 'EXTERIOR_INSPECTION':
      return (
        <>
          <path
            d="M17 58V17H65V58"
            fill="#fff"
            stroke="#3469aa"
            strokeWidth="2"
          />
          <path d="M14 16H68" stroke="#295892" strokeWidth="5" />
          {[23, 38, 53].map((x) => (
            <path
              key={x}
              transform={`translate(${x} 0)`}
              d="M0 24H7V33H0ZM0 39H7V48H0Z"
              fill="#8fc3ed"
            />
          ))}
          <path
            d="M71 45L83 57"
            stroke="#244f85"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle
            cx="62"
            cy="35"
            r="14"
            fill="#f9fcff"
            stroke="#2567bd"
            strokeWidth="3"
          />
          <path
            d="M64 25L58 33L65 36L59 44"
            stroke="#ec8641"
            strokeWidth="2.6"
            fill="none"
          />
        </>
      )
    case 'ROOF_INSPECTION':
      return (
        <>
          <path d="M15 36V56H76V36" fill="#fff" />
          <path d="M57 36V56H80V36L69 20Z" fill="#b4d3f1" />
          <path d="M9 40L28 15H70L54 40Z" fill="#2878d5" />
          {[37, 47, 57].map((x) => (
            <path
              key={x}
              d={`M${x} 16l-18 24`}
              stroke="#85bff4"
              strokeWidth="2"
            />
          ))}
          <path
            d="M53 40L70 15L86 40"
            fill="none"
            stroke="#194f8f"
            strokeWidth="4"
          />
          <path
            d="M41 22H51L45 30H35Z"
            fill="#ffcb62"
            stroke="#fff"
            strokeWidth="1.5"
          />
        </>
      )
    case 'CONSTRUCTION_PROGRESS':
      return (
        <>
          <path
            d="M15 58V28H55V58M35 28V58M10 43H60M10 28H60"
            fill="none"
            stroke="#4777ab"
            strokeWidth="4"
          />
          <path
            d="M70 58V9M23 16H85M49 16L70 7L81 16"
            stroke="#df8b27"
            strokeWidth="4"
            fill="none"
          />
          <path d="M33 17V23" stroke="#354f78" strokeWidth="2" />
          <rect x="26" y="22" width="14" height="4" fill="#f9b239" />
        </>
      )
    case 'INFRASTRUCTURE_INSPECTION':
      return (
        <>
          <path d="M0 48Q18 42 48 48T96 48V68H0Z" fill="#77c7e4" />
          <path d="M25 54V13M71 54V13" stroke="#305e91" strokeWidth="5" />
          <path
            d="M3 34L25 16Q48 48 71 16L93 34M36 28V38M60 28V38M48 32V38"
            stroke="#337ccc"
            strokeWidth="2"
            fill="none"
          />
          <path d="M4 38H92" stroke="#34659a" strokeWidth="5" />
          <path d="M32 55H48M52 59H65" stroke="white" strokeWidth="2" />
        </>
      )
    case 'LANDSCAPE_MONITORING':
      return (
        <>
          <path d="M0 46Q54 26 96 42V68H0" fill="#8ad29a" />
          <path
            d="M54 68Q23 51 64 40"
            stroke="#fff6d5"
            strokeWidth="9"
            fill="none"
          />
          <Tree x={23} y={45} />
          <Tree x={41} y={36} />
          <Tree x={75} y={53} />
        </>
      )
    case 'FOREST_MONITORING':
      return (
        <>
          <path d="M0 48L30 17L46 30L62 11L96 46V68H0" fill="#a1d7c4" />
          {[14, 31, 48, 65, 82].map((x, i) => (
            <Tree key={x} x={x} y={i % 2 ? 42 : 58} pine />
          ))}
        </>
      )
    case 'CROP_MONITORING':
      return (
        <>
          <path d="M0 29Q30 18 96 29V68H0" fill="#a6da79" />
          {[12, 30, 48, 66, 84].map((x) => (
            <path
              key={x}
              d={`M${36 + x / 4} 28L${x * 1.65 - 31} 69`}
              stroke={x === 48 ? '#edb143' : '#349363'}
              strokeWidth="8"
            />
          ))}
          <path
            d="M48 30V19Q33 20 33 9Q48 8 48 19Q48 8 63 8Q63 19 48 19"
            fill="#198561"
            stroke="#198561"
            strokeWidth="2"
          />
        </>
      )
    case 'WATER_MONITORING':
      return (
        <>
          <path d="M0 33Q45 20 96 35V68H0Z" fill="#58b8df" />
          <path
            d="M12 43Q20 40 28 43T44 43M34 56Q41 53 48 56T62 56"
            stroke="#e5fbff"
            fill="none"
            strokeWidth="2"
          />
          <path d="M62 68Q90 45 74 29L96 33V68" fill="#8ed59b" />
          <Tree x={78} y={36} />
          {[51, 60, 68].map((x) => (
            <ellipse
              key={x}
              cx={x}
              cy={x % 2 ? 36 : 44}
              rx="6"
              ry="3"
              fill="#238765"
            />
          ))}
        </>
      )
    default:
      return null
  }
}
export function ServiceIllustration({ code, tr }: { code: string; tr: Tr }) {
  const { Icon, example } = serviceExample(code, tr)
  if (!example)
    return (
      <span className="osp-symbol">
        <Icon aria-hidden="true" />
      </span>
    )
  return (
    <svg className="osp-scene" viewBox="0 0 96 68" aria-hidden="true">
      <rect width="96" height="68" fill="#e6f3ff" />
      <circle cx="78" cy="14" r="7" fill="#ffd075" />
      <path d="M0 54Q47 45 96 54V68H0" fill="#c3e8d5" />
      <Scene code={code} />
    </svg>
  )
}
