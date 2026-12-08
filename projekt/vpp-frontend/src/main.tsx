import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import { App } from './App'
import { themeCss } from './palette'
import './styles.css'

const root = document.getElementById('root')
if (!root) {
  throw new Error('Brak elementu #root w index.html')
}

const theme = document.createElement('style')
theme.textContent = themeCss()
document.head.append(theme)

// Czcionka przed pierwszym rysowaniem, żeby liczby i wiersze nie przeskoczyły po jej wczytaniu.
// „ą” wczytuje też plik z polskimi znakami. Bez czcionki strona działa na systemowej.
await Promise.allSettled([400, 500, 600].map(weight => document.fonts.load(`${weight} 16px Barlow`, 'aą')))

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
