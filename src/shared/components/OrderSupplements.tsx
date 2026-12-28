import { orderV2Flag } from '../../config/env'
import { useState } from 'react'
import { Alert, Button, Checkbox, Modal, Space, Tag } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'
import { OrderFileUploader } from './OrderFileUploader'
type Question = {
  target: string
  question: string
  priority: string
  type: string
}
type Field = Question & {
  id: string
  number: number
  label: string
  original: string
  due: string
  state: string
  version: number
  draft?: string
  reply?: string
  review?: string
  assistance?: string
  discussion?: { action: string; note: string; version: number }[]
  kind?: string
}
type Page = {
  scope: string
  version: number
  canIssue: boolean
  targets: { key: string; label: string; original: string }[]
  fields: Field[]
}
const names: Record<string, string[]> = {
  REQUIRED: ['Bắt buộc', 'Required'],
  CONDITIONAL: ['Cần trước báo giá', 'Before quote'],
  OPTIONAL: ['Tùy chọn', 'Optional'],
  EXPLANATION: ['Giải thích', 'Explain'],
  DOCUMENT: ['Tài liệu', 'Document'],
  CORRECTION: ['Đề xuất chỉnh sửa', 'Suggest correction'],
  OPEN: ['Chờ phản hồi', 'Open'],
  SENT: ['Đã gửi', 'Submitted'],
  ACCEPTED: ['Đã chấp nhận', 'Accepted'],
  REVISION: ['Cần bổ sung', 'Needs revision'],
  WITHDRAWN: ['Đã thu hồi', 'Withdrawn'],
  DRAFT: ['Lưu nháp', 'Save draft'],
  SUBMIT: ['Gửi phản hồi', 'Submit'],
  UNAVAILABLE: ['Không thể cung cấp', 'Unavailable'],
  ALTERNATIVE: ['Đề xuất thay thế', 'Suggest alternative'],
  HELP: ['Nhờ hỗ trợ', 'Request help'],
  ADVISE: ['Trả lời tư vấn', 'Reply to question'],
  EXTEND: ['Xin gia hạn', 'Request extension'],
  WITHDRAW: ['Thu hồi', 'Withdraw'],
  ACCEPT: ['Chấp nhận', 'Accept'],
  REVISE: ['Yêu cầu sửa', 'Request revision'],
}
export function OrderSupplements({
  id,
  manager,
  refresh,
}: {
  id: string
  manager: boolean
  refresh?: () => void
}) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const t = (a: string, b: string) => [a, b][i]
  const label = (key: string) => names[key]?.[i] ?? key
  const [open, toggle] = useState(false)
  const [page, set] = useState<Page>()
  const [pending, wait] = useState(false)
  const [error, fail] = useState(false)
  const [all, history] = useState(false)
  const [questions, edit] = useState<Question[]>([])
  const [texts, write] = useState<Record<string, string>>({})
  const [deadline, due] = useState('')
  const [explanation, reason] = useState('')
  const [preview, show] = useState(false)
  const [changed, mark] = useState(false)
  const path = '/api/order-supplements/' + encodeURIComponent(id)
  async function load(payload?: object, field?: string) {
    wait(true)
    fail(false)
    try {
      const next = await apiRequest<Page>(
        path + (field ? '/action' : ''),
        payload ? { method: 'POST', body: payload } : undefined,
      )
      set(next)
      if (payload) {
        mark(true)
        if (field)
          write((old) => {
            const updated = { ...old }
            delete updated[field]
            return updated
          })
        else {
          edit([])
          show(false)
          reason('')
          due('')
        }
      }
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  function update(index: number, change: Partial<Question>) {
    edit(questions.map((q, j) => (index === j ? { ...q, ...change } : q)))
  }
  const round = (page?.fields[0]?.number ?? 0) + 1
  return (
    <>
      <Button
        onClick={() => {
          toggle(true)
          void load()
        }}
      >
        {t('Phiếu bổ sung', 'Information requests')}
      </Button>
      <Modal
        open={open}
        footer={null}
        width={760}
        title={t('Bổ sung theo từng mục', 'Field-specific requests')}
        maskClosable={false}
        onCancel={() => {
          toggle(false)
          if (changed) refresh?.()
          mark(false)
        }}
      >
        <div style={{ display: 'grid', gap: 14 }}>
          {error && (
            <Alert
              type="error"
              message={t(
                'Không lưu được. Kiểm tra hạn, quyền và phiên bản phiếu.',
                'Could not save. Check deadline, access and version.',
              )}
              action={
                <Button onClick={() => void load()}>
                  {t('Tải lại', 'Reload')}
                </Button>
              }
            />
          )}
          {page?.canIssue && (
            <>
              <strong>
                {t('Vòng', 'Round')} {round}
              </strong>
              {round >= 3 && (
                <Alert
                  type="warning"
                  message={t(
                    'Kiểm tra lại các mục đã đạt. Từ vòng 4 cần giải trình.',
                    'Review accepted fields. Explain requests from round four.',
                  )}
                />
              )}
              {questions.map((q, j) => {
                const f = page.targets.find((v) => v.key === q.target)
                return (
                  <section key={j}>
                    {preview ? (
                      <strong>
                        {f?.label} · {label(q.priority)} · {label(q.type)}
                      </strong>
                    ) : (
                      <>
                        <select
                          className="ant-input"
                          aria-label={t('Trường bổ sung', 'Target')}
                          value={q.target}
                          onChange={(e) =>
                            update(j, { target: e.target.value })
                          }
                        >
                          {page.targets.map((v) => (
                            <option
                              key={v.key}
                              value={v.key}
                              disabled={questions.some(
                                (other, k) => j !== k && other.target === v.key,
                              )}
                            >
                              {v.label}
                            </option>
                          ))}
                        </select>
                        <Space wrap>
                          {(['priority', 'type'] as const).map((key) => (
                            <select
                              key={key}
                              value={q[key]}
                              onChange={(e) =>
                                update(j, { [key]: e.target.value })
                              }
                            >
                              {(key === 'priority'
                                ? q.type === 'DOCUMENT'
                                  ? ['REQUIRED']
                                  : ['REQUIRED', 'CONDITIONAL', 'OPTIONAL']
                                : q.priority === 'REQUIRED' &&
                                    orderV2Flag(import.meta.env.VITE_ORDER_V2_FILES_ENABLED)
                                  ? ['EXPLANATION', 'CORRECTION', 'DOCUMENT']
                                  : ['EXPLANATION', 'CORRECTION']
                              ).map((v) => (
                                <option key={v} value={v}>
                                  {label(v)}
                                </option>
                              ))}
                            </select>
                          ))}
                          <Button
                            onClick={() =>
                              edit(questions.filter((_, k) => j !== k))
                            }
                          >
                            {t('Bỏ mục', 'Remove')}
                          </Button>
                        </Space>
                      </>
                    )}
                    <p>{f?.original}</p>
                    {preview ? (
                      <p>{q.question}</p>
                    ) : (
                      <textarea
                        className="ant-input"
                        value={q.question}
                        maxLength={1000}
                        placeholder={t('Nội dung cần bổ sung', 'Question')}
                        onChange={(e) =>
                          update(j, { question: e.target.value })
                        }
                      />
                    )}
                  </section>
                )
              })}
              {!preview && (
                <Button
                  disabled={
                    questions.length >= 50 ||
                    questions.length >= page.targets.length
                  }
                  onClick={() => {
                    const target = page.targets.find(
                      (v) => !questions.some((q) => q.target === v.key),
                    )
                    if (target)
                      edit([
                        ...questions,
                        {
                          target: target.key,
                          question: '',
                          priority: 'REQUIRED',
                          type: 'EXPLANATION',
                        },
                      ])
                  }}
                >
                  {t('Thêm mục', 'Add field')}
                </Button>
              )}
              {!!questions.length && (
                <>
                  <label>
                    {t('Hạn phản hồi', 'Due')}{' '}
                    <input
                      type="datetime-local"
                      disabled={preview}
                      value={deadline}
                      onChange={(e) => due(e.target.value)}
                    />
                  </label>
                  {!preview && (
                    <input
                      className="ant-input"
                      placeholder={t('Giải trình nội bộ', 'Internal reason')}
                      value={explanation}
                      maxLength={500}
                      onChange={(e) => reason(e.target.value)}
                    />
                  )}
                  <Space>
                    <Button
                      disabled={
                        pending ||
                        !deadline ||
                        questions.some((q) => !q.question.trim()) ||
                        (round >= 4 && !explanation.trim())
                      }
                      onClick={() => show(!preview)}
                    >
                      {preview
                        ? t('Sửa phiếu', 'Edit')
                        : t('Xem trước', 'Preview')}
                    </Button>
                    {preview && (
                      <Button
                        type="primary"
                        loading={pending}
                        onClick={() =>
                          void load({
                            scope: page.scope,
                            version: page.version,
                            due: new Date(deadline).toISOString(),
                            explanation,
                            questions,
                          })
                        }
                      >
                        {t('Phát hành', 'Issue')}
                      </Button>
                    )}
                  </Space>
                </>
              )}
            </>
          )}
          <Checkbox checked={all} onChange={(e) => history(e.target.checked)}>
            {t('Xem cả lịch sử', 'Include history')}
          </Checkbox>
          {page?.fields
            .filter(
              (f) => all || ['OPEN', 'SENT', 'REVISION'].includes(f.state),
            )
            .map((f) => {
              const actions =
                f.state === 'OPEN'
                  ? manager
                    ? f.discussion?.length &&
                      f.discussion.at(-1)?.action !== 'ADVISE'
                      ? ['ADVISE', 'WITHDRAW']
                      : ['WITHDRAW']
                    : [
                        'DRAFT',
                        'SUBMIT',
                        'ALTERNATIVE',
                        'UNAVAILABLE',
                        'HELP',
                        'EXTEND',
                      ]
                  : manager && f.state === 'SENT'
                    ? ['ACCEPT', 'REVISE']
                    : []
              const text = texts[f.id] ?? f.draft ?? ''
              return (
                <article
                  key={f.id}
                  style={{
                    padding: 14,
                    border: '1px solid #ccd8eb',
                    borderRadius: 12,
                  }}
                >
                  <strong>
                    #{f.number} · {f.label}
                  </strong>{' '}
                  <Tag>{label(f.state)}</Tag>
                  <p>
                    {label(f.priority)} · {label(f.type)} ·{' '}
                    {new Date(f.due).toLocaleString(lang)}
                  </p>
                  <p>{f.original}</p>
                  <b>{f.question}</b>
                  {f.discussion?.map((message) => (
                    <p key={message.version}>
                      <b>
                        {message.action === 'ADVISE'
                          ? t('Quản lý', 'Manager')
                          : t('Khách hàng', 'Customer')}{' '}
                        · {label(message.action)}
                      </b>
                      <br />
                      {message.note}
                    </p>
                  ))}
                  {!f.discussion?.length && f.assistance && (
                    <p>
                      {t('Yêu cầu hỗ trợ', 'Support request')} · {f.assistance}
                    </p>
                  )}
                  {f.reply && (
                    <p>
                      {label(f.kind ?? '')} · {f.reply}
                    </p>
                  )}
                  {f.review && <p>{f.review}</p>}
                  {f.type === 'DOCUMENT' &&
                    ((!manager && f.state === 'OPEN') ||
                      f.kind === 'SUBMIT') && (
                      <OrderFileUploader
                        round={f.id}
                        item={f.id}
                        required
                        readOnly={f.state !== 'OPEN'}
                        onReadyChange={() => {}}
                      />
                    )}
                  {!!actions.length && (
                    <>
                      <textarea
                        className="ant-input"
                        aria-label={f.label}
                        value={text}
                        disabled={pending}
                        maxLength={2000}
                        onChange={(e) =>
                          write({ ...texts, [f.id]: e.target.value })
                        }
                      />
                      <Space wrap>
                        {actions.map((action) => (
                          <Button
                            key={action}
                            disabled={
                              pending || (action !== 'DRAFT' && !text.trim())
                            }
                            onClick={() =>
                              void load(
                                {
                                  scope: page.scope,
                                  field: f.id,
                                  version: f.version,
                                  action,
                                  text,
                                },
                                f.id,
                              )
                            }
                          >
                            {label(action)}
                          </Button>
                        ))}
                      </Space>
                    </>
                  )}
                </article>
              )
            })}
        </div>
      </Modal>
    </>
  )
}
