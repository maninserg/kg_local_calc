import { useEffect } from 'react'
import { Route, Routes, Link, useLocation } from 'react-router'
import { AppMark } from './components/AppMark'
import Home from './pages/Home'
import ModulePage from './pages/ModulePage'

function NavigationEffects() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])

  return null
}

export default function App() {
  const skipToContent = () => {
    document.getElementById('main-content')?.focus()
  }

  return (
    <div className="app-shell">
      <NavigationEffects />
      <button className="skip-link" type="button" onClick={skipToContent}>
        Перейти к содержимому
      </button>
      <header className="site-header">
        <Link to="/" className="brand" aria-label="Железобетон - локальные расчеты, на главную">
          <AppMark />
          <span className="brand__name">Железобетон</span>
          <span className="brand__divider" aria-hidden="true" />
          <span className="brand__descriptor">локальные расчеты</span>
        </Link>
        <div className="site-header__meta">
          <span>СП 63.13330.2018</span>
          <span className="local-indicator">
            <i aria-hidden="true" /> Локально
          </span>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/modules/:moduleId" element={<ModulePage />} />
          <Route path="*" element={<ModulePage />} />
        </Routes>
      </main>

      <footer className="site-footer">
        <span>kg_local_calc</span>
        <p>Расчёты выполняются в браузере. Данные не отправляются на сервер.</p>
        <span>Без авторизации</span>
      </footer>
    </div>
  )
}
