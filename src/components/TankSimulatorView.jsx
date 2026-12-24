import { useState } from 'react'
import { Droplets, Thermometer, Ruler, Copy, CheckCircle2 } from 'lucide-react'
import { TANK_CATEGORIES } from '../data/tankData'
import { fmt, fmtSigned } from '../utils/draftCalc'
import { reveal } from '../utils/practiceSteps'
import ContainerShipGA from './ContainerShipGA'
import TankTiles from './TankTiles'

const ALL_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'BW', label: 'Nước dằn' },
  { id: 'FW', label: 'Nước ngọt' },
  { id: 'FO', label: 'HFO' },
  { id: 'DO', label: 'MDO' },
  { id: 'LO', label: 'LO' },
  { id: 'OT', label: 'Khác' },
]

/**
 * Mô phỏng mặt cắt dọc một két tàu với thước dây đo (Sounding Tape / Ullage Bob)
 * Mặt chất lỏng nghiêng thực tế theo độ chúi (True Trim) của tàu!
 */
function TankCutawaySimulator({ tank, result, trueTrim, trimKnown, onUpdate }) {
  const catMeta = TANK_CATEGORIES[tank.category] || TANK_CATEGORIES.OT
  const svgW = 280
  const svgH = 260
  const padX = 48
  const padTop = 36
  const tankW = svgW - padX * 2
  const tankH = 186
  const tankBottom = padTop + tankH

  const maxS = tank.maxSounding
  const fillRatio = maxS > 0 ? Math.max(0, Math.min(1, result.rawSounding / maxS)) : 0

  // Góc nghiêng mặt chất lỏng do độ chúi (phóng đại trực quan nhẹ)
  const trimTiltPx = Math.max(-18, Math.min(18, -trueTrim * 5.2))
  const pipeX = padX + tankW * (0.5 - (tank.pipeOffsetFromMid || 0) / tank.tankLength)

  // Số đo là chiều cao chất lỏng tại đúng vị trí ống đo; mặt chất lỏng nghiêng quanh điểm đó
  const pipeRelX = (pipeX - (padX + tankW / 2)) / (tankW / 2)
  const surfaceYAtPipe = tankBottom - fillRatio * tankH
  const surfaceY = surfaceYAtPipe + pipeRelX * trimTiltPx

  return (
    <div style={{ background: '#0b1e36', borderRadius: 12, border: '2px solid #1e416e', overflow: 'hidden' }}>
      <div
        style={{
          padding: '9px 14px',
          background: '#061221',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#e2e8f0',
          borderBottom: '1px solid #1e3a5f',
        }}
      >
        <div>
          <div style={{ fontSize: 13, fontWeight: 700 }}>{tank.name}</div>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>
            {catMeta.label} · Max {fmt(tank.maxSounding, 2)} m / {fmt(tank.maxVolume, 0)} m³
          </div>
        </div>
        <span className="badge mono" style={{ background: catMeta.bg, color: catMeta.color }}>
          {fmt(result.fillPct, 1)}%
        </span>
      </div>

      <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 245, display: 'block' }}>
        <defs>
          <clipPath id={`tankClip-${tank.id}`}>
            <rect x={padX} y={padTop} width={tankW} height={tankH} rx="6" />
          </clipPath>
          <linearGradient id={`liqGrad-${tank.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={catMeta.color} stopOpacity="0.72" />
            <stop offset="100%" stopColor={catMeta.color} stopOpacity="0.96" />
          </linearGradient>
        </defs>

        {/* Tank orientation labels */}
        <text x={padX} y="22" fill="#94a3b8" fontSize="10" fontWeight="600">
          ← LÁI (AFT)
        </text>
        <text x={padX + tankW} y="22" textAnchor="end" fill="#94a3b8" fontSize="10" fontWeight="600">
          MŨI (FWD) →
        </text>

        {/* Tank outer shell */}
        <rect
          x={padX}
          y={padTop}
          width={tankW}
          height={tankH}
          rx="6"
          fill="#111827"
          stroke="#64748b"
          strokeWidth="2.5"
        />

        {/* Liquid polygon clipped to tank */}
        <g clipPath={`url(#tankClip-${tank.id})`}>
          {fillRatio > 0.002 && (
            <>
              <polygon
                points={`${padX},${surfaceY + trimTiltPx} ${padX + tankW},${surfaceY - trimTiltPx} ${padX + tankW},${tankBottom + 10} ${padX},${tankBottom + 10}`}
                fill={`url(#liqGrad-${tank.id})`}
              />
              <line
                x1={padX}
                y1={surfaceY + trimTiltPx}
                x2={padX + tankW}
                y2={surfaceY - trimTiltPx}
                stroke="#e0f2fe"
                strokeWidth="2"
                opacity="0.85"
              />
            </>
          )}

          {/* Horizontal reference lines */}
          {[0.25, 0.5, 0.75].map((r) => (
            <line
              key={r}
              x1={padX}
              y1={tankBottom - r * tankH}
              x2={padX + tankW}
              y2={tankBottom - r * tankH}
              stroke="#475569"
              strokeWidth="0.8"
              strokeDasharray="3 4"
            />
          ))}
        </g>

        {/* Vertical Ruler on Left */}
        {[0, 0.25, 0.5, 0.75, 1].map((r) => {
          const y = tankBottom - r * tankH
          return (
            <g key={r}>
              <line x1={padX - 6} y1={y} x2={padX} y2={y} stroke="#94a3b8" strokeWidth="1" />
              <text
                x={padX - 9}
                y={y + 3}
                textAnchor="end"
                fill="#cbd5e1"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {fmt(maxS * r, 1)}
              </text>
            </g>
          )
        })}

        {/* Sounding Pipe */}
        <rect x={pipeX - 4} y={padTop - 10} width="8" height={tankH + 10} fill="#cbd5e1" opacity="0.22" />
        <line x1={pipeX - 4} y1={padTop - 10} x2={pipeX - 4} y2={tankBottom} stroke="#94a3b8" strokeWidth="1" />
        <line x1={pipeX + 4} y1={padTop - 10} x2={pipeX + 4} y2={tankBottom} stroke="#94a3b8" strokeWidth="1" />

        {/* Measuring Tape & Bob */}
        <line
          x1={pipeX}
          y1={padTop - 12}
          x2={pipeX}
          y2={result.mode === 'ullage' ? surfaceYAtPipe : tankBottom - 4}
          stroke="#fde047"
          strokeWidth="1.8"
        />
        {/* Wet/Oil Cut mark on tape */}
        <circle cx={pipeX} cy={surfaceYAtPipe} r="4.5" fill="#fde047" stroke="#0f172a" strokeWidth="1.3" />
        {/* Brass sounding bob */}
        <rect
          x={pipeX - 3.5}
          y={(result.mode === 'ullage' ? surfaceYAtPipe : tankBottom - 10) - 2}
          width="7"
          height="10"
          rx="1.5"
          fill="#f59e0b"
          stroke="#78350f"
          strokeWidth="0.9"
        />

        {/* Measurement Dimension Annotation */}
        <line
          x1={padX + tankW + 10}
          y1={result.mode === 'ullage' ? padTop : surfaceYAtPipe}
          x2={padX + tankW + 10}
          y2={result.mode === 'ullage' ? surfaceYAtPipe : tankBottom}
          stroke="#38bdf8"
          strokeWidth="2"
        />
        <text
          x={padX + tankW + 15}
          y={
            result.mode === 'ullage'
              ? (padTop + surfaceYAtPipe) / 2 + 3
              : (surfaceYAtPipe + tankBottom) / 2 + 3
          }
          fill="#7dd3fc"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="700"
        >
          {result.mode === 'ullage' ? 'U' : 'S'}={fmt(result.rawVal, 2)}m
        </text>

        {/* Bottom Caption */}
        <text x={svgW / 2} y={svgH - 12} textAnchor="middle" fill="#94a3b8" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
          Trim tàu: {reveal(trimKnown, `${fmtSigned(trueTrim, 2)}m`)} · HC chúi ống đo: {reveal(trimKnown, `${fmtSigned(result.trimCorrM, 3)}m`)}
        </text>
      </svg>

      {/* Interactive Slider */}
      <div style={{ padding: '10px 14px', background: '#0f172a', borderTop: '1px solid #1e3a5f' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>
          <span>Kéo để mô phỏng mực {result.mode === 'ullage' ? 'Ullage' : 'Sounding'}</span>
          <span className="mono" style={{ color: '#fde047', fontWeight: 700 }}>
            {fmt(result.rawVal, 2)} m → {fmt(result.volume, 1)} m³ → {fmt(result.weight, 1)} MT
          </span>
        </div>
        <input
          type="range"
          className="maritime-range"
          min="0"
          max={tank.maxSounding}
          step="0.05"
          value={result.rawVal}
          onChange={(e) => onUpdate(tank.id, { value: Number(e.target.value) })}
        />
      </div>
    </div>
  )
}

export default function TankSimulatorView({
  activeStage,
  tanks,
  stageCalc,
  known,
  updateTankReading,
  onCopyTanksFromOtherStage,
}) {
  const [selectedId, setSelectedId] = useState(tanks[0]?.id || 'FPT')
  const [filterCat, setFilterCat] = useState('ALL')

  const selectedTank = tanks.find((t) => t.id === selectedId) || tanks[0]
  const selectedResult =
    stageCalc.tankResults.find((r) => r.tankId === selectedTank.id) || stageCalc.tankResults[0]

  const filteredTanks =
    filterCat === 'ALL' ? tanks : tanks.filter((t) => t.category === filterCat)

  const groups = stageCalc.deductiblesByGroup
  // Két của tàu do người dùng thêm không có tọa độ, nên không vẽ được lên sơ đồ bố trí
  const hasLayout = tanks.every((t) => Number.isFinite(t.xStart))
  const hasOthers = tanks.some((t) => t.category === 'OT')
  const categoryTabs = hasOthers ? ALL_TABS : ALL_TABS.filter((t) => t.id !== 'OT')

  const groupCards = [
    { key: 'ballast', label: 'Nước dằn (BW)', value: groups.ballast, color: '#0284c7', bg: '#e0f2fe' },
    { key: 'freshWater', label: 'Nước ngọt (FW)', value: groups.freshWater, color: '#0d9488', bg: '#ccfbf1' },
    { key: 'fuelOil', label: 'Dầu nặng (HFO)', value: groups.fuelOil, color: '#92400e', bg: '#fef3c7' },
    { key: 'dieselOil', label: 'Dầu DO (MDO)', value: groups.dieselOil, color: '#c2410c', bg: '#ffedd5' },
    { key: 'lubOil', label: 'Dầu nhờn (LO)', value: groups.lubOil, color: '#6d28d9', bg: '#ede9fe' },
    ...(hasOthers ? [{ key: 'others', label: 'Khác', value: groups.others, color: '#475569', bg: '#f1f5f9' }] : []),
    { key: 'total', label: 'Tổng khấu trừ', value: stageCalc.totalDeductibles, color: '#0b1e36', bg: '#e2e8f0' },
  ]

  return (
    <div className="stack-md">
      {/* Group Totals Strip */}
      <div className={`tank-group-strip ${hasOthers ? 'seven' : ''}`}>
        {groupCards.map((gc) => (
          <div
            key={gc.key}
            style={{
              background: gc.key === 'total' ? '#0b1e36' : '#fff',
              border: `1px solid ${gc.key === 'total' ? '#0b1e36' : '#e2e8f0'}`,
              borderRadius: 10,
              padding: '10px 12px',
              boxShadow: '0 1px 2px rgba(15,23,42,0.05)',
            }}
          >
            <div style={{ fontSize: 10.5, fontWeight: 700, color: gc.key === 'total' ? '#bae6fd' : '#64748b', textTransform: 'uppercase' }}>
              {gc.label}
            </div>
            <div className="mono nowrap" style={{ fontSize: 16, fontWeight: 800, color: gc.key === 'total' ? '#fff' : gc.color, marginTop: 2 }}>
              {reveal(gc.key !== 'total' || known.totalDeductibles, fmt(gc.value, 1))} <span style={{ fontSize: 10.5, fontWeight: 600 }}>MT</span>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Plan + Cutaway Simulator */}
      <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Droplets size={16} color="#0284c7" />
              {hasLayout ? 'Sơ đồ bố trí chung tàu container' : `Các két trên tàu (${tanks.length} két)`}
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onCopyTanksFromOtherStage}
              title="Sao chép số đo két từ đợt còn lại"
            >
              <Copy size={13} /> Chép từ đợt {activeStage === 'initial' ? 'Cuối' : 'Ban đầu'}
            </button>
          </div>
          <div className="card-body stack-md">
            <div className="seg-tabs" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
              {categoryTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`seg-tab ${filterCat === tab.id ? 'active' : ''}`}
                  onClick={() => setFilterCat(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {hasLayout ? (
              <ContainerShipGA
                view="long"
                tanks={tanks}
                results={stageCalc.tankResults}
                selectedId={selectedTank.id}
                onSelect={setSelectedId}
                filterCat={filterCat}
              />
            ) : (
              <TankTiles
                tanks={filteredTanks}
                results={stageCalc.tankResults}
                selectedId={selectedTank.id}
                onSelect={setSelectedId}
              />
            )}

            {/* Category Legend */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              {Object.entries(TANK_CATEGORIES).slice(0, hasOthers ? 6 : 5).map(([key, meta]) => (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <span style={{ width: 12, height: 12, borderRadius: 3, background: meta.color, display: 'inline-block' }} />
                  <span>{meta.label}</span>
                </div>
              ))}
            </div>

          </div>
      </div>

      <div className="sim-grid-tank">
        <div className="card">
          <div className="card-body stack-md">
            {hasLayout && (
              <ContainerShipGA
                view="section"
                tanks={tanks}
                results={stageCalc.tankResults}
                selectedId={selectedTank.id}
                onSelect={setSelectedId}
                filterCat={filterCat}
              />
            )}

            {/* Selected Tank Quick Controls */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Ruler size={15} color="#0284c7" />
                  Đang đo: {selectedTank.name}
                  {!selectedTank.name.includes(selectedTank.code) && ` (${selectedTank.code})`}
                </div>
                <div className="seg-tabs">
                  <button
                    type="button"
                    className={`seg-tab ${selectedResult.mode === 'sounding' ? 'active' : ''}`}
                    onClick={() =>
                      updateTankReading(selectedTank.id, {
                        mode: 'sounding',
                        value: Number(selectedResult.rawSounding.toFixed(2)),
                      })
                    }
                  >
                    Sounding (Mức lỏng)
                  </button>
                  <button
                    type="button"
                    className={`seg-tab ${selectedResult.mode === 'ullage' ? 'active' : ''}`}
                    onClick={() =>
                      updateTankReading(selectedTank.id, {
                        mode: 'ullage',
                        value: Number((selectedTank.maxSounding - selectedResult.rawSounding).toFixed(2)),
                      })
                    }
                  >
                    Ullage (Khoảng trống)
                  </button>
                </div>
              </div>

              <div className="grid-4">
                <div className="field">
                  <label>{selectedResult.mode === 'ullage' ? 'Ullage' : 'Sounding'} đọc được</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.01"
                      min="0"
                      max={selectedTank.maxSounding}
                      value={selectedResult.rawVal}
                      onChange={(e) =>
                        updateTankReading(selectedTank.id, { value: Number(e.target.value) })
                      }
                    />
                    <span className="input-unit">m</span>
                  </div>
                </div>
                <div className="field">
                  <label>Tỷ trọng ở 15°C (SG)</label>
                  <input
                    className="input mono"
                    type="number"
                    step="0.001"
                    min="0.7"
                    max="1.1"
                    value={selectedResult.sg15}
                    onChange={(e) =>
                      updateTankReading(selectedTank.id, { density: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Thermometer size={12} /> Nhiệt độ két
                  </label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="1"
                      min="0"
                      max="95"
                      value={selectedResult.temp}
                      onChange={(e) =>
                        updateTankReading(selectedTank.id, { temp: Number(e.target.value) })
                      }
                    />
                    <span className="input-unit">°C</span>
                  </div>
                </div>
                <div className="field">
                  <label>Khối lượng tính toán</label>
                  <div
                    className="mono"
                    style={{
                      padding: '7.5px 10px',
                      background: '#0b1e36',
                      color: '#fde047',
                      borderRadius: 7,
                      fontWeight: 700,
                      fontSize: 13.5,
                    }}
                  >
                    {fmt(selectedResult.weight, 2)} MT
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 10, fontSize: 11.5, color: '#475569' }}>
                <span>
                  Sounding quy đổi: <strong className="mono">{fmt(selectedResult.rawSounding, 3)} m</strong>
                </span>
                <span>
                  Hiệu chỉnh chúi: <strong className="mono">{reveal(known.trueTrim, `${fmtSigned(selectedResult.trimCorrM, 3)} m`)}</strong>
                </span>
                <span>
                  Thể tích nội suy: <strong className="mono">{fmt(selectedResult.volume, 2)} m³</strong>
                </span>
                <span>
                  Tỷ trọng thực tại {selectedResult.temp}°C:{' '}
                  <strong className="mono">{fmt(selectedResult.effectiveDensity, 4)}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Cutaway Gauge + Mini Sounding Lookup Preview */}
        <div className="stack-md">
          <TankCutawaySimulator
            tank={selectedTank}
            result={selectedResult}
            trueTrim={stageCalc.trueTrim}
            trimKnown={known.trueTrim}
            onUpdate={updateTankReading}
          />
          <div className="card">
            <div className="card-header" style={{ padding: '10px 14px' }}>
              <h3 className="card-title" style={{ fontSize: 13 }}>
                Nội suy bảng dung tích ({selectedTank.code})
              </h3>
              <span className="badge badge-blue mono">
                S.HC = {fmt(selectedResult.correctedSounding, 3)}m
              </span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="num">Sounding (m)</th>
                    <th className="num">Volume (m³)</th>
                    <th className="num">Tỷ lệ đầy</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedTank.calibration
                    .filter((_, idx, arr) => {
                      const lowIdx = arr.findIndex(
                        (r, i) =>
                          arr[i + 1] &&
                          selectedResult.correctedSounding >= r.sounding &&
                          selectedResult.correctedSounding <= arr[i + 1].sounding
                      )
                      const center = lowIdx === -1 ? Math.max(0, arr.length - 3) : lowIdx
                      return idx >= Math.max(0, center - 1) && idx <= Math.min(arr.length - 1, center + 2)
                    })
                    .map((row) => {
                      const isBracket =
                        selectedResult.lowRow?.sounding === row.sounding ||
                        selectedResult.highRow?.sounding === row.sounding
                      return (
                        <tr key={row.sounding} className={isBracket ? 'row-highlight' : ''}>
                          <td className="num">{fmt(row.sounding, 2)}</td>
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
      </div>

      {/* Full Tank Measurements Table */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <CheckCircle2 size={16} color="#0d9488" />
            Bảng ghi nhận toàn bộ két trên tàu ({activeStage === 'initial' ? 'Ban đầu' : 'Cuối cùng'})
          </h2>
          <div className="seg-tabs" style={{ flexWrap: 'wrap' }}>
            {categoryTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`seg-tab ${filterCat === tab.id ? 'active' : ''}`}
                onClick={() => setFilterCat(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Két</th>
                <th>Loại</th>
                <th>Kiểu đo</th>
                <th className="num">Số đo (m)</th>
                <th className="num">S. hiệu chỉnh (m)</th>
                <th className="num">Thể tích (m³)</th>
                <th className="num">SG@15°C</th>
                <th className="num">T (°C)</th>
                <th className="num">Tỷ trọng thực</th>
                <th className="num">Khối lượng (MT)</th>
              </tr>
            </thead>
            <tbody>
              {filteredTanks.map((tank) => {
                const r = stageCalc.tankResults.find((x) => x.tankId === tank.id)
                const cat = TANK_CATEGORIES[tank.category] || TANK_CATEGORIES.OT
                const isSel = tank.id === selectedId
                return (
                  <tr
                    key={tank.id}
                    className={isSel ? 'row-highlight' : ''}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedId(tank.id)}
                  >
                    <td className="nowrap">
                      <strong>{tank.code}</strong>{' '}
                      <span style={{ color: '#64748b', fontSize: 11.5 }}>{tank.name}</span>
                    </td>
                    <td>
                      <span className="badge" style={{ background: cat.bg, color: cat.color }}>
                        {tank.category}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-slate">{r.mode === 'ullage' ? 'Ullage' : 'Sounding'}</span>
                    </td>
                    <td className="num" onClick={(e) => e.stopPropagation()}>
                      <input
                        className="input mono"
                        type="number"
                        step="0.05"
                        min="0"
                        max={tank.maxSounding}
                        style={{ width: 78, padding: '4px 6px', textAlign: 'right' }}
                        value={r.rawVal}
                        onChange={(e) => updateTankReading(tank.id, { value: Number(e.target.value) })}
                      />
                    </td>
                    <td className="num">{fmt(r.correctedSounding, 3)}</td>
                    <td className="num">{fmt(r.volume, 2)}</td>
                    <td className="num">{fmt(r.sg15, 3)}</td>
                    <td className="num">{fmt(r.temp, 0)}</td>
                    <td className="num">{fmt(r.effectiveDensity, 4)}</td>
                    <td className="num">
                      <strong>{fmt(r.weight, 2)}</strong>
                    </td>
                  </tr>
                )
              })}
              <tr className="row-total">
                <td colSpan={9}>Tổng khấu trừ toàn tàu (kể cả khấu trừ khác: {fmt(stageCalc.otherDeductible, 1)} MT)</td>
                <td className="num">{reveal(known.totalDeductibles, `${fmt(stageCalc.totalDeductibles, 2)} MT`)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
