// "Anleitung & Fragen": erste Schritte, alle Themen, haeufige Fragen.

import { useState } from 'react'
import { Group, Row } from '../ui/List'
import HelpSheet from './HelpSheet'
import { FAQ, FIRST_STEPS, HELP, type HelpId } from '../../content/help'

const SECTIONS: { header: string; topics: HelpId[] }[] = [
  { header: 'Monatsplan', topics: ['monatsplan', 'planen', 'proTag', 'prioritaeten', 'vorhaben', 'sparen', 'kontostand', 'abschluss'] },
  { header: 'Tracking und Vermögen', topics: ['buchungen', 'analyse', 'konten', 'spartoepfe', 'schulden'] },
  { header: 'Hinter dem Plan', topics: ['vorlagen', 'verteilung', 'kategorien', 'ziele'] },
]

export default function Guide() {
  const [topic, setTopic] = useState<HelpId | null>(null)

  return (
    <div className="space-y-6">
      <Group header="In vier Schritten">
        <ol className="divide-y divide-sep">
          {FIRST_STEPS.map((step, i) => (
            <li key={step} className="flex gap-3 px-4 py-3 text-subhead text-label">
              <span aria-hidden className="flex-none font-semibold text-tint">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </Group>

      {SECTIONS.map((section) => (
        <Group key={section.header} header={section.header}>
          {section.topics.map((id) => (
            <Row key={id} title={HELP[id].title} chevron onClick={() => setTopic(id)} />
          ))}
        </Group>
      ))}

      <Group header="Häufige Fragen">
        {FAQ.map((entry) => (
          <details key={entry.question} className="px-4">
            <summary className="min-h-[2.75rem] cursor-pointer py-3 text-body text-label">{entry.question}</summary>
            <p className="pb-3 text-subhead text-label2">{entry.answer}</p>
          </details>
        ))}
      </Group>

      <HelpSheet topic={topic} onClose={() => setTopic(null)} />
    </div>
  )
}
