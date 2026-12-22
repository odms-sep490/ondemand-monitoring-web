import type { ReactNode } from 'react'
import { ControlOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { Card } from '../../../components/common/ui'
import {
  FLIGHT_PURPOSES,
  MONITORING_RELATIONSHIPS,
} from '../../../lib/createOrder/types'
import { requestInfoPanelMessages } from '../components/RequestInfoPanel.messages'
import { monitoringAuthorizationMessages } from '../components/MonitoringAuthorizationSection.messages'
import type { Tr } from '../objects/draft'

export type Site = {
  description?: string
  flightPurpose?: string
  otherPurpose?: string
  accessNotes?: string
  relationship?: string
  otherRelationship?: string
  authorized?: boolean
}
export const initialSite: Site = {
  flightPurpose: 'SURVEY_MONITORING',
}
export function SiteInformation({
  contactFields,
  proof,
  reference,
  error,
  site,
  update,
  tr,
}: {
  contactFields: ReactNode
  proof: ReactNode
  reference: ReactNode
  error: (key: string) => ReactNode
  site: Site
  update: (s: Site) => void
  tr: Tr
}) {
  const lang = tr('vi', 'en') === 'vi' ? 'vi' : 'en'
  const purpose = requestInfoPanelMessages[lang]
  const auth = monitoringAuthorizationMessages[lang]
  function patch(changes: Site) {
    update({ ...site, ...changes })
  }
  return (
    <>
      <Card
        icon={<ControlOutlined />}
        title={tr('Chi tiết khu vực & hiện trường', 'Area and site details')}
      >
        <div className="ck-site">
          <label className="wide">
            {purpose.descriptionLabel}
            <textarea
              className="ant-input"
              rows={3}
              value={site.description ?? ''}
              maxLength={2000}
              placeholder={purpose.descriptionPlaceholder}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </label>
          <label data-field="flightPurpose" className="wide">
            {purpose.flightPurposeLabel} *
            <select
              className="ant-input"
              value={site.flightPurpose ?? ''}
              onChange={(e) => patch({ flightPurpose: e.target.value })}
            >
              {FLIGHT_PURPOSES.map((k) => (
                <option key={k} value={k}>
                  {purpose.flightPurposes[k]}
                </option>
              ))}
            </select>
          </label>
          {site.flightPurpose === 'OTHER' && (
            <label className="wide">
              {purpose.otherFlightPurposeLabel} *
              <input
                className="ant-input"
                value={site.otherPurpose ?? ''}
                maxLength={200}
                onChange={(e) => patch({ otherPurpose: e.target.value })}
              />
            </label>
          )}
          {error('flightPurpose')}
          <div className="wide">{contactFields}</div>
          <label data-field="accessNotes" className="wide">
            {tr('Hướng dẫn vào hiện trường', 'Site access instructions')} *
            <textarea
              className="ant-input"
              rows={2}
              maxLength={1000}
              placeholder={tr(
                'Ví dụ, đi cổng D1 và liên hệ bảo vệ trước 15 phút.',
                'For example, enter at gate D1 and call security 15 minutes ahead.',
              )}
              value={site.accessNotes ?? ''}
              onChange={(e) => patch({ accessNotes: e.target.value })}
            />
          </label>
          {error('accessNotes')}
          {reference && (
            <details className="wide od-attachment">
              <summary>
                {tr('Tệp khu vực (tùy chọn)', 'Site files (optional)')}
              </summary>
              {reference}
            </details>
          )}
        </div>
      </Card>
      <Card
        icon={<SafetyCertificateOutlined />}
        title={tr('Quyền giám sát khu vực', 'Monitoring authorization')}
      >
        <div className="ck-site">
          <p className="wide">
            {tr(
              'Chọn vai trò của bạn tại khu vực này. Quản lý có thể yêu cầu tài liệu xác minh.',
              'Select your role at the site. A manager may request proof.',
            )}
          </p>
          <strong className="wide">{auth.relationship} *</strong>
          <div
            className="wide od-roles"
            data-field="relationship"
            role="radiogroup"
            aria-label={auth.relationship}
          >
            {MONITORING_RELATIONSHIPS.map((k) => (
              <label key={k}>
                <input
                  type="radio"
                  name="site-relationship"
                  value={k}
                  checked={site.relationship === k}
                  onChange={() => patch({ relationship: k })}
                />
                {auth.relationships[k]}
              </label>
            ))}
          </div>
          {site.relationship === 'OTHER' && (
            <label className="wide">
              {auth.otherRelationshipLabel} *
              <input
                className="ant-input"
                value={site.otherRelationship ?? ''}
                maxLength={300}
                onChange={(e) => patch({ otherRelationship: e.target.value })}
              />
            </label>
          )}
          {error('relationship')}
          <div className="wide od-proof">{proof}</div>
          <label className="wide" data-field="authorized">
            <input
              type="checkbox"
              checked={!!site.authorized}
              onChange={(e) => patch({ authorized: e.target.checked })}
            />
            {tr(
              'Tôi xác nhận có quyền yêu cầu giám sát tại khu vực này.',
              'I am authorized to request monitoring of this area.',
            )}
          </label>
          {error('authorized')}
        </div>
      </Card>
    </>
  )
}
