import { useState, type FormEvent } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../../context/AuthContext'
import { HouseIcon } from '../ui/Icon'

type Mode = 'login' | 'signup' | 'reset'

export default function Login() {
  const { signIn, signUp, resetPassword } = useAuth()
  const [mode, setMode]         = useState<Mode>('login')
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState<string | null>(null)
  const [info, setInfo]         = useState<string | null>(null)
  const [busy, setBusy]         = useState(false)

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    setInfo(null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setBusy(true)

    if (mode === 'reset') {
      const { error } = await resetPassword(email.trim())
      setBusy(false)
      // Bewusst dieselbe Meldung, egal ob die Adresse existiert — sonst liesse
      // sich hier durchprobieren, wer einen Account hat.
      if (error) setError(error)
      else
        setInfo(
          'Wenn es zu dieser Adresse einen Account gibt, ist eine Mail mit einem ' +
          'Link zum Zurücksetzen unterwegs. Der Link ist nur begrenzt gültig.'
        )
      return
    }

    const fn = mode === 'login' ? signIn : signUp
    const { error } = await fn(email.trim(), password)
    setBusy(false)
    if (error) {
      setError(error)
    } else if (mode === 'signup') {
      setInfo(
        'Account erstellt. Falls die E-Mail-Bestätigung aktiv ist, bitte den ' +
        'Bestätigungslink in der Mail anklicken. Danach einloggen.'
      )
      setMode('login')
    }
  }

  const inputCls =
    'w-full rounded-xl bg-fill/10 px-4 py-3 text-body ' +
    'text-label placeholder:text-label2/70 focus:outline-none focus:ring-2 ' +
    'focus:ring-tint transition-[box-shadow] duration-150'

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
          {/* Logo & Titel */}
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-[56px] w-[56px] items-center justify-center rounded-[18px] bg-tint text-on-tint">
              <HouseIcon size={28} />
            </div>
            <h1 className="text-title2 font-bold tracking-[-0.5px] text-label">
              Haushalt
            </h1>
            <p className="mt-1.5 text-subhead text-label2">
              {mode === 'login'
                ? 'Anmelden, um fortzufahren'
                : mode === 'signup'
                  ? 'Neuen Account erstellen'
                  : 'Passwort zurücksetzen'}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-footnote font-medium text-label2">
                E-Mail
              </label>
              <input aria-label="E-Mail"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
                placeholder="du@beispiel.de"
              />
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <label className="block text-footnote font-medium text-label2">
                    Passwort
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-caption font-medium text-tint transition-opacity duration-150"
                    >
                      Passwort vergessen?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputCls}
                  placeholder="••••••••"
                />
              </div>
            )}

            <AnimatePresence mode="wait">
              {error && (
                <motion.p
                  key="error"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="rounded-xl bg-negative/10 px-4 py-2.5 text-footnote leading-snug text-negative"
                >
                  {error}
                </motion.p>
              )}
              {info && (
                <motion.p
                  key="info"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="rounded-xl bg-positive/10 px-4 py-2.5 text-footnote leading-snug text-positive"
                >
                  {info}
                </motion.p>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={busy}
              className="mt-1 w-full rounded-xl bg-tint py-3 text-body font-semibold text-on-tint transition-all duration-150 active:scale-[0.97] disabled:opacity-55"
            >
              {busy
                ? 'Bitte warten…'
                : mode === 'login'
                  ? 'Anmelden'
                  : mode === 'signup'
                    ? 'Registrieren'
                    : 'Link zum Zurücksetzen schicken'}
            </button>
          </form>

          <div className="mt-6 text-center text-footnote text-label2">
            {mode === 'reset' ? (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-tint transition-opacity duration-150"
              >
                Zurück zur Anmeldung
              </button>
            ) : (
              <>
                {mode === 'login' ? 'Noch kein Account?' : 'Schon registriert?'}{' '}
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                  className="font-semibold text-tint transition-opacity duration-150"
                >
                  {mode === 'login' ? 'Registrieren' : 'Anmelden'}
                </button>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </div>
    </div>
  )
}
