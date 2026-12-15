import { useI18n } from '../../../../shared/i18n'
import { env } from '../../../../config/env'
import { simulationZonesMessages } from './SimulationZonesPage.messages'

export default function SimulationZones() {
  const { t } = useI18n(simulationZonesMessages)
  return (
    <div
      className="fade-in"
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg)',
      }}
    >
      <div
        style={{
          padding: '18px 24px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
          flexShrink: 0,
        }}
      >
        <h1
          style={{
            margin: '0 0 4px',
            fontSize: 20,
            lineHeight: 1.2,
            color: 'var(--text)',
            fontWeight: 700,
          }}
        >
          {t.title}
        </h1>
        <p style={{ margin: 0, color: 'var(--text-2)', fontSize: 13 }}>
          {t.description}
        </p>
      </div>
      <img
        alt={t.iframeTitle}
        src={`${env.apiBaseUrl}/simulation-viewer/simulation_map_top.png`}
        style={{
          flex: 1,
          width: '100%',
          minHeight: 0,
          border: 'none',
          objectFit: 'contain',
          background: 'var(--mgr-card-2)',
        }}
      />
    </div>
  )
}
