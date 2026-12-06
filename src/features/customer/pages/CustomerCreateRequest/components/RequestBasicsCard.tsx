import { FormOutlined } from '@ant-design/icons'
import { Card, FormField } from '../../../components/common/ui'
import { useI18n } from '../../../../../shared/i18n'
import type { FormErrors, FormState, UpdateField } from '../../../lib/createOrder/types'
import { requestBasicsMessages } from './RequestBasicsCard.messages'

type Props = { form: FormState; errors: FormErrors; update: UpdateField }

/** Description used by the create-request flow. */
export function RequestBasicsCard({ form, update }: Props) {
  const { t } = useI18n(requestBasicsMessages)
  return (
    <Card icon={<FormOutlined />} title={t.cardTitle}>
      <FormField id="co-desc" label={t.descriptionLabel}>
        <textarea
          id="co-desc"
          className="co-input"
          rows={5}
          value={form.description}
          placeholder={t.descriptionPlaceholder}
          onChange={(e) => update('description', e.target.value)}
        />
      </FormField>
    </Card>
  )
}
