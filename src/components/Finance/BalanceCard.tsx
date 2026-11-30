import { motion } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import AvatarCircle from '../ui/AvatarCircle'
import { computeBalance, formatMoney } from '../../lib/utils'
import { openDebt } from '../../lib/settle'
import type { AvatarRole, Person } from '../../types'

// Die Saldo-Uebersicht: beide stehen FEST links und rechts (der Haushalt hat
// genau zwei Personen). Der Pfeil zeigt zu der Person, die Geld bekommt.
// Die Karte ist in Hell und Dunkel bewusst dunkel.

const ROLE: Record<AvatarRole, { ring: string; bg: string; text: string; name: string }> = {
  debtor:   { ring: 'ring-2 ring-red-400/50',     bg: 'bg-red-500/25',     text: 'text-red-200',     name: 'text-red-300' },
  creditor: { ring: 'ring-2 ring-emerald-400/50', bg: 'bg-emerald-500/25', text: 'text-emerald-200', name: 'text-emerald-300' },
  neutral:  { ring: '',                           bg: 'bg-white/[0.08]',   text: 'text-zinc-300',    name: 'text-zinc-400' },
}

function RoleAvatar({ name, avatarUrl, role }: { name: string; avatarUrl?: string | null; role: AvatarRole }) {
  const r = ROLE[role]
  return (
    <div className="flex w-16 flex-none flex-col items-center gap-2">
      <AvatarCircle
        name={name}
        avatarUrl={avatarUrl}
        size={48}
        bgClassName={`${r.bg} transition-colors duration-300`}
        textClassName={`${r.text} text-title3 font-bold`}
        className={`transition-all duration-300 ${r.ring}`}
      />
      <span className={`max-w-full truncate text-subhead font-semibold transition-colors duration-300 ${r.name}`}>
        {name}
      </span>
    </div>
  )
}

export default function BalanceCard({ onSettle }: { onSettle: () => void }) {
  const { expenses, settlements, nameA, nameB, profileA, profileB } = useApp()
  const debt = openDebt(computeBalance(expenses, settlements).net)
  const nameOf = (p: Person) => (p === 'A' ? nameA : nameB)
  const roleOf = (p: Person): AvatarRole => (!debt ? 'neutral' : debt.to === p ? 'creditor' : 'debtor')
  const sentence = debt
    ? `${nameOf(debt.from)} schuldet ${nameOf(debt.to)} ${formatMoney(debt.amount)}`
    : 'Ausgeglichen'

  return (
    <section aria-label="Saldo" className="overflow-hidden rounded-3xl bg-zinc-900 p-5 shadow-soft dark:ring-1 dark:ring-white/10">
      <h2 className="mb-5 text-caption font-medium uppercase tracking-[0.06em] text-zinc-400">
        Aktueller Saldo
      </h2>
      {/* Fuer VoiceOver genuegt der eine Satz. */}
      <p className="sr-only">{sentence}</p>

      <div className="flex items-center justify-between" aria-hidden>
        <RoleAvatar name={nameA} avatarUrl={profileA?.avatar_url} role={roleOf('A')} />

        {!debt ? (
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 px-3">
            <div className="flex w-full items-center gap-1.5">
              <div className="h-px flex-1 bg-emerald-500/40" />
              <span className="text-title3 text-emerald-400">✓</span>
              <div className="h-px flex-1 bg-emerald-500/40" />
            </div>
            <span className="text-footnote font-medium text-emerald-400">Ausgeglichen</span>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col items-center gap-2 px-3">
            <span className="text-title2 font-bold tabular-nums tracking-tight text-white">
              {formatMoney(debt.amount)}
            </span>
            <motion.div
              data-arrow={debt.to}
              className="flex w-full items-center"
              initial={false}
              animate={{ scaleX: debt.to === 'A' ? -1 : 1 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              style={{ originX: '50%' }}
            >
              <div
                className="h-[2px] flex-1"
                style={{ background: 'linear-gradient(to right, rgba(255,255,255,0.06), rgba(255,255,255,0.35))' }}
              />
              <svg width="10" height="16" viewBox="0 0 10 16" className="shrink-0 text-white/40">
                <path d="M0 1L9 8L0 15Z" fill="currentColor" />
              </svg>
            </motion.div>
            <span className="text-center text-footnote font-medium text-zinc-300">{sentence}</span>
          </div>
        )}

        <RoleAvatar name={nameB} avatarUrl={profileB?.avatar_url} role={roleOf('B')} />
      </div>

      {debt && (
        <button
          type="button"
          onClick={onSettle}
          className="mt-5 min-h-[44px] w-full rounded-xl bg-white text-body font-semibold text-zinc-900 active:opacity-80"
        >
          Ausgleichen
        </button>
      )}
    </section>
  )
}
