import { useState } from 'react'
import { ChevronDown, ChevronRight, Database, Droplets, ExternalLink, Search, Ship } from 'lucide-react'
import { TANK_CATEGORIES } from '../data/tankData'
import { fmt, fmtSigned } from '../utils/draftCalc'
import { bracketRows } from '../utils/practiceSteps'

/**
 * Ba thanh mở/đóng nhanh ngay dưới tiêu đề:
 * - Thông số tàu (Ship's Particulars)
 * - Bảng két (Sounding / Ullage / Volume / %)
 * - Bảng thủy tĩnh (Draft / Displacement / TPC / LCF / MTC / KB / KMT)
 */
export default function QuickTablesBar({
  tanks,
  hydroTable,
  vessel,
  initialCalc,
  finalCalc,
  known,
  onOpenFullTables,
  onOpenOverview,
}) {
  const [openShip, setOpenShip] = useState(false)
  const [openTank, setOpenTank] = useState(false)
  const [openHydro, setOpenHydro] = useState(false)
  const [tankId, setTankId] = useState(tanks[0]?.id || '')
  const [hydroFilter, setHydroFilter] = useState('')

  const shipRows = [
    ['Tên tàu', vessel.name || '—'],
    ['Loại tàu (Vessel Type)', vessel.vesselType || '—'],
    ['Số IMO / Hô hiệu', `${vessel.imo || '—'} / ${vessel.callSign || '—'}`],
    ['Quốc tịch / Cảng ĐK', `${vessel.flag || '—'} / ${vessel.portOfRegistry || '—'}`],
    ['Năm đóng (Year Built)', vessel.yearBuilt || '—'],
    ['LOA (Dài toàn bộ)', vessel.loa ? `${fmt(vessel.loa, 2)} m` : '—'],
    ['LBP (Giữa 2 ĐVG)', `${fmt(vessel.lbp, 2)} m`],
    ['LBM (Giữa 2 thước)', `${fmt(initialCalc.lbm, 2)} m`],
    ['Breadth (Chiều rộng)', vessel.breadth ? `${fmt(vessel.breadth, 2)} m` : '—'],
    ['Depth (Chiều cao mạn)', vessel.depth ? `${fmt(vessel.depth, 2)} m` : '—'],
    ['Summer Draft (Mớn hè)', vessel.summerDraft ? `${fmt(vessel.summerDraft, 2)} m` : '—'],
    ['Gross Tonnage (GT)', vessel.grossTonnage ? `${fmt(vessel.grossTonnage, 0)} GT` : '—'],
    ['Net Tonnage (NT)', vessel.netTonnage ? `${fmt(vessel.netTonnage, 0)} NT` : '—'],
    ['Deadweight (DWT)', vessel.dwt ? `${fmt(vessel.dwt, 0)} MT` : '—'],
    ['Lightship (Tàu không)', `${fmt(vessel.lightship, 0)} MT`],
    ['Hằng số khai báo', `${fmt(vessel.declaredConstant, 0)} MT`],
    ['lF / lM / lA (m)', `${fmt(vessel.dF, 2)} / ${fmt(vessel.dM, 2)} / ${fmt(vessel.dA, 2)}`],
    ['Quy ước LCF', vessel.lcfConvention === 'fwd' ? '+ về Mũi (Fwd)' : '+ về Lái (Aft)'],
  ]

  const selectedTank = tanks.find((t) => t.id === tankId) || tanks[0]
  const catMeta = selectedTank ? TANK_CATEGORIES[selectedTank.category] || TANK_CATEGORIES.OT : null
  const cal = selectedTank?.calibration || []

  const filterClean = hydroFilter.trim().replace(',', '.')
  const filteredHydro = filterClean
    ? hydroTable.filter((r) => r.draft.toFixed(2).includes(filterClean) || String(r.draft).includes(filterClean))
    : hydroTable

  const isNear = (rowDraft, target) => bracketRows(hydroTable, target).some((r) => r.draft === rowDraft)

  return (
    <section className="quick-tables-bar no-print" aria-label="Tra nhanh thông số tàu, bảng két và bảng thủy tĩnh">
      <div className="qt-grid">
        {/* Thanh Thông số tàu */}
        <div className={`qt-panel ${openShip ? 'open' : ''}`}>
          <button
            type="button"
            className="qt-trigger"
            aria-expanded={openShip}
            onClick={() => setOpenShip((v) => !v)}
          >
            <span className="qt-trigger-left">
              <Ship size={16} color="#0369a1" />
              <strong>Thông số tàu</strong>
              <span className="badge badge-slate">LBP {fmt(vessel.lbp, 1)} m</span>
            </span>
            <span className="qt-trigger-right">
              <span>{openShip ? 'Đóng' : 'Mở bảng'}</span>
              {openShip ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </span>
          </button>

          {openShip && (
            <div className="qt-body">
              <div className="qt-toolbar">
                <span className="qt-ship-name">{vessel.name}</span>
                {onOpenOverview && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenOverview}>
                    <ExternalLink size={13} /> Mục 01
                  </button>
                )}
              </div>
              <div className="table-wrap qt-scroll">
                <table className="data-table">
                  <tbody>
                    {shipRows.map(([label, value]) => (
                      <tr key={label}>
                        <td style={{ color: '#475569' }}>{label}</td>
                        <td className="num"><strong>{value}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Thanh Bảng két */}
        <div className={`qt-panel ${openTank ? 'open' : ''}`}>
          <button
            type="button"
            className="qt-trigger"
            aria-expanded={openTank}
            onClick={() => setOpenTank((v) => !v)}
          >
            <span className="qt-trigger-left">
              <Droplets size={16} color="#0d9488" />
              <strong>Bảng két</strong>
              <span className="badge badge-teal">{tanks.length} két</span>
            </span>
            <span className="qt-trigger-right">
              <span>{openTank ? 'Đóng' : 'Mở bảng'}</span>
              {openTank ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </span>
          </button>

          {openTank && selectedTank && (
            <div className="qt-body">
              <div className="qt-toolbar">
                <select
                  className="select"
                  aria-label="Chọn két để xem bảng dung tích"
                  value={selectedTank.id}
                  onChange={(e) => setTankId(e.target.value)}
                >
                  {tanks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.name}
                    </option>
                  ))}
                </select>
                {catMeta && (
                  <span className="badge" style={{ background: catMeta.bg, color: catMeta.color }}>
                    {selectedTank.category}
                  </span>
                )}
                <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenFullTables}>
                  <ExternalLink size={13} /> Mục 06
                </button>
              </div>
              <div className="table-wrap qt-scroll">
                <table className="data-table">
                  <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr>
                      <th className="num">Sounding (m)</th>
                      <th className="num">Ullage (m)</th>
                      <th className="num">Volume (m³)</th>
                      <th className="num">Đầy (%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cal.map((row) => (
                      <tr key={row.sounding}>
                        <td className="num"><strong>{fmt(row.sounding, 2)}</strong></td>
                        <td className="num">{fmt(Math.max(0, selectedTank.maxSounding - row.sounding), 2)}</td>
                        <td className="num">{fmt(row.volume, 2)}</td>
                        <td className="num">{fmt(selectedTank.maxVolume > 0 ? (row.volume / selectedTank.maxVolume) * 100 : 0, 1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Thanh Bảng thủy tĩnh */}
        <div className={`qt-panel ${openHydro ? 'open' : ''}`}>
          <button
            type="button"
            className="qt-trigger"
            aria-expanded={openHydro}
            onClick={() => setOpenHydro((v) => !v)}
          >
            <span className="qt-trigger-left">
              <Database size={16} color="#0284c7" />
              <strong>Bảng thủy tĩnh</strong>
              <span className="badge badge-blue">{hydroTable.length} mốc · 1.025 t/m³</span>
            </span>
            <span className="qt-trigger-right">
              <span>{openHydro ? 'Đóng' : 'Mở bảng'}</span>
              {openHydro ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </span>
          </button>

          {openHydro && (
            <div className="qt-body">
              <div className="qt-toolbar">
                <div className="qt-search">
                  <Search size={14} />
                  <input
                    className="input"
                    placeholder="Tìm mớn (VD: 5.50)"
                    aria-label="Tìm mớn trong bảng thủy tĩnh"
                    value={hydroFilter}
                    onChange={(e) => setHydroFilter(e.target.value)}
                  />
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenFullTables}>
                  <ExternalLink size={13} /> Mục 06
                </button>
              </div>
              <div className="table-wrap qt-scroll">
                <table className="data-table">
                  <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr>
                      <th className="num">Draft</th>
                      <th className="num">Disp (MT)</th>
                      <th className="num">TPC</th>
                      <th className="num">LCF (+{vessel.lcfConvention === 'fwd' ? 'Fwd' : 'Aft'})</th>
                      <th className="num">MTC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHydro.map((row) => {
                      const nearInit = known.initial.quarterMean && isNear(row.draft, initialCalc.quarterMean)
                      const nearFin = known.final.quarterMean && isNear(row.draft, finalCalc.quarterMean)
                      return (
                        <tr key={row.draft} className={nearFin ? 'row-highlight-final' : nearInit ? 'row-highlight' : ''}>
                          <td className="num"><strong>{fmt(row.draft, 2)}</strong></td>
                          <td className="num">{fmt(row.displacement, 1)}</td>
                          <td className="num">{fmt(row.tpc, 2)}</td>
                          <td className="num">{fmtSigned(row.lcf, 2)}</td>
                          <td className="num">{fmt(row.mtc, 2)}</td>
                        </tr>
                      )
                    })}
                    {!filteredHydro.length && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: 14, color: '#64748b' }}>
                          Không có mớn khớp “{hydroFilter}”.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
