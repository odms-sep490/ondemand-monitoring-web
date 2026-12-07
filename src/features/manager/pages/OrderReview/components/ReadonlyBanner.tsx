import { Button } from '../../../../../shared/components/ui'
import { useI18n } from '../../../../../shared/i18n'
import { readonlyBannerMessages } from './ReadonlyBanner.messages'

export function ReadonlyBanner({
  onReturn,
}: {
  onReturn: () => void
}) {
  const { t } = useI18n(readonlyBannerMessages)
  return (
    <div className="odm-or-readonly-banner" role="status">
      <strong>{t.title}</strong>
      <span>{t.body}</span>
      <Button
        type="button"
        variant="primary"
        onClick={onReturn}
      >
        {t.back}
      </Button>
    </div>
  )
}
