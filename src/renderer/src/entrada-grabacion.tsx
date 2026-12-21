import './idioma'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Grabacion } from './Grabacion'
import './fuentes'
import './estilos.css'
import { instalarPistas } from './pistas'

instalarPistas()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Grabacion />
  </StrictMode>
)
