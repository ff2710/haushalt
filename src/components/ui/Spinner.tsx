export default function Spinner({ label }: { label?: string }) {
  return (
    <div role="status" aria-label="Lädt" className="flex flex-col items-center justify-center gap-3 py-16 text-label2">
      <div className="h-6 w-6 animate-spin rounded-full border-[2.5px] border-sep border-t-tint" />
      {label && (
        <p className="text-footnote font-medium text-label2">{label}</p>
      )}
    </div>
  )
}
