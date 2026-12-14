import React from 'react'
import ReactDOM from 'react-dom/client'
import Workspace from './Workspace'
import MenuBarPanel from './MenuBarPanel'
import './style.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{new URLSearchParams(window.location.search).has('tray') ? <MenuBarPanel /> : <Workspace />}</React.StrictMode>,
)
