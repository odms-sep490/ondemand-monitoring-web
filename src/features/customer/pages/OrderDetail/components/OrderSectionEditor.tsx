import { UploadOutlined } from '@ant-design/icons'
import { MONITORING_RELATIONSHIPS } from '../../../lib/createOrder/types'
import { Alert, Button, Input, Modal, Select } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../../../../../shared/i18n'
import { AttachmentsField } from '../../CreateOrder/components/AttachmentsField'
import { AreaFilesField } from '../../CreateOrder/components/AreaFilesField'
import type { CustomerOrderAttachment } from '../../../lib/createOrder/types'
import { orderSectionEditorMessages } from './OrderSectionEditor.messages'
import { monitoringAuthorizationMessages } from '../../CreateOrder/components/MonitoringAuthorizationSection.messages'
import '../../CreateOrder/components/MonitoringAuthorizationSection.css'
import {
  AUTHORIZATION_DOCUMENT_TYPES,
  type AuthorizationDocumentType,
} from '../../../lib/createOrder/types'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { customerApi, type ServiceOption } from '../../../api/customerApi'
import { ChecklistEditor } from '../../../components/checklist/ChecklistEditor'
import { checklistError } from '../../../lib/checklist/errors'
import { useOrderChecklistEdit } from '../../../lib/checklist/useOrderChecklistEdit'
import { localizeServiceName } from '../../../lib/i18n/serviceNames'
import { localizeTimeslot } from '../../../lib/i18n/timeslots'
import { suggestedTimeWindows } from '../../../lib/createOrder/customPreferredTime'
import type { OrderDetailView } from '../../../lib/orders/types'

export type EditableOrderSection =
  'general' | 'scope' | 'site' | 'result' | 'description'

/** Optional site file, sent in the shape of BE `OrderAuthorizationDocument`. */
type SiteDocument = {
  id: string
  documentType: AuthorizationDocumentType
  otherDocumentType?: string
  documentName: string
  notes: string
  fileName: string
  contentType: string
  sizeBytes: number
  dataUrl: string
}

function purposeMatches(input: string, labels: string[]) {
  const query = input.trim().toLowerCase()
  return labels.some((label) => label.toLowerCase().includes(query))
}

function emptyDocument(): SiteDocument {
  return {
    id: crypto.randomUUID(),
    documentType: 'OWNER_CONSENT',
    documentName: '',
    notes: '',
    fileName: '',
    contentType: '',
    sizeBytes: 0,
    dataUrl: '',
  }
}

const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_FILES = 10
const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('READ_FAILED'))
    reader.readAsDataURL(file)
  })
}

