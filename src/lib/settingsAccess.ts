import { createContext, useContext } from 'react'

/** Oeffnet die Einstellungen — erreichbar von jeder Hauptseite. */
export const SettingsAccess = createContext<() => void>(() => {})
export const useOpenSettings = () => useContext(SettingsAccess)
