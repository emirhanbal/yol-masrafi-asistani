import '@fontsource-variable/overpass'
import 'leaflet/dist/leaflet.css'
import './stil.css'
import { MotionConfig } from 'motion/react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'

createRoot(document.getElementById('kok')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
)
