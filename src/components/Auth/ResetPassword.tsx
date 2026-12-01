import { motion } from 'framer-motion'
import { useAuth } from '../../context/AuthContext'
import PasswordForm from './PasswordForm'
import { HouseIcon } from '../ui/Icon'

/**
 * Recovery-Screen: erscheint, wenn der Nutzer über den Link aus der
 * Reset-Mail hereinkommt (Auth-Event PASSWORD_RECOVERY). Er hat dann zwar eine
 * gültige Sitzung, soll aber zuerst ein neues Passwort setzen — deshalb liegt
 * dieser Screen in App.tsx vor der eigentlichen App.
 */
export default function ResetPassword() {
  const { signOut } = useAuth()

  return (
    <div data-scroll className="frame overflow-y-auto bg-bg">
    <div className="flex min-h-full items-center justify-center px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),1.5rem)]">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
        className="w-full max-w-sm"
      >
        <div className="rounded-3xl bg-surface p-8 shadow-float ring-1 ring-sep">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-[56px] w-[56px] items-center justify-center rounded-[18px] bg-tint text-on-tint">
              <HouseIcon size={28} />
            </div>
            <h1 className="text-title2 font-bold tracking-[-0.5px] text-label">
              Neues Passwort
            </h1>
            <p className="mt-1.5 text-subhead leading-snug text-label2">
              Vergib jetzt ein neues Passwort für deinen Account.
            </p>
          </div>

          <PasswordForm submitLabel="Passwort setzen" />

          <div className="mt-6 text-center text-footnote text-label2">
            <button
              type="button"
              onClick={() => void signOut()}
              className="font-semibold text-tint transition-opacity duration-150"
            >
              Abbrechen und abmelden
            </button>
          </div>
        </div>
      </motion.div>
    </div>
    </div>
  )
}
