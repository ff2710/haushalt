// Startbildschirm "Finanzen": die Monatsuebersicht.
//
// Reihenfolge nach Wichtigkeit: Euro pro Tag (geplant, darunter — nur mit
// Kontostand — was noch geht), dann was ansteht, dann der Plan als Rechnung
// und die Lebensbereiche. Alles andere liegt unter "Mehr".

import HelpButton from '../Help/HelpButton'
import HelpSheet from '../Help/HelpSheet'
import type { HelpId } from '../../content/help'
import { useState, type ReactNode } from 'react'
import { usePlan } from '../../context/PlanContext'
import { usePersonal } from '../../context/PersonalContext'
import { usePlanMonth } from './usePlanMonth'
import {
  areaState, canClose, daysInMonth, fixedPaidByArea, laterClose, netAmount, offerNextMonth, shiftMonth,
} from '../../lib/plan'
import type { MonthView } from '../../lib/planView'
import { dayText, monthName, signedMoney } from '../../lib/planText'
import { formatMonth, plural } from '../../lib/format'
import { formatMoney, todayISO } from '../../lib/utils'
import Page from '../ui/Page'
import SettingsButton from '../ui/SettingsButton'
import EmptyState from '../ui/EmptyState'
import { Group, Row } from '../ui/List'
import { SheetHost } from '../ui/Sheet'
import { SkeletonBlock } from '../ui/Skeleton'
import { CalendarIcon, ChevronRightIcon } from '../ui/Icon'
import AreaSheet from './AreaSheet'
import PlanEditor from './PlanEditor'
import CheckSheet from './CheckSheet'
import CloseSheet from './CloseSheet'

