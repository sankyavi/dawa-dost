import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { hydrate } from './store/store'
import { loadConfig } from './providers'
import { initRoute } from './lib/route'

initRoute()

void hydrate().then(loadConfig)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
