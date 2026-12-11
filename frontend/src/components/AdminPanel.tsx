import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Constant, Grade, Ifse, Sft, TempsPartiel, Transfert } from '../types'
import UsersPanel from './UsersPanel'

type Section = 'grades' | 'ifse' | 'sft' | 'constants' | 'temps' | 'transfert' | 'users'

interface Column<T> {
  key: keyof T & string
  label: string
  type?: 'text' | 'number' | 'fraction'
}

/** Accepte un nombre décimal (« 0.857 ») ou une fraction (« 6/7 »). */
function parseFraction(input: string): number | null {
  const s = input.trim()
  if (s === '') return null
  const parts = s.split('/')
  if (parts.length === 2) {
    const a = Number(parts[0])
    const b = Number(parts[1])
    if (Number.isFinite(a) && Number.isFinite(b) && b !== 0) return a / b
    return null
  }
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

interface EditableTableProps<T extends { id: number }> {
  columns: Column<T>[]
  rows: T[]
  onCreate: (row: T) => Promise<void>
  onUpdate: (row: T) => Promise<void>
  onDelete: (id: number) => Promise<void>
  newRow: T
  searchable?: boolean
  filterable?: (keyof T & string)[]
  readOnly?: boolean
}

function EditableTable<T extends { id: number }>({
  columns,
  rows,
  onCreate,
  onUpdate,
  onDelete,
  newRow,
  searchable,
  filterable,
  readOnly = false,
}: EditableTableProps<T>) {
  const [drafts, setDrafts] = useState<Record<number, T>>({})
  const [newDraft, setNewDraft] = useState<T | null>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [fractionRaw, setFractionRaw] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const distinctValues = (key: keyof T & string): string[] =>
    Array.from(
      new Set(
        rows
          .map((r) => r[key])
          .filter((v) => v !== null && v !== undefined && String(v) !== '')
          .map((v) => String(v)),
      ),
    ).sort((a, b) => a.localeCompare(b, 'fr'))

  const visible = rows.filter((r) => {
    if (filterable) {
      for (const key of filterable) {
        const f = filters[key]
        if (f && String(r[key] ?? '') !== f) return false
      }
    }
    if (!searchable || !query) return true
    return columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(query.toLowerCase()))
  })

  const value = (row: T, key: keyof T & string) =>
    (drafts[row.id]?.[key] ?? row[key] ?? '') as string | number

  const setValue = (row: T, key: keyof T & string, val: string | number) => {
    setDrafts((prev) => ({ ...prev, [row.id]: { ...(prev[row.id] ?? row), [key]: val } as T }))
  }

  const save = async (row: T) => {
    setBusy(true)
    try {
      await onUpdate(drafts[row.id] ?? row)
      setDrafts((prev) => {
        const { [row.id]: _, ...rest } = prev
        return rest
      })
    } finally {
      setBusy(false)
    }
  }

  const add = async () => {
    if (!newDraft) return
    setBusy(true)
    try {
      await onCreate(newDraft)
      setNewDraft(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="admin-toolbar">
        {searchable && (
          <input
            className="search-input"
            placeholder="Rechercher…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        {filterable?.map((key) => {
          const col = columns.find((c) => c.key === key)
          return (
            <select
              key={key}
              className="filter-select"
              value={filters[key] ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, [key]: e.target.value }))}
            >
              <option value="">{col ? `Tous · ${col.label}` : 'Tous'}</option>
              {distinctValues(key).map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          )
        })}
        {!readOnly && (
          <button className="btn primary" onClick={() => setNewDraft(newRow)}>
            + Ajouter
          </button>
        )}
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="admin-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
              {!readOnly && <th style={{ width: 150 }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id}>
                {columns.map((c) => {
                  const isNum = c.type === 'number'
                  const isFrac = c.type === 'fraction'
                  const v = value(row, c.key)
                  const fkey = `${row.id}:${c.key}`
                  const decVal = v === '' || v === null || v === undefined ? '' : String(v)
                  const val = isFrac ? fractionRaw[fkey] ?? decVal : decVal
                  return (
                    <td key={c.key} className={isNum ? 'num' : ''}>
                      {readOnly ? (
                        val === '' || val === null || val === undefined ? '—' : String(val)
                      ) : (
                        <input
                          value={val}
                          type={isNum ? 'number' : 'text'}
                          step={isNum ? 'any' : undefined}
                          placeholder={isFrac ? 'ex. 6/7' : undefined}
                          onChange={(e) => {
                            const raw = e.target.value
                            if (isFrac) {
                              setFractionRaw((prev) => ({ ...prev, [fkey]: raw }))
                              const parsed = parseFraction(raw)
                              setValue(row, c.key, parsed === null ? '' : parsed)
                            } else if (isNum) {
                              setValue(row, c.key, raw === '' ? '' : Number(raw))
                            } else {
                              setValue(row, c.key, raw)
                            }
                          }}
                        />
                      )}
                    </td>
                  )
                })}
                {!readOnly && (
                  <td>
                    <div className="group">
                      <button className="btn" onClick={() => save(row)} disabled={busy}>
                        Enregistrer
                      </button>
                      <button className="btn danger" onClick={() => onDelete(row.id)} disabled={busy}>
                        Supprimer
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td
                  colSpan={columns.length + (readOnly ? 0 : 1)}
                  style={{ color: 'var(--muted)', padding: 16 }}
                >
                  Aucun résultat.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {!readOnly && newDraft && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-pad">
            <div className="card-head">
              <h2>Nouvel élément</h2>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="admin-table">
                <tbody>
                  <tr>
                    {columns.map((c) => (
                      <td key={c.key}>
                        <input
                          value={newDraft[c.key] == null ? '' : String(newDraft[c.key])}
                          type={c.type === 'number' ? 'number' : 'text'}
                          step={c.type === 'number' ? 'any' : undefined}
                          placeholder={c.type === 'fraction' ? 'ex. 6/7' : undefined}
                          onChange={(e) => {
                            const raw = e.target.value
                            if (c.type === 'number') {
                              setNewDraft({
                                ...newDraft,
                                [c.key]: (raw === '' ? '' : Number(raw)) as never,
                              })
                            } else if (c.type === 'fraction') {
                              const parsed = parseFraction(raw)
                              setNewDraft({ ...newDraft, [c.key]: (parsed === null ? '' : parsed) as never })
                            } else {
                              setNewDraft({ ...newDraft, [c.key]: raw as never })
                            }
                          }}
                        />
                      </td>
                    ))}
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div className="group">
                        <button className="btn primary" onClick={add} disabled={busy}>
                          Créer
                        </button>
                        <button className="btn" onClick={() => setNewDraft(null)}>
                          Annuler
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const gradeCols: Column<Grade>[] = [
  { key: 'filiere', label: 'Filière' },
  { key: 'cadre', label: "Cadre d'emploi" },
  { key: 'grade', label: 'Grade' },
  { key: 'echelon', label: 'Échelon', type: 'number' },
  { key: 'im', label: 'IM', type: 'number' },
  { key: 'categorie', label: 'Catégorie' },
]

const ifseCols: Column<Ifse>[] = [
  { key: 'code_regime', label: 'Code' },
  { key: 'regime', label: 'Régime' },
  { key: 'grade_code', label: 'Code grade' },
  { key: 'grade', label: 'Grade' },
  { key: 'montant', label: 'Montant', type: 'number' },
]

const sftCols: Column<Sft>[] = [
  { key: 'enfants', label: 'Enfants', type: 'number' },
  { key: 'element_fixe', label: 'Élément fixe', type: 'number' },
  { key: 'element_proportionnel', label: 'Élément prop.', type: 'number' },
]

const tempsCols: Column<TempsPartiel>[] = [
  { key: 'quotite', label: 'Quotité', type: 'number' },
  { key: 'facteur', label: 'Facteur (ex. 6/7)', type: 'fraction' },
]

const transfertCols: Column<Transfert>[] = [
  { key: 'categorie', label: 'Catégorie' },
  { key: 'montant_annuel', label: 'Montant annuel', type: 'number' },
]

export default function AdminPanel({
  readOnly = false,
  isAdmin = false,
}: {
  readOnly?: boolean
  isAdmin?: boolean
}) {
  const [section, setSection] = useState<Section>('grades')
  const [grades, setGrades] = useState<Grade[]>([])
  const [ifse, setIfse] = useState<Ifse[]>([])
  const [sft, setSft] = useState<Sft[]>([])
  const [constants, setConstants] = useState<Constant[]>([])
  const [temps, setTemps] = useState<TempsPartiel[]>([])
  const [transfert, setTransfert] = useState<Transfert[]>([])

  const load = async () => {
    const [g, i, s, c, t, tr] = await Promise.all([
      api.listGrades(),
      api.listIfse(),
      api.listSft(),
      api.listConstants(),
      api.listTempsPartiel(),
      api.listTransfert(),
    ])
    setGrades(g)
    setIfse(i)
    setSft(s)
    setConstants(c)
    setTemps(t)
    setTransfert(tr)
  }

  useEffect(() => {
    load()
  }, [])

  const sections: { key: Section; label: string }[] = [
    { key: 'grades', label: `Grades (${grades.length})` },
    { key: 'ifse', label: `IFSE (${ifse.length})` },
    { key: 'sft', label: 'SFT' },
    { key: 'constants', label: 'Constantes' },
    { key: 'temps', label: 'Temps partiel' },
    { key: 'transfert', label: 'Transfert prime point' },
    ...(isAdmin ? ([{ key: 'users', label: 'Utilisateurs' }] as const) : []),
  ]

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}>
        <div className="nav">
          {sections.map((s) => (
            <button
              key={s.key}
              className={section === s.key ? 'active' : ''}
              onClick={() => setSection(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card card-pad">
        {section === 'grades' && (
          <EditableTable
            columns={gradeCols}
            rows={grades}
            searchable
            filterable={['filiere', 'cadre', 'categorie']}
            readOnly={readOnly}
            newRow={{ id: 0, filiere: '', cadre: '', grade: '', echelon: 1, im: 0, categorie: '' }}
            onCreate={async (r) => {
              await api.createGrade(r)
              load()
            }}
            onUpdate={async (r) => {
              await api.updateGrade(r.id, r)
              load()
            }}
            onDelete={async (id) => {
              await api.deleteGrade(id)
              load()
            }}
          />
        )}

        {section === 'ifse' && (
          <EditableTable
            columns={ifseCols}
            rows={ifse}
            searchable
            filterable={['regime', 'grade']}
            readOnly={readOnly}
            newRow={{ id: 0, code_regime: '', regime: '', grade_code: '', grade: '', montant: 0 }}
            onCreate={async (r) => {
              await api.createIfse(r)
              load()
            }}
            onUpdate={async (r) => {
              await api.updateIfse(r.id, r)
              load()
            }}
            onDelete={async (id) => {
              await api.deleteIfse(id)
              load()
            }}
          />
        )}

        {section === 'sft' && (
          <EditableTable
            columns={sftCols}
            rows={sft}
            readOnly={readOnly}
            newRow={{ id: 0, enfants: 0, element_fixe: 0, element_proportionnel: null }}
            onCreate={async () => load()}
            onUpdate={async (r) => {
              await api.updateSft(r.id, r)
              load()
            }}
            onDelete={async () => load()}
          />
        )}

        {section === 'constants' && (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Constante</th>
                <th style={{ width: 200 }}>Valeur</th>
                {!readOnly && <th style={{ width: 120 }}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {constants.map((c) => (
                <ConstantRow key={c.cle} constant={c} onSaved={load} readOnly={readOnly} />
              ))}
            </tbody>
          </table>
        )}

        {section === 'temps' && (
          <EditableTable
            columns={tempsCols}
            rows={temps}
            readOnly={readOnly}
            newRow={{ id: 0, quotite: 0.5, facteur: 0.5 }}
            onCreate={async (r) => {
              await api.createTempsPartiel(r)
              load()
            }}
            onUpdate={async (r) => {
              await api.updateTempsPartiel(r.id, r)
              load()
            }}
            onDelete={async (id) => {
              await api.deleteTempsPartiel(id)
              load()
            }}
          />
        )}

        {section === 'transfert' && (
          <EditableTable
            columns={transfertCols}
            rows={transfert}
            readOnly={readOnly}
            newRow={{ id: 0, categorie: '', montant_annuel: 0 }}
            onCreate={async (r) => {
              await api.createTransfert(r)
              load()
            }}
            onUpdate={async (r) => {
              await api.updateTransfert(r.id, r)
              load()
            }}
            onDelete={async (id) => {
              await api.deleteTransfert(id)
              load()
            }}
          />
        )}

        {section === 'users' && isAdmin && <UsersPanel />}
      </div>
    </div>
  )
}

function ConstantRow({
  constant,
  onSaved,
  readOnly = false,
}: {
  constant: Constant
  onSaved: () => Promise<void>
  readOnly?: boolean
}) {
  const [val, setVal] = useState(constant.valeur)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      await api.updateConstant(constant.cle, val)
      onSaved()
    } finally {
      setBusy(false)
    }
  }

  const labels: Record<string, string> = {
    valeur_point: 'Valeur du point d’indice',
    plafond_ss: 'Plafond Sécurité sociale',
    smic: 'SMIC mensuel',
    prime_pfa_mensuel: 'Prime de fin d’année (mensuel)',
    prime_segur_mensuel: 'CTI Ségur (mensuel)',
    prime_pga_mensuel: 'Prime grand âge (mensuel)',
    taux_residence: 'Taux — indemnité de résidence',
    taux_indemnite_csg: 'Taux — indemnité compensatrice CSG',
    taux_rafp: 'Taux RAFP',
    taux_cnracl: 'Taux CNRACL',
    taux_ss_vieillesse_totalite: 'Taux SS Vieillesse totalité',
    taux_ss_vieillesse_plafonnee: 'Taux SS Vieillesse plafonnée',
    taux_ircantec_a: 'Taux IRCANTEC tranche A',
    taux_ircantec_b: 'Taux IRCANTEC tranche B',
    taux_csg: 'Taux CSG (non déductible)',
    taux_rds: 'Taux RDS (CRDS)',
    taux_csg_deductible: 'Taux CSG déductible',
    abattement_csg: 'Abattement d’assiette CSG/RDS (0,9825 = 98,25 %)',
    plafond_rafp_primes: 'Plafond primes RAFP (part du traitement)',
  }

  return (
    <tr>
      <td>{labels[constant.cle] ?? constant.cle}</td>
      <td className="num">
        {readOnly ? (
          String(constant.valeur)
        ) : (
          <input
            type="number"
            step="any"
            value={val}
            onChange={(e) => setVal(Number(e.target.value))}
          />
        )}
      </td>
      {!readOnly && (
        <td>
          <button className="btn" onClick={save} disabled={busy}>
            Enregistrer
          </button>
        </td>
      )}
    </tr>
  )
}
