import { Button } from 'antd'
import { Icon } from '../Icon'
import { LanguageToggle } from '../LanguageToggle'

type Props = {
  dark: boolean
  label: string
  onToggle: () => void
}

export function PortalPreferences({ dark, label, onToggle }: Props) {
  return (
    <>
      <LanguageToggle className="mgr-lang-toggle" />
      <Button
        type="text"
        className="mgr-icon-btn portal-theme-toggle"
        aria-label={label}
        aria-pressed={dark}
        title={label}
        icon={<Icon name={dark ? 'sun' : 'moon'} width={19} height={19} />}
        onClick={onToggle}
      />
    </>
  )
}
