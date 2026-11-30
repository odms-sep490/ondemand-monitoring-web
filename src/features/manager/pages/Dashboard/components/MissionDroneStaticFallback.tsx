import { resolveDrone3DStageParams } from './missionDroneStageConfig'

/** Lightweight zero-WebGL static UAV fallback for unsupported devices, secondary cards, or tests. */
export function MissionDroneStaticFallback({
  status,
  accent,
}: {
  status: string
  accent: string
}) {
  const params = resolveDrone3DStageParams(status)
  return (
    <div
      className="mgr-drone3d-fallback"
      aria-hidden="true"
      data-stage={params.stageIndex}
    >
      <svg viewBox="0 0 120 90" width="100%" height="100%" fill="none">
        <ellipse
          cx="60"
          cy="70"
          rx="38"
          ry="11"
          fill={accent}
          fillOpacity="0.12"
          stroke={accent}
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />
        <ellipse
          cx="60"
          cy="70"
          rx="24"
          ry="7"
          stroke={accent}
          strokeOpacity="0.45"
          strokeWidth="1"
          strokeDasharray="4 3"
        />
        <g transform={`translate(0, ${params.stageIndex === 4 ? -12 : 0})`}>
          <line x1="34" y1="36" x2="86" y2="52" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
          <line x1="86" y1="36" x2="34" y2="52" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
          <rect x="48" y="37" width="24" height="14" rx="5" fill="#1e293b" />
          <rect x="52" y="39" width="16" height="6" rx="3" fill="#e2e8f0" />
          <circle cx="34" cy="36" r="8" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.3" />
          <circle cx="86" cy="36" r="8" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.3" />
          <circle cx="34" cy="52" r="8" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.3" />
          <circle cx="86" cy="52" r="8" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.3" />
        </g>
        {params.showCompletionBadge ? (
          <g transform="translate(60, 22)">
            <circle r="11" fill="#10b981" fillOpacity="0.18" stroke="#10b981" strokeWidth="1.8" />
            <path
              d="M-5 0.5 L-1.5 4 L5.5 -3.5"
              stroke="#059669"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : null}
      </svg>
    </div>
  )
}