export default function PlanHome() {
  const { loading, status, reload, plans } = usePlan()
  const { loading: personalLoading } = usePersonal()
  const today = todayISO()
  const current = today.slice(0, 7)
  const [month, setMonth] = useState(current)
  const [areaId, setAreaId] = useState<string | null>(null)
  const [help, setHelp] = useState<HelpId | null>(null)
  const [planner, setPlanner] = useState<{ month: string; areaId?: string } | null>(null)
  const view = usePlanMonth(month)
  const previous = usePlanMonth(shiftMonth(current, -1))
  const [checking, setChecking] = useState<{ month: string; mode: 'check' | 'close' } | null>(null)
  const [closing, setClosing] = useState<string | null>(null)

  const next = shiftMonth(current, 1)
  const hasPlan = (m: string) => plans.some((p) => p.year_month === m)
  const earliest = plans[0]?.year_month ?? current
  // Blaettern nur, wohin es etwas zu sehen gibt.
  const canBack = month > (earliest < current ? earliest : current)
  const canForward = month < current || (month === current && hasPlan(next))

  const openPlanner = (target: string, areaId?: string) => setPlanner({ month: target, areaId })

  const stepper = (canBack || canForward) && (
    <nav aria-label="Monat wählen" className="mb-3 flex items-center justify-between">
      <button type="button" disabled={!canBack} onClick={() => setMonth(shiftMonth(month, -1))} className="flex min-h-[44px] items-center text-body text-tint disabled:invisible">
        <ChevronRightIcon size={18} className="rotate-180" />
        {monthName(shiftMonth(month, -1))}
      </button>
      {month !== current && (
        <button type="button" onClick={() => setMonth(current)} className="min-h-[44px] px-3 text-body font-semibold text-tint">
          Heute
        </button>
      )}
      <button type="button" disabled={!canForward} onClick={() => setMonth(shiftMonth(month, 1))} className="flex min-h-[44px] items-center text-body text-tint disabled:invisible">
        {monthName(shiftMonth(month, 1))}
        <ChevronRightIcon size={18} />
      </button>
    </nav>
  )

  let content
  if (loading || personalLoading) {
    content = (
      <div className="space-y-4" aria-label="Lädt">
        <SkeletonBlock className="h-44 w-full" />
        <SkeletonBlock className="h-56 w-full" />
      </div>
    )
  } else if (status === 'missing-schema') {
    content = (
      <EmptyState
        icon={<CalendarIcon size={44} />}
        title="Noch ein Schritt"
        text="Die Datenbank muss einmal für den Monatsplan vorbereitet werden: erst „Backup jetzt“, dann supabase/schema-monatsplan.sql ausführen. Alles andere funktioniert weiter."
        action={{ label: 'Erneut prüfen', onClick: () => void reload() }}
      />
    )
  } else if (status === 'error') {
    content = (
      <EmptyState title="Plan nicht geladen" text="Prüf deine Verbindung." action={{ label: 'Erneut laden', onClick: () => void reload() }} />
    )
  } else if (!view.plan) {
    content = month >= current ? (
      <EmptyState
        icon={<CalendarIcon size={44} />}
        title={`${monthName(month)} planen`}
        text="Einmal ausfüllen, dann siehst du, wie viel dir pro Tag bleibt. Was die App schon kennt, ist vorausgefüllt."
        action={{ label: 'Plan erstellen', onClick: () => openPlanner(month) }}
        secondary={{ label: 'So funktioniert der Monatsplan', onClick: () => setHelp('monatsplan') }}
      />
    ) : (
      <EmptyState title={`Kein Plan für ${monthName(month)}`} />
    )
  } else {
    content = (
      <Overview
        view={view}
        today={today}
        offerNext={month === current && offerNextMonth(today, hasPlan(next))}
        onArea={setAreaId}
        onCheck={
          month === current && !view.plan.close_date
            ? () => setChecking({ month, mode: 'check' })
            : undefined
        }
        onClose={
          // Nach einem spaeteren Abschluss laesst sich nichts mehr nachtragen.
          view.plan && (view.plan.close_date || (canClose(month, today) && !laterClose(plans, month)))
            ? () => (view.plan!.close_date ? setClosing(month) : setChecking({ month, mode: 'close' }))
            : undefined
        }
        // Anfang des Monats den vorigen anbieten — nur, wer dort Kontostaende
        // gefuehrt hat; wer nie welche eintraegt, sieht das nicht.
        closePrevious={
          month === current && Number(today.slice(8, 10)) <= 10 &&
          previous.plan?.check_date && !previous.plan.close_date &&
          !laterClose(plans, previous.month)
            ? { month: previous.month, onClick: () => setChecking({ month: previous.month, mode: 'close' }) }
            : undefined
        }
        onPlanNext={() => openPlanner(next)}
        onEdit={() => openPlanner(month)}
      />
    )
  }

  return (
    <>
      <Page
        title={formatMonth(month)}
        subtitle="Nur für dich"
        actions={
          <>
            <HelpButton topic="monatsplan" className="h-11 w-11" />
            {view.plan && (
              <button type="button" onClick={() => openPlanner(month)} className="min-h-[44px] px-1 text-body text-tint">
                Ändern
              </button>
            )}
            <SettingsButton />
          </>
        }
      >
        {stepper}
        {content}
      </Page>

      <HelpSheet topic={help} onClose={() => setHelp(null)} />

      <SheetHost open={areaId !== null}>
        {areaId && (
          <AreaSheet
            view={view}
            areaId={areaId}
            onClose={() => setAreaId(null)}
            onEdit={() => { openPlanner(month, areaId); setAreaId(null) }}
          />
        )}
      </SheetHost>

      {/* Die Sheets haengen an ihrem gemerkten Monat, nicht an der Ansicht. */}
      <SheetHost open={checking !== null}>
        {checking && (
          <ForMonth month={checking.month}>
            {(v) => (
              <CheckSheet
                view={v}
                mode={checking.mode}
                onSaved={() => { if (checking.mode === 'close') setClosing(checking.month) }}
                onClose={() => setChecking(null)}
              />
            )}
          </ForMonth>
        )}
      </SheetHost>

      <SheetHost open={closing !== null}>
        {closing && (
          <ForMonth month={closing}>
            {(v) => (
              <CloseSheet
                view={v}
                onRecheck={() => { setChecking({ month: closing, mode: 'close' }); setClosing(null) }}
                onClose={() => setClosing(null)}
              />
            )}
          </ForMonth>
        )}
      </SheetHost>

      <SheetHost open={planner !== null}>
        {planner && (
          <PlanEditor
            month={planner.month}
            focusAreaId={planner.areaId}
            // Nach dem Planen des naechsten Monats dorthin blaettern.
            onSaved={() => setMonth(planner.month)}
            onClose={() => setPlanner(null)}
          />
        )}
      </SheetHost>
    </>
  )
}

