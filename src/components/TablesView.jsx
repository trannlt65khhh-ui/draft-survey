import { useState } from 'react'
import { RotateCcw, Upload } from 'lucide-react'
import { fmt, interpolateTable } from '../utils/draftCalc'
import { parseHydroText } from '../utils/samples'
import { TANK_CATEGORIES } from '../data/tankData'
import HydroLookup from './HydroLookup'

export default function TablesView({
  hydroTable,
  setHydroTable,
  onResetHydro,
  tanks,
  initialCalc,
  finalCalc,
  known,
  vessel,
}) {
  const [subTab, setSubTab] = useState('hydro')
  const [showImport, setShowImport] = useState(false)
  const [csvText, setCsvText] = useState('')
  const [importMsg, setImportMsg] = useState(null)

  const [selectedTankId, setSelectedTankId] = useState(tanks[0]?.id || 'FPT')
  const selectedTank = tanks.find((t) => t.id === selectedTankId) || tanks[0]
  const [querySounding, setQuerySounding] = useState(
    Number((initialCalc.tankResults.find((r) => r.tankId === selectedTank.id)?.correctedSounding || 2).toFixed(2))
  )

  const handleImportCSV = () => {
    const { rows, errors } = parseHydroText(csvText)
    if (errors.length > 0 || rows.length < 2) {
      setImportMsg({
        type: 'danger',
        text: errors.length > 0 ? errors.join(' ') : 'Không đủ dữ liệu hợp lệ. Định dạng mỗi dòng: Draft, Displacement, TPC, LCF, MTC',
      })
      return
    }
    setHydroTable(rows)
    setImportMsg({ type: 'success', text: `Đã nhập thành công ${rows.length} dòng bảng thủy tĩnh!` })
    setShowImport(false)
    setCsvText('')
  }

  // Tank calibration curve SVG
  const cal = selectedTank.calibration || []
  const maxS = selectedTank.maxSounding || 1
  const maxV = selectedTank.maxVolume || 1
  const initTankRes = initialCalc.tankResults.find((r) => r.tankId === selectedTank.id)
  const finTankRes = finalCalc.tankResults.find((r) => r.tankId === selectedTank.id)
  const interpTank = interpolateTable(cal, 'sounding', 'volume', Number(querySounding) || 0)

  const chartW = 540
  const chartH = 210
  const padL = 54
  const padR = 20
  const padT = 18
  const padB = 34
  const innerW = chartW - padL - padR
  const innerH = chartH - padT - padB

  const xOfS = (s) => padL + (Math.max(0, Math.min(maxS, s)) / maxS) * innerW
  const yOfV = (v) => padT + innerH - (Math.max(0, Math.min(maxV, v)) / maxV) * innerH
  const polylinePts = cal.map((p) => `${xOfS(p.sounding)},${yOfV(p.volume)}`).join(' ')
  const catMeta = TANK_CATEGORIES[selectedTank.category] || TANK_CATEGORIES.OT

  return (
    <div className="stack-md">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className="seg-tabs">
          <button
            type="button"
            className={`seg-tab ${subTab === 'hydro' ? 'active' : ''}`}
            onClick={() => setSubTab('hydro')}
          >
            Bảng thủy tĩnh (Hydrostatic)
          </button>
          <button
            type="button"
            className={`seg-tab ${subTab === 'tanks' ? 'active' : ''}`}
            onClick={() => setSubTab('tanks')}
          >
            Bảng dung tích két (Tank Calibration)
          </button>
        </div>

        {subTab === 'hydro' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowImport((s) => !s)}>
              <Upload size={13} /> Nhập CSV bảng thủy tĩnh
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResetHydro}>
              <RotateCcw size={13} /> Khôi phục mẫu
            </button>
          </div>
        )}
      </div>

      {importMsg && (
        <div className={`alert ${importMsg.type === 'danger' ? 'alert-danger' : 'alert-success'}`} role="status">
          <span>{importMsg.text}</span>
        </div>
      )}

      {subTab === 'hydro' && (
        <>
          {showImport && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Nhập bảng thủy tĩnh từ CSV / Excel (dán trực tiếp)</h2>
              </div>
              <div className="card-body stack-md">
                <div className="field-hint">
                  Mỗi dòng gồm ít nhất 5 cột cách nhau bằng dấu phẩy, chấm phẩy hoặc Tab:{' '}
                  <code className="mono">Draft(m), Displacement(MT), TPC, LCF(m), MTC, [KB], [KMT]</code>
                </div>
                <textarea
                  className="input mono"
                  rows={5}
                  placeholder={`4.00, 13450, 36.2, -1.5, 398.5\n4.25, 14358, 36.5, -1.35, 403.2`}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleImportCSV}>
                    Áp dụng bảng mới
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowImport(false)}>
                    Hủy
                  </button>
                </div>
              </div>
            </div>
          )}

          <HydroLookup hydroTable={hydroTable} initialCalc={initialCalc} finalCalc={finalCalc} known={known} vessel={vessel} />
        </>
      )}

      {subTab === 'tanks' && (
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Đường cong dung tích két (Sounding → Volume)</h2>
              <select
                className="select"
                style={{ width: 220 }}
                value={selectedTankId}
                onChange={(e) => {
                  const id = e.target.value
                  setSelectedTankId(id)
                  const r = initialCalc.tankResults.find((x) => x.tankId === id)
                  setQuerySounding(Number((r?.correctedSounding || 0).toFixed(2)))
                }}
              >
                {tanks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="card-body stack-md">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: '100%', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                {/* Grid lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                  const y = padT + r * innerH
                  const val = maxV * (1 - r)
                  return (
                    <g key={r}>
                      <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                      <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b" fontFamily="JetBrains Mono, monospace">
                        {fmt(val, 0)}
                      </text>
                    </g>
                  )
                })}
                {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                  const x = padL + r * innerW
                  return (
                    <text key={r} x={x} y={chartH - 12} textAnchor="middle" fontSize="9.5" fill="#64748b" fontFamily="JetBrains Mono, monospace">
                      {fmt(maxS * r, 1)}m
                    </text>
                  )
                })}

                {/* Area under curve */}
                <polygon
                  points={`${padL},${padT + innerH} ${polylinePts} ${xOfS(maxS)},${padT + innerH}`}
                  fill={catMeta.color}
                  opacity="0.14"
                />
                {/* Curve line */}
                <polyline points={polylinePts} fill="none" stroke={catMeta.color} strokeWidth="2.6" />

                {/* Initial Marker */}
                {initTankRes && (
                  <g>
                    <circle cx={xOfS(initTankRes.correctedSounding)} cy={yOfV(initTankRes.volume)} r="5.5" fill="#0284c7" stroke="#fff" strokeWidth="2" />
                    <text
                      x={xOfS(initTankRes.correctedSounding)}
                      y={yOfV(initTankRes.volume) - 10}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#0369a1"
                    >
                      Ban đầu
                    </text>
                  </g>
                )}

                {/* Final Marker */}
                {finTankRes && (
                  <g>
                    <circle cx={xOfS(finTankRes.correctedSounding)} cy={yOfV(finTankRes.volume)} r="5.5" fill="#0d9488" stroke="#fff" strokeWidth="2" />
                  </g>
                )}

                {/* Query Marker */}
                <circle cx={xOfS(querySounding)} cy={yOfV(interpTank.value)} r="5" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.5" />
              </svg>

              <div className="grid-3" style={{ background: '#f8fafc', padding: 12, borderRadius: 9, border: '1px solid #e2e8f0', alignItems: 'end' }}>
                <div className="field">
                  <label>Tra nhanh Sounding (m)</label>
                  <input
                    className="input mono"
                    type="number"
                    step="0.05"
                    min="0"
                    max={selectedTank.maxSounding}
                    value={querySounding}
                    onChange={(e) => setQuerySounding(Number(e.target.value))}
                  />
                </div>
                <div>
                  <div className="kpi-label">Thể tích nội suy</div>
                  <div className="mono" style={{ fontSize: 17, fontWeight: 800, color: catMeta.color }}>
                    {fmt(interpTank.value, 2)} m³
                  </div>
                </div>
                <div>
                  <div className="kpi-label">Ước tính khối lượng (SG mặc định)</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>
                    {fmt(interpTank.value * selectedTank.defaultSG, 2)} MT
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                Bảng dung tích {selectedTank.name} ({selectedTank.code})
              </h2>
              <span className="badge" style={{ background: catMeta.bg, color: catMeta.color }}>
                {catMeta.label}
              </span>
            </div>
            <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="num">Sounding (m)</th>
                    <th className="num">Ullage (m)</th>
                    <th className="num">Volume (m³)</th>
                    <th className="num">Đầy (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {cal.map((row, idx) => {
                    const next = cal[idx + 1]
                    const inQuery = next
                      ? querySounding >= row.sounding && querySounding < next.sounding
                      : querySounding >= row.sounding
                    return (
                      <tr
                        key={row.sounding}
                        className={inQuery ? 'row-highlight' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setQuerySounding(row.sounding)}
                      >
                        <td className="num"><strong>{fmt(row.sounding, 2)}</strong></td>
                        <td className="num">{fmt(Math.max(0, selectedTank.maxSounding - row.sounding), 2)}</td>
                        <td className="num">{fmt(row.volume, 2)}</td>
                        <td className="num">{fmt((row.volume / selectedTank.maxVolume) * 100, 1)}%</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
