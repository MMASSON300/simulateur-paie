import type {
  Constant,
  Grade,
  Ifse,
  MeResponse,
  Options,
  Role,
  Sft,
  SimulationRequest,
  SimulationResult,
  TempsPartiel,
  Transfert,
  User,
} from './types'

const BASE = '/api'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  if (!res.ok) {
    const raw = await res.text().catch(() => '')
    let message = `Erreur ${res.status}`
    try {
      const body = JSON.parse(raw)
      message = body.detail || body.error || message
    } catch {
      if (raw) message = raw
    }
    if (res.status === 401) window.dispatchEvent(new Event('auth:unauthorized'))
    throw new ApiError(res.status, message)
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

export const api = {
  // --- Authentification ---
  login: (username: string, password: string) =>
    http<MeResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => http<{ status: string }>('/auth/logout', { method: 'POST' }),
  me: () => http<MeResponse>('/auth/me'),
  adminUnlock: (password: string) =>
    http<MeResponse>('/auth/admin-unlock', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  // --- Simulation ---
  options: () => http<Options>('/options'),
  simuler: (payload: SimulationRequest) =>
    http<SimulationResult>('/simuler', { method: 'POST', body: JSON.stringify(payload) }),

  // --- Comptes et rôles ---
  listUsers: (q?: string) =>
    http<User[]>(`/users${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  grantRole: (id: number, role: Role) =>
    http<User>(`/users/${id}/roles`, { method: 'POST', body: JSON.stringify({ role }) }),
  revokeRole: (id: number, role: Role) =>
    http<User>(`/users/${id}/roles/${role}`, { method: 'DELETE' }),

  // --- Données de référence ---
  listGrades: () => http<Grade[]>('/reference/grades?limit=10000'),
  createGrade: (g: Omit<Grade, 'id'>) =>
    http<Grade>('/reference/grades', { method: 'POST', body: JSON.stringify(g) }),
  updateGrade: (id: number, g: Omit<Grade, 'id'>) =>
    http<Grade>(`/reference/grades/${id}`, { method: 'PUT', body: JSON.stringify(g) }),
  deleteGrade: (id: number) => http<void>(`/reference/grades/${id}`, { method: 'DELETE' }),

  listIfse: () => http<Ifse[]>('/reference/ifse?limit=10000'),
  createIfse: (i: Omit<Ifse, 'id'>) =>
    http<Ifse>('/reference/ifse', { method: 'POST', body: JSON.stringify(i) }),
  updateIfse: (id: number, i: Omit<Ifse, 'id'>) =>
    http<Ifse>(`/reference/ifse/${id}`, { method: 'PUT', body: JSON.stringify(i) }),
  deleteIfse: (id: number) => http<void>(`/reference/ifse/${id}`, { method: 'DELETE' }),

  listSft: () => http<Sft[]>('/reference/sft'),
  updateSft: (id: number, s: Omit<Sft, 'id'>) =>
    http<Sft>(`/reference/sft/${id}`, { method: 'PUT', body: JSON.stringify(s) }),

  listConstants: () => http<Constant[]>('/reference/constants'),
  updateConstant: (cle: string, valeur: number) =>
    http<Constant>(`/reference/constants/${cle}`, {
      method: 'PUT',
      body: JSON.stringify({ cle, valeur }),
    }),

  listTempsPartiel: () => http<TempsPartiel[]>('/reference/temps-partiel'),
  createTempsPartiel: (t: Omit<TempsPartiel, 'id'>) =>
    http<TempsPartiel>('/reference/temps-partiel', { method: 'POST', body: JSON.stringify(t) }),
  updateTempsPartiel: (id: number, t: Omit<TempsPartiel, 'id'>) =>
    http<TempsPartiel>(`/reference/temps-partiel/${id}`, { method: 'PUT', body: JSON.stringify(t) }),
  deleteTempsPartiel: (id: number) =>
    http<void>(`/reference/temps-partiel/${id}`, { method: 'DELETE' }),

  listTransfert: () => http<Transfert[]>('/reference/transfert'),
  createTransfert: (t: Omit<Transfert, 'id'>) =>
    http<Transfert>('/reference/transfert', { method: 'POST', body: JSON.stringify(t) }),
  updateTransfert: (id: number, t: Omit<Transfert, 'id'>) =>
    http<Transfert>(`/reference/transfert/${id}`, { method: 'PUT', body: JSON.stringify(t) }),
  deleteTransfert: (id: number) => http<void>(`/reference/transfert/${id}`, { method: 'DELETE' }),
}
