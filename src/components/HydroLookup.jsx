import { useEffect, useRef, useState } from 'react'
import { Check, Database, Eye, Search, TrendingUp } from 'lucide-react'
import { fmt, fmtSigned } from '../utils/draftCalc'
import { bracketRows, hintFor, parseAnswer, reveal, within } from '../utils/practiceSteps'
import { QUERY_COLUMNS, queryHydro, workedQuery } from '../utils/hydroQuery'

const NO_ATTEMPT = { shown: false, answers: {}, checked: {} }
const show = {
  displacement: (v) => fmt(v, 1),
  tpc: (v) => fmt(v, 2),
  lcf: (v) => fmtSigned(v, 2),
  mtc: (v) => fmt(v, 2),
  kb: (v) => fmt(v, 2),
  kmt: (v) => fmt(v, 2),
}
const NOTES = { inside: 'Nội suy', outside: 'Ngoại suy, ngoài bảng', exact: 'Mớn cần tra' }

/** Tra bảng thủy tĩnh tại mớn bất kỳ. Mớn không có trong bảng được nội suy và chèn thành một dòng của bảng */
export default function HydroLookup({ hydroTable, initialCalc, finalCalc, known, vessel }) {
  const [text, setText] = useState(known.initial.quarterMean ? initialCalc.quarterMean.toFixed(3) : '5')
  const [filter, setFilter] = useState('')
  const [saved, setSaved] = useState(null)
  const wrapRef = useRef(null)
  const rowRef = useRef(null)

  const draft = parseAnswer(text)
  const query = queryHydro(hydroTable, draft)
  const { kind, row: found } = query
  // Phần đã làm chỉ có giá trị với đúng mớn và đúng bảng đó
  const attempt = saved?.draft === draft && saved.table === hydroTable ? saved : NO_ATTEMPT
  const save = (patch) => setSaved({ ...attempt, ...patch, draft, table: hydroTable })
  const practiceDone = known.initial.mtc2 && known.final.mtc2
  const all = kind === 'exact' || practiceDone || attempt.shown
  const isOpen = (key) => Boolean(found) && (all || Boolean(attempt.checked[key]?.ok))
  const complete = QUERY_COLUMNS.every((c) => isOpen(c.key))
  const canSee = (key) => isOpen(key) || (Boolean(found) && complete)

  const check = () => {
    const checked = {}
    for (const c of QUERY_COLUMNS) {
      const raw = attempt.answers[c.key]
      if (!raw?.trim()) continue
      const value = parseAnswer(raw)
      const ok = value !== null && within(value, found[c.key], c.tol)
      checked[c.key] = { ok, hint: ok ? '' : value === null ? 'Không phải là số.' : hintFor(value, found[c.key], c.tol) }
    }
    save({ checked })
  }

  // Bảng hiển thị: các dòng khớp ô lọc, cộng dòng của mớn cần tra
  const wanted = filter.trim().replace(',', '.')
  const matching = (value, list) => list.filter((r) => String(r.draft).includes(value))
  const matched = wanted ? matching(wanted, hydroTable) : hydroTable
  const byFilter = wanted && !matched.length && found && parseAnswer(wanted) === draft
  const extra = kind === 'inside' || kind === 'outside'
  let rows = matched
  if (byFilter) rows = extra ? [query.lo, query.hi] : bracketRows(hydroTable, draft)
  if (extra && (byFilter || !wanted || String(draft).includes(wanted))) rows = [...rows, found]
  rows = [...rows].sort((a, b) => a.draft - b.draft)

  const changeDraft = (value) => {
    setText(value)
    setSaved(null)
  }
  const setQuery = (value) => {
    changeDraft(value)
    setFilter('')
  }
  const changeFilter = (value) => {
    setFilter(value)
    const v = value.trim().replace(',', '.')
    if (v && !matching(v, hydroTable).length && queryHydro(hydroTable, parseAnswer(v)).row) changeDraft(v)
  }

  useEffect(() => {
    const [wrap, el] = [wrapRef.current, rowRef.current]
    if (!wrap || !el) return
    // Chỉ cuộn trong khung bảng, không cuộn cả trang
    wrap.scrollTop += el.getBoundingClientRect().top - wrap.getBoundingClientRect().top - wrap.clientHeight / 2
  }, [draft, hydroTable, filter])

  const isNear = (rowDraft, target) => bracketRows(hydroTable, target).some((r) => r.draft === rowDraft)

  return (
    <>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <TrendingUp size={16} color="#0284c7" />
            Máy tính nội suy thủy tĩnh nhanh
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[['Ban đầu', known.initial.quarterMean, initialCalc], ['Cuối', known.final.quarterMean, finalCalc]].map(([name, ready, calc]) => (
              <button key={name} type="button" className="btn btn-sm btn-secondary" disabled={!ready} onClick={() => setQuery(calc.quarterMean.toFixed(3))}>
                Dùng QM {name} ({reveal(ready, `${fmt(calc.quarterMean, 3)}m`)})
              </button>
            ))}
          </div>
        </div>
        <div className="card-body stack-md">
          <div className="hydro-query">
            <div className="field">
              <label>Nhập mớn nước cần tra
                <span className="input-group" style={{ marginTop: 5 }}>
                  <input className="input mono" inputMode="decimal" value={text} onChange={(e) => setQuery(e.target.value)} />
                  <span className="input-unit">m</span>
                </span>
              </label>
            </div>
            {QUERY_COLUMNS.map((c) => (
              <div key={c.key} className={`hydro-value ${c.key === 'displacement' ? 'main' : ''}`}>
                <div className="kpi-label">{c.label}</div>
                <div className="mono">{found ? reveal(canSee(c.key), `${show[c.key](found[c.key])} ${c.unit}`) : '—'}</div>
              </div>
            ))}
            <div className="hydro-value">
              <div className="kpi-label">KB / KMT</div>
              <div className="mono">{found ? reveal(canSee('kb'), `${show.kb(found.kb)} / ${show.kmt(found.kmt)}`) : '—'}</div>
            </div>
          </div>

          {kind === 'invalid' && <div className="alert alert-warning">{query.message}</div>}
          {kind === 'outside' && <div className="alert alert-danger">{query.message}</div>}
          {kind === 'exact' && <div className="field-hint">Mớn này có sẵn trong bảng, không cần nội suy.</div>}

          {extra && (
            <div className="field-hint">
              {kind === 'inside' ? 'Mớn này không có trong bảng, nội suy giữa' : 'Tính theo hai dòng'} mớn <strong className="mono">{fmt(query.lo.draft, 2)} m</strong> và{' '}
              <strong className="mono">{fmt(query.hi.draft, 2)} m</strong>.
              {!complete && ' Bấm Hiện đáp án, hoặc tự tính rồi nhập vào bên dưới để kiểm tra.'}
            </div>
          )}

          {extra && !complete && (
            <form
              className="hydro-check"
              onSubmit={(e) => {
                e.preventDefault()
                check()
              }}
            >
              {QUERY_COLUMNS.map((c) => {
                const result = attempt.checked[c.key]
                return (
                  <div className="field" key={c.key}>
                    <label>{c.label} bạn tính
                      <span className="input-group" style={{ marginTop: 5 }}>
                        <input
                          className="input mono" inputMode="decimal" value={attempt.answers[c.key] ?? ''}
                          onChange={(e) => save({ answers: { ...attempt.answers, [c.key]: e.target.value }, checked: { ...attempt.checked, [c.key]: undefined } })}
                        />
                        <span className="input-unit">{c.unit}</span>
                      </span>
                    </label>
                    {result && <span role="status" className={`hydro-mark ${result.ok ? 'ok' : 'bad'}`}>{result.ok ? 'Đúng' : `Chưa đúng. ${result.hint}`}</span>}
                  </div>
                )
              })}
              <div className="hydro-actions">
                <button type="submit" className="btn btn-primary btn-sm" disabled={!QUERY_COLUMNS.some((c) => attempt.answers[c.key]?.trim())}><Check size={13} /> Kiểm tra</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => save({ shown: true })}><Eye size={13} /> Hiện đáp án</button>
              </div>
            </form>
          )}

          {extra && complete && (
            <div className="hydro-worked">
              <div>Dưới + (Mớn - Mớn dưới) / (Mớn trên - Mớn dưới) × (Trên - Dưới)</div>
              {QUERY_COLUMNS.map((c) => <div key={c.key}><strong>{c.label}</strong> = <span className="mono">{workedQuery(query, c.key)}</span></div>)}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Database size={16} color="#0284c7" />
            Bảng thủy tĩnh chuẩn (1.025 MT/m³) · {hydroTable.length} mốc
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span className="badge badge-blue">Vùng QM Ban đầu</span>
            <span className="badge badge-teal">Vùng QM Cuối</span>
            <div style={{ position: 'relative', width: 190 }}>
              <Search size={14} style={{ position: 'absolute', left: 9, top: 9, color: '#94a3b8' }} />
              <input
                className="input" style={{ paddingLeft: 29, paddingTop: 5, paddingBottom: 5 }}
                placeholder="Tìm mớn (VD: 5.23)" aria-label="Tìm mớn trong bảng"
                value={filter} onChange={(e) => changeFilter(e.target.value)}
              />
            </div>
          </div>
        </div>
        <div className="table-wrap" ref={wrapRef} style={{ maxHeight: 480, overflowY: 'auto' }}>
          <table className="data-table">
            <thead style={{ position: 'sticky', top: 0, zIndex: 2 }}>
              <tr>
                <th className="num">Draft (m)</th>
                <th className="num">Displacement (MT)</th>
                <th className="num">TPC (MT/cm)</th>
                <th className="num">
                  LCF (m) <span style={{ fontWeight: 400 }}>+{vessel.lcfConvention === 'fwd' ? 'Fwd' : 'Aft'}</span>
                </th>
                <th className="num">MTC (MT·m/cm)</th>
                <th className="num">KB (m)</th>
                <th className="num">KMT (m)</th>
                <th>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isQuery = row === found
                const added = isQuery && extra
                const nearInit = !added && known.initial.quarterMean && isNear(row.draft, initialCalc.quarterMean)
                const nearFin = !added && known.final.quarterMean && isNear(row.draft, finalCalc.quarterMean)
                return (
                  <tr
                    key={added ? 'query' : row.draft}
                    ref={isQuery ? rowRef : undefined}
                    className={isQuery ? `row-query ${kind}` : nearFin ? 'row-highlight-final' : nearInit ? 'row-highlight' : ''}
                    style={{ cursor: added ? 'default' : 'pointer' }}
                    onClick={added ? undefined : () => changeDraft(String(row.draft))}
                  >
                    <td className="num"><strong>{fmt(row.draft, added && Math.abs(row.draft * 100 - Math.round(row.draft * 100)) > 1e-6 ? 3 : 2)}</strong></td>
                    {Object.keys(show).map((k) => <td key={k} className="num">{reveal(!added || canSee(k), show[k](row[k]))}</td>)}
                    <td>
                      {isQuery && <span className="row-query-note">{NOTES[kind]}</span>}{' '}
                      {nearInit && <span className="badge badge-blue">QM Ban đầu</span>}{' '}
                      {nearFin && <span className="badge badge-teal">QM Cuối</span>}
                    </td>
                  </tr>
                )
              })}
              {!rows.length && (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: 20 }}>Không có mớn nào khớp. {queryHydro(hydroTable, parseAnswer(wanted)).message}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
