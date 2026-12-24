import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { parseNumber } from '../utils/samples'
import { trimColumn, trimsOf } from './schema'

/** Thêm và xóa cột thể tích theo độ chúi trong bảng két */
export default function TrimColumns({ rows, onChange }) {
  const [text, setText] = useState('')
  const trims = trimsOf(rows)
  const x = parseNumber(text)
  const valid = x !== null && Math.abs(x) <= 15 && !trims.includes(x)
  const add = () => {
    if (!valid) return
    const { key } = trimColumn(x)
    onChange((rows.length ? rows : [{}]).map((r) => ({ ...r, [key]: '' })))
    setText('')
  }
  const remove = (trim) => {
    const { key } = trimColumn(trim)
    const used = rows.filter((r) => (r[key] ?? '') !== '').length
    if (used && !confirm(`Xóa cột trim ${trim} m cùng ${used} ô số liệu?`)) return
    onChange(rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== key))))
  }
  return (
    <span className="sample-row ship-trims">
      <input className="input mono" inputMode="decimal" placeholder="Trim (m)" aria-label="Độ chúi của cột mới, mét" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
      <button type="button" className="btn btn-secondary btn-sm" disabled={!valid} onClick={add}><Plus size={13} /> Thêm cột trim</button>
      {trims.map((t) => (
        <button key={t} type="button" className="btn btn-secondary btn-sm" aria-label={`Xóa cột trim ${t}`} title={`Xóa cột trim ${t} m`} onClick={() => remove(t)}>{t} m <X size={12} /></button>
      ))}
    </span>
  )
}
