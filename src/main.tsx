import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import './style.css'
import App from './App'

// StrictMode repeats effect setup and cleanup in development to expose leaks.
createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
)
