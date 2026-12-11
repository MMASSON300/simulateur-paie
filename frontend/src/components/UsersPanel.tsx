import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Role, User } from '../types'

export default function UsersPanel() {
  const [users, setUsers] = useState<User[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = async (q: string) => {
    setLoading(true)
    try {
      setUsers(await api.listUsers(q || undefined))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => load(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])

  const toggle = async (user: User, role: Role, checked: boolean) => {
    const key = `${user.id}:${role}`
    setBusy(key)
    setError(null)
    try {
      const updated = checked
        ? await api.grantRole(user.id, role)
        : await api.revokeRole(user.id, role)
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Modification impossible')
    } finally {
      setBusy(null)
    }
  }

  const lastLogin = (value: string | null) =>
    value ? new Date(value).toLocaleString('fr-FR') : 'Jamais'

  return (
    <div>
      <div className="admin-toolbar">
        <input
          className="search-input"
          placeholder="Rechercher un agent (identifiant, nom, service)…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div style={{ overflowX: 'auto' }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Identifiant</th>
              <th>Nom</th>
              <th>Service</th>
              <th>Dernière connexion</th>
              <th style={{ width: 110 }}>Admin</th>
              <th style={{ width: 110 }}>RH</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.ad_username}</td>
                <td>{u.display_name}</td>
                <td>{u.service ?? u.direction ?? '—'}</td>
                <td>{lastLogin(u.last_login_at)}</td>
                {(['admin', 'rh'] as Role[]).map((role) => {
                  const key = `${u.id}:${role}`
                  return (
                    <td key={role} style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={u.roles.includes(role)}
                        disabled={busy === key}
                        onChange={(e) => toggle(u, role, e.target.checked)}
                        aria-label={`${role} — ${u.display_name}`}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
            {!loading && users.length === 0 && (
              <tr>
                <td colSpan={6} style={{ color: 'var(--muted)', padding: 16 }}>
                  Aucun compte. Un agent apparaît ici après sa première connexion.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={6} style={{ color: 'var(--muted)', padding: 16 }}>
                  Chargement…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="hint" style={{ marginTop: 12 }}>
        Les comptes sont créés automatiquement à la première connexion AD. Le dernier
        administrateur ne peut pas être retiré.
      </p>
    </div>
  )
}