const Field = ({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) => (
  <label className="od-inline-edit-field">
    <span>{label}</span>
    {children}
  </label>
)

export function OrderSectionEditor({
  section,
  order,
  onCancel,
  onSaved,
}: {
  section: EditableOrderSection
  order: OrderDetailView
  onCancel: () => void
  onSaved: () => void
}) {
  const { t, lang } = useI18n(orderSectionEditorMessages)
  const general = section === 'general'
  const canChangeService =
    general && order.canEditChecklist && !order.checklistEditBlockedReason
  const [services, setServices] = useState<ServiceOption[]>([])
  const [serviceId, setServiceId] = useState(order.serviceId ?? '')
  const serviceChanged = Boolean(serviceId) && serviceId !== order.serviceId
  const checklist = useOrderChecklistEdit(order, serviceChanged, serviceId)
  useEffect(() => {
    if (!canChangeService) return
    const controller = new AbortController()
    customerApi
      .listServices(controller.signal)
      .then(setServices)
      .catch(() => setServices([]))
    return () => controller.abort()
  }, [canChangeService])
  const serviceOptions = services.map((service) => ({
    value: service.id,
    label: localizeServiceName(service.id, lang, service.name),
  }))
  if (order.serviceId && !services.some((service) => service.id === order.serviceId))
    serviceOptions.unshift({
      value: order.serviceId,
      label: localizeServiceName(order.serviceId, lang, order.serviceName ?? order.serviceId),
    })
  const [draft, setDraft] = useState<Record<string, string | boolean>>({
    preferredDateFrom: order.dateFrom ?? '',
    preferredDateTo: order.dateTo ?? '',
    startTime: order.timeStart?.slice(0, 5) ?? '',
    endTime: order.timeEnd?.slice(0, 5) ?? '',
    flightPurpose: order.flightPurpose && !['SURVEY_MONITORING', 'AGRICULTURE', 'CONSTRUCTION_MONITORING', 'INDUSTRIAL_INSPECTION', 'AREA_MONITORING', 'FOREST_MONITORING'].includes(order.flightPurpose) ? 'OTHER' : order.flightPurpose ?? 'SURVEY_MONITORING',
    otherFlightPurpose: order.flightPurpose && !['SURVEY_MONITORING', 'AGRICULTURE', 'CONSTRUCTION_MONITORING', 'INDUSTRIAL_INSPECTION', 'AREA_MONITORING', 'FOREST_MONITORING'].includes(order.flightPurpose) ? order.flightPurpose : '',
    altitudeM: order.altitudeM?.toString() ?? '',
    siteContactName: order.siteContactName ?? '',
    siteContactPhone: order.siteContactPhone ?? '',
    accessNotes: order.accessNotes ?? '',
    monitoringRelationship: order.monitoringRelationship ?? '',
    dataRetentionDays: '30',
    description: order.description ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [files, setFiles] = useState<SiteDocument[]>([])
  const [attachments, setAttachments] = useState<CustomerOrderAttachment[]>([])
  const [areaFiles, setAreaFiles] = useState<CustomerOrderAttachment[]>([])
  const fileInput = useRef<HTMLInputElement | null>(null)
  const [removedDocumentIds, setRemovedDocumentIds] = useState<string[]>([])
  const [removedAreaFileNames, setRemovedAreaFileNames] = useState<string[]>([])
  const existingFiles = order.monitoringAuthorizationDocuments.filter(
    (file) => !removedDocumentIds.includes(file.id),
  )
  const existingAreaFileNames = (order.areaFileNames ?? []).filter(
    (name) => !removedAreaFileNames.includes(name),
  )
  const set = (key: string, value: string | boolean) =>
    setDraft((current) => ({ ...current, [key]: value }))
  const text = (key: string) => String(draft[key] ?? '')

  const { t: az } = useI18n(monitoringAuthorizationMessages)
  const [purposeSearch, setPurposeSearch] = useState('')
  const [docModalOpen, setDocModalOpen] = useState(false)
  const [docDraft, setDocDraft] = useState<SiteDocument>(() => emptyDocument())
  const [docError, setDocError] = useState<string | null>(null)

  function openDocModal() {
    setDocDraft(emptyDocument())
    setDocError(null)
    setDocModalOpen(true)
  }

  async function pickDocFile(file?: File) {
    if (!file) return
    if (!ACCEPTED_TYPES.includes(file.type)) return setDocError(t.badFileType)
    if (file.size > MAX_FILE_BYTES) return setDocError(t.fileTooBig)
    try {
      const dataUrl = await readAsDataUrl(file)
      setDocDraft((current) => ({
        ...current,
        fileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        dataUrl,
        documentName: current.documentName.trim() || file.name,
      }))
      setDocError(null)
    } catch {
      setDocError(t.readError)
    }
  }

  function saveDoc() {
    if (!docDraft.dataUrl) return setDocError(t.chooseFileFirst)
    if (existingFiles.length + files.length >= MAX_FILES)
      return setDocError(t.tooManyFiles)
    setFiles((current) => [
      ...current,
      {
        ...docDraft,
        otherDocumentType: docDraft.documentType === 'OTHER'
          ? docDraft.otherDocumentType?.trim()
          : undefined,
        documentName: docDraft.documentName.trim() || docDraft.fileName,
        notes: docDraft.notes.trim(),
      },
    ])
    setDocModalOpen(false)
  }

  async function save() {
    if (general && (!text('startTime') || !text('endTime') || text('endTime') <= text('startTime'))) {
      setError(lang === 'vi' ? 'Giờ kết thúc phải sau giờ bắt đầu.' : 'End time must be after start time.')
      return
    }
    const start = text('preferredDateFrom')
    const end = text('preferredDateTo')
    if (section === 'general' && start && end && end < start) {
      setError(t.endBeforeStart)
      return
    }
    if (
      section === 'scope' &&
      text('flightPurpose') === 'OTHER' &&
      !text('otherFlightPurpose').trim()
    ) {
      setError(t.otherPurposeRequired)
      return
    }
    if (serviceChanged && !checklist.valid) {
      setError(checklist.validation ?? t.checklistNotReady)
      return
    }
    setBusy(true)
    setError('')
    if (serviceChanged) {
      try {
        await customerApi.updateOrderChecklist(order.id, checklist.serializeUpdate())
      } catch (cause) {
        setError(checklistError(cause))
        setBusy(false)
        return
      }
    }
    const keys: Record<EditableOrderSection, string[]> = {
      general: [
        'preferredDateFrom',
        'preferredDateTo',
        'startTime',
        'endTime',
      ],
      scope: [
        'flightPurpose',
        'altitudeM',
      ],
      site: [
        'siteContactName',
        'siteContactPhone',
        'accessNotes',
        'monitoringRelationship',
      ],
      result: [],
      description: ['description'],
    }
    const numeric = new Set([
      'altitudeM',
      'dataRetentionDays',
    ])
    const arrays = new Set<string>()
    const omitWhenBlank = new Set([
      'monitoringRelationship',
      'preferredDateFrom',
      'preferredDateTo',
    ])
    const body: Record<string, unknown> = {}
    for (const key of keys[section]) {
      const value = draft[key]
      if (key === 'flightPurpose') {
        body.flightPurpose = value === 'OTHER' ? text('otherFlightPurpose').trim() : value
        continue
      }
      if (omitWhenBlank.has(key) && value === '') continue
      if (numeric.has(key)) body[key] = value === '' ? null : Number(value)
      else if (arrays.has(key))
        body[key] = String(value)
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      else body[key] = value
    }
    if (section === 'site' && files.length > 0) {
      body.monitoringAuthorizationDocuments = files
    }
    if (section === 'site' && areaFiles.length > 0) {
      body.areaFiles = areaFiles
    }
    if (section === 'site' && removedAreaFileNames.length > 0) {
      body.removedAreaFileNames = removedAreaFileNames
    }
    if (section === 'site' && removedDocumentIds.length > 0) {
      body.removedAuthorizationDocumentIds = removedDocumentIds
    }
    if (section === 'description' && attachments.length > 0) {
      body.customerAttachments = attachments
    }
    if (
      general &&
      body.preferredDateFrom === (order.dateFrom ?? undefined) &&
      body.preferredDateTo === (order.dateTo ?? undefined) &&
      body.startTime === order.timeStart?.slice(0, 5) &&
      body.endTime === order.timeEnd?.slice(0, 5)
    ) {
      // Only the service changed; nothing left to PATCH.
      if (serviceChanged) return onSaved()
    }
    try {
      await apiRequest(`/api/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        body: { ...body, baseScopeRevisionId: order.scopeRevisionId },
      })
      onSaved()
    } catch (cause) {
      setError(lang !== 'vi' && cause instanceof Error ? cause.message : t.saveFailed)
      setBusy(false)
    }
  }

  return (
    <div className="od-inline-editor">
      {section === 'general' && (
        <>
          {canChangeService ? (
            <Field label={t.service}>
              <Select
                className="od-inline-select"
                value={serviceId || undefined}
                onChange={(value: string) => setServiceId(value)}
                options={serviceOptions}
                disabled={busy}
                showSearch
                optionFilterProp="label"
              />
            </Field>
          ) : null}
          <Field label={t.dateFrom}>
            <Input
              type="date"
              value={text('preferredDateFrom')}
              onChange={(e) => set('preferredDateFrom', e.target.value)}
            />
          </Field>
          <Field label={t.dateTo}>
            <Input
              type="date"
              value={text('preferredDateTo')}
              onChange={(e) => set('preferredDateTo', e.target.value)}
            />
          </Field>
          <div
            role="group"
            aria-label={lang === 'vi' ? 'Chọn nhanh khung giờ' : 'Quick time windows'}
            style={{ display: 'flex', flexWrap: 'wrap', gap: 8, gridColumn: '1 / -1' }}
          >
            {suggestedTimeWindows.map((slot) => {
              const selected = text('startTime') === slot.startTime && text('endTime') === slot.endTime
              return (
                <Button
                  key={slot.id}
                  htmlType="button"
                  type={selected ? 'primary' : 'default'}
                  aria-pressed={selected}
                  onClick={() => {
                    set('startTime', slot.startTime)
                    set('endTime', slot.endTime)
                  }}
                >
                  {localizeTimeslot(slot, lang)}
                </Button>
              )
            })}
          </div>
          <Field label={lang === 'vi' ? 'Giờ bắt đầu' : 'Start time'}>
            <Input type="time" value={text('startTime')} onChange={(e) => set('startTime', e.target.value)} />
          </Field>
          <Field label={lang === 'vi' ? 'Giờ kết thúc' : 'End time'}>
            <Input type="time" value={text('endTime')} onChange={(e) => set('endTime', e.target.value)} />
          </Field>
          {serviceChanged ? (
            <section className="od-inline-checklist" aria-label={t.newChecklist}>
              <Alert type="info" showIcon message={t.serviceChangeHint} />
              <ChecklistEditor
                checklist={checklist}
                disabled={busy}
                variant="compact"
                quote
              />
            </section>
          ) : null}
        </>
      )}
      {section === 'scope' && (
        <>
          <Field label={t.flightPurpose}>
            <Select
              className="od-inline-select"
              showSearch
              value={text('flightPurpose')}
              searchValue={purposeSearch}
              onSearch={setPurposeSearch}
              placeholder={t.purposePlaceholder}
              notFoundContent={t.purposeTypeHint}
              filterOption={(input, option) =>
                option?.value === 'OTHER' ||
                String(option?.label ?? '')
                  .toLowerCase()
                  .includes(input.toLowerCase())
              }
              onSelect={(value: string) => {
                set('flightPurpose', value)
                if (value === 'OTHER' && purposeSearch.trim())
                  set('otherFlightPurpose', purposeSearch.trim().slice(0, 200))
                else if (value !== 'OTHER') set('otherFlightPurpose', '')
                setPurposeSearch('')
              }}
              options={[
                { value: 'SURVEY_MONITORING', label: t.optSurvey },
                { value: 'AGRICULTURE', label: t.optAgri },
                { value: 'CONSTRUCTION_MONITORING', label: t.optConstruction },
                { value: 'INDUSTRIAL_INSPECTION', label: t.optIndustrial },
                ...(purposeSearch.trim() &&
                !purposeMatches(purposeSearch, [
                  t.optSurvey,
                  t.optAgri,
                  t.optConstruction,
                  t.optIndustrial,
                ])
                  ? [{ value: 'OTHER', label: t.otherPurposeOption(purposeSearch.trim()) }]
                  : text('flightPurpose') === 'OTHER'
                    ? [{ value: 'OTHER', label: text('otherFlightPurpose') || t.optOther }]
                    : []),
              ]}
            />
          </Field>
          <Field label={t.altitude}>
            <Input
              type="number"
              min="10"
              max="120"
              value={text('altitudeM')}
              onChange={(e) => set('altitudeM', e.target.value)}
            />
          </Field>
        </>
      )}
      {section === 'site' && (
        <>
          <Field label={t.contact}>
            <Input
              value={text('siteContactName')}
              onChange={(e) => set('siteContactName', e.target.value)}
            />
          </Field>
          <Field label={t.phone}>
            <Input
              value={text('siteContactPhone')}
              onChange={(e) => set('siteContactPhone', e.target.value)}
            />
          </Field>
          <Field label={t.access}>
            <Input.TextArea
              rows={3}
              value={text('accessNotes')}
              onChange={(e) => set('accessNotes', e.target.value)}
            />
          </Field>
          <Field label={t.relationship}>
            <Select
              className="od-inline-select"
              value={text('monitoringRelationship')}
              onChange={(value) => set('monitoringRelationship', value)}
              options={[
                { value: '', label: '—' },
                ...MONITORING_RELATIONSHIPS.map((value) => ({ value, label: t.relationships[value] })),
                ...(order.monitoringRelationship === 'MANAGER_OR_SUPERVISOR'
                  ? [{ value: 'MANAGER_OR_SUPERVISOR', label: t.relationships.MANAGER_OR_SUPERVISOR }]
                  : []),
              ]}
            />
          </Field>
          <div className="od-inline-files od-inline-upload">
            <AreaFilesField files={areaFiles} onChange={setAreaFiles} />
            {existingAreaFileNames.length > 0 && (
              <ul>
                {existingAreaFileNames.map((name) => (
                  <li key={name}>
                    <span title={name}>{name}</span>
                    <button type="button" disabled={busy} aria-label={t.removeFile(name)}
                      onClick={() => setRemovedAreaFileNames((current) => [...current, name])}>
                      {t.removeSavedFile}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <section className="od-inline-files" aria-label={t.files}>
            <div>
              <strong>{t.files}</strong>
              <small>{t.filesHint}</small>
            </div>
            {existingFiles.length > 0 && (
              <ul>
                {existingFiles.map((file) => (
                  <li key={file.id}>
                    <span>{file.documentName || file.fileName}</span>
                    <button type="button" disabled={busy} aria-label={t.removeFile(file.documentName || file.fileName)}
                      onClick={() => setRemovedDocumentIds((current) => [...current, file.id])}>
                      {t.removeSavedFile}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {files.length > 0 && (
              <ul>
                {files.map((file) => (
                  <li key={file.id}>
                    <span>{file.fileName}</span>
                    <button
                      type="button"
                      aria-label={t.removeFile(file.fileName)}
                      onClick={() =>
                        setFiles((current) => current.filter((item) => item.id !== file.id))
                      }
                    >
                      {t.remove}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              disabled={existingFiles.length + files.length >= MAX_FILES}
              onClick={openDocModal}
            >
              {t.addFile}
            </Button>
            <Modal
              open={docModalOpen}
              centered
              destroyOnHidden
              width={520}
              title={t.addModalTitle}
              onCancel={() => setDocModalOpen(false)}
              footer={
                <div className="co-authz-modal-footer">
                  <Button onClick={() => setDocModalOpen(false)}>{t.cancel}</Button>
                  <Button type="primary" onClick={saveDoc}>
                    {t.addModalSave}
                  </Button>
                </div>
              }
            >
              <div className="co-authz-modal-form">
                <label className="co-authz-modal-field">
                  <span>{az.documentType}</span>
                  <select
                    className="co-input"
                    value={docDraft.documentType}
                    onChange={(event) =>
                      setDocDraft((current) => ({
                        ...current,
                        documentType: event.target.value as AuthorizationDocumentType,
                      }))
                    }
                  >
                    {AUTHORIZATION_DOCUMENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {az.documentTypes[type]}
                      </option>
                    ))}
                  </select>
                </label>
                {docDraft.documentType === 'OTHER' && (
                  <label className="co-authz-modal-field">
                    <span>{t.otherDocumentType}</span>
                    <input
                      className="co-input"
                      value={docDraft.otherDocumentType ?? ''}
                      maxLength={120}
                      onChange={(event) =>
                        setDocDraft((current) => ({ ...current, otherDocumentType: event.target.value }))
                      }
                    />
                  </label>
                )}
                <label className="co-authz-modal-field">
                  <span>{az.documentName}</span>
                  <input
                    className="co-input"
                    value={docDraft.documentName}
                    maxLength={160}
                    onChange={(event) =>
                      setDocDraft((current) => ({
                        ...current,
                        documentName: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="co-authz-modal-field">
                  <span>
                    {az.notes} <small>{az.optional}</small>
                  </span>
                  <input
                    className="co-input"
                    value={docDraft.notes}
                    maxLength={500}
                    onChange={(event) =>
                      setDocDraft((current) => ({
                        ...current,
                        notes: event.target.value,
                      }))
                    }
                  />
                </label>
                <div className="co-authz-modal-field">
                  <span>
                    {t.fileLabel} <b aria-hidden="true">*</b>
                  </span>
                  <input
                    ref={fileInput}
                    hidden
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={(event) => {
                      void pickDocFile(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                  <div className="co-authz-modal-upload">
                    <div className="co-authz-modal-upload-info">
                      <strong>{docDraft.fileName || az.noFile}</strong>
                      <span>
                        {docDraft.sizeBytes > 0
                          ? `${(docDraft.sizeBytes / 1024).toFixed(0)} KB`
                          : 'PDF, JPG, PNG'}
                      </span>
                    </div>
                    <Button
                      icon={<UploadOutlined />}
                      onClick={() => fileInput.current?.click()}
                    >
                      {docDraft.fileName ? az.replace : az.chooseFile}
                    </Button>
                  </div>
                  {docError ? (
                    <div className="ui-field-error" role="alert">
                      {docError}
                    </div>
                  ) : null}
                </div>
              </div>
            </Modal>
          </section>
        </>
      )}
      {section === 'result' && (
        <>
          <Field label={t.retention}>
            <Select
              className="od-inline-select"
              value={text('dataRetentionDays')}
              onChange={(value) => set('dataRetentionDays', value)}
              disabled
              options={[{ value: '30', label: t.days(30) }]}
            />
          </Field>
        </>
      )}
      {section === 'description' && (
        <>
          <Field label={t.description}>
            <Input.TextArea
              rows={5}
              maxLength={2000}
              value={text('description')}
              onChange={(e) => set('description', e.target.value)}
            />
          </Field>
          <div className="od-inline-files od-inline-upload">
            <AttachmentsField
              attachments={attachments}
              update={(field, value) => {
                if (field === 'attachments') setAttachments(value as CustomerOrderAttachment[])
              }}
            />
          </div>
        </>
      )}
      {error && (
        <Alert
          className="od-inline-error"
          type="error"
          showIcon
          message={error}
        />
      )}
      <div className="od-inline-actions">
        <Button onClick={onCancel}>{t.cancel}</Button>
        <Button type="primary" disabled={busy} onClick={() => void save()}>
          {busy ? t.saving : t.save}
        </Button>
      </div>
    </div>
  )
}
