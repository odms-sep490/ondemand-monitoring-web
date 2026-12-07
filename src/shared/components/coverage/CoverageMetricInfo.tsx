import { Tooltip } from 'antd'
import { InfoCircleOutlined } from '@ant-design/icons'
import { useI18n } from '../../i18n'
import { coverageMetricInfoMessages } from './CoverageMetricInfo.messages'
import './CoverageMetricInfo.css'

export type CoverageMetricKind =
  'area' | 'perimeter' | 'radius' | 'circleRadius'

/** Small ⓘ button explaining how a coverage-area metric is calculated. */
export function CoverageMetricInfo({ metric }: { metric: CoverageMetricKind }) {
  const { t } = useI18n(coverageMetricInfoMessages)
  const label = metric === 'circleRadius' ? t.radius : t[metric]
  const title = {
    area: t.areaInfo,
    perimeter: t.perimeterInfo,
    radius: t.radiusInfo,
    circleRadius: t.radiusInfoCircle,
  }[metric]
  return (
    <Tooltip title={title} trigger={['hover', 'click', 'focus']}>
      <button
        type="button"
        className="coverage-metric-info"
        aria-label={t.explain(label)}
      >
        <InfoCircleOutlined />
      </button>
    </Tooltip>
  )
}
