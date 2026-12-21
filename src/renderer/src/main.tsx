import './idioma'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { SiFalla } from './piezas/SiFalla'
import './fuentes'
import './estilos.css'
import { instalarPistas } from './pistas'

instalarPistas()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SiFalla>
      <App />
    </SiFalla>
  </StrictMode>
)
