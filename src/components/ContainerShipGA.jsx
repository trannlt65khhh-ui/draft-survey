import { useId } from 'react'
import { TANK_CATEGORIES } from '../data/tankData'
import { SHIP, hullAftEnd, hullFwdEnd, hullHalfBreadth } from '../utils/hullForm'
import { fmt } from '../utils/draftCalc'

/**
 * Sơ đồ bố trí chung (General Arrangement) tàu container: mặt cắt dọc, mặt bằng két, mặt cắt ngang.
 * Cả ba hình vẽ từ cùng tọa độ mét của két trong tankData.js.
 */
const W = 1000
const PX = 4.55 // px / m theo chiều dài
const xPix = (x) => 34 + (x + 6) * PX
const BOX_COLORS = ['#b45309', '#0369a1', '#b91c1c', '#15803d', '#64748b']
const BAYS = Array.from({ length: 9 }, (_, i) => 50.5 + i * 13.9)
const BAY_LEN = 12.2
const BULKHEADS = [8, 14, 40, 48, 80, 112, 144, 176, 180]
const levels = (n) => Array.from({ length: n + 1 }, (_, i) => (SHIP.depth * i) / n)

const HULL_PROFILE = (() => {
  const zs = levels(24)
  return { aft: zs.map((z) => [hullAftEnd(z), z]), fwd: zs.map((z) => [hullFwdEnd(z), z]).reverse() }
})()
const DECK_OUTLINE = Array.from({ length: 81 }, (_, i) => {
  const x = -6 + (210 * i) / 80
  return [x, hullHalfBreadth(Math.min(x, 203.9), SHIP.depth)]
})
const toPoints = (pts) => pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')

function TankLabel({ x, y, tank, pct, size = 11, showPct = true }) {
  const halo = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3, pointerEvents: 'none' }
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={size} fontWeight="800" fill="#0f172a" style={halo}>
      {tank.code}
      {showPct && <tspan fontWeight="600"> {fmt(pct, 0)}%</tspan>}
    </text>
  )
}

/** Vùng bấm chung cho mọi hình, dùng được bằng bàn phím */
function TankShape({ tank, pct, selected, dimmed, onSelect, children }) {
  const choose = () => onSelect(tank.id)
  return (
    <g
      className="ga-tank"
      role="button"
      tabIndex={0}
      aria-label={`${tank.name}, ${fmt(pct, 0)}%`}
      aria-pressed={selected}
      opacity={dimmed ? 0.22 : 1}
      onClick={choose}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          choose()
        }
      }}
    >
      <title>{`${tank.name}: ${fmt(pct, 1)}%`}</title>
      {children}
    </g>
  )
}

const strokeOf = (selected) => ({ stroke: selected ? '#e11d48' : '#334155', strokeWidth: selected ? 3 : 1.1 })

