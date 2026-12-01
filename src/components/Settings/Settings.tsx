// Einstellungen: ein grosses Sheet mit Unterseiten in derselben Kopfzeile.

import { useRef, useState, useSyncExternalStore, type ChangeEvent } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import { useAuth } from '../../context/AuthContext'
import * as backupService from '../../services/backupService'
import { backupFilename, totalRows } from '../../lib/backup'
import { downloadJson } from '../../lib/download'
import Sheet from '../ui/Sheet'
import ActionSheet from '../ui/ActionSheet'
import { plural } from '../../lib/format'
import { Group, Row } from '../ui/List'
import { TextRow } from '../ui/Fields'
import AvatarCircle from '../ui/AvatarCircle'
import { CameraIcon, PlusIcon, TrashIcon } from '../ui/Icon'
import PasswordForm from '../Auth/PasswordForm'
import Segmented from '../ui/Segmented'
import { theme } from '../../lib/theme'
import { toggleDiagnostics } from '../ui/ViewportDiagnostics'
import type { SettingsView } from '../../types'

type View = SettingsView | 'password' | 'reset'

const TITLES: Record<View, string> = {
  list: 'Einstellungen', profile: 'Mein Profil', stores: 'Läden', categories: 'Kategorien',
  units: 'Einheiten', password: 'Passwort ändern', reset: 'Zurücksetzen',
}

