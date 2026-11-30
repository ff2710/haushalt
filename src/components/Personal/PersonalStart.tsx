import Page from '../ui/Page'
import SettingsButton from '../ui/SettingsButton'
import PersonalHome from './PersonalHome'

/** Startbildschirm des privaten Bereichs. Hier zieht der Monatsplan ein. */
export default function PersonalStart() {
  return (
    <Page title="Finanzen" subtitle="Nur für dich" actions={<SettingsButton />}>
      <PersonalHome />
    </Page>
  )
}