function ForMonth({ month, children }: { month: string; children: (view: MonthView) => ReactNode }) {
  return <>{children(usePlanMonth(month))}</>
}

function Overview({
  view, today, offerNext, onArea, onCheck, onClose, closePrevious, onPlanNext, onEdit,
}: {
  view: MonthView
  today: string
  offerNext: boolean
  onArea: (id: string) => void
  /** Nur im laufenden Monat. */
  onCheck?: () => void
  /** Ab dem Monatsletzten bzw. wenn schon abgeschlossen. */
  onClose?: () => void
  closePrevious?: { month: string; onClick: () => void }
  onPlanNext: () => void
  onEdit: () => void
}) {
  const { month, totals, check, plan } = view
  const { txError, categories } = usePersonal()
  const over = totals.buffer < 0

  const fixedPaid = fixedPaidByArea(view.items, categories, month, today)
  const areas = view.items
    .filter((i) => i.kind === 'area')
    .map((area) =>
      areaState(
        area, view.items, view.tracked.get(area.category_id ?? '') ?? 0, today, month,
        fixedPaid.get(area.category_id ?? '') ?? 0,
      ),
    )
    // Leere Vorschlaege ohne Betrag, Vorhaben und Buchung bleiben weg.
    .filter((s) => s.budget > 0 || s.projects.length > 0 || (!txError && s.tracked > 0))

  return (
    <div className="space-y-6">
      <section aria-label="Pro Tag" className="relative rounded-2xl bg-surface p-5 text-center">
        {/* Eigene Huelle: ".hit" setzt selbst eine Position. */}
        <div className="absolute right-2 top-2">
          <HelpButton topic="proTag" />
        </div>
        <p className="text-footnote text-label2">Geplant pro Tag</p>
        <p className={`mt-1 text-amount font-bold tabular-nums tracking-tight ${over ? 'text-negative' : 'text-label'}`}>
          {signedMoney(view.plannedPerDay)}
        </p>
        <p className={`text-subhead ${over ? 'text-negative' : 'text-label2'}`}>
          {over
            ? `Der Plan liegt ${formatMoney(-totals.buffer)} im Minus.`
            : `${formatMoney(totals.buffer)} Puffer für ${daysInMonth(month)} Tage`}
        </p>

        {/* Nur mit Kontostand. Ohne Eintrag steht hier nichts ausser dem Knopf. */}
        {month === today.slice(0, 7) && check && plan?.check_date && (
          <div className="mt-4 border-t border-sep pt-4">
            {txError ? (
              <p className="text-footnote text-negative">
                Die Buchungen sind nicht vollständig geladen, deshalb fehlt der aktuelle Tageswert.
              </p>
            ) : (
              <>
                <p className="text-subhead text-label2">Kontostand {signedMoney(check.balance)}</p>
                {check.reserved > 0 && (
                  <p className="text-footnote text-label2">davon Rücklagen {formatMoney(check.reserved)}</p>
                )}
                <p className={`mt-0.5 text-title2 font-bold tabular-nums ${check.free < 0 ? 'text-negative' : 'text-positive'}`}>
                  noch {signedMoney(check.perDay ?? 0)} pro Tag
                </p>
                <p className="mt-0.5 text-footnote text-label2">
                  {signedMoney(check.free)} frei für {plural(check.daysLeft, 'Tag', 'Tage')} · aktualisiert am {dayText(plan.check_date)}
                </p>
              </>
            )}
          </div>
        )}
        {onCheck && (
          <button
            type="button"
            onClick={onCheck}
            className="mt-4 min-h-[44px] w-full rounded-xl bg-tint/10 text-body font-semibold text-tint active:opacity-70"
          >
            {check ? 'Kontostand aktualisieren' : 'Kontostand eintragen'}
          </button>
        )}
      </section>

      {closePrevious && (
        <Group>
          <Row
            title={`${monthName(closePrevious.month)} abschließen`}
            titleClass="font-semibold text-tint"
            subtitle="Was ist übrig geblieben?"
            chevron
            onClick={closePrevious.onClick}
          />
        </Group>
      )}

      {onClose && (
        <Group>
          {plan?.close_date && view.close ? (
            <Row
              title="Abgeschlossen"
              subtitle={
                plan.close_pot_amount !== null
                  ? `${formatMoney(Number(plan.close_pot_amount))} im Spartopf`
                  : 'Alles bleibt auf dem Konto'
              }
              value={signedMoney(view.close.fromMonth)}
              valueClass={view.close.fromMonth < 0 ? 'font-semibold text-negative' : 'font-semibold text-positive'}
              chevron
              onClick={onClose}
            />
          ) : (
            <Row
              title={`${monthName(month)} abschließen`}
              titleClass="font-semibold text-tint"
              subtitle="Mit dem Kontostand vom Monatsende"
              chevron
              onClick={onClose}
            />
          )}
        </Group>
      )}

      {offerNext && (
        <Group>
          <Row
            title={`${monthName(shiftMonth(month, 1))} planen`}
            titleClass="font-semibold text-tint"
            subtitle={`Vorausgefüllt aus ${monthName(month)}`}
            chevron
            onClick={onPlanNext}
          />
        </Group>
      )}

      <Group header="Dein Plan">
        <Row title="Einnahmen" value={formatMoney(totals.income)} onClick={onEdit} chevron />
        <Row title="Fixkosten" value={`− ${formatMoney(totals.fixed)}`} onClick={onEdit} chevron />
        <Row title="Prioritäten" value={`− ${formatMoney(totals.priorities)}`} onClick={onEdit} chevron />
        <Row title="Sparen" value={`− ${formatMoney(totals.savings)}`} onClick={onEdit} chevron />
        <Row
          title="Puffer"
          titleClass="font-semibold"
          value={signedMoney(totals.buffer)}
          valueClass={`font-semibold ${over ? 'text-negative' : 'text-label'}`}
        />
      </Group>

      {areas.length > 0 && (
        <Group
          header="Prioritäten"
          action={<HelpButton topic="prioritaeten" />}
          footer={txError ? 'Die Buchungen sind nicht vollständig geladen. Gebuchtes fehlt hier.' : undefined}
        >
          {areas.map((s) => {
            const planned = s.budget + s.projects.reduce((sum, p) => sum + netAmount(p), 0)
            const openProjects = s.projects.filter((p) => !p.done)
            const nextDated = openProjects
              .filter((p) => p.planned_date)
              .sort((a, b) => a.planned_date!.localeCompare(b.planned_date!))[0]
            // Nur was wirklich gegen den Betrag zaehlt — ohne Fixkosten und
            // erledigte Vorhaben derselben Kategorie.
            const used = txError ? 0 : s.trackedOnBudget
            const details = [
              used > s.budget
                ? `${formatMoney(used - s.budget)} über dem Betrag`
                : used > 0
                  ? `${formatMoney(used)} vom Betrag gebucht`
                  : null,
              nextDated
                ? `${nextDated.name} am ${dayText(nextDated.planned_date!)}`
                : openProjects.length > 0
                  ? plural(openProjects.length, 'Vorhaben', 'Vorhaben')
                  : null,
            ].filter(Boolean)
            return (
              <Row
                key={s.area.id}
                title={s.area.name}
                subtitle={details.length > 0 ? details.join(' · ') : undefined}
                value={formatMoney(planned)}
                chevron
                onClick={() => onArea(s.area.id)}
              />
            )
          })}
        </Group>
      )}
    </div>
  )
}
