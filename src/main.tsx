import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import './index.css'
import { theme } from './lib/theme'
import { startViewport } from './lib/viewport'
import ViewportDiagnostics, { diagnosticsWanted } from './components/ui/ViewportDiagnostics'

theme.start()
startViewport()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Beachtet die Systemeinstellung "Bewegung reduzieren". */}
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <App />
      </AuthProvider>
      {diagnosticsWanted() && <ViewportDiagnostics />}
    </MotionConfig>
  </StrictMode>
)
