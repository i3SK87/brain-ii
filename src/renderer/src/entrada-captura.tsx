import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Captura } from './Captura'
import './fuentes'
import './estilos.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Captura />
  </StrictMode>
)
