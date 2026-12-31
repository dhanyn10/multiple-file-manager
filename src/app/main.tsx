import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { IPC_CHANNELS } from '../shared/ipc/contract'
import './styles/index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// Use contextBridge
window.ipcRenderer.on(IPC_CHANNELS.mainProcessMessage, (_event, message) => {
  console.log(message)
})
