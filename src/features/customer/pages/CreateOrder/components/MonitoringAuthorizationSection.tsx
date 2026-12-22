import { Button, Checkbox, Modal, Radio } from 'antd'
import {
  DeleteOutlined,
  EditOutlined,
  FilePdfOutlined,
  FileImageOutlined,
  FileOutlined,
  SafetyOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { useRef, useState, type ReactNode } from 'react'

import { Card } from '../../../components/common/ui'

import { useI18n } from '../../../../../shared/i18n'
import { monitoringAuthorizationMessages } from './MonitoringAuthorizationSection.messages'
import './MonitoringAuthorizationSection.css'
import { useGuide } from './guidance'
import { guidanceMessages } from './guidance.messages'

import {
  AUTHORIZATION_DOCUMENT_TYPES,
  MONITORING_RELATIONSHIPS,
  type AuthorizationDocumentType,
  type FormErrors,
  type FormState,
  type MonitoringAuthorizationDocument,
  type UpdateField,
} from '../../../lib/createOrder/types'

const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_DOCUMENTS = 10
const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

function readDataUrl(file: File, readError: string) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error(readError))
    reader.readAsDataURL(file)
  })
}

function newDocument(): MonitoringAuthorizationDocument {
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

function formatBytes(sizeBytes: number): string {
  if (!sizeBytes || sizeBytes <= 0) return ''
  if (sizeBytes < 1024) return `${sizeBytes} B`
  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, '')} MB`
}

function fileBadgeType(contentType: string, fileName: string) {
  const mime = contentType.toLowerCase()
  const lower = fileName.toLowerCase()
  if (mime.includes('pdf') || lower.endsWith('.pdf')) return 'pdf'
  if (
    mime.startsWith('image/') ||
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg')
  ) {
    return 'image'
  }
  return 'doc'
}

export function MonitoringAuthorizationSection({
  form,
  errors,
  update,
  footer,
}: {
  form: FormState
  errors: FormErrors
  update: UpdateField
  footer?: ReactNode
}) {
  const { t, lang } = useI18n(monitoringAuthorizationMessages)
  const { t: g } = useI18n(guidanceMessages)
  const { guide, toast } = useGuide()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<MonitoringAuthorizationDocument>(() =>
    newDocument(),
  )
  const [modalError, setModalError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const documents = form.monitoringAuthorizationDocuments

  function openAddModal() {
    setEditingId(null)
    setDraft(newDocument())
    setModalError(null)
    setModalOpen(true)
  }

  function openEditModal(document: MonitoringAuthorizationDocument) {
    setEditingId(document.id)
    setDraft({ ...document })
    setModalError(null)
    setModalOpen(true)
  }

  function closeModal() {
    setModalOpen(false)
    setEditingId(null)
    setModalError(null)
  }

  async function selectDraftFile(file?: File) {
    if (!file) return
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setModalError(t.unsupportedType)
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setModalError(t.tooLarge)
      return
    }
    try {
      const dataUrl = await readDataUrl(file, t.readError)
      setDraft((current) => ({
        ...current,
        fileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        dataUrl,
        documentName: current.documentName.trim() || file.name,
      }))
      setModalError(null)
    } catch (cause) {
      setModalError(cause instanceof Error ? cause.message : t.readError)
    }
  }

  function saveDraft() {
    if (!draft.fileName || !draft.dataUrl) {
      setModalError(
        lang === 'en'
          ? 'Please choose a PDF, JPG or PNG file before saving.'
          : 'Vui lòng chọn tệp PDF, JPG hoặc PNG trước khi lưu.',
      )
      return
    }
    const normalized: MonitoringAuthorizationDocument = {
      ...draft,
      documentName: draft.documentName.trim() || draft.fileName,
      notes: draft.notes.trim(),
    }
    if (editingId) {
      update(
        'monitoringAuthorizationDocuments',
        documents.map((item) => (item.id === editingId ? normalized : item)),
      )
    } else {
      update('monitoringAuthorizationDocuments', [...documents, normalized])
    }
    closeModal()
  }

  const modalTitle = editingId
    ? lang === 'en'
      ? 'Edit authorization document'
      : 'Chỉnh sửa tài liệu xác nhận'
    : lang === 'en'
      ? 'Add authorization document'
      : 'Thêm tài liệu xác nhận quyền giám sát'

  const saveLabel = editingId
    ? lang === 'en'
      ? 'Save changes'
      : 'Lưu thay đổi'
    : lang === 'en'
      ? 'Add document'
      : 'Thêm tài liệu'

  const cancelLabel = lang === 'en' ? 'Cancel' : 'Hủy'

  return (
    <Card
      icon={<SafetyOutlined />}
      title={t.title}
      className="co-authz co-site-authorization-card"
    >
      <p className="co-authz-intro">{t.intro}</p>

      <fieldset
        className="co-authz-fieldset"
        aria-invalid={Boolean(errors.monitoringRelationship)}
      >
        <legend>
          {t.relationship} <span aria-hidden="true">*</span>
        </legend>
        <div className="co-authz-relationships">
          {(form.monitoringRelationship === 'MANAGER_OR_SUPERVISOR'
            ? [...MONITORING_RELATIONSHIPS, form.monitoringRelationship] as const
            : MONITORING_RELATIONSHIPS).map((relationship) => (
            <Radio
              key={relationship}
              name="monitoring-relationship"
              required={relationship === MONITORING_RELATIONSHIPS[0]}
              aria-invalid={Boolean(errors.monitoringRelationship)}
              aria-describedby={
                errors.monitoringRelationship
                  ? 'co-monitoring-relationship-error'
                  : undefined
              }
              checked={form.monitoringRelationship === relationship}
              onChange={() => update('monitoringRelationship', relationship)}
            >
              {t.relationships[relationship]}
            </Radio>
          ))}
        </div>
        {errors.monitoringRelationship ? (
          <div
            id="co-monitoring-relationship-error"
            className="ui-field-error"
            role="alert"
          >
            {errors.monitoringRelationship}
          </div>
        ) : null}
        {form.monitoringRelationship === 'OTHER' ? (
          <label className="co-authz-other">
            <span>
              {t.otherRelationshipLabel} <b aria-hidden="true">*</b>
            </span>
            <input
              className="co-input"
              value={form.otherMonitoringRelationship}
              maxLength={200}
              placeholder={t.otherRelationshipPlaceholder}
              aria-invalid={Boolean(errors.otherMonitoringRelationship)}
              aria-describedby={
                errors.otherMonitoringRelationship
                  ? 'co-other-relationship-error'
                  : undefined
              }
              onChange={(event) =>
                update('otherMonitoringRelationship', event.target.value)
              }
            />
            {errors.otherMonitoringRelationship ? (
              <span id="co-other-relationship-error" className="ui-field-error">
                {errors.otherMonitoringRelationship}
              </span>
            ) : null}
          </label>
        ) : null}
      </fieldset>

      <div className="co-authz-docs-head">
        <div>
          <strong>{t.docsTitle}</strong>
          <span>{t.docsHint}</span>
        </div>
        <Button
          size="small"
          onClick={() => (documents.length >= MAX_DOCUMENTS ? guide(g.maxDocuments) : openAddModal())}
        >
          {t.addDocument}
        </Button>
      </div>

      {documents.length > 0 ? (
        <ul className="co-authz-doc-chips">
          {documents.map((document) => {
            const badge = fileBadgeType(
              document.contentType,
              document.fileName,
            )
            const sizeLabel = formatBytes(document.sizeBytes)
            return (
              <li className="co-authz-doc-chip" key={document.id}>
                <span
                  className={`co-authz-doc-icon is-${badge}`}
                  aria-hidden="true"
                >
                  {badge === 'pdf' ? (
                    <FilePdfOutlined />
                  ) : badge === 'image' ? (
                    <FileImageOutlined />
                  ) : (
                    <FileOutlined />
                  )}
                </span>
                <div className="co-authz-doc-info">
                  <strong title={document.documentName || document.fileName}>
                    {document.documentName || document.fileName}
                  </strong>
                  <span>
                    {t.documentTypes[document.documentType] ??
                      t.documentTypes.OTHER}
                    {sizeLabel ? ` · ${sizeLabel}` : ''}
                  </span>
                </div>
                <div className="co-authz-doc-actions">
                  <button
                    type="button"
                    className="co-authz-doc-btn"
                    title={lang === 'en' ? 'Edit' : 'Chỉnh sửa'}
                    aria-label={lang === 'en' ? 'Edit' : 'Chỉnh sửa'}
                    onClick={() => openEditModal(document)}
                  >
                    <EditOutlined />
                  </button>
                  <button
                    type="button"
                    className="co-authz-doc-btn is-danger"
                    title={t.remove}
                    aria-label={t.remove}
                    onClick={() =>
                      update(
                        'monitoringAuthorizationDocuments',
                        documents.filter((item) => item.id !== document.id),
                      )
                    }
                  >
                    <DeleteOutlined />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}

      {errors.monitoringAuthorizationDocuments ? (
        <div className="ui-field-error">
          {errors.monitoringAuthorizationDocuments}
        </div>
      ) : null}

      <Checkbox
        className="co-authz-confirm"
        checked={form.monitoringAuthorizationConfirmed}
        onChange={(event) =>
          update('monitoringAuthorizationConfirmed', event.target.checked)
        }
      >
        {t.confirm}
      </Checkbox>
      {errors.monitoringAuthorizationConfirmed ? (
        <div className="ui-field-error">
          {errors.monitoringAuthorizationConfirmed}
        </div>
      ) : null}
      {footer}

      <Modal
        open={modalOpen}
        centered
        destroyOnHidden
        width={520}
        title={modalTitle}
        onCancel={closeModal}
        footer={
          <div className="co-authz-modal-footer">
            <Button onClick={closeModal}>{cancelLabel}</Button>
            <Button type="primary" onClick={saveDraft}>
              {saveLabel}
            </Button>
          </div>
        }
      >
        <div className="co-authz-modal-form">
          <label className="co-authz-modal-field">
            <span>{t.documentType}</span>
            <select
              className="co-input"
              value={draft.documentType}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  documentType: event.target.value as AuthorizationDocumentType,
                }))
              }
            >
              {AUTHORIZATION_DOCUMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t.documentTypes[type]}
                </option>
              ))}
            </select>
          </label>

          <label className="co-authz-modal-field">
            <span>{t.documentName}</span>
            <input
              className="co-input"
              value={draft.documentName}
              maxLength={160}
              placeholder={
                lang === 'en'
                  ? 'e.g. Owner consent letter'
                  : 'VD: Văn bản chấp thuận khu A'
              }
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  documentName: event.target.value,
                }))
              }
            />
          </label>

          <label className="co-authz-modal-field">
            <span>
              {t.notes} <small>{t.optional}</small>
            </span>
            <input
              className="co-input"
              value={draft.notes}
              maxLength={500}
              placeholder={
                lang === 'en'
                  ? 'Additional note for manager review'
                  : 'Ghi chú thêm cho quản lý khi xác minh'
              }
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
            />
          </label>

          <div className="co-authz-modal-field">
            <span>
              {lang === 'en' ? 'Attachment file' : 'Tệp tài liệu'}{' '}
              <b aria-hidden="true">*</b>
            </span>
            <input
              aria-label={t.fileAria(documents.length + 1)}
              ref={fileInputRef}
              hidden
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(event) => {
                void selectDraftFile(event.target.files?.[0])
                event.target.value = ''
              }}
            />
            <div className="co-authz-modal-upload">
              <div className="co-authz-modal-upload-info">
                <strong>{draft.fileName || t.noFile}</strong>
                <span>
                  {draft.sizeBytes > 0
                    ? formatBytes(draft.sizeBytes)
                    : 'PDF, JPG, PNG'}
                </span>
              </div>
              <Button
                icon={<UploadOutlined />}
                onClick={() => fileInputRef.current?.click()}
              >
                {draft.fileName ? t.replace : t.chooseFile}
              </Button>
            </div>
            {modalError ? (
              <div className="ui-field-error" role="alert">
                {modalError}
              </div>
            ) : null}
          </div>
        </div>
      </Modal>
      {toast}
    </Card>
  )
}
