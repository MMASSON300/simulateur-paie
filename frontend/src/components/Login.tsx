import { useState } from 'react'
import { useAuth } from '../AuthContext'

export default function Login() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username.trim(), password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="card card-pad login-card">
        <div className="login-brand">
          <span className="brand-mark">SP</span>
          <div>
            <h1>Simulateur de salaire</h1>
            <p>Mairie d'Ivry-sur-Seine</p>
          </div>
        </div>

        <form onSubmit={submit} className="login-form">
          <div className="field">
            <label htmlFor="login-username">Identifiant Ville</label>
            <input
              id="login-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              autoComplete="username"
              placeholder="pdupont"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Mot de passe</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          {error && <div className="error-banner">{error}</div>}

          <button className="btn primary" type="submit" disabled={busy}>
            <span className="icon" style={{ fontSize: 16 }}>
              login
            </span>
            {busy ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

        <p className="login-hint">
          <span className="icon" style={{ fontSize: 16 }}>
            domain
          </span>
          Authentification via Active Directory
        </p>
      </div>
    </div>
  )
}