export default function Settings({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<View>('list')
  const back = () => setView('list')

  return (
    <Sheet
      title={TITLES[view]}
      size="large"
      onClose={onClose}
      onBack={view === 'list' ? undefined : back}
      cancelLabel={null}
      confirm={view === 'list' ? { label: 'Fertig', keepOpen: true, onConfirm: onClose } : undefined}
    >
      <div className="space-y-6 pb-4 pt-2">
        {view === 'list' && <Overview onNavigate={setView} />}
        {view === 'profile' && <ProfileView />}
        {view === 'password' && <PasswordForm onDone={back} />}
        {(view === 'stores' || view === 'categories' || view === 'units') && (
          <NameList key={view} kind={view} />
        )}
        {view === 'reset' && <ResetView onDone={back} />}
      </div>
    </Sheet>
  )
}

function Overview({ onNavigate }: { onNavigate: (view: View) => void }) {
  const { myRole, profileA, profileB, stores, categories, units } = useApp()
  const { signOut, session, profile } = useAuth()

  // Backup: laeuft kurz, deshalb ein eigener Zustand statt eines stummen
  // Knopfes. Erfolg wird mit der Zeilenzahl bestaetigt — so sieht man, dass
  // wirklich etwas drin ist.
  const taps = useRef(0)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  const runBackup = async () => {
    if (busy) return
    setBusy(true)
    setNote(null)
    const { file, error } = await backupService.createBackup(session?.user.email ?? null)
    setBusy(false)
    if (error || !file) {
      setNote({ ok: false, text: error ?? 'Backup fehlgeschlagen.' })
      return
    }
    downloadJson(backupFilename(), file)
    setNote({ ok: true, text: `✓ ${totalRows(file).toLocaleString('de-DE')} Zeilen gesichert.` })
  }

  const partner = myRole === 'A' ? profileB : myRole === 'B' ? profileA : null

  return (
    <>
      <Group header="Account">
        <Row
          leading={<AvatarCircle name={profile?.name ?? '?'} avatarUrl={profile?.avatar_url} size={40} bgClassName="bg-fill/25" textClassName="text-label" />}
          title={profile?.name ?? 'Profil bearbeiten'}
          subtitle={session?.user.email}
          chevron
          onClick={() => onNavigate('profile')}
        />
        <Row title="Passwort ändern" chevron onClick={() => onNavigate('password')} />
      </Group>

      <Appearance />

      <Group header="Daten">
        <Row
          title={busy ? 'Backup läuft …' : 'Backup jetzt'}
          titleClass="text-tint"
          subtitle="Alles als JSON-Datei in deinen Download-Ordner"
          onClick={() => void runBackup()}
        />
        {note && (
          <p role="status" className={`px-4 py-2.5 text-footnote ${note.ok ? 'text-positive' : 'text-negative'}`}>
            {note.ok ? note.text : `⚠️ ${note.text}`}
          </p>
        )}
      </Group>

      <Group header="Gemeinsam">
        <Row title="Läden" value={stores.length} chevron onClick={() => onNavigate('stores')} />
        <Row title="Kategorien" value={categories.length} chevron onClick={() => onNavigate('categories')} />
        <Row title="Einheiten" value={units.length} chevron onClick={() => onNavigate('units')} />
        {partner ? (
          <Row
            leading={<AvatarCircle name={partner.name} avatarUrl={partner.avatar_url} size={40} bgClassName="bg-fill/25" textClassName="text-label" />}
            title={partner.name}
            subtitle={partner.email ? `Verknüpft · ${partner.email}` : 'Verknüpft'}
          />
        ) : (
          <Row title="Noch niemand verknüpft" titleClass="text-label2" />
        )}
      </Group>

      <Group>
        <Row title="Haushalt zurücksetzen" titleClass="text-negative" chevron onClick={() => onNavigate('reset')} />
      </Group>
      <Group>
        <Row title="Abmelden" titleClass="text-negative" onClick={() => void signOut()} />
      </Group>

      <p
        className="py-2 text-center text-caption text-label2"
        onClick={() => {
          taps.current += 1
          if (taps.current >= 5) toggleDiagnostics()
        }}
      >
        Haushalt
      </p>
    </>
  )
}

function Appearance() {
  const choice = useSyncExternalStore(theme.subscribe, theme.get)
  return (
    <section>
      <h3 className="mb-1.5 px-4 text-footnote text-label2">Darstellung</h3>
      <Segmented
        label="Darstellung"
        value={choice}
        onChange={theme.set}
        options={[
          { value: 'auto', label: 'Automatisch' },
          { value: 'light', label: 'Hell' },
          { value: 'dark', label: 'Dunkel' },
        ]}
      />
      <p className="mt-1.5 px-4 text-footnote text-label2">
        {choice === 'auto' ? 'Folgt den Einstellungen deines Geräts.' : 'Gilt nur für dieses Gerät.'}
      </p>
    </section>
  )
}

function ProfileView() {
  const { profile, updateProfileName, updateAvatar } = useAuth()
  const [name, setName] = useState(profile?.name ?? '')
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  /** Zuletzt geschriebener Wert — verhindert doppelte Schreibvorgaenge. */
  const saved = useRef(profile?.name ?? '')

  // Beim Verlassen des Feldes und bei Return speichern: so geht nichts
  // verloren, wenn die Einstellungen geschlossen werden.
  const commit = async () => {
    const trimmed = name.trim()
    if (!trimmed || trimmed === saved.current) return
    const before = saved.current
    saved.current = trimmed
    const { error } = await updateProfileName(trimmed)
    if (error) saved.current = before
    setStatus(error ? { ok: false, text: 'Name nicht gespeichert.' } : { ok: true, text: '✓ Gespeichert' })
  }

  const pickAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const { error } = await updateAvatar(file)
    setUploading(false)
    if (error) setStatus({ ok: false, text: 'Foto nicht gespeichert.' })
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <>
      <div className="flex flex-col items-center gap-1">
        <AvatarCircle name={profile?.name ?? '?'} avatarUrl={profile?.avatar_url} size={88} bgClassName="bg-fill/25" textClassName="text-label" />
        <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="flex min-h-[44px] items-center gap-1.5 text-body text-tint">
          <CameraIcon size={18} />
          {uploading ? 'Lädt hoch …' : 'Foto ändern'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pickAvatar(e)} />
      </div>
      <Group header="Mein Name">
        <TextRow
          label="Mein Name"
          value={name}
          enterKeyHint="done"
          onChange={(v) => { setName(v); setStatus(null) }}
          onBlur={() => void commit()}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
        />
      </Group>
      {status && (
        <p role="status" className={`px-4 text-footnote ${status.ok ? 'text-positive' : 'text-negative'}`}>{status.text}</p>
      )}
    </>
  )
}

