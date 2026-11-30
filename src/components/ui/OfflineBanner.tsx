import { useEffect, useState } from 'react'

/** Steht im Seitenfluss ueber dem Inhalt und verdeckt nichts. */
export default function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(navigator.onLine)

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  if (isOnline) return null
  return (
    <div role="status" className="pt-safe flex-none bg-toast text-white">
      <p className="px-4 py-2 text-center text-footnote">
        Offline. Änderungen werden gerade nicht gespeichert.
      </p>
    </div>
  )
}
