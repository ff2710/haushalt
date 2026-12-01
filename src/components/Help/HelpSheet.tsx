// Erklaerung zu einem Thema. Verwandte Themen lassen sich im selben Sheet
// oeffnen; "Zurueck" fuehrt den Weg wieder ab.

import { useState } from 'react'
import Sheet, { SheetHost } from '../ui/Sheet'
import { Group, Row } from '../ui/List'
import { HELP, type HelpId } from '../../content/help'

export default function HelpSheet({ topic, onClose }: { topic: HelpId | null; onClose: () => void }) {
  return (
    <SheetHost open={topic !== null}>
      {topic && <Content start={topic} onClose={onClose} />}
    </SheetHost>
  )
}

function Content({ start, onClose }: { start: HelpId; onClose: () => void }) {
  const [trail, setTrail] = useState<HelpId[]>([start])
  const id = trail[trail.length - 1]
  const topic = HELP[id]

  return (
    <Sheet
      title={topic.title}
      size="large"
      page={`${trail.length}-${id}`}
      onClose={onClose}
      onBack={trail.length > 1 ? () => setTrail((t) => t.slice(0, -1)) : undefined}
      cancelLabel="Schließen"
    >
      <div className="space-y-5 pt-2">
        <p className="px-1 text-body text-label">{topic.what}</p>
        <Group header="Im Alltag">
          {topic.daily.map((text) => (
            <p key={text} className="px-4 py-3 text-subhead text-label">{text}</p>
          ))}
        </Group>
        <Group header="Hängt zusammen mit">
          {topic.related.map((other) => (
            <Row key={other} title={HELP[other].title} chevron onClick={() => setTrail((t) => [...t, other])} />
          ))}
        </Group>
      </div>
    </Sheet>
  )
}
