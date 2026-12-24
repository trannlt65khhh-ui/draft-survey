import { useEffect, useRef, useState } from 'react'
import { NumberField } from '../components/SampleEditor'
import { TANK_CATEGORIES } from '../data/tankData'
import { fmt, fmtSigned } from '../utils/draftCalc'
import { queryHydro } from '../utils/hydroQuery'
import { parseNumber } from '../utils/samples'
import { queryTank, usesTrim } from './lookup'
import { LCF_OPTIONS } from './schema'
import { STAGES } from './survey'

const same = (a, b) => Math.abs(a - b) < 1e-9

/** Bảng số có dòng đang tra được tô màu. rows: { at, cells, found?: 'exact' | 'inside' } */
function Rows({ label, heads, rows }) {
  const wrapRef = useRef(null)
  const rowRef = useRef(null)
  const at = rows.find((r) => r.found)?.at
  useEffect(() => {
    const [wrap, el] = [wrapRef.current, rowRef.current]
    if (wrap && el) wrap.scrollTop += el.getBoundingClientRect().top - wrap.getBoundingClientRect().top - wrap.clientHeight / 2
  }, [at, label])
  return (
    <div className="table-wrap ship-lookup" ref={wrapRef}>
      <table className="data-table" aria-label={label}>
        <thead><tr>{heads.map((h) => <th key={h} className="num">{h}</th>)}<th>Ghi chú</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.at}${r.found === 'inside'}`} ref={r.found ? rowRef : undefined} className={r.found ? `row-query ${r.found}` : ''}>
              {r.cells.map((c, i) => <td key={heads[i]} className="num">{c}</td>)}
              <td className="row-query-note">{r.found === 'inside' ? 'Nội suy' : r.found ? 'Có trong bảng' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Chèn dòng tra được vào đúng chỗ, hoặc đánh dấu dòng có sẵn */
function withFound(rows, found) {
  if (!found) return rows
  if (rows.some((r) => same(r.at, found.at))) return rows.map((r) => (same(r.at, found.at) ? { ...r, found: 'exact' } : r))
  return [...rows, { ...found, found: 'inside' }].sort((a, b) => a.at - b.at)
}

const Value = ({ label, children, main }) => (
  <div className={`hydro-value ${main ? 'main' : ''}`}><div className="kpi-label">{label}</div><div className="mono">{children}</div></div>
)

const HYDRO = [
  ['displacement', 'Displacement', 'MT', (v) => fmt(v, 1)],
  ['tpc', 'TPC', 'MT/cm', (v) => fmt(v, 2)],
  ['lcf', 'LCF', 'm', (v) => fmtSigned(v, 2)],
  ['mtc', 'MTC', 'MT·m/cm', (v) => fmt(v, 2)],
  ['kb', 'KB', 'm', (v) => fmt(v, 2)],
  ['kmt', 'KMT', 'm', (v) => fmt(v, 2)],
]

function HydroPart({ table, fields, stages }) {
  const [text, setText] = useState('')
  const draft = parseNumber(text)
  const query = queryHydro(table, draft, 0)
  const { row, lo, hi } = query
  // KB, KMT có thể trống trong bảng của tàu; trống thì không nội suy
  const get = (k) => (row && lo[k] !== null && hi[k] !== null ? row[k] : NaN)
  const columns = HYDRO.filter(([k]) => table.some((r) => r[k] !== null))
  const cellsOf = (read) => columns.map(([k, , , show]) => show(read(k) ?? NaN))
  const digits = (d) => (same(d * 100, Math.round(d * 100)) ? 2 : 3)
  const rows = withFound(
    table.map((r) => ({ at: r.draft, cells: [fmt(r.draft, digits(r.draft)), ...cellsOf((k) => r[k])] })),
    row && { at: row.draft, cells: [fmt(row.draft, digits(row.draft)), ...cellsOf(get)] }
  )
  const lcfRef = LCF_OPTIONS.find((o) => o.value === fields.lcfRef)?.label
  return (
    <section className="stack-md">
      <h3 className="ship-sub">Tra bảng thủy tĩnh</h3>
      <div className="hydro-query">
        <NumberField label="Mớn nước cần tra" unit="m" value={text} onChange={setText} />
        {columns.map(([k, label, unit, show], i) => <Value key={k} label={label} main={!i}>{Number.isFinite(get(k)) ? `${show(get(k))} ${unit}` : '—'}</Value>)}
      </div>
      <div className="sample-row">
        {Object.keys(STAGES).filter((k) => stages?.[k].calc).map((k) => {
          const qm = stages[k].calc.quarterMean.toFixed(3)
          return <button key={k} type="button" className="btn btn-secondary btn-sm" onClick={() => setText(qm)}>Dùng mớn trung bình đợt {STAGES[k].toLowerCase()} ({qm} m)</button>
        })}
        <span className="field-hint">
          Số theo đúng bảng của tàu{fields.hydroDensity ? `, nước ${fields.hydroDensity} t/m³` : ''}.{lcfRef && ` LCF: ${lcfRef.toLowerCase()}.`}
          {query.kind === 'inside' && ` Đang nội suy giữa mớn ${fmt(lo.draft, digits(lo.draft))} và ${fmt(hi.draft, digits(hi.draft))} m.`}
        </span>
      </div>
      {text.trim() !== '' && query.message && <div className="alert alert-warning" role="status">{query.message}</div>}
      <Rows label="Bảng thủy tĩnh của tàu" heads={['Draft (m)', ...columns.map(([, label, unit]) => `${label} (${unit})`)]} rows={rows} />
    </section>
  )
}

function TankPart({ tanks, waiting, lbp }) {
  const [id, setId] = useState(tanks[0].id)
  const [mode, setMode] = useState('sounding')
  const [text, setText] = useState('')
  const [trimText, setTrimText] = useState('')
  const tank = tanks.find((t) => t.id === id) || tanks[0]
  const trims = tank.trimValues
  const result = queryTank(tank, { mode, value: parseNumber(text), trim: parseNumber(trimText) }, lbp)
  const cells = (sounding, volumes) => [fmt(sounding, 3), fmt(tank.maxSounding - sounding, 3), ...volumes.map((v) => fmt(v, 2))]
  const base = trims
    ? tank.trimTable.map((r) => ({ at: r.sounding, cells: cells(r.sounding, r.vols) }))
    : tank.calibration.map((r) => ({ at: r.sounding, cells: cells(r.sounding, [r.volume]) }))
  const rows = withFound(base, result.volume !== null && { at: result.sounding, cells: cells(result.sounding, result.sums) })
  return (
    <section className="stack-md">
      <h3 className="ship-sub">Tra bảng két</h3>
      <div className="grid-4">
        <div className="field">
          <label>Két
            <select className="select" style={{ marginTop: 5 }} value={tank.id} onChange={(e) => setId(e.target.value)}>
              {tanks.map((t) => <option key={t.id} value={t.id}>{t.code}{t.name !== t.code && `, ${t.name}`} ({TANK_CATEGORIES[t.category].label})</option>)}
            </select>
          </label>
        </div>
        <div className="field">
          <label>Kiểu đo
            <select className="select" style={{ marginTop: 5 }} value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="sounding">Sounding</option><option value="ullage">Ullage</option>
            </select>
          </label>
        </div>
        <NumberField label="Số đo két" unit="m" hint={`Bảng có từ 0 đến ${fmt(tank.maxSounding, 2)} m`} value={text} onChange={setText} />
        {usesTrim(tank) && <NumberField label="Độ chúi của tàu" unit="m" hint="(+) chúi lái, (-) chúi mũi" value={trimText} onChange={setTrimText} />}
      </div>
      <div className="grid-4">
        <Value label="Thể tích" main>{result.volume === null ? '—' : `${fmt(result.volume, 2)} m³`}</Value>
        {!trims && usesTrim(tank) && <Value label="Sounding sau hiệu chỉnh chúi">{result.volume === null ? '—' : `${fmt(result.sounding, 3)} m`}</Value>}
      </div>
      {text.trim() !== '' && result.message && <div className="alert alert-warning" role="status">{result.message}</div>}
      {waiting > 0 && <div className="field-hint">{waiting} két chưa tra được vì bảng còn thiếu hoặc có lỗi, xem ở bước Hồ sơ tàu.</div>}
      {trims && <div className="field-hint">Các cột trim ghi theo mét, (+) là chúi lái.</div>}
      <Rows
        label={`Bảng két ${tank.code}`} rows={rows}
        heads={['Sounding (m)', 'Ullage (m)', ...(trims ? trims.map((x) => `Trim ${x > 0 ? '+' : ''}${x} (m³)`) : ['Volume (m³)'])]}
      />
    </section>
  )
}

/** Tra bảng thủy tĩnh và bảng két của tàu người dùng, dùng được cả khi hồ sơ chưa đủ để tính */
export default function ShipLookup({ lookup, stages }) {
  const { fields, hydro, tanks, waiting } = lookup
  return (
    <>
      {hydro
        ? <HydroPart table={hydro} fields={fields} stages={stages} />
        : <div className="alert alert-info">Chưa tra được bảng thủy tĩnh. Hãy nhập bảng, hoặc sửa các lỗi ở bước Hồ sơ tàu.</div>}
      {tanks.length > 0
        ? <TankPart tanks={tanks} waiting={waiting} lbp={fields.lbp} />
        : <div className="alert alert-info">Chưa tra được bảng két. Hãy nhập bảng, hoặc sửa các lỗi ở bước Hồ sơ tàu.</div>}
    </>
  )
}
