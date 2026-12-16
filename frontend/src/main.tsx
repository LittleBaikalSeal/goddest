import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App'

const launch = new URLSearchParams(window.location.hash.slice(1))

if (launch.get('tgWebAppData')) {
  // Older Telegram buttons used the public homepage as their launch URL.
  window.location.replace(`/admin/${window.location.hash}`)
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
