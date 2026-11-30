/** Der runde Haken — in der Einkaufsliste wie im Monatsplan. */
export function CheckCircle({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 ${
        checked ? 'border-tint bg-tint text-on-tint' : 'border-label3'
      }`}
    >
      {checked && (
        <svg width="12" height="10" viewBox="0 0 10 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="1,4 4,7 9,1" />
        </svg>
      )}
    </span>
  )
}
