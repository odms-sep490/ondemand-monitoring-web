import {
  ControlOutlined,
  DeleteOutlined,
  FileOutlined,
} from '@ant-design/icons'
import { Button, Modal } from 'antd'
import { useState, type ReactNode } from 'react'

import { Card, FormField } from '../../../components/common/ui'
import { useI18n } from '../../../../../shared/i18n'
import type { ParsedArea } from '../../../lib/createOrder/areaFile'
import type {
  FormErrors,
  FormState,
  UpdateField,
} from '../../../lib/createOrder/types'
import { ALTITUDE_MAX, ALTITUDE_MIN } from '../../../lib/createOrder/validators'
import { AreaFilesField } from './AreaFilesField'
import { siteDetailsPanelMessages } from './SiteDetailsPanel.messages'

const ACCESS_NOTES_MAX = 1000

/** Keeps required on-site contact fields visible throughout the form. */
function OpenSection({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section className="co-fold is-open">
      <div className="co-fold-head co-fold-head-static">
        <span>
          <strong>{title}</strong>
          {hint && <small>{hint}</small>}
        </span>
      </div>
      <div className="co-fold-body">{children}</div>
    </section>
  )
}

type Props = {
  form: FormState
  errors: FormErrors
  update: UpdateField
}

export function SiteDetailsPanel({ form, errors, update }: Props) {
  const { t, lang } = useI18n(siteDetailsPanelMessages)
  const [filesModalOpen, setFilesModalOpen] = useState(false)

  function applyParsed(area: ParsedArea) {
    update('latitude', area.latitude.toFixed(7))
    update('longitude', area.longitude.toFixed(7))
    update('radiusM', area.radiusM)
    update('normalizedAddress', '')
    update('locationSource', 'file')
    update('locationConfirmedAt', '')
    update('locationStatus', 'stale')
  }

  return (
    <Card
      icon={<ControlOutlined />}
      title={t.cardTitle}
      className="co-site-details-card"
    >
      <FormField
        id="co-altitude"
        label={t.altitudeLabel}
        required
        error={errors.altitudeM}
      >
        <input
          id="co-altitude"
          className="co-input"
          type="number"
          inputMode="decimal"
          min={ALTITUDE_MIN}
          max={ALTITUDE_MAX}
          value={Number.isFinite(form.altitudeM) ? form.altitudeM : ''}
          onChange={(e) =>
            update(
              'altitudeM',
              e.target.value === '' ? Number.NaN : Number(e.target.value),
            )
          }
        />
        {!errors.altitudeM && <div className="co-help">{t.altitudeHint}</div>}
      </FormField>
      <OpenSection
        title={t.contactSection}
        hint={t.contactHint}
      >
        <div className="co-two co-mt">
          <FormField
            id="co-contact-name"
            label={t.contactNameLabel}
            required
            error={errors.siteContactName}
          >
            <input
              id="co-contact-name"
              className="co-input"
              maxLength={120}
              value={form.siteContactName}
              placeholder={t.contactNamePlaceholder}
              onChange={(e) => update('siteContactName', e.target.value)}
            />
          </FormField>
          <FormField
            id="co-contact-phone"
            label={t.contactPhoneLabel}
            required
            error={errors.siteContactPhone}
          >
            <input
              id="co-contact-phone"
              className="co-input"
              type="tel"
              maxLength={20}
              value={form.siteContactPhone}
              placeholder={t.contactPhonePlaceholder}
              onChange={(e) => update('siteContactPhone', e.target.value)}
            />
          </FormField>
        </div>
        <div className="co-mt">
          <FormField
            id="co-access-notes"
            label={t.accessNotesLabel}
            required
            error={errors.accessNotes}
          >
            <textarea
              id="co-access-notes"
              className="co-input"
              rows={2}
              maxLength={ACCESS_NOTES_MAX}
              value={form.accessNotes}
              placeholder={t.accessNotesPlaceholder}
              onChange={(e) => update('accessNotes', e.target.value)}
            />
          </FormField>
          <div className="co-counter">
            {form.accessNotes.length} / {ACCESS_NOTES_MAX}
          </div>
        </div>
      </OpenSection>
      <div className="co-fold co-site-files-trigger-wrap">
        <button
          type="button"
          className="co-fold-head"
          onClick={() => setFilesModalOpen(true)}
        >
          <span className="co-site-files-trigger-title">
            <strong>{t.filesSection}</strong>
            {form.areaFiles.length > 0 && (
              <span className="co-site-files-count">
                {form.areaFiles.length}{' '}
                {lang === 'en'
                  ? form.areaFiles.length === 1
                    ? 'file'
                    : 'files'
                  : 'tệp'}
              </span>
            )}
          </span>
          <span className="co-fold-chevron" aria-hidden="true">
            +
          </span>
        </button>
        {form.areaFiles.length > 0 && (
          <ul className="co-site-files-chips">
            {form.areaFiles.map((file) => (
              <li key={file.id} className="co-site-file-chip">
                <FileOutlined aria-hidden="true" />
                <span className="co-site-file-chip-name" title={file.fileName}>
                  {file.fileName}
                </span>
                <button
                  type="button"
                  className="co-site-file-chip-del"
                  aria-label={lang === 'en' ? `Remove ${file.fileName}` : `Xóa ${file.fileName}`}
                  onClick={() =>
                    update(
                      'areaFiles',
                      form.areaFiles.filter((item) => item.id !== file.id),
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
        open={filesModalOpen}
        centered
        destroyOnHidden
        width={540}
        title={t.filesSection}
        onCancel={() => setFilesModalOpen(false)}
        footer={
          <Button type="primary" onClick={() => setFilesModalOpen(false)}>
            {lang === 'en' ? 'Done' : 'Xong'}
          </Button>
        }
      >
        <div className="co-site-files-modal-body">
          <AreaFilesField
            files={form.areaFiles}
            onChange={(files) => update('areaFiles', files)}
            onParsed={applyParsed}
          />
        </div>
      </Modal>
    </Card>
  )
}
