import { useEffect, useState } from 'react'
import { Button, Modal } from 'antd'
import {
  DeleteOutlined,
  FormOutlined,
  PaperClipOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import type { CustomerQuoteSelection } from '../../../../../shared/api/checklistPricingApi'
import { Card, FormField } from '../../../components/common/ui'
import { useI18n } from '../../../../../shared/i18n'
import {
  type FlightPurpose,
  type FormErrors,
  type FormState,
  type UpdateField,
} from '../../../lib/createOrder/types'
import { AttachmentsField } from './AttachmentsField'
import { requestInfoPanelMessages } from './RequestInfoPanel.messages'
import './RequestInfoPanel.css'

const DESCRIPTION_MAX = 2000
const FLIGHT_PURPOSE_OPTIONS = [
  'SURVEY_MONITORING',
  'CONSTRUCTION_MONITORING',
  'INDUSTRIAL_INSPECTION',
  'AREA_MONITORING',
  'FOREST_MONITORING',
  'OTHER',
] as const satisfies readonly FlightPurpose[]
type Props = {
  selection?: CustomerQuoteSelection | null
  form: FormState
  errors: FormErrors
  update: UpdateField
}

export function RequestInfoPanel({ form, errors, update }: Props) {
  const { t, lang } = useI18n(requestInfoPanelMessages)
  const [attachmentsOpen, setAttachmentsOpen] = useState(false)
  const [purposeExpanded, setPurposeExpanded] = useState(false)
  useEffect(() => {
    const open = () => setPurposeExpanded(true)
    window.addEventListener('mimi:choose-flight-purpose', open)
    return () => window.removeEventListener('mimi:choose-flight-purpose', open)
  }, [])

  return (
    <Card icon={<FormOutlined />} title={t.cardTitle}>
      <div className="co-mt">
        <FormField
          id="co-flight-purpose"
          label={t.flightPurposeLabel}
          required
          error={errors.flightPurpose}
        >
          <select
            id="co-flight-purpose"
            className="co-input"
            required
            aria-invalid={Boolean(errors.flightPurpose)}
            aria-describedby={
              errors.flightPurpose ? 'co-flight-purpose-error' : undefined
            }
            value={form.flightPurpose}
            size={purposeExpanded && !form.flightPurpose ? FLIGHT_PURPOSE_OPTIONS.length + 1 : 1}
            onBlur={() => setPurposeExpanded(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setPurposeExpanded(false)
            }}
            onChange={(e) => {
              setPurposeExpanded(false)
              update('flightPurpose', e.target.value as FlightPurpose | '')
            }}
          >
            <option value="">{t.flightPurposePlaceholder}</option>
            {FLIGHT_PURPOSE_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {t.flightPurposes[p]}
              </option>
            ))}
          </select>
        </FormField>
        {form.flightPurpose === 'OTHER' ? (
          <div className="co-conditional-field">
            <FormField
              id="co-other-flight-purpose"
              label={t.otherFlightPurposeLabel}
              required
              error={errors.otherFlightPurpose}
            >
              <input
                id="co-other-flight-purpose"
                className="co-input"
                maxLength={200}
                value={form.otherFlightPurpose}
                placeholder={t.otherFlightPurposePlaceholder}
                onChange={(e) => update('otherFlightPurpose', e.target.value)}
              />
            </FormField>
          </div>
        ) : null}
      </div>
      <div className="co-mt">
        <FormField id="co-desc" label={t.descriptionLabel}>
          <textarea
            id="co-desc"
            className="co-input"
            rows={3}
            maxLength={DESCRIPTION_MAX}
            value={form.description}
            placeholder={t.descriptionPlaceholder}
            onChange={(e) => update('description', e.target.value)}
          />
        </FormField>
        <div className="co-counter">
          {form.description.length} / {DESCRIPTION_MAX}
        </div>
      </div>

      <div className="co-req-att-wrap">
        <button
          type="button"
          className="co-req-att-trigger"
          onClick={() => setAttachmentsOpen(true)}
        >
          <span className="co-req-att-trigger-left">
            <PaperClipOutlined aria-hidden="true" />
            <strong>{t.attachmentsTitle}</strong>
            {form.attachments.length > 0 && (
              <span className="co-req-att-count">
                {t.attachmentsCount(form.attachments.length)}
              </span>
            )}
          </span>
          <span className="co-req-att-plus" aria-hidden="true">
            <PlusOutlined />
          </span>
        </button>

        {form.attachments.length > 0 && (
          <ul className="co-req-att-chips">
            {form.attachments.map((att) => (
              <li key={att.id} className="co-req-att-chip">
                {att.dataUrl?.startsWith('data:image/') ? (
                  <img
                    src={att.dataUrl}
                    alt=""
                    className="co-req-att-chip-thumb"
                  />
                ) : (
                  <PaperClipOutlined aria-hidden="true" />
                )}
                <span className="co-req-att-chip-name" title={att.fileName}>
                  {att.fileName}
                </span>
                <button
                  type="button"
                  className="co-req-att-chip-del"
                  aria-label={
                    lang === 'en' ? `Remove ${att.fileName}` : `Xóa ${att.fileName}`
                  }
                  onClick={() =>
                    update(
                      'attachments',
                      form.attachments.filter((item) => item.id !== att.id),
                    )
                  }
                >
                  <DeleteOutlined />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={attachmentsOpen}
        centered
        destroyOnHidden
        width={540}
        title={t.attachmentsTitle}
        onCancel={() => setAttachmentsOpen(false)}
        footer={
          <Button type="primary" onClick={() => setAttachmentsOpen(false)}>
            {lang === 'en' ? 'Done' : 'Xong'}
          </Button>
        }
      >
        <div className="co-req-att-modal-body">
          <AttachmentsField attachments={form.attachments} update={update} />
        </div>
      </Modal>
    </Card>
  )
}
