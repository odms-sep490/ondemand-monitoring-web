import { useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  List,
  message,
  Tag,
} from 'antd'
import {
  CloseOutlined,
  CloudUploadOutlined,
  DownloadOutlined,
  SaveOutlined,
  FileWordOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../shared/i18n'
import {
  contractTemplateApi as api,
  type ContractTemplate,
  type TemplateDetails,
} from '../../../../contract/contractTemplateApi'
import { templateMessages } from '../../../../contract/contractTemplate.messages'
import '../../../../contract/contractTemplate.css'

type Editor = ContractTemplate | 'new'
type Values = TemplateDetails & { activate?: boolean }

function validFile(file: File) {
  return (
    /\.docx$/i.test(file.name) && file.size > 0 && file.size <= 10 * 1024 * 1024
  )
}

export function ContractTemplateTab() {
  const { t, lang } = useI18n(templateMessages)
  const { data, loading, error, reload } = useApiQuery(api.list, [])
  const [editor, setEditor] = useState<Editor>()
  const [file, setFile] = useState<File>()
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [toast, context] = message.useMessage()
  const active = data?.find((item) => item.status === 'ACTIVE')
  const date = (value: string) =>
    new Date(value).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB')

  function open(item?: Editor) {
    setFailure('')
    setDragging(false)
    setFile(undefined)
    setEditor(item)
  }

  async function run(action: () => Promise<unknown>, download = false) {
    if (busy) return
    setFailure('')
    setBusy(true)
    try {
      await action()
      if (!download) {
        open()
        void toast.success(t.saved)
        reload()
      }
    } catch (cause) {
      const status = (cause as { status?: number })?.status
      if (status === 409) {
        open()
        setFailure(t.changed)
        reload()
      } else
        setFailure(
          download || status === 503
            ? t.error
            : status === 400
              ? t.invalid
              : t.failed,
        )
    } finally {
      setBusy(false)
    }
  }

  function selectFile(next?: File) {
    setDragging(false)
    setFile(next)
    setFailure(next && !validFile(next) ? t.invalid : '')
  }

  function submit(values: Values) {
    const details = {
      name: values.name.trim(),
      description: values.description,
      changeNote: values.changeNote,
    }
    if (editor && editor !== 'new') return run(() => api.edit(editor, details))
    if (!file || !validFile(file)) {
      setFailure(t.invalid)
      return
    }
    return run(() => api.upload(details, file, !!values.activate))
  }

  const actions = (item: ContractTemplate) => (
    <Space wrap size="small" className="tpl-actions">
      <Button
        disabled={busy}
        icon={<DownloadOutlined />}
        onClick={() => run(() => api.download(item.id), true)}
      >
        {t.download}
      </Button>
      {item.status === 'DRAFT' && (
        <Button disabled={busy} onClick={() => open(item)}>
          {t.edit}
        </Button>
      )}
      {item.status !== 'ARCHIVED' && (
        <Popconfirm
          title={item.status === 'DRAFT' ? t.confirmActivate : t.confirmArchive}
          okText={item.status === 'DRAFT' ? t.activate : t.archive}
          cancelText={t.cancel}
          onConfirm={() =>
            run(() =>
              api.change(
                item,
                item.status === 'DRAFT' ? 'activate' : 'archive',
              ),
            )
          }
        >
          <Button type="text" disabled={busy} danger={item.status === 'ACTIVE'}>
            {item.status === 'DRAFT' ? t.activate : t.archive}
          </Button>
        </Popconfirm>
      )}
    </Space>
  )

  return (
    <section className="odm-template-admin">
      {context}
      <div className="tpl-toolbar">
        <h3>
          {t.history}
          {data && !error && <span>{data.length}</span>}
        </h3>
        <Button
          type="primary"
          disabled={busy || !!error || loading}
          icon={<UploadOutlined />}
          onClick={() => open('new')}
        >
          {t.upload}
        </Button>
      </div>
      {!!error && (
        <Alert
          type="error"
          showIcon
          message={t.error}
          action={<Button onClick={reload}>{t.retry}</Button>}
        />
      )}
      {!editor && failure && <Alert type="error" showIcon message={failure} />}
      {!error && !loading && !!data?.length && !active && (
        <Alert type="info" showIcon message={t.empty} />
      )}
      {!error && (
        <List<ContractTemplate>
          rowKey="id"
          split={false}
          loading={loading}
          dataSource={
            active
              ? [
                  active,
                  ...(data ?? []).filter((item) => item.id !== active.id),
                ]
              : (data ?? [])
          }
          pagination={{
            pageSize: 10,
            hideOnSinglePage: true,
            showSizeChanger: false,
          }}
          locale={{ emptyText: t.noHistory }}
          renderItem={(item) => {
            const current = item.status === 'ACTIVE'
            const lastEvent =
              item.archivedAt ?? item.activatedAt ?? item.createdAt
            const eventLabel = item.archivedAt
              ? t.archived
              : item.activatedAt
                ? t.activated
                : t.created
            const sameEvent = date(lastEvent) === date(item.updatedAt)
            const stamp = (
              <small>
                {sameEvent ? eventLabel : t.updated} · {item.updatedBy} ·{' '}
                {date(item.updatedAt)}
              </small>
            )
            const hasDetails =
              item.description ||
              item.changeNote ||
              item.activatedAt ||
              item.archivedAt ||
              !sameEvent
            return (
              <List.Item className="tpl-version">
                <div className="tpl-summary">
                  <FileWordOutlined className="tpl-word" />
                  <div className="tpl-file">
                    <div className="tpl-name">
                      <strong>{item.name}</strong>
                      <span>V{item.versionNumber}</span>
                      <Tag
                        color={
                          current
                            ? 'green'
                            : item.status === 'DRAFT'
                              ? 'blue'
                              : 'default'
                        }
                      >
                        {t[item.status]}
                      </Tag>
                    </div>
                    <small>
                      {item.originalFileName} ·{' '}
                      {Math.ceil(item.fileSize / 1024)} KB
                    </small>
                  </div>
                  {actions(item)}
                </div>
                {hasDetails ? (
                  <details className="tpl-details">
                    <summary>
                      <span>{t.details}</span>
                      {stamp}
                    </summary>
                    <dl>
                      {item.description && (
                        <div>
                          <dt>{t.description}</dt>
                          <dd>{item.description}</dd>
                        </div>
                      )}
                      {item.changeNote && (
                        <div>
                          <dt>{t.changeNote}</dt>
                          <dd>{item.changeNote}</dd>
                        </div>
                      )}
                      {(!!item.activatedAt ||
                        !!item.archivedAt ||
                        !sameEvent) && (
                        <div>
                          <dt>{t.created}</dt>
                          <dd>
                            {item.createdBy} · {date(item.createdAt)}
                          </dd>
                        </div>
                      )}
                      {item.activatedAt &&
                        (!!item.archivedAt || !sameEvent) && (
                          <div>
                            <dt>{t.activated}</dt>
                            <dd>
                              {item.activatedBy} · {date(item.activatedAt)}
                            </dd>
                          </div>
                        )}
                      {item.archivedAt && !sameEvent && (
                        <div>
                          <dt>{t.archived}</dt>
                          <dd>
                            {item.archivedBy} · {date(item.archivedAt)}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </details>
                ) : (
                  <div className="tpl-stamp">{stamp}</div>
                )}
              </List.Item>
            )
          }}
        />
      )}
      {editor && (
        <Modal
          open
          centered
          width={588}
          className="odm-template-editor"
          title={
            <div className="tpl-heading">
              <span className="tpl-symbol">
                {editor === 'new' ? (
                  <CloudUploadOutlined />
                ) : (
                  <FileWordOutlined />
                )}
              </span>
              <div>
                {editor === 'new' ? t.uploadTitle : t.edit}
                <small>
                  {editor === 'new'
                    ? t.uploadHint
                    : 'V' +
                      editor.versionNumber +
                      ' · ' +
                      editor.originalFileName}
                </small>
              </div>
            </div>
          }
          onCancel={() => open()}
          closable={!busy}
          maskClosable={!busy}
          keyboard={!busy}
          footer={null}
        >
          <Form<Values>
            layout="vertical"
            initialValues={editor === 'new' ? {} : editor}
            onFinish={submit}
            disabled={busy}
          >
            <Form.Item
              name="name"
              label={t.name}
              rules={[
                { required: true, whitespace: true, message: t.required },
              ]}
            >
              <Input maxLength={255} placeholder={t.nameHint} />
            </Form.Item>
            <div className="tpl-notes">
              <Form.Item name="description" label={t.description}>
                <Input.TextArea
                  rows={2}
                  maxLength={1000}
                  showCount
                  placeholder={t.descriptionHint}
                />
              </Form.Item>
              <Form.Item name="changeNote" label={t.changeNote}>
                <Input.TextArea
                  rows={2}
                  maxLength={1000}
                  showCount
                  placeholder={t.changeHint}
                />
              </Form.Item>
            </div>
            {editor === 'new' && (
              <>
                <Form.Item label={t.file} required htmlFor="template-file">
                  <div
                    className="tpl-file"
                    data-dragging={dragging}
                    data-selected={!!file}
                    data-invalid={!!file && !validFile(file)}
                  >
                    <input
                      type="file"
                      id="template-file"
                      accept=".docx"
                      disabled={busy}
                      aria-describedby="tpl-file-info"
                      aria-invalid={!!file && !validFile(file)}
                      onDragEnter={() => setDragging(true)}
                      onDragLeave={() => setDragging(false)}
                      onDrop={() => setDragging(false)}
                      onChange={(e) => {
                        const next = e.currentTarget.files?.[0]
                        if (next) selectFile(next)
                        e.currentTarget.value = ''
                      }}
                    />
                    <FileWordOutlined className="tpl-word" />
                    <div id="tpl-file-info" aria-live="polite">
                      <strong>{file?.name ?? t.fileHint}</strong>
                      <small>
                        {file
                          ? file.size >= 1048576
                            ? (file.size / 1048576).toFixed(2) + ' MB'
                            : Math.ceil(file.size / 1024) + ' KB'
                          : t.fileLimit}
                      </small>
                    </div>
                    <span className="tpl-pick">
                      {file ? t.changeFile : t.chooseFile}
                    </span>
                    {file && (
                      <Button
                        type="text"
                        icon={<CloseOutlined />}
                        aria-label={t.removeFile}
                        onClick={() => selectFile()}
                      />
                    )}
                  </div>
                </Form.Item>
                <Form.Item
                  className="tpl-activate"
                  name="activate"
                  valuePropName="checked"
                >
                  <Checkbox>
                    <strong>{t.applyLabel}</strong>
                    <small>
                      {active
                        ? t.replaceHint + ' V' + active.versionNumber + '.'
                        : t.draftHint}
                    </small>
                  </Checkbox>
                </Form.Item>
              </>
            )}
            {failure && <Alert type="error" message={failure} showIcon />}
            <div className="tpl-actions">
              <Button onClick={() => open()}>{t.cancel}</Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                htmlType="submit"
                loading={busy}
              >
                {t.save}
              </Button>
            </div>
          </Form>
        </Modal>
      )}
    </section>
  )
}
