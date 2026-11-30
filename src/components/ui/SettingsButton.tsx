import { useAuth } from '../../context/AuthContext'
import { useOpenSettings } from '../../lib/settingsAccess'
import AvatarCircle from './AvatarCircle'

export default function SettingsButton() {
  const { profile } = useAuth()
  const open = useOpenSettings()
  return (
    <button type="button" onClick={open} aria-label="Einstellungen" className="flex h-11 w-11 items-center justify-center active:opacity-60">
      <AvatarCircle
        name={profile?.name ?? '?'}
        avatarUrl={profile?.avatar_url}
        size={30}
        bgClassName="bg-tint"
        textClassName="text-on-tint"
      />
    </button>
  )
}
