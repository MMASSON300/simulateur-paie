import { useState } from 'react'
import { useAuth } from '../AuthContext'

export default function AdminLogin() {
  const { unlockAdmin } = useAuth()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await unlockAdmin(password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code incorrect.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card card-pad" style={{ maxWidth: 460 }}>
      <div className="card-head">
        <h2>
          <span className="icon" style={{ color: 'var(--gov-blue)' }}>
            lock
          </span>
          Accès administration — consultation
        </h2>
      </div>
      <p style={{ color: 'var(--muted)', marginTop: 0 }}>
        Votre compte RH permet la consultation de l'administration. Saisissez le code
        administrateur pour y accéder.
      </p>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field">
          <label htmlFor="admin-password">Code administrateur</label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            autoComplete="current-password"
          />
        </div>
        {error && <div className="error-banner">{error}</div>}
        <button className="btn primary" type="submit" disabled={busy} style={{ alignSelf: 'flex-start' }}>
          <span className="icon" style={{ fontSize: 16 }}>
            login
          </span>
          Accéder à la consultation
        </button>
      </form>
    </div>
  )
}
