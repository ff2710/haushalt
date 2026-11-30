// Die Meldungen der Anmeldung kommen englisch vom Server.
const KNOWN: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-Mail oder Passwort stimmt nicht.'],
  [/email not confirmed/i, 'Bitte bestätige zuerst den Link in der E-Mail.'],
  [/already registered/i, 'Zu dieser Adresse gibt es schon einen Account.'],
  [/should be different/i, 'Das neue Passwort muss sich vom alten unterscheiden.'],
  [/at least \d+ characters|weak password/i, 'Das Passwort ist zu kurz oder zu schwach.'],
  [/rate limit|too many|security purposes/i, 'Zu viele Versuche. Warte kurz und probier es noch einmal.'],
  [/failed to fetch|network/i, 'Keine Verbindung. Prüf dein Netz und probier es noch einmal.'],
]

export const authErrorText = (message: string): string =>
  KNOWN.find(([re]) => re.test(message))?.[1] ??
  'Das hat nicht geklappt. Probier es noch einmal.'
