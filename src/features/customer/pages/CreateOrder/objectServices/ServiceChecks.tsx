import { Tag } from 'antd'
import type { Tr } from '../objects/draft'
import type { ServiceOptions } from './contract'
import './ServiceChecks.css'

export function ServiceChecks({
  service,
  objectId,
  tr,
}: {
  service: Pick<
    ServiceOptions['services'][number],
    'checksByObject' | 'checklists'
  >
  objectId: string
  tr: Tr
}) {
  // An empty Phase 4 list is authoritative. Only older responses use the catalog list.
  const checks =
    service.checksByObject == null
      ? service.checklists.map((c, i) => ({
          code: String(i),
          titleVi: c.content,
          titleEn: c.content,
          outcome: c.required ? ('REQUIRED' as const) : ('OPTIONAL' as const),
        }))
      : (service.checksByObject[objectId] ?? [])
  if (!checks.length)
    return (
      <p>
        {tr(
          'Chưa có hạng mục gợi ý phù hợp. Bạn có thể yêu cầu tư vấn.',
          'No matching tasks yet. You can ask for advice.',
        )}
      </p>
    )
  return (
    <section className="osp-checks">
      <h4>
        {tr('Hạng mục gợi ý cho đối tượng này', 'Suggested items for this object')} ·{' '}
        {checks.length}
      </h4>
      <ol>
        {checks.map((c) => (
          <li key={c.code}>
            <span>{tr(c.titleVi, c.titleEn)}</span>
            <Tag>{tr('Gợi ý', 'Suggested')}</Tag>
          </li>
        ))}
      </ol>
    </section>
  )
}