const LISTS = {
  stores:     { placeholder: 'Neuer Laden',     duplicate: 'Laden bereits vorhanden' },
  categories: { placeholder: 'Neue Kategorie',  duplicate: 'Kategorie bereits vorhanden' },
  units:      { placeholder: 'Neue Einheit',    duplicate: 'Einheit bereits vorhanden' },
} as const

function NameList({ kind }: { kind: keyof typeof LISTS }) {
  const app = useApp()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const list =
    kind === 'stores' ? app.stores.map((s) => ({ id: s.id, name: s.name }))
    : kind === 'categories' ? app.categories.map((c) => ({ id: c.id, name: c.name }))
    : app.units.map((u) => ({ id: u, name: u }))

  const add = async () => {
    const t = value.trim()
    if (!t) return
    if (list.some((x) => x.name.toLowerCase() === t.toLowerCase())) {
      setError(LISTS[kind].duplicate)
      return
    }
    const ok =
      kind === 'stores' ? !!(await app.addStore(t))
      : kind === 'categories' ? !!(await app.addCategory(t))
      : await app.addUnit(t)
    // Bei einem Fehler bleibt die Eingabe stehen.
    if (!ok) return
    setError('')
    setValue('')
    inputRef.current?.focus()
  }

  // Was das Loeschen anrichtet, konkret — vorher gefragt, weil sich die
  // Zuordnung nicht zurueckholen laesst.
  const [asking, setAsking] = useState<{ id: string; name: string } | null>(null)
  const consequence = (id: string) => {
    const n = app.items.filter((i) =>
      kind === 'stores' ? i.store_id === id : kind === 'categories' ? i.category_id === id : i.unit === id,
    ).length
    const used = plural(n, 'Artikel', 'Artikel')
    if (kind === 'units') {
      return n === 0
        ? 'Kein Artikel auf der Liste nutzt diese Einheit.'
        : `${used} auf der Liste ${n === 1 ? 'behält' : 'behalten'} die Einheit. Sie wird nur nicht mehr vorgeschlagen.`
    }
    const what = kind === 'stores' ? 'diesen Laden' : 'diese Kategorie'
    if (app.loadError) return `Artikel auf der Liste verlieren ${what}.`
    return n === 0
      ? 'Kein Artikel auf der Liste ist betroffen.'
      : `${used} ${n === 1 ? 'verliert' : 'verlieren'} ${what}. Die Artikel bleiben auf der Liste.`
  }

  const remove = (id: string) => {
    if (kind === 'stores') void app.deleteStore(id)
    else if (kind === 'categories') void app.deleteCategory(id)
    else void app.removeUnit(id)
  }

  return (
    <>
      <Group footer={error ? <span className="text-negative">{error}</span> : undefined}>
        <div className="flex items-center pr-1">
          <div className="min-w-0 flex-1">
            <TextRow
              label={LISTS[kind].placeholder}
              inputRef={inputRef}
              value={value}
              enterKeyHint="done"
              onChange={(v) => { setValue(v); setError('') }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void add() } }}
            />
          </div>
          <button type="button" onClick={() => void add()} disabled={!value.trim()} aria-label="Hinzufügen" className="flex h-11 w-11 flex-none items-center justify-center text-tint disabled:opacity-35">
            <PlusIcon size={20} />
          </button>
        </div>
      </Group>
      {list.length > 0 && (
        <Group>
          {list.map((item) => (
            <div key={item.id} className="flex min-h-[2.75rem] items-center gap-3 pl-4 pr-1">
              <span className="min-w-0 flex-1 break-words text-body">{item.name}</span>
              <button type="button" onClick={() => setAsking(item)} aria-label={`${item.name} löschen`} className="flex h-11 w-11 flex-none items-center justify-center text-negative active:opacity-60">
                <TrashIcon size={18} />
              </button>
            </div>
          ))}
        </Group>
      )}
      <ActionSheet
        open={asking !== null}
        title={asking ? `„${asking.name}“ löschen?` : ''}
        message={asking ? consequence(asking.id) : undefined}
        onClose={() => setAsking(null)}
        actions={[{ label: 'Löschen', destructive: true, onSelect: () => { if (asking) remove(asking.id) } }]}
      />
    </>
  )
}

