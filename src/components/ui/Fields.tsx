// Formularzeilen fuer gruppierte Listen (<Group>). Jede Beschriftung ist mit
// ihrem Feld verknuepft.

import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import { isBadEuroInput, parseEuroInput } from '../../lib/amount'
import { formatAmountInput } from '../../lib/format'
import { formatDate, todayISO } from '../../lib/utils'

const row = 'flex min-h-[2.75rem] items-center gap-3 px-4'
const bare = 'min-w-0 bg-transparent py-2.5 text-body text-label placeholder:text-label2/70 focus:outline-none'

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'size'> & {
  value: string
  onChange: (value: string) => void
  inputRef?: Ref<HTMLInputElement>
}

export function TextRow({
  label, value, onChange, inputRef, inline = false, ...rest
}: InputProps & {
  label: string
  /** Beschriftung sichtbar links, Wert rechts. */
  inline?: boolean
}) {
  const id = useId()
  return (
    <div className={row}>
      {inline && <label htmlFor={id} className="flex-none text-body text-label">{label}</label>}
      <input
        {...rest}
        id={id}
        ref={inputRef}
        aria-label={label}
        placeholder={rest.placeholder ?? (inline ? 'Optional' : label)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={bare + (inline ? ' flex-1 text-right' : ' w-full')}
      />
    </div>
  )
}

export const AMOUNT_HINT = 'Bitte eindeutig eingeben, z. B. 1.234,50'

/** Betrag: Dezimaltastatur, Euro als Suffix, beim Verlassen "0,00"-Format. */
export function AmountRow({
  label, value, onChange, allowZero = false, inputRef, error, ...rest
}: InputProps & { label: string; allowZero?: boolean; error?: string | null }) {
  const id = useId()
  // Reine Nullen erst beim Verlassen melden: so beginnt, wer "0,50" tippt.
  const [left, setLeft] = useState(false)
  const zero = /^[0.,]+$/.test(value.trim())
  const bad = isBadEuroInput(value, { allowZero }) && (!zero || left)
  const message = error ?? (bad ? (zero ? 'Bitte einen Betrag über 0 eintragen oder das Feld leeren.' : AMOUNT_HINT) : null)
  return (
    <div>
      <div className={row}>
        <label htmlFor={id} className="flex-none text-body text-label">{label}</label>
        <input
          {...rest}
          id={id}
          ref={inputRef}
          inputMode="decimal"
          value={value}
          placeholder={rest.placeholder ?? '0,00'}
          aria-invalid={!!message}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => { setLeft(false); rest.onFocus?.(e) }}
          onBlur={() => {
            setLeft(true)
            const n = parseEuroInput(value, { allowZero })
            if (n !== null) onChange(formatAmountInput(n))
          }}
          className={bare + ' w-full flex-1 text-right tabular-nums'}
        />
        <span className="text-body text-label2" aria-hidden>€</span>
      </div>
      {message && <p role="alert" className="px-4 pb-2 text-footnote text-negative">{message}</p>}
    </div>
  )
}

/** Auswahl mit dem nativen iOS-Auswahlrad. */
export function SelectRow({
  label, value, onChange, children, disabled,
}: {
  disabled?: boolean
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <div className={row}>
      <label htmlFor={id} className="flex-none text-body text-label">{label}</label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 appearance-none truncate bg-transparent py-2.5 text-right text-body text-label2 focus:outline-none disabled:opacity-50"
        style={{ textAlignLast: 'right' }}
      >
        {children}
      </select>
      <span className="text-footnote text-label2" aria-hidden>⌃⌄</span>
    </div>
  )
}

export function DateRow({
  label = 'Datum', value, onChange,
}: {
  label?: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className={row + ' relative justify-between'}>
      <span className="text-body text-label" aria-hidden>{label}</span>
      <span className="rounded-lg bg-fill/15 px-2.5 py-1 text-body text-label" aria-hidden>
        {value === todayISO() ? 'Heute' : value ? formatDate(value) : 'Wählen'}
      </span>
      {/* Das echte Feld liegt unsichtbar ueber der ganzen Zeile. */}
      <input
        type="date"
        aria-label={label}
        value={value}
        required
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.()
          } catch {
            /* Browser ohne showPicker oeffnet selbst. */
          }
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  )
}

export function ToggleRow({
  label, hint, checked, onChange, disabled,
}: {
  label: string
  disabled?: boolean
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={row + ' w-full justify-between py-2 text-left disabled:opacity-50'}
    >
      <span className="min-w-0">
        <span className="block text-body text-label">{label}</span>
        {hint && <span className="block text-footnote text-label2">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-[31px] w-[51px] flex-none rounded-full transition-colors ${checked ? 'bg-tint' : 'bg-fill/30'}`}
      >
        <span
          className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-[left] ${checked ? 'left-[22px]' : 'left-[2px]'}`}
        />
      </span>
    </button>
  )
}

/** Monat ('YYYY-MM') mit dem nativen Auswahlfeld. `clearable`: darf leer sein. */
export function MonthRow({
  label, value, onChange, clearable = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  clearable?: boolean
}) {
  const id = useId()
  return (
    <div className={row}>
      <label htmlFor={id} className="flex-none text-body text-label">{label}</label>
      <input
        id={id}
        type="month"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={bare + ' flex-1 text-right'}
      />
      {clearable && value && (
        <button type="button" aria-label={`${label} leeren`} onClick={() => onChange('')} className="hit text-subhead text-tint">
          Leeren
        </button>
      )}
    </div>
  )
}

/** Loeschen am Ende eines Formulars. */
export function DeleteRow({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="min-h-[2.75rem] w-full text-body text-negative active:bg-fill/15 disabled:opacity-40">
      {label}
    </button>
  )
}
