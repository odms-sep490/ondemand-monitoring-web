import { useEffect, useState } from 'react'
import {
  CameraOutlined,
  VideoCameraOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons'
import { Alert, Button, Skeleton, Tag } from 'antd'
import {
  catalogApi,
  type ServiceResponse,
} from '../../../features/admin/api/catalogApi'
import { customerApi } from '../../../features/customer/api/customerApi'
import type { ServiceChecklistItem } from '../../../features/customer/lib/checklist/types'
import {
  localizeServiceName,
  localizeServiceDescription,
} from '../../../features/customer/lib/i18n/serviceNames'
import {
  ServiceImage,
  serviceFallbackImage,
} from '../../../features/customer/pages/CreateOrder/components/ServicePicker'
import { useLanguage } from '../../i18n'
import './servicePreview.css'

function mediaLabels(images: number, videos: number, vi: boolean) {
  return (
    <>
      {images > 0 && (
        <span>
          <CameraOutlined /> {images}{' '}
          {vi ? 'ảnh' : images === 1 ? 'photo' : 'photos'}
        </span>
      )}
      {videos > 0 && (
        <span>
          <VideoCameraOutlined /> {videos}{' '}
          {vi || videos === 1 ? 'video' : 'videos'}
        </span>
      )}
    </>
  )
}

type Preview = { service: ServiceResponse; rows: ServiceChecklistItem[] }
export default function ServicePreview({
  id,
  customer,
}: {
  id: string
  customer: boolean
}) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<Preview | 'error' | 'unavailable'>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([
      catalogApi.getService(id, signal),
      customerApi.getServiceChecklist(id, signal),
    ])
      .then(([service, items]) => {
        if (signal.aborted) return
        if (!service.isActive || service.id !== id)
          return setResult('unavailable')
        const rows = items
          .filter(
            (row) =>
              row.serviceId === id && row.serviceActive && row.checklistActive,
          )
          .sort((a, b) => a.displayOrder - b.displayOrder)
        setResult({ service, rows })
      })
      .catch((e) => {
        if (!signal.aborted)
          setResult([403, 404].includes(e?.status) ? 'unavailable' : 'error')
      })
    return () => controller.abort()
  }, [id, attempt])
  if (!result) return <Skeleton active />
  if (result === 'unavailable')
    return (
      <Alert
        type="info"
        showIcon
        message={vi ? 'Dịch vụ này hiện không khả dụng.' : 'Service unavailable.'}
      />
    )
  if (result === 'error')
    return (
      <Alert
        type="warning"
        showIcon
        message={vi ? 'Chưa tải được dịch vụ.' : 'Could not load service.'}
        action={
          <Button
            onClick={() => {
              setResult(undefined)
              retry((n) => n + 1)
            }}
          >
            {vi ? 'Thử lại' : 'Retry'}
          </Button>
        }
      />
    )
  const { service, rows } = result
  const name = localizeServiceName(service.name, lang)
  const images = rows.reduce((sum, r) => sum + (r.includedImageCount ?? 0), 0)
  const videos = rows.reduce((sum, r) => sum + (r.includedVideoCount ?? 0), 0)
  return (
    <section className="gs-service">
      {customer && (
        <div className="gs-cover">
          <ServiceImage
            imageUrl={service.imageUrl}
            fallbackImageUrl={
              service.fallbackImageUrl || serviceFallbackImage(service, name)
            }
            noImage={vi ? 'Chưa có ảnh minh họa' : 'No preview available'}
          />
        </div>
      )}
      <div>
        <h2>{name}</h2>
        {service.description && (
          <p>{localizeServiceDescription(service.description, lang)}</p>
        )}
      </div>
      {customer && images + videos > 0 && (
        <div className="gs-outputs">
          <strong>
            {vi ? 'Sản phẩm bàn giao mặc định' : 'Default deliverables'}
          </strong>
          <div className="gs-media">{mediaLabels(images, videos, vi)}</div>
        </div>
      )}
      <div>
        <h3>
          <UnorderedListOutlined />
          {customer
            ? vi
              ? 'Nội dung giám sát'
              : 'Monitoring tasks'
            : vi
              ? 'Checklist mặc định'
              : 'Default checklist'}
          <Tag color="blue">{rows.length}</Tag>
        </h3>
        {rows.length === 0 ? (
          <p>{vi ? 'Chưa có hạng mục mặc định.' : 'No default tasks yet.'}</p>
        ) : (
          <ol>
            {rows.map((row, i) => (
              <li key={row.id}>
                <span className="gs-num">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <strong>{row.content}</strong>
                  {row.required && (
                    <Tag color="blue">{vi ? 'Bắt buộc' : 'Required'}</Tag>
                  )}
                  <div className="gs-media">
                    {mediaLabels(
                      row.includedImageCount ?? 0,
                      row.includedVideoCount ?? 0,
                      vi,
                    )}
                  </div>
                  {row.description && row.description !== row.content && (
                    <details>
                      <summary>{vi ? 'Chi tiết' : 'Details'}</summary>
                      <p>{row.description}</p>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