// ── Zuruecksetzen ────────────────────────────────────────────────────────────
// Zwei gleichwertig hohe Huerden: schieben ODER das Wort abtippen (fuer alle,
// die nicht ziehen koennen — Tastatur, VoiceOver).
const CONFIRM_WORD = 'ZURÜCKSETZEN'

function ResetView({ onDone }: { onDone: () => void }) {
  const { resetHousehold } = useApp()
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)

  const reset = async () => {
    if (busy) return
    setBusy(true)
    const ok = await resetHousehold()
    setBusy(false)
    if (ok) onDone()
  }

  return (
    <>
      <p className="px-4 text-body text-label">
        Alle Einkaufseinträge, Ausgaben, Ausgleiche, Läden, Kategorien und Einheiten werden{' '}
        <strong>unwiderruflich gelöscht</strong>. Profile und Haushaltsverknüpfung bleiben erhalten.
      </p>
      {busy ? (
        <p role="status" className="text-center text-body text-label2">Wird zurückgesetzt …</p>
      ) : (
        <>
          <SlideToReset onConfirm={() => void reset()} />
          <Group header={`Oder tippe ${CONFIRM_WORD} ein`}>
            <TextRow label={`${CONFIRM_WORD} eintippen`} placeholder={CONFIRM_WORD} value={word} onChange={setWord} autoCapitalize="characters" autoCorrect="off" />
            <button type="button" disabled={word.trim() !== CONFIRM_WORD} onClick={() => void reset()} className="min-h-[2.75rem] w-full text-body font-semibold text-negative disabled:opacity-35">
              Haushalt zurücksetzen
            </button>
          </Group>
        </>
      )}
    </>
  )
}

function SlideToReset({ onConfirm }: { onConfirm: () => void }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const HANDLE = 52
  const labelOpacity = useTransform(x, [0, 80], [1, 0])

  const handleDragEnd = () => {
    const width = trackRef.current?.getBoundingClientRect().width ?? 280
    const maxX = width - HANDLE
    if (x.get() >= maxX * 0.82) {
      void animate(x, maxX, { type: 'spring', stiffness: 400, damping: 40 })
      setTimeout(onConfirm, 280)
    } else {
      void animate(x, 0, { type: 'spring', stiffness: 400, damping: 35 })
    }
  }

  return (
    <div ref={trackRef} aria-hidden className="relative h-[52px] overflow-hidden rounded-full bg-negative/15">
      <motion.span style={{ opacity: labelOpacity }} className="pointer-events-none absolute inset-0 flex items-center justify-center pl-10 text-footnote font-medium text-negative">
        Zum Bestätigen schieben
      </motion.span>
      <motion.div
        drag="x"
        dragConstraints={trackRef}
        dragElastic={0}
        dragMomentum={false}
        style={{ x }}
        onDragEnd={handleDragEnd}
        className="absolute left-0 top-0 flex h-[52px] w-[52px] cursor-grab touch-none items-center justify-center rounded-full bg-danger text-title2 text-white"
      >
        →
      </motion.div>
    </div>
  )
}
