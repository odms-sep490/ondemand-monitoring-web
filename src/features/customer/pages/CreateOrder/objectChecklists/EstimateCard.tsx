import { DollarOutlined } from '@ant-design/icons'
import { Card } from '../../../components/common/ui'
import type { Tr } from '../objects/draft'
export function EstimateCard({
  tr,
  checklist = false,
}: {
  tr: Tr
  checklist?: boolean
}) {
  return (
    <Card
      icon={<DollarOutlined />}
      title={
        checklist
          ? tr('Chi phí checklist', 'Checklist cost')
          : tr('Chi phí dự kiến', 'Estimated cost')
      }
    >
      <div className="od-estimate">
        {tr(
          'Quản lý sẽ gửi báo giá sau khi xác nhận phạm vi giám sát với bạn.',
          'A manager will send a quote after confirming the scope with you.',
        )}
      </div>
    </Card>
  )
}
