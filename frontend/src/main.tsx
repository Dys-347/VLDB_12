import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import { AuthSessionProvider } from './components/AuthSessionContext'

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <AuthSessionProvider>
      <App />
    </AuthSessionProvider>
  </HashRouter>,
)
