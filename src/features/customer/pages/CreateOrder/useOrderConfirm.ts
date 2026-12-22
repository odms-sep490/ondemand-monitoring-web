import { useConfirm } from '../../../../shared/components/ui/ConfirmDialog'
import { useLanguage } from '../../../../shared/i18n'

export function useOrderConfirm() {
  const confirm = useConfirm()
  const { lang } = useLanguage()
  return (action: string, description: string, destructive = false) =>
    confirm({
      title: action,
      description,
      confirmLabel: action,
      cancelLabel: lang === 'vi' ? 'Quay lại' : 'Go back',
      tone: destructive ? 'danger' : 'primary',
    })
}
