import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import './index.css'
import { theme } from './lib/theme'

theme.start()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Beachtet die Systemeinstellung "Bewegung reduzieren". */}
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <App />
      </AuthProvider>
    </MotionConfig>
  </StrictMode>
)
