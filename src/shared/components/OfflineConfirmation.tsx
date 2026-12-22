import { useState } from 'react'
import { Alert, Button, Checkbox, Input, Space } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'
import { OrderFileUploader } from './OrderFileUploader'

type Ref = { offer: string; version: number; fingerprint: string }
type Page = {
  ref: Ref
  number: number
  lastRejection?: string
  issuedAt: string
  changes: {
    field: string
    label: string
    original: string
    proposed: string
  }[]
  evidence?: {
    round: string
    file?: string
    signedAt?: string
    rejection?: string
  }
}
export function OfflineConfirmation({
  id,
  proposal,
  refresh,
}: {
  id: string
  proposal?: Ref
  refresh?: () => void
}) {
  const { lang } = useLanguage()
  const t = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const [page, setPage] = useState<Page | null>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [ready, setReady] = useState(false)
  const [signed, setSigned] = useState('')
  const [checked, check] = useState(false)
  const [downloaded, mark] = useState(false)
  const [reason, note] = useState('')
  const [done, finish] = useState(false)
  const path = '/api/order-offline/' + encodeURIComponent(id)
  const evidence = page?.evidence
  async function run(task: () => Promise<void>) {
    if (busy) return
    wait(true)
    fail(false)
    try {
      await task()
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  function start() {
    void run(async () => {
      const result = await apiRequest<Page | null>(
        path + (proposal ? '/open' : ''),
        proposal ? { method: 'POST', body: proposal } : undefined,
      )
      setPage(result)
      check(false)
      mark(false)
      note('')
    })
  }
  function download() {
    if (!evidence) return
    void run(async () => {
      const file = await apiRequest<Blob>(
        path + '/' + encodeURIComponent(evidence.round) + '/scan.pdf',
        { responseType: 'blob' },
      )
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = 'signed-' + evidence.round + '.pdf'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      mark(true)
    })
  }
  function review(approved: boolean) {
    if (!page || !evidence) return
    void run(async () => {
      await apiRequest(path + '/review', {
        method: 'POST',
        body: {
          round: evidence.round,
          fingerprint: page.ref.fingerprint,
          approved,
          reason: reason.trim(),
        },
      })
      finish(true)
      refresh?.()
    })
  }
  if (done)
    return (
      <Alert
        type="success"
        message={t('Đã lưu kết quả đối chiếu.', 'Review saved.')}
      />
    )
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      {(!page || error) && (
        <Button loading={busy} onClick={start}>
          {proposal
            ? t('Gửi bản ký trực tiếp', 'Submit signed copy')
            : t('Kiểm tra bản ký trực tiếp', 'Review signed copy')}
        </Button>
      )}
      {error && (
        <Alert
          type="error"
          message={t(
            'Không thể xử lý bản ký. Tải lại đề xuất và kiểm tra phiên bản, hạn phản hồi và quyền truy cập.',
            'Reload the proposal and check the version, deadline and access.',
          )}
        />
      )}
      {page === null && (
        <Alert
          type="info"
          message={t('Chưa có bản ký chờ kiểm tra.', 'No signed copy pending.')}
        />
      )}
      {page && evidence && (
        <>
          <strong>
            {t('Đề xuất', 'Proposal')} V{page.number}
          </strong>
          <code style={{ overflowWrap: 'anywhere' }}>
            {page.ref.fingerprint}
          </code>
          {proposal ? (
            evidence.file ? (
              <Alert
                type="info"
                message={t(
                  'Đã gửi bản ký, chờ quản trị viên đối chiếu.',
                  'Awaiting administrator review.',
                )}
              />
            ) : (
              <>
                <p>
                  {t(
                    'Tải lên một PDF đã ký, tối đa 20 MB. Thời điểm ký phải sau khi phát hành đề xuất.',
                    'Upload one signed PDF up to 20 MB. Signing must follow publication.',
                  )}
                </p>
                {page.lastRejection && (
                  <Alert
                    type="warning"
                    message={t('Lý do từ chối lần trước', 'Previous rejection')}
                    description={page.lastRejection}
                  />
                )}
                <OrderFileUploader
                  key={evidence.round}
                  round={evidence.round}
                  item={page.ref.offer}
                  singlePdf
                  required
                  onReadyChange={setReady}
                />
                <label>
                  {t(
                    'Thời điểm ký (giờ trên thiết bị)',
                    'Signed at (device time)',
                  )}{' '}
                  <input
                    type="datetime-local"
                    step="1"
                    value={signed}
                    onChange={(e) => setSigned(e.target.value)}
                  />
                </label>
                <Checkbox
                  checked={checked}
                  onChange={(e) => check(e.target.checked)}
                >
                  {t(
                    'Tôi đã chứng kiến khách hàng ký đúng phiên bản này.',
                    'I witnessed the customer sign this version.',
                  )}
                </Checkbox>
                <Button
                  loading={busy}
                  disabled={
                    !ready ||
                    !checked ||
                    !signed ||
                    Date.parse(signed) < Date.parse(page.issuedAt) ||
                    Date.parse(signed) > Date.now()
                  }
                  onClick={() =>
                    void run(async () =>
                      setPage(
                        await apiRequest<Page>(path + '/submit', {
                          method: 'POST',
                          body: {
                            round: evidence.round,
                            signedAt: new Date(signed).toISOString(),
                            witnessed: true,
                          },
                        }),
                      ),
                    )
                  }
                >
                  {t('Gửi kiểm tra', 'Submit for review')}
                </Button>
              </>
            )
          ) : (
            <>
              <p>
                {t('Đã ký', 'Signed')} ·{' '}
                {new Date(evidence.signedAt!).toLocaleString(lang)}
              </p>
              {page.changes.map((line) => (
                <div key={line.field}>
                  <strong>{line.label}</strong> {line.original} →{' '}
                  {line.proposed}
                </div>
              ))}
              <Button disabled={busy} onClick={download}>
                {t('Tải bản ký PDF', 'Download signed PDF')}
              </Button>
              <Checkbox
                disabled={!downloaded}
                checked={checked}
                onChange={(e) => check(e.target.checked)}
              >
                {t(
                  'Tôi đã đối chiếu chữ ký, nội dung và mã phiên bản với bản ký.',
                  'I verified the signature, content and version fingerprint.',
                )}
              </Checkbox>
              <Input.TextArea
                aria-label={t('Kết quả đối chiếu', 'Review notes')}
                placeholder={t(
                  'Nhập kết quả đối chiếu hoặc lý do từ chối',
                  'Enter review notes or rejection reason',
                )}
                value={reason}
                maxLength={500}
                onChange={(e) => note(e.target.value)}
              />
              <Space wrap>
                <Button
                  danger
                  disabled={busy || !reason.trim()}
                  onClick={() => review(false)}
                >
                  {t('Từ chối bản ký', 'Reject signed copy')}
                </Button>
                <Button
                  type="primary"
                  disabled={busy || !checked || !reason.trim()}
                  onClick={() => review(true)}
                >
                  {t('Xác minh và chốt phạm vi', 'Verify and confirm scope')}
                </Button>
              </Space>
            </>
          )}
        </>
      )}
    </Space>
  )
}
