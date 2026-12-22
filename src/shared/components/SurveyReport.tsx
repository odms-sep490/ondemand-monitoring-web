import { useState, useEffect, useRef } from 'react'
import { Alert, Button, Modal, Space, Tag } from 'antd'
import { createPortal } from 'react-dom'
import { apiRequest } from '../api/httpClient'
import type { OrderFile } from '../api/orderFiles'
import { useLanguage } from '../i18n'
import { OrderFileUploader } from './OrderFileUploader'

const verdicts: Record<string, string[]> = {
  FEASIBLE: ['Khả thi', 'Feasible'],
  CONDITIONAL: ['Có điều kiện', 'Conditional'],
  ADJUSTMENT_REQUIRED: ['Cần điều chỉnh', 'Adjustment required'],
  NOT_FEASIBLE: ['Không khả thi', 'Not feasible'],
  UNVERIFIED: ['Chưa xác minh', 'Unverified'],
  NOT_APPLICABLE: ['Không áp dụng', 'Not applicable'],
}
type Finding = {
  key: string
  objectId?: string
  applicationId?: string
  itemKey?: string
  source: string
  result: string
  observation: string
  recommendation: string
  measurement: string
  latitude?: number
  longitude?: number
  shared: boolean
  needsAction: boolean
  attachments: string[]
}
type Body = {
  attendees: string
  internal: string
  summary: string
  conclusion: string
  findings: Finding[]
}
type Draft = { id: string; version: number; previous?: string; body: Body }
type Report = {
  id: string
  revision: number
  body: Body
  validUntil: string
  surveyedOn: string
  reason?: string
  published: boolean
}
type Page = {
  caseId: string
  workflowVersion: number
  editable: boolean
  ready: boolean
  draft?: Draft
  history: Report[]
  resolved: string[]
  targets: {
    object_id: string
    application_id: string
    label: string
    name_vi?: string
    name_en?: string
  }[]
  tasks: { application_id: string; item_key: string; code: string }[]
  assets: { id: string; round_id: string; filename: string }[]
}
type Props = { id: string; manager?: boolean; refresh?: () => void }
type Translate = (vi: string, en: string) => string
function Show({
  body,
  i,
  publicOnly,
  download,
}: {
  body: Body
  i: number
  publicOnly: boolean
  download?: (id: string) => void
}) {
  return (
    <article style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      <h3>{verdicts[body.conclusion]?.[i]}</h3>
      <p>{body.summary}</p>
      {!publicOnly && (
        <>
          <p>
            {['Tham dự', 'Present'][i]} · {body.attendees}
          </p>
          <p>
            {['Nội bộ', 'Internal'][i]} · {body.internal}
          </p>
        </>
      )}
      {body.findings
        .filter((f) => !publicOnly || f.shared)
        .map((f, n) => (
          <div
            key={f.key}
            style={{ borderTop: '1px solid #ddd', paddingBlock: 10 }}
          >
            <b>
              {n + 1}. {verdicts[f.result]?.[i]}
            </b>{' '}
            · {f.observation}
            <p>
              {f.measurement}{' '}
              {f.latitude != null && `(${f.latitude}, ${f.longitude})`}
            </p>
            {f.recommendation && (
              <p>
                {['Kiến nghị', 'Recommendation'][i]} · {f.recommendation}
              </p>
            )}
            {f.attachments.map((k, j) =>
              download ? (
                <Button key={k} onClick={() => download(k)}>
                  {['Tệp', 'File'][i]} {j + 1}
                </Button>
              ) : (
                <Tag key={k}>
                  {['Tệp', 'File'][i]} {j + 1}
                </Tag>
              ),
            )}
          </div>
        ))}
    </article>
  )
}
function PrintReport({
  body,
  i,
  order,
}: {
  body: Body
  i: number
  order: string
}) {
  return createPortal(
    <div className="survey-print">
      <style>
        {
          '.survey-print{display:none}@media print {body > *:not(.survey-print){display:none!important}body>.survey-print{display:block!important;color:black}body{overflow:visible!important}}'
        }
      </style>
      <h2>{['Biên bản khảo sát hiện trường', 'Site survey report'][i]}</h2>
      <p>{order}</p>
      <Show body={body} i={i} publicOnly />
    </div>,
    document.body,
  )
}
function Editor({
  initial,
  page,
  url,
  t,
  i,
  finish,
}: {
  initial: Draft
  page: Page
  url: string
  t: Translate
  i: number
  finish: () => void
}) {
  const [body, set] = useState(initial.body)
  const [saved, ack] = useState(initial.body)
  const version = useRef(initial.version)
  const [saving, wait] = useState(false)
  const [failed, fail] = useState(false)
  const [sealing, lock] = useState(false)
  const [error, warn] = useState(false)
  const [ready, check] = useState(false)
  const [files, list] = useState<OrderFile[]>([])
  const [publish, share] = useState(false)
  const [until, date] = useState(page.history[0]?.validUntil ?? '')
  const [reason, note] = useState('')
  const [preview, view] = useState(false)
  const dirty = body !== saved
  useEffect(() => {
    if (!dirty || saving || failed) return
    const timer = setTimeout(() => {
      wait(true)
      void apiRequest<Draft>(url + '/draft', {
        method: 'PUT',
        body: { document: initial.id, version: version.current, body },
      })
        .then((d) => {
          version.current = d.version
          ack(body)
        })
        .catch(() => fail(true))
        .finally(() => wait(false))
    }, 650)
    return () => clearTimeout(timer)
  }, [body, dirty, saving, failed, initial.id, url])
  useEffect(() => {
    if (!dirty) return
    const alert = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', alert)
    return () => window.removeEventListener('beforeunload', alert)
  }, [dirty])
  function patch(n: number, changes: Partial<Finding>) {
    set((b) => ({
      ...b,
      findings: b.findings.map((f, k) => (k === n ? { ...f, ...changes } : f)),
    }))
  }
  const assets = [
    ...page.assets,
    ...files
      .filter((f) => f.state === 'READY')
      .map((f) => ({
        id: f.id,
        filename: f.metadata.filename,
        round_id: initial.id,
      })),
  ]
  const options = Object.entries(verdicts).map(([k, v]) => (
    <option key={k} value={k}>
      {v[i]}
    </option>
  ))
  const targets = page.targets
  const objects = [
    ...new Map(targets.map((x) => [x.object_id, x.label])).entries(),
  ]
  async function seal() {
    lock(true)
    warn(false)
    try {
      await apiRequest(url + '/seal', {
        method: 'POST',
        body: {
          document: initial.id,
          version: version.current,
          workflowVersion: page.workflowVersion,
          validUntil: until,
          publish,
          reason,
        },
      })
      finish()
    } catch {
      warn(true)
    } finally {
      lock(false)
    }
  }
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 3,
          background: 'white',
          padding: 6,
        }}
      >
        {failed ? (
          <Alert
            type="warning"
            message={t(
              'Chưa lưu. Kiểm tra mạng, tọa độ và phiên bản. Giữ cửa sổ này để giữ nội dung.',
              'Unsaved. Check network, coordinates and version. Keep this window open.',
            )}
            action={
              <Button onClick={() => fail(false)}>
                {t('Thử lại', 'Retry')}
              </Button>
            }
          />
        ) : (
          <Tag color={dirty ? 'gold' : 'green'}>
            {dirty ? t('Đang đồng bộ', 'Saving') : t('Đã lưu', 'Saved')} · v
            {version.current}
          </Tag>
        )}
      </div>
      <fieldset
        disabled={sealing}
        style={{ display: 'grid', gap: 12, minWidth: 0, border: 0, padding: 0 }}
      >
        <label>
          {t('Người tham dự thực tế · nội bộ', 'Attendees · private')}
          <textarea
            className="ant-input"
            maxLength={1000}
            value={body.attendees}
            onChange={(e) => set({ ...body, attendees: e.target.value })}
          />
        </label>
        <label>
          {t('Kết luận chung', 'Overall conclusion')}{' '}
          <select
            value={body.conclusion}
            onChange={(e) => set({ ...body, conclusion: e.target.value })}
          >
            {options}
          </select>
        </label>
        <label>
          {t('Tóm tắt cho khách', 'Customer summary')}
          <textarea
            className="ant-input"
            maxLength={2000}
            value={body.summary}
            onChange={(e) => set({ ...body, summary: e.target.value })}
          />
        </label>
        <label>
          {t('Ghi chú nội bộ', 'Internal notes')}
          <textarea
            className="ant-input"
            maxLength={3000}
            value={body.internal}
            onChange={(e) => set({ ...body, internal: e.target.value })}
          />
        </label>
        <OrderFileUploader
          round={initial.id}
          item={initial.id}
          required={false}
          onReadyChange={check}
          onFiles={list}
          camera
        />
        {body.findings.map((f, n) => (
          <fieldset
            key={f.key}
            style={{
              display: 'grid',
              gap: 9,
              minWidth: 0,
              border: '1px solid #dde4ef',
              borderRadius: 10,
              padding: 12,
            }}
          >
            <legend>
              {t('Phát hiện', 'Finding')} {n + 1}
            </legend>
            <select
              aria-label={t('Đối tượng', 'Object')}
              value={f.objectId ?? ''}
              onChange={(e) =>
                patch(n, {
                  objectId: e.target.value || undefined,
                  applicationId: undefined,
                  itemKey: undefined,
                })
              }
            >
              <option value="">{t('Toàn khu vực', 'Entire site')}</option>
              {objects.map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
            {f.objectId && (
              <select
                aria-label={t('Dịch vụ', 'Service')}
                value={f.applicationId ?? ''}
                onChange={(e) =>
                  patch(n, {
                    applicationId: e.target.value || undefined,
                    itemKey: undefined,
                  })
                }
              >
                <option value="">
                  {t('Tất cả dịch vụ của đối tượng', 'All object services')}
                </option>
                {targets
                  .filter((x) => x.object_id === f.objectId)
                  .map((x) => (
                    <option key={x.application_id} value={x.application_id}>
                      {(i ? x.name_en : x.name_vi) ||
                        x.application_id.slice(0, 8)}
                    </option>
                  ))}
              </select>
            )}
            {f.applicationId && (
              <select
                aria-label={t('Công việc', 'Task')}
                value={f.itemKey ?? ''}
                onChange={(e) =>
                  patch(n, { itemKey: e.target.value || undefined })
                }
              >
                <option value="">{t('Toàn dịch vụ', 'Whole service')}</option>
                {page.tasks
                  .filter((x) => x.application_id === f.applicationId)
                  .map((x) => (
                    <option key={x.item_key} value={x.item_key}>
                      {x.code}
                    </option>
                  ))}
              </select>
            )}
            <select
              aria-label={t('Kết luận', 'Result')}
              value={f.result}
              onChange={(e) => patch(n, { result: e.target.value })}
            >
              {options}
            </select>
            <label>
              {t('Nguồn', 'Source')}{' '}
              <select
                value={f.source}
                onChange={(e) => patch(n, { source: e.target.value })}
              >
                <option value="OBSERVED">{t('Quan sát', 'Observation')}</option>
                <option value="MEASURED">{t('Đo', 'Measured')}</option>
                <option value="ESTIMATED">{t('Ước lượng', 'Estimated')}</option>
              </select>
            </label>
            <input
              className="ant-input"
              maxLength={120}
              placeholder={t('Số liệu và đơn vị', 'Value and unit')}
              value={f.measurement}
              onChange={(e) => patch(n, { measurement: e.target.value })}
            />
            <textarea
              className="ant-input"
              maxLength={1200}
              placeholder={t(
                'Mô tả, chú thích ảnh',
                'Observation / photo caption',
              )}
              value={f.observation}
              onChange={(e) => patch(n, { observation: e.target.value })}
            />
            <textarea
              className="ant-input"
              maxLength={1200}
              placeholder={t('Kiến nghị', 'Recommendation')}
              value={f.recommendation}
              onChange={(e) => patch(n, { recommendation: e.target.value })}
            />
            <Space wrap>
              {(['latitude', 'longitude'] as const).map((k) => (
                <input
                  key={k}
                  type="number"
                  step="any"
                  placeholder={
                    k === 'latitude'
                      ? t('Vĩ độ', 'Latitude')
                      : t('Kinh độ', 'Longitude')
                  }
                  value={f[k] ?? ''}
                  onChange={(e) =>
                    patch(n, {
                      [k]: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                />
              ))}
            </Space>
            {assets.map((a) => (
              <label key={a.id}>
                <input
                  type="checkbox"
                  checked={f.attachments.includes(a.id)}
                  onChange={(e) =>
                    patch(n, {
                      attachments: e.target.checked
                        ? [...f.attachments, a.id]
                        : f.attachments.filter((x) => x !== a.id),
                    })
                  }
                />{' '}
                {a.filename}
              </label>
            ))}
            {f.attachments.some((k) => !assets.some((a) => a.id === k)) && (
              <Button
                onClick={() =>
                  patch(n, {
                    attachments: f.attachments.filter((k) =>
                      assets.some((a) => a.id === k),
                    ),
                  })
                }
              >
                {t('Gỡ liên kết tệp đã xóa', 'Remove missing file references')}
              </Button>
            )}
            <label>
              <input
                type="checkbox"
                checked={f.needsAction}
                onChange={(e) => patch(n, { needsAction: e.target.checked })}
              />{' '}
              {t('Cần xử lý', 'Requires action')}
            </label>
            <label>
              <input
                type="checkbox"
                checked={f.shared}
                onChange={(e) => patch(n, { shared: e.target.checked })}
              />{' '}
              {t(
                'Chia sẻ cả phát hiện, tọa độ và tệp đã chọn',
                'Share finding, coordinates and selected files',
              )}
            </label>
            <Button
              danger
              onClick={() =>
                set({
                  ...body,
                  findings: body.findings.filter((x) => x.key !== f.key),
                })
              }
            >
              {t('Bỏ phát hiện', 'Remove finding')}
            </Button>
          </fieldset>
        ))}
        <Button
          disabled={body.findings.length >= 200}
          onClick={() =>
            set({
              ...body,
              findings: [
                ...body.findings,
                {
                  key: crypto.randomUUID(),
                  source: 'OBSERVED',
                  result: 'UNVERIFIED',
                  observation: '',
                  recommendation: '',
                  measurement: '',
                  attachments: [],
                  shared: false,
                  needsAction: false,
                },
              ],
            })
          }
        >
          {t('Thêm phát hiện', 'Add finding')}
        </Button>
        {initial.previous && (
          <label>
            {t('Lý do hiệu chỉnh', 'Correction reason')}
            <input
              className="ant-input"
              value={reason}
              maxLength={500}
              onChange={(e) => note(e.target.value)}
            />
          </label>
        )}
        <label>
          {t('Hiệu lực đến', 'Valid until')}{' '}
          <input
            type="date"
            value={until}
            max={page.history[0]?.validUntil}
            onChange={(e) => date(e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={publish}
            onChange={(e) => share(e.target.checked)}
          />{' '}
          {t(
            'Công bố bản dành cho khách khi chốt',
            'Publish customer version when finalized',
          )}
        </label>
        <Button onClick={() => view(!preview)}>
          {t('Xem trước bản khách hàng', 'Preview customer report')}
        </Button>
        {preview && <Show body={body} i={i} publicOnly />}
        {error && (
          <Alert
            type="error"
            message={t(
              'Cần bắt đầu khảo sát, kiểm tra các mục còn thiếu và phiên bản hiện tại.',
              'Start the visit and verify required fields and version.',
            )}
          />
        )}
        <Button
          type="primary"
          loading={sealing}
          disabled={
            dirty ||
            failed ||
            !ready ||
            !until ||
            !body.summary.trim() ||
            !body.attendees.trim() ||
            (!!initial.previous && !reason.trim())
          }
          onClick={() => void seal()}
        >
          {t('Chốt biên bản', 'Finalize report')}
        </Button>
      </fieldset>
    </div>
  )
}
export function SurveyReport({ id, manager = false, refresh }: Props) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const t: Translate = (vi, en) => (i ? en : vi)
  const [open, toggle] = useState(false)
  const [page, set] = useState<Page>()
  const [reports, history] = useState<Report[]>([])
  const [error, fail] = useState(false)
  const [printing, print] = useState<Report>()
  const [index, pick] = useState(0)
  const [seq, reload] = useState(0)
  const url = '/api/order-surveys/' + encodeURIComponent(id) + '/report'
  useEffect(() => {
    if (!open) return
    const c = new AbortController()
    const load = async () => {
      try {
        if (manager) {
          const p = await apiRequest<Page | null>(url, { signal: c.signal })
          if (!c.signal.aborted) {
            set(p ?? undefined)
            history(p?.history ?? [])
          }
        } else {
          const list = await apiRequest<Report[]>(url + '/published', {
            signal: c.signal,
          })
          if (!c.signal.aborted) history(list)
        }
      } catch {
        if (!c.signal.aborted) fail(true)
      }
    }
    void load()
    return () => c.abort()
  }, [open, seq, manager, url])
  useEffect(() => {
    if (!printing) return
    window.print()
    print(undefined)
  }, [printing])
  const report = reports[index]
  async function request(path: string, body?: unknown) {
    try {
      await apiRequest(url + path, { method: 'POST', body })
      fail(false)
      reload((v) => v + 1)
    } catch {
      fail(true)
    }
  }
  async function download(k: string) {
    try {
      const asset = page?.assets.find((x) => x.id === k)
      const blob = await apiRequest<Blob>(
        asset
          ? '/api/order-files/' +
              asset.round_id +
              '/items/' +
              asset.round_id +
              '/' +
              k
          : url + '/published/' + report.id + '/' + k,
        { responseType: 'blob' },
      )
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = asset?.filename ?? k
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    } catch {
      fail(true)
    }
  }
  return (
    <>
      <Button onClick={() => toggle(true)}>
        {t('Biên bản khảo sát', 'Survey report')}
      </Button>
      <Modal
        width={720}
        open={open}
        title={t('Biên bản khảo sát hiện trường', 'Site survey report')}
        footer={null}
        onCancel={() => toggle(false)}
        maskClosable={false}
      >
        {error && (
          <Alert
            type="error"
            message={t(
              'Không thể tải hoặc cập nhật biên bản.',
              'Could not load or update report.',
            )}
          />
        )}
        {page && (
          <Tag color={page.ready ? 'green' : 'orange'}>
            {page.ready
              ? t('Đạt điều kiện khảo sát', 'Survey cleared')
              : t('Cần rà soát', 'Review needed')}
          </Tag>
        )}
        {!report && !page?.draft && (
          <p>{t('Chưa có biên bản.', 'No report yet.')}</p>
        )}
        {report && (
          <>
            <Space wrap>
              {reports.map((r, n) => (
                <Button
                  key={r.id}
                  type={n === index ? 'primary' : 'default'}
                  onClick={() => pick(n)}
                >
                  v{r.revision}
                </Button>
              ))}
            </Space>
            <p>
              {report.surveyedOn} → {report.validUntil} · {report.reason}
            </p>
            <Show
              body={report.body}
              publicOnly={!manager}
              i={i}
              download={(k) => void download(k)}
            />
            {page?.editable &&
              !page.draft &&
              index === 0 &&
              report.body.findings
                .filter(
                  (f) =>
                    (f.needsAction || f.result === 'CONDITIONAL') &&
                    !page.resolved.includes(f.key),
                )
                .map((f) => (
                  <form
                    key={f.key}
                    onSubmit={(e) => {
                      e.preventDefault()
                      void request('/resolve', {
                        report: report.id,
                        finding: f.key,
                        reason: new FormData(e.currentTarget).get('reason'),
                      })
                    }}
                  >
                    <label>
                      {f.observation}
                      <input
                        required
                        name="reason"
                        maxLength={500}
                        className="ant-input"
                        placeholder={t('Căn cứ xử lý', 'Resolution evidence')}
                      />
                    </label>
                    <Button htmlType="submit">
                      {t('Đã xử lý', 'Resolve')}
                    </Button>
                  </form>
                ))}
            <Button onClick={() => print(report)}>
              {t('In / lưu PDF bản khách hàng', 'Print / save customer PDF')}
            </Button>
            {reports[index + 1] && (
              <details>
                <summary>
                  {t('So sánh phiên bản trước', 'Compare previous version')}
                </summary>
                <Show
                  body={reports[index + 1].body}
                  publicOnly={!manager}
                  i={i}
                />
              </details>
            )}
          </>
        )}
        {page?.editable && !page.draft && (
          <Button onClick={() => void request('/draft?caseId=' + page.caseId)}>
            {report
              ? t('Tạo bản hiệu chỉnh', 'Start correction')
              : t('Tạo biên bản', 'Start report')}
          </Button>
        )}
        {page?.editable && page.draft && (
          <Editor
            key={page.draft.id}
            initial={page.draft}
            page={page}
            url={url}
            t={t}
            i={i}
            finish={() => {
              toggle(false)
              set(undefined)
              history([])
              pick(0)
              refresh?.()
            }}
          />
        )}
      </Modal>
      {printing && <PrintReport body={printing.body} i={i} order={id} />}
    </>
  )
}