/** view: 'long' = mặt cắt dọc + mặt bằng, 'section' = mặt cắt ngang tại két đang chọn */
export default function ContainerShipGA({ view, tanks, results, selectedId, onSelect, filterCat }) {
  const uid = useId()
  const selected = tanks.find((t) => t.id === selectedId) || tanks[0]
  const pctOf = (t) => results.find((r) => r.tankId === t.id)?.fillPct || 0
  const colorOf = (t) => (TANK_CATEGORIES[t.category] || TANK_CATEGORIES.OT).color
  const isDim = (t) => filterCat !== 'ALL' && t.category !== filterCat
  const shapeProps = (t) => ({
    tank: t,
    pct: pctOf(t),
    selected: t.id === selected.id,
    dimmed: isDim(t) && t.id !== selected.id,
  })

  // ----- Mặt cắt dọc -----
  const PZ = 5.2
  const zPix = (z) => 214 - z * PZ
  const hullPts = toPoints([...HULL_PROFILE.aft, ...HULL_PROFILE.fwd].map(([x, z]) => [xPix(x), zPix(z)]))
  // Két P và S trùng nhau trên hình chiếu cạnh: chỉ vẽ một két mỗi cặp, ưu tiên mạn đang chọn
  const profileTanks = tanks.filter((t) => {
    if (t.side === 'C') return true
    const twin = tanks.find((o) => o !== t && o.xStart === t.xStart && o.zBottom === t.zBottom && o.side !== 'C')
    if (!twin) return true
    return twin.id === selected.id ? false : t.id === selected.id || t.side === 'P'
  })
  const selectInProfile = (t) => {
    if (t.id !== selected.id || t.side === 'C') return onSelect(t.id)
    // Bấm lần nữa để chuyển sang két mạn đối diện
    const twin = tanks.find((o) => o !== t && o.xStart === t.xStart && o.zBottom === t.zBottom)
    onSelect(twin ? twin.id : t.id)
  }

  // ----- Mặt bằng -----
  const PY = 6
  const CY = 112
  const yPix = (y) => CY + y * PY // + y = mạn phải, vẽ phía dưới
  const deckPts = toPoints([
    ...DECK_OUTLINE.map(([x, hb]) => [xPix(x), yPix(-hb)]),
    ...[...DECK_OUTLINE].reverse().map(([x, hb]) => [xPix(x), yPix(hb)]),
  ])
  const ySpan = (t) =>
    t.side === 'C' ? [-t.yOuter, t.yOuter] : t.side === 'P' ? [-t.yOuter, -t.yInner] : [t.yInner, t.yOuter]

  // ----- Mặt cắt ngang tại két đang chọn (nhìn từ lái về mũi: mạn trái ở bên trái) -----
  const cutX = (selected.xStart + selected.xEnd) / 2
  const SC = 12.5
  const sx = (y) => 250 + y * SC
  const sz = (z) => 262 - z * SC
  const inHold = cutX >= SHIP.holdStart && cutX <= SHIP.holdEnd
  const half = levels(32).map((z) => [hullHalfBreadth(cutX, z), z])
  const sectionPts = toPoints([
    ...half.map(([hb, z]) => [sx(hb), sz(z)]),
    ...[...half].reverse().map(([hb, z]) => [sx(-hb), sz(z)]),
  ])
  const sectionTanks = tanks.filter((t) => t.xStart < cutX && t.xEnd > cutX)
  const cells = []
  if (inHold) {
    for (let tier = 0; tier < 5; tier++) {
      for (let row = -5; row < 5; row++) {
        const y = row * 2.48
        const z = 2 + tier * 2.62
        const reach = Math.max(Math.abs(y), Math.abs(y + 2.44))
        if (reach < 12.45 && hullHalfBreadth(cutX, z) > reach + 0.3) cells.push({ y, z, k: tier * 10 + row })
      }
    }
  }

  const longViews = (
    <div className="stack-md" style={{ gap: 14 }}>
      <div>
        <p className="ga-caption">Mặt cắt dọc (nhìn từ mạn phải). Bấm lần nữa vào két đang chọn để đổi mạn trái / phải.</p>
        <div className="ga-scroll">
          <svg viewBox={`0 0 ${W} 232`} role="group" aria-label="Mặt cắt dọc tàu container">
            <defs>
              <clipPath id={`${uid}-hull`}>
                <polygon points={hullPts} />
              </clipPath>
            </defs>
            <text x="6" y="12" fontSize="11" fontWeight="700" fill="#475569">← LÁI</text>
            <text x={W - 6} y="12" textAnchor="end" fontSize="11" fontWeight="700" fill="#475569">MŨI →</text>

            {/* Container trên boong */}
            {BAYS.map((bx, i) =>
              Array.from({ length: i > 6 ? 3 : 4 }, (_, tier) => (
                <rect
                  key={`${i}-${tier}`}
                  x={xPix(bx)}
                  y={zPix(SHIP.depth + 1.4 + (tier + 1) * 2.6)}
                  width={BAY_LEN * PX}
                  height={2.6 * PZ}
                  fill={BOX_COLORS[(i * 2 + tier * 3) % 5]}
                  stroke="#1e293b"
                  strokeWidth="0.7"
                />
              ))
            )}
            {/* Cabin, buồng lái, ống khói */}
            <rect x={xPix(20)} y={zPix(35)} width={14 * PX} height={(35 - SHIP.depth) * PZ} fill="#f8fafc" stroke="#64748b" />
            <rect x={xPix(20)} y={zPix(38)} width={15.5 * PX} height={3 * PZ} fill="#fff" stroke="#64748b" />
            <rect x={xPix(30)} y={zPix(37.4)} width={5 * PX} height={1.5 * PZ} fill="#0c4a6e" />
            {[19, 22, 25, 28, 31].map((z) => (
              <line key={z} x1={xPix(21)} x2={xPix(33)} y1={zPix(z)} y2={zPix(z)} stroke="#64748b" strokeWidth="3" strokeDasharray="5 6" />
            ))}
            <rect x={xPix(10)} y={zPix(31)} width={7 * PX} height={(31 - SHIP.depth) * PZ} fill="#0b1e36" />
            <rect x={xPix(10)} y={zPix(29)} width={7 * PX} height={2.4 * PZ} fill="#0ea5e9" />

            {/* Mũi quả lê, bánh lái, chân vịt */}
            <ellipse cx={xPix(196)} cy={zPix(3.6)} rx={7.5 * PX} ry={2.7 * PZ} fill="#e2e8f0" stroke="#0b1e36" strokeWidth="2" />
            <rect x={xPix(-2)} y={zPix(7)} width={3.6 * PX} height={6 * PZ} fill="#94a3b8" stroke="#0b1e36" />
            <ellipse cx={xPix(3.4)} cy={zPix(3.6)} rx="3" ry={2.9 * PZ} fill="#ca8a04" stroke="#713f12" />

            <polygon points={hullPts} fill="#e2e8f0" stroke="#0b1e36" strokeWidth="2.5" />
            <g clipPath={`url(#${uid}-hull)`}>
              {/* Container trong hầm */}
              {BAYS.map((bx, i) =>
                Array.from({ length: 5 }, (_, tier) => (
                  <rect
                    key={`${i}-${tier}`}
                    x={xPix(bx)}
                    y={zPix(2 + (tier + 1) * 2.62)}
                    width={BAY_LEN * PX}
                    height={2.62 * PZ}
                    fill={BOX_COLORS[(i + tier * 2) % 5]}
                    opacity="0.3"
                    stroke="#475569"
                    strokeWidth="0.6"
                  />
                ))
              )}
              {profileTanks.map((t) => {
                const h = (t.zTop - t.zBottom) * PZ
                const w = (t.xEnd - t.xStart) * PX
                const fill = (pctOf(t) / 100) * h
                return (
                  <TankShape key={t.id} {...shapeProps(t)} onSelect={() => selectInProfile(t)}>
                    <rect x={xPix(t.xStart)} y={zPix(t.zTop)} width={w} height={h} fill="#fff" fillOpacity="0.78" />
                    <rect x={xPix(t.xStart)} y={zPix(t.zBottom) - fill} width={w} height={fill} fill={colorOf(t)} fillOpacity="0.72" />
                    <rect x={xPix(t.xStart)} y={zPix(t.zTop)} width={w} height={h} fill="none" {...strokeOf(t.id === selected.id)} />
                    <TankLabel
                      x={xPix((t.xStart + t.xEnd) / 2)}
                      y={zPix((t.zTop + t.zBottom) / 2) + 3.5}
                      tank={t}
                      pct={pctOf(t)}
                      size={h < 14 ? 9 : 10}
                      showPct={w > 60}
                    />
                  </TankShape>
                )
              })}
              {BULKHEADS.map((x) => (
                <line key={x} x1={xPix(x)} x2={xPix(x)} y1={zPix(0)} y2={zPix(SHIP.depth)} stroke="#0b1e36" strokeWidth="1.4" pointerEvents="none" />
              ))}
            </g>
            <text x={xPix(27)} y={zPix(4.6)} textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">BUỒNG MÁY</text>
          </svg>
        </div>
      </div>

      <div>
        <p className="ga-caption">Mặt bằng két (nhìn từ trên xuống). Màu càng đậm thì két càng đầy.</p>
        <div className="ga-scroll">
          <svg viewBox={`0 0 ${W} 236`} role="group" aria-label="Mặt bằng két tàu container">
            <defs>
              <clipPath id={`${uid}-deck`}>
                <polygon points={deckPts} />
              </clipPath>
            </defs>
            <text x={xPix(4)} y="14" fontSize="11" fontWeight="700" fill="#64748b">AP</text>
            <text x={xPix(196)} y="14" textAnchor="end" fontSize="11" fontWeight="700" fill="#64748b">FP</text>
            <text x={xPix(SHIP.lbp / 2)} y="14" textAnchor="middle" fontSize="11" fontWeight="700" fill="#dc2626">⊗ giữa tàu</text>

            <polygon points={deckPts} fill="#f1f5f9" stroke="#334155" strokeWidth="2.2" />
            <g clipPath={`url(#${uid}-deck)`}>
              {/* Vùng hầm hàng (Hầm 5 -> Hầm 1) */}
              {[
                { label: 'Hầm 5', x0: 48, x1: 72 },
                { label: 'Hầm 4', x0: 74, x1: 98 },
                { label: 'Hầm 3', x0: 100, x1: 124 },
                { label: 'Hầm 2', x0: 126, x1: 150 },
                { label: 'Hầm 1', x0: 152, x1: 176 },
              ].map((h) => (
                <g key={h.label} pointerEvents="none">
                  <rect
                    x={xPix(h.x0)}
                    y={yPix(-7)}
                    width={(h.x1 - h.x0) * PX}
                    height={14 * PY}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                  />
                  <text
                    x={xPix((h.x0 + h.x1) / 2)}
                    y={CY + 4}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="#64748b"
                  >
                    {h.label}
                  </text>
                </g>
              ))}

              {tanks.map((t) => {
                const [y0, y1] = ySpan(t)
                const w = (t.xEnd - t.xStart) * PX
                const h = (y1 - y0) * PY
                const pipeX = xPix(t.xStart + (t.xEnd - t.xStart) * 0.08)
                const pipeY = yPix(t.side === 'S' ? y1 - 1.1 : y0 + 1.1)
                return (
                  <TankShape key={t.id} {...shapeProps(t)} onSelect={onSelect}>
                    <rect x={xPix(t.xStart)} y={yPix(y0)} width={w} height={h} fill="#fff" />
                    <rect
                      x={xPix(t.xStart)}
                      y={yPix(y0)}
                      width={w}
                      height={h}
                      fill={colorOf(t)}
                      fillOpacity={0.14 + (pctOf(t) / 100) * 0.62}
                      {...strokeOf(t.id === selected.id)}
                    />
                    <circle cx={pipeX} cy={pipeY} r="2.8" fill="#0f172a" pointerEvents="none" />
                    <TankLabel
                      x={xPix((t.xStart + t.xEnd) / 2)}
                      y={yPix((y0 + y1) / 2) + 3.5}
                      tank={t}
                      pct={pctOf(t)}
                      size={w < 40 ? 9 : 11}
                      showPct={w > 60}
                    />
                  </TankShape>
                )
              })}
            </g>
            {/* Đường giữa tàu (Midship) */}
            <line
              x1={xPix(SHIP.lbp / 2)}
              x2={xPix(SHIP.lbp / 2)}
              y1="20"
              y2="212"
              stroke="#dc2626"
              strokeWidth="1.3"
              strokeDasharray="5 4"
              pointerEvents="none"
            />
            <text x="6" y="34" fontSize="11" fontWeight="700" fill="#475569">Mạn trái (P)</text>
            <text x="6" y="226" fontSize="11" fontWeight="700" fill="#475569">Mạn phải (S)</text>
          </svg>
        </div>
      </div>

    </div>
  )

  const section = (
      <div>
        <p className="ga-caption">
          Mặt cắt ngang tại {selected.code} (cách AP {fmt(cutX, 0)} m, nhìn từ lái về mũi)
        </p>
        <svg viewBox="0 0 500 282" style={{ width: '100%', maxWidth: 540, display: 'block', margin: '0 auto' }} role="group" aria-label="Mặt cắt ngang">
          <defs>
            <clipPath id={`${uid}-section`}>
              <polygon points={sectionPts} />
            </clipPath>
          </defs>
          <polygon points={sectionPts} fill="#f1f5f9" stroke="#0b1e36" strokeWidth="3" />
          <g clipPath={`url(#${uid}-section)`}>
            {cells.map((c) => (
              <rect
                key={c.k}
                x={sx(c.y)}
                y={sz(c.z + 2.6)}
                width={2.44 * SC}
                height={2.6 * SC}
                fill={BOX_COLORS[Math.abs(c.k * 3) % 5]}
                opacity="0.35"
                stroke="#334155"
              />
            ))}
            {sectionTanks.map((t) => {
              const [y0, y1] = ySpan(t)
              const h = (t.zTop - t.zBottom) * SC
              const w = (y1 - y0) * SC
              const fill = (pctOf(t) / 100) * h
              return (
                <TankShape key={t.id} {...shapeProps(t)} onSelect={onSelect}>
                  <rect x={sx(y0)} y={sz(t.zTop)} width={w} height={h} fill="#fff" fillOpacity="0.85" />
                  <rect x={sx(y0)} y={sz(t.zBottom) - fill} width={w} height={fill} fill={colorOf(t)} fillOpacity="0.72" />
                  <rect x={sx(y0)} y={sz(t.zTop)} width={w} height={h} fill="none" {...strokeOf(t.id === selected.id)} />
                  <TankLabel x={sx((y0 + y1) / 2)} y={sz((t.zTop + t.zBottom) / 2) + 4} tank={t} pct={pctOf(t)} size={w < 40 ? 9 : 11} showPct={w > 60} />
                </TankShape>
              )
            })}
          </g>
          <line x1={sx(0)} x2={sx(0)} y1={sz(SHIP.depth) - 6} y2={sz(0)} stroke="#64748b" strokeDasharray="6 4" pointerEvents="none" />
          <text x="8" y="28" fontSize="12" fontWeight="700" fill="#b91c1c">TRÁI (P)</text>
          <text x="492" y="28" textAnchor="end" fontSize="12" fontWeight="700" fill="#0f766e">PHẢI (S)</text>
        </svg>
      </div>
  )

  return view === 'section' ? section : longViews
}
