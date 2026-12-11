import { useEffect, useState } from 'react'
import { api } from './api'
import { useAuth } from './AuthContext'
import AdminLogin from './components/AdminLogin'
import AdminPanel from './components/AdminPanel'
import Login from './components/Login'
import SimulationForm from './components/SimulationForm'
import type { Options, Role } from './types'

type Tab = 'simulation' | 'admin'

function roleLabel(roles: Role[]): string {
  if (roles.includes('admin')) return 'Administrateur'
  if (roles.includes('rh')) return 'RH'
  return 'Sans rôle'
}

export default function App() {
  const { user, loading, isAdmin, canUseSimulator, canAccessAdmin, adminUnlocked, logout } =
    useAuth()
  const [tab, setTab] = useState<Tab>('simulation')
  const [options, setOptions] = useState<Options | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) {
      setOptions(null)
      return
    }
    setError(null)
    api
      .options()
      .then(setOptions)
      .catch((e) => setError(`Impossible de joindre le backend : ${e.message}`))
  }, [user])

  if (loading) {
    return <div className="card card-pad loading">Chargement…</div>
  }

  if (!user) {
    return <Login />
  }

  const disconnect = async () => {
    await logout()
    setTab('simulation')
  }

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand">
            <span className="brand-mark">SP</span>
            <span className="brand-name">Simulateur de salaire</span>
            <span className="brand-badge">
              <span className="dot" />
              Mairie d'Ivry-sur-Seine
            </span>
          </div>

          <div className="header-right">
            <nav className="nav">
              <button
                className={tab === 'simulation' ? 'active' : ''}
                onClick={() => setTab('simulation')}
              >
                <span className="icon">calculate</span>
                Simulation
              </button>
              {canAccessAdmin && (
                <button className={tab === 'admin' ? 'active' : ''} onClick={() => setTab('admin')}>
                  <span className="icon">database</span>
                  Administration
                </button>
              )}
            </nav>

            <div className="user-chip" title={user.ad_username}>
              <span className="icon" style={{ fontSize: 18 }}>
                account_circle
              </span>
              <span className="user-name">{user.display_name}</span>
              <span className={`role-badge ${isAdmin ? 'role-admin' : user.roles.includes('rh') ? 'role-rh' : 'role-none'}`}>
                {roleLabel(user.roles)}
              </span>
            </div>

            <button className="btn ghost" onClick={disconnect}>
              <span className="icon" style={{ fontSize: 16 }}>
                logout
              </span>
              Déconnexion
            </button>

            <span className="version-pill">V1.2026.11</span>
          </div>
        </div>
      </header>

      <main className="main">
        <div className="container">
          {tab === 'simulation' && (
            <>
              <div className="page-title">
                <h1>Simulateur de rémunération — Mairie d'Ivry-sur-Seine</h1>
              </div>
              {!canUseSimulator && (
                <div className="notice-banner">
                  Un administrateur doit vous attribuer un rôle avant utilisation.
                </div>
              )}
              {error && <div className="error-banner">{error}</div>}
              <SimulationForm options={options} readOnly={!canUseSimulator} />
            </>
          )}

          {tab === 'admin' && canAccessAdmin && (
            <>
              <div className="page-title">
                <h1>Administration des données de référence</h1>
                <p>
                  Grilles indiciaires, régimes IFSE, supplément familial, constantes et paramètres
                  de temps partiel.
                  {isAdmin
                    ? ' Les modifications sont appliquées immédiatement à la simulation.'
                    : ' Consultation en lecture seule.'}
                </p>
              </div>
              {isAdmin || adminUnlocked ? (
                <AdminPanel readOnly={!isAdmin} isAdmin={isAdmin} />
              ) : (
                <AdminLogin />
              )}
            </>
          )}
        </div>
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <div>
            <strong>Simulateur de salaire</strong> — conforme aux grilles statutaires territoriales
          </div>
          <div>Valeur du point d'indice : 4,92278 €</div>
        </div>
      </footer>
    </>
  )
}
