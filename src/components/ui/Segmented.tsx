import { useId } from 'react'
import { motion } from 'framer-motion'

interface Props<T extends string> {
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  label: string
}

/** Der eine Segment-Umschalter. Fuer wenige, eng verwandte Ansichten. */
export default function Segmented<T extends string>({ options, value, onChange, label }: Props<T>) {
  const id = useId()
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-[0.6rem] bg-fill/15 p-0.5">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className="hit relative min-h-[2.1rem] min-w-0 flex-1 px-2"
          >
            {on && (
              <motion.span
                layoutId={id}
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                className="absolute inset-0 rounded-[0.5rem] bg-surface shadow-soft dark:bg-fill/50"
              />
            )}
            <span className={`relative block truncate text-footnote ${on ? 'font-semibold text-label' : 'text-label'}`}>
              {o.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
