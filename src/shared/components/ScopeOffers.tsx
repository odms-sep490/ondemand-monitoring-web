import { orderV2Flag } from '../../config/env'
import { useState } from 'react'
import { Alert, Button, Checkbox, Modal, Space, Tag } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'
import { OfflineConfirmation } from './OfflineConfirmation'
import { customerHref } from '../../features/customer/routes'
import { PolygonEdit } from './ProposalPolygon'
type Vote = {
  field: string
  decision: string
  note: string
  sourceOffer?: string | null
}
type Offer = {
  geometry?: { original: string; proposed: string }
  canSign?: boolean
  canRework?: boolean
  dependencies?: Record<string, { parents: string[]; fingerprint: string }>
  explanations?: (Vote & { label: string; text: string })[]
  reusable?: Vote[]
  previousId?: string | null
  lastRespondedId?: string | null
  lastConfirmedId?: string | null
  id: string
  scope: string
  number: number
  version: number
  status: string
  due: string
  fingerprint: string
  changes: {
    field: string
    label: string
    original: string
    proposed: string
    reason: string
  }[]
  submitted: Vote[]
  drafts: Vote[]
  statement: string
  reason?: string
  live: boolean
}
type Props = {
  id: string
  manager: boolean
  refresh?: () => void
  publish?: {
    scope: string
    draft: string | null
    version: number
    unchanged?: boolean
  }
  disabled?: boolean
}
const labels: Record<string, string[]> = {
  ACCEPT: ['Đồng ý', 'Accept'],
  ORIGINAL: ['Giữ bản gốc', 'Keep original'],
  CHANGE: ['Yêu cầu sửa', 'Request changes'],
  ALTERNATIVE: ['Đề nghị thay thế', 'Suggest alternative'],
  QUESTION: ['Hỏi thêm', 'Ask'],
  REMOVE: ['Không còn nhu cầu', 'Remove'],
  OPEN: ['Chờ phản hồi', 'Awaiting response'],
  CHANGES: ['Cần điều chỉnh', 'Changes requested'],
  WITHDRAWN: ['Đã rút', 'Withdrawn'],
  CONFIRMED: ['Đã xác nhận', 'Confirmed'],
}
export function ScopeOffers({
  id,
  manager,
  refresh,
  publish,
  disabled,
}: Props) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const t = (vi: string, en: string) => (i ? en : vi)
  const [open, toggle] = useState(false)
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const [offer, show] = useState<Offer | null>()
  const [previous, compare] = useState<Offer>()
  const [source, setSource] = useState<Offer | null>()
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const issues = source?.submitted.filter((v) => v.decision !== 'ACCEPT') ?? []
  function explanations(version: Offer) {
    return version.explanations?.map((x) => (
      <section key={x.field}>
        <strong>
          {x.label} · V{version.number - 1}
        </strong>
        <p>
          {labels[x.decision][i]} · {x.note}
        </p>
        <p>
          {t('Quản lý', 'Manager')} · {x.text}
        </p>
      </section>
    ))
  }
  async function history(key: string) {
    if (busy) return
    wait(true)
    fail(false)
    try {
      const result = await apiRequest<Offer | null>(path, {
        query: { offer: key },
      })
      if (
        !result ||
        result.id !== key ||
        !offer ||
        result.number >= offer.number
      )
        fail(true)
      else compare(result)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const [due, date] = useState('')
  const [votes, edit] = useState<Vote[]>([])
  const [reason, explain] = useState('')
  const [confirmed, agree] = useState(false)
  const [revision, setRevision] = useState<{ offer: string; draft: string }>()
  const rework = offer?.changes.some((line) => line.field === 'rework')
  async function beginRevision() {
    if (!offer || !confirmed || busy) return
    wait(true)
    fail(false)
    try {
      const draft = await apiRequest<string>(path + '/rework', {
        method: 'POST',
        body: {
          offer: offer.id,
          version: offer.version,
          fingerprint: offer.fingerprint,
          confirmed: true,
        },
      })
      setRevision({ offer: offer.id, draft })
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const [updated, mark] = useState(false)
  const path = '/api/order-offers/' + encodeURIComponent(id)
  async function download(
    version: Offer,
    kind: 'proposal' | 'confirmation' | 'signing',
  ) {
    if (busy) return
    wait(true)
    fail(false)
    try {
      const blob = await apiRequest<Blob>(
        path + '/' + encodeURIComponent(version.id) + '/' + kind + '.pdf',
        { responseType: 'blob' },
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download =
        'ODMS-' + kind + '-V' + version.number + '-' + version.id + '.pdf'
      try {
        link.click()
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  function map(version: Offer) {
    const g = version.geometry
    return g ? (
      <PolygonEdit
        key={version.id}
        disabled
        field={{ key: 'map', label: '', original: g.original, limit: 65536 }}
        value={g.proposed}
        i={i}
        apply={() => {}}
      />
    ) : null
  }
  function documents(version: Offer) {
    return (
      <Space wrap>
        <Button
          aria-disabled={busy}
          onClick={() => void download(version, 'proposal')}
        >
          {t('Tải đề xuất PDF', 'Download proposal PDF')}
        </Button>
        {version.status === 'CONFIRMED' && (
          <Button
            aria-disabled={busy}
            onClick={() => void download(version, 'confirmation')}
          >
            {t('Tải xác nhận PDF', 'Download confirmation PDF')}
          </Button>
        )}
      </Space>
    )
  }
  async function load(endpoint = '', data?: unknown) {
    wait(true)
    fail(false)
    try {
      const next = await apiRequest<Offer | null>(
        path + endpoint,
        data ? { method: 'POST', body: data } : undefined,
      )
      if (publish && !data) {
        setSource(next?.status === 'CHANGES' ? next : null)
        return
      }
      show(next)
      edit(next?.drafts ?? [])
      agree(false)
      explain('')
      if (data) mark(true)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const remaining = offer ? offer.changes.length - offer.submitted.length : 0
  const current = new Map(offer?.changes.map((line) => [line.field, line]))
  const earlier = new Map(previous?.changes.map((line) => [line.field, line]))
  const choices = new Map(votes.map((v) => [v.field, v]))
  const parents = (field: string) => offer?.dependencies?.[field]?.parents ?? []
  const disputed = (field: string) =>
    parents(field).some((key) => {
      const vote = choices.get(key)
      return vote && vote.decision !== 'ACCEPT'
    })
  const available =
    offer?.reusable?.filter(
      (v) => !choices.has(v.field) && !disputed(v.field),
    ) ?? []
  const eligible = new Map(available.map((v) => [v.field, v]))
  function compareLine(line: Offer['changes'][number]) {
    const latest = current.get(line.field)
    if (!latest)
      return (
        <Tag>
          {t('Đã bỏ khỏi phương án hiện tại', 'Removed from current proposal')}
        </Tag>
      )
    if (!offer || !previous) return null
    const before = previous.dependencies?.[line.field]?.fingerprint
    const after = offer.dependencies?.[line.field]?.fingerprint
    const changed =
      latest.original !== line.original ||
      latest.proposed !== line.proposed ||
      latest.reason !== line.reason ||
      latest.label !== line.label
    if (changed)
      return (
        <div
          style={{
            borderInlineStart: '3px solid #1677ff',
            paddingInlineStart: 10,
          }}
        >
          <strong>
            {t('Hiện tại', 'Current')} · V{offer.number} · {latest.label}
          </strong>
          <p>
            {latest.original} → {latest.proposed}
          </p>
          <p>{latest.reason}</p>
        </div>
      )
    return before && after && before !== after ? (
      <Tag color="orange">
        {t('Mục liên quan đã đổi', 'Related field changed')}
      </Tag>
    ) : (
      <Tag>{t('Nội dung giữ nguyên', 'Same content')}</Tag>
    )
  }
  const ref = offer && {
    offer: offer.id,
    version: offer.version,
    fingerprint: offer.fingerprint,
  }
  function update(field: string, decision: string, note: string) {
    const rest = votes.filter(
      (v) =>
        v.field !== field &&
        !(
          decision &&
          decision !== 'ACCEPT' &&
          v.sourceOffer &&
          parents(v.field).includes(field)
        ),
    )
    edit(decision ? [...rest, { field, decision, note }] : rest)
  }
  return (
    <>
      <Button
        disabled={disabled}
        onClick={() => {
          toggle(true)
          show(undefined)
          compare(undefined)
          mark(false)
          fail(false)
          date('')
          setSource(undefined)
          setAnswers({})
          void load()
        }}
      >
        {publish
          ? publish.unchanged
            ? t('Đề nghị giữ nguyên phạm vi', 'Propose original scope')
            : t('Gửi phương án', 'Send proposal')
          : t('Phương án phạm vi', 'Scope proposal')}
      </Button>
      <Modal
        open={open}
        title={
          previous
            ? t('Phiên bản trước', 'Previous version') +
              ' · V' +
              previous.number
            : t('Phạm vi trước báo giá', 'Pre-quote scope')
        }
        width={780}
        maskClosable={false}
        closable={!busy}
        keyboard={!busy}
        footer={null}
        onCancel={() => {
          if (previous) {
            compare(undefined)
            return
          }
          toggle(false)
          if (updated) refresh?.()
          mark(false)
        }}
      >
        {previous && (
          <>
            <Button autoFocus onClick={() => compare(undefined)}>
              {t('Quay lại bản hiện tại', 'Return to current version')}
            </Button>
            <Tag>{labels[previous.status]?.[i]}</Tag>
            {documents(previous)}
            {map(previous)}
            {previous.status === 'CONFIRMED' && (
              <Alert
                type="info"
                message={t(
                  'Bản xác nhận này chỉ để đối chiếu. Phương án hiện tại cần được xác nhận riêng.',
                  'This past confirmation is for reference. The current proposal needs a separate confirmation.',
                )}
              />
            )}
            {failed && (
              <Alert
                type="error"
                message={t(
                  'Không tải được phiên bản này. Vui lòng thử lại.',
                  'Unable to load this version. Please retry.',
                )}
              />
            )}
            {explanations(previous)}
            {previous.changes.map((line) => (
              <section key={line.field}>
                <h4>{line.label}</h4>
                <p>
                  {line.original} → {line.proposed}
                </p>
                <p>{line.reason}</p>
                {compareLine(line)}
                {previous.submitted
                  .filter((v) => v.field === line.field)
                  .map((v) => (
                    <p key={v.field}>
                      {labels[v.decision][i]} {v.note}
                    </p>
                  ))}
              </section>
            ))}
            {offer?.changes
              .filter((line) => !earlier.has(line.field))
              .map((line) => (
                <section key={line.field}>
                  <Tag color="blue">
                    {t('Mới trong bản hiện tại', 'Added in current proposal')} ·
                    V{offer.number}
                  </Tag>
                  <h4>{line.label}</h4>
                  <p>
                    {line.original} → {line.proposed}
                  </p>
                  <p>{line.reason}</p>
                </section>
              ))}
            {previous.previousId && (
              <Button
                loading={busy}
                onClick={() => void history(previous.previousId!)}
              >
                {t('Xem bản trước', 'View previous version')}
              </Button>
            )}
          </>
        )}
        {!previous && (
          <div style={{ display: 'grid', gap: 14 }}>
            {failed && (
              <Alert
                type="error"
                message={t(
                  'Kiểm tra lại phiên bản, hạn phản hồi, tình trạng khảo sát và các yêu cầu còn mở.',
                  'Check version, deadline, survey and open requests.',
                )}
                action={
                  (!publish || !offer) && (
                    <Button onClick={() => void load()}>
                      {t('Tải lại', 'Reload')}
                    </Button>
                  )
                }
              />
            )}
            {publish && !offer && (
              <>
                {source && (
                  <strong>
                    {t('Trả lời khách hàng về', 'Respond to customer on')} V
                    {source.number}
                  </strong>
                )}
                {issues.map((v) => (
                  <label key={v.field}>
                    <strong>
                      {source?.changes.find((x) => x.field === v.field)?.label}
                    </strong>
                    <p>
                      {labels[v.decision][i]} · {v.note}
                    </p>
                    {t('Phản hồi gửi khách', 'Reply to customer')}
                    <textarea
                      required
                      className="ant-input"
                      maxLength={1000}
                      disabled={busy}
                      value={answers[v.field] ?? ''}
                      onChange={(e) =>
                        setAnswers({ ...answers, [v.field]: e.target.value })
                      }
                    />
                  </label>
                ))}
                <Alert
                  type="info"
                  message={
                    publish.unchanged
                      ? t(
                          'Khách cần xác nhận lại toàn bộ phạm vi đã gửi.',
                          'The customer must confirm the submitted scope again.',
                        )
                      : t(
                          'Khách sẽ nhận toàn bộ thay đổi và lý do trong bản xem trước.',
                          'All previewed changes and reasons will be shared.',
                        )
                  }
                />
                <label>
                  {t('Hạn phản hồi', 'Due date')}{' '}
                  <input
                    type="datetime-local"
                    value={due}
                    onChange={(e) => date(e.target.value)}
                  />
                </label>
                <Button
                  type="primary"
                  aria-label={t('Xác nhận phát hành', 'Publish')}
                  loading={busy}
                  disabled={
                    disabled ||
                    busy ||
                    failed ||
                    source === undefined ||
                    issues.some((v) => !answers[v.field]?.trim()) ||
                    !due ||
                    new Date(due).getTime() <= Date.now()
                  }
                  onClick={() =>
                    void load('', {
                      ...publish,
                      respondingTo: source?.id,
                      answers: issues.map((v) => ({
                        field: v.field,
                        text: answers[v.field].trim(),
                      })),
                      due: new Date(due).toISOString(),
                    })
                  }
                >
                  {t('Xác nhận phát hành', 'Publish')}
                </Button>
              </>
            )}
            {offer === null && !busy && (
              <p>{t('Chưa có phương án', 'No proposal yet')}</p>
            )}
            {offer && (
              <>
                <Space wrap>
                  <strong>V{offer.number}</strong>
                  <Tag>{labels[offer.status]?.[i]}</Tag>
                  {!publish && offer.previousId && (
                    <Button
                      disabled={busy}
                      onClick={() => void history(offer.previousId!)}
                    >
                      {t('Xem bản trước', 'View previous version')}
                    </Button>
                  )}
                  {!publish &&
                    offer.lastRespondedId &&
                    offer.lastRespondedId !== offer.previousId &&
                    offer.lastRespondedId !== offer.lastConfirmedId && (
                      <Button
                        disabled={busy}
                        onClick={() => void history(offer.lastRespondedId!)}
                      >
                        {t(
                          'So với lần khách phản hồi gần nhất',
                          'Compare last customer response',
                        )}
                      </Button>
                    )}
                  {!publish &&
                    offer.lastConfirmedId &&
                    offer.lastConfirmedId !== offer.previousId && (
                      <Button
                        disabled={busy}
                        onClick={() => void history(offer.lastConfirmedId!)}
                      >
                        {t(
                          'So với bản đã xác nhận',
                          'Compare last confirmation',
                        )}
                      </Button>
                    )}
                  {documents(offer)}
                  {new Date(offer.due).toLocaleString(lang)} ·{' '}
                  {offer.submitted.length}/{offer.changes.length}
                </Space>
                {offer.reason && <p>{offer.reason}</p>}
                {map(offer)}
                {manager &&
                  offer.live &&
                  offer.canSign &&
                  !rework &&
                  ref &&
                  orderV2Flag(import.meta.env.VITE_ORDER_V2_OFFLINE_CONFIRMATION_ENABLED) && (
                    <Space direction="vertical">
                      <Button
                        disabled={busy}
                        onClick={() => void download(offer, 'signing')}
                      >
                        {t('Tải phiếu ký trực tiếp', 'Download signature form')}
                      </Button>
                      <OfflineConfirmation
                        key={offer.id + ':' + offer.version}
                        id={id}
                        proposal={ref}
                      />
                    </Space>
                  )}
                {explanations(offer)}
                {!manager && offer.live && available.length > 1 && (
                  <Button
                    disabled={busy}
                    onClick={() => edit([...votes, ...available])}
                  >
                    {t('Dùng lại các mục đã đồng ý', 'Reuse prior approvals')} (
                    {available.length})
                  </Button>
                )}
                {offer.changes.map((line) => {
                  const prior = eligible.get(line.field)
                  const related = parents(line.field)
                  const sent = offer.submitted.find(
                    (v) => v.field === line.field,
                  )
                  const draft = choices.get(line.field)
                  return (
                    <article
                      key={line.field}
                      style={{
                        border: '1px solid #d6e3ef',
                        borderRadius: 12,
                        padding: 12,
                      }}
                    >
                      <strong>{line.label}</strong>
                      {related.length > 0 && (
                        <details>
                          <summary>
                            {t('Phụ thuộc vào', 'Depends on')} ({related.length}
                            )
                          </summary>
                          <ul>
                            {related.map((key) => (
                              <li key={key}>
                                {current.get(key)?.label} ·{' '}
                                {current.get(key)?.proposed}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                      {!manager && offer.live && disputed(line.field) && (
                        <Alert
                          type="warning"
                          message={t(
                            'Bạn đang yêu cầu xem lại mục liên quan. Không thể dùng lại đồng ý cũ cho mục này.',
                            'A related field is under review. You cannot reuse the previous approval for this item.',
                          )}
                        />
                      )}
                      <p>
                        {line.field === 'original' ? (
                          line.original
                        ) : (
                          <>
                            {line.original} → {line.proposed}
                          </>
                        )}
                      </p>
                      <p>{line.reason}</p>
                      {sent ? (
                        <p>
                          {labels[sent.decision][i]} · {sent.note}
                          {sent.sourceOffer && (
                            <Tag>
                              {t('Kế thừa từ', 'Reused from')} V
                              {offer.number - 1}
                            </Tag>
                          )}
                        </p>
                      ) : (
                        !manager &&
                        offer.live && (
                          <>
                            {prior && (
                              <Button
                                disabled={busy}
                                onClick={() => edit([...votes, prior])}
                              >
                                {t('Dùng lại đồng ý từ', 'Reuse approval from')}{' '}
                                V{offer.number - 1}
                              </Button>
                            )}
                            {draft?.sourceOffer && (
                              <Tag>
                                {t(
                                  'Đã chọn dùng lại, chưa gửi',
                                  'Selected for reuse, not submitted',
                                )}
                              </Tag>
                            )}
                            <select
                              className="ant-input"
                              aria-label={line.label}
                              value={draft?.decision ?? ''}
                              disabled={busy}
                              onChange={(e) =>
                                update(
                                  line.field,
                                  e.target.value,
                                  draft?.note ?? '',
                                )
                              }
                            >
                              <option value="">
                                {t('Chọn phản hồi', 'Select a response')}
                              </option>
                              {[
                                'ACCEPT',
                                'ORIGINAL',
                                'CHANGE',
                                'ALTERNATIVE',
                                'QUESTION',
                                'REMOVE',
                              ].map((k) => (
                                <option key={k} value={k}>
                                  {labels[k][i]}
                                </option>
                              ))}
                            </select>
                            {draft && (
                              <textarea
                                disabled={busy}
                                className="ant-input"
                                maxLength={1000}
                                placeholder={t('Nội dung phản hồi', 'Response')}
                                value={draft.note}
                                onChange={(e) =>
                                  update(
                                    line.field,
                                    draft.decision,
                                    e.target.value,
                                  )
                                }
                              />
                            )}
                          </>
                        )
                      )}
                    </article>
                  )
                })}
                {manager && !publish && offer.status === 'OPEN' && (
                  <>
                    <input
                      className="ant-input"
                      maxLength={500}
                      placeholder={t(
                        'Lý do rút công bố cho khách',
                        'Public withdrawal reason',
                      )}
                      value={reason}
                      onChange={(e) => explain(e.target.value)}
                    />
                    <Button
                      disabled={busy || !reason.trim()}
                      onClick={() =>
                        void load('/close', {
                          ...ref,
                          confirmed: false,
                          reason,
                        })
                      }
                    >
                      {t('Rút phương án', 'Withdraw proposal')}
                    </Button>
                  </>
                )}
                {!manager && offer.live && remaining > 0 && (
                  <>
                    {votes.some((v) => v.sourceOffer) && (
                      <Alert
                        type="info"
                        message={t(
                          'Kiểm tra lại trước khi gửi. Sửa ghi chú sẽ tạo phản hồi mới. Bạn vẫn cần xác nhận toàn bộ phạm vi.',
                          'Review before submitting. Editing a note creates a new response. A final scope confirmation is still required.',
                        )}
                      />
                    )}
                    {votes.some((v) => v.decision !== 'ACCEPT') && (
                      <Alert
                        type="warning"
                        message={t(
                          'Khi gửi yêu cầu thay đổi, phiên bản này sẽ đóng để Manager điều chỉnh.',
                          'Submitting changes will close this version for revision.',
                        )}
                      />
                    )}
                    <Space wrap>
                      {[false, true].map((submit) => (
                        <Button
                          key={String(submit)}
                          disabled={
                            busy ||
                            !votes.length ||
                            (!submit && votes.some((v) => v.sourceOffer)) ||
                            (submit &&
                              votes.some(
                                (v) =>
                                  v.decision !== 'ACCEPT' && !v.note.trim(),
                              ))
                          }
                          onClick={() =>
                            void load('/reply', {
                              offer: offer.id,
                              version: offer.version,
                              votes,
                              submit,
                            })
                          }
                        >
                          {submit
                            ? t('Gửi phản hồi', 'Submit responses')
                            : t('Lưu nháp', 'Save draft')}
                        </Button>
                      ))}
                    </Space>
                  </>
                )}
                {!manager && offer.live && remaining === 0 && rework && (
                  <Space direction="vertical">
                    <Alert
                      type="warning"
                      message={t(
                        'Cần rà lại dịch vụ, checklist, POI và đính kèm lại tài liệu. Bản đã gửi vẫn có hiệu lực cho đến khi bạn gửi lại.',
                        'Review services, checklists and POIs, then reattach files. The current submission remains effective until resubmission.',
                      )}
                    />
                    {revision?.offer === offer.id ? (
                      <Button
                        type="primary"
                        href={
                          customerHref({ screen: 'createOrder' }) +
                          '?revision=' +
                          encodeURIComponent(revision.draft)
                        }
                      >
                        {t('Tiếp tục với bản nháp', 'Continue editing')}
                      </Button>
                    ) : (
                      offer.canRework &&
                      orderV2Flag(import.meta.env.VITE_ORDER_V2_REWORK_ENABLED) && (
                        <>
                          <Checkbox
                            checked={confirmed}
                            onChange={(e) => agree(e.target.checked)}
                          >
                            {t(
                              offer.statement,
                              'I agree to review the revised draft before resubmitting.',
                            )}
                          </Checkbox>
                          <Button
                            disabled={!confirmed || busy}
                            onClick={() => void beginRevision()}
                          >
                            {t('Mở bản nháp cập nhật', 'Open revised draft')}
                          </Button>
                        </>
                      )
                    )}
                  </Space>
                )}
                {!manager && offer.live && remaining === 0 && !rework && (
                  <>
                    <Checkbox
                      checked={confirmed}
                      onChange={(e) => agree(e.target.checked)}
                    >
                      {t(
                        offer.statement,
                        'I confirm this scope and its changes. This is not acceptance of a price.',
                      )}
                    </Checkbox>
                    <Button
                      type="primary"
                      disabled={!confirmed || busy}
                      onClick={() =>
                        void load('/close', { ...ref, confirmed: true })
                      }
                    >
                      {t('Xác nhận phạm vi', 'Confirm scope')}
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
