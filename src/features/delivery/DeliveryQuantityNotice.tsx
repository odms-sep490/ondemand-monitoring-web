import { useLanguage } from '../../shared/i18n'
import type { DeliveryQuantitySummary } from './deliveryQuantity'

export function DeliveryQuantityNotice({
  summary,
  checklistTitles,
  stage = 'delivery',
}: {
  summary?: DeliveryQuantitySummary | null
  checklistTitles?: Record<string, string>
  stage?: 'evidence' | 'delivery'
}) {
  const { lang } = useLanguage()
  if (!summary || summary.ready) return null
  const vi = lang === 'vi'
  const evidence = stage === 'evidence'
  return (
    <div
      role="alert"
      className="delivery-quantity-notice"
      style={{
        padding: '12px 16px',
        margin: '12px 0',
        borderRadius: 10,
        border: '1px solid #f5c771',
        background: '#fff8e8',
        color: '#784916',
      }}
    >
      <strong>
        {vi
          ? evidence ? 'Chưa đủ ảnh/video riêng biệt cho nhiệm vụ' : 'Chưa đủ ảnh/video riêng biệt để gửi khách hàng'
          : evidence ? 'Not enough distinct evidence files for this mission' : 'Not enough distinct files for customer delivery'}
      </strong>
      <p style={{ margin: '4px 0' }}>
        {vi
          ? `${evidence ? 'Đã gắn' : 'Đã chọn'} ${summary.distinctImages}/${summary.requiredImages} ảnh · ${summary.distinctVideos}/${summary.requiredVideos} video riêng biệt.`
          : `${evidence ? 'Attached' : 'Selected'} ${summary.distinctImages}/${summary.requiredImages} distinct images · ${summary.distinctVideos}/${summary.requiredVideos} distinct videos.`}
      </p>
      <p style={{ margin: '4px 0' }}>
        {vi
          ? `Cần bổ sung ${summary.missingImages} ảnh · ${summary.missingVideos} video${summary.missingFiles > summary.missingImages + summary.missingVideos ? ` · ${summary.missingFiles - summary.missingImages - summary.missingVideos} tệp ảnh/video` : ''} phù hợp vào các checklist còn thiếu.`
          : `Add ${summary.missingImages} images · ${summary.missingVideos} videos${summary.missingFiles > summary.missingImages + summary.missingVideos ? ` · ${summary.missingFiles - summary.missingImages - summary.missingVideos} image/video files` : ''} to the checklists with a shortfall.`}
      </p>
      {checklistTitles &&
        summary.checklists.some((row) => checklistTitles[row.checklistId]) && (
          <ul style={{ margin: '8px 0', paddingLeft: 20 }}>
            {summary.checklists
              .filter((row) => checklistTitles[row.checklistId])
              .map((row) => (
                <li key={row.checklistId}>
                  {checklistTitles[row.checklistId]}:{' '}
                  {vi
                    ? `còn thiếu ${row.missingFiles} tệp riêng biệt`
                    : `${row.missingFiles} distinct files missing`}
                </li>
              ))}
          </ul>
        )}
      <small>
        {vi
          ? evidence ? 'Có thể gắn chung media, nhưng mỗi tệp chỉ tính một lần vào định mức nhiệm vụ. Hãy chụp/quay thêm và gắn vào mục còn thiếu trước khi hoàn tất. Chỉ tính tệp đã tải lên và xác thực.' : 'Có thể dùng chung media làm bằng chứng, nhưng mỗi tệp chỉ tính một lần vào định mức bàn giao. Tệp dư ở mục khác không bù cho checklist còn thiếu.'
          : evidence ? 'Shared evidence counts once toward mission quantities. Capture and attach more files before finishing. Only uploaded, validated files count.' : 'Evidence can be shared, but each file counts once toward delivery quantities. Surplus in another checklist cannot cover a shortfall.'}
      </small>
    </div>
  )
}
