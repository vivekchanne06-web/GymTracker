import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './athletic.css'
import AccessGate from "./components/common/AccessGate";
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccessGate><App /></AccessGate>
  </StrictMode>,
)

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      console.warn("Offline launch is unavailable on this device.");
    });
  });
}
