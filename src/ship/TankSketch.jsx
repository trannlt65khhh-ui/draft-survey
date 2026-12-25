import { useId, useMemo, useState } from 'react'
import { TANK_CATEGORIES } from '../data/tankData'
import { SHIP, hullAftEnd, hullFwdEnd, hullHalfBreadth } from '../utils/hullForm'
import { fmt } from '../utils/draftCalc'
import { MAX_NUMBER, placeTanks, shapesOf } from './tankLayout'

const ZONE_OPTIONS = [
  ['', 'Chưa rõ vị trí'], ['fore', 'Mũi (FPT)'],
  ...Array.from({ length: MAX_NUMBER }, (_, i) => [String(i + 1), `Khoang số ${i + 1}`]),
  ['engine', 'Buồng máy'], ['aft', 'Lái (APT)'],
]
const SIDES = [['P', 'Mạn trái (P)'], ['C', 'Giữa (C)'], ['S', 'Mạn phải (S)']]

// Cùng cỡ hình với bố trí chung ở mục Đo két nước & dầu
const PX = 4.55
const PY = 6
const PZ = 6
const X = (x) => 34 + (x + 6) * PX
const Y = (y) => 122 + y * PY
const Z = (z) => 170 - z * PZ
const points = (list) => list.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')
const levels = Array.from({ length: 25 }, (_, i) => (SHIP.depth * i) / 24)
const PROFILE = points([...levels.map((z) => [X(hullAftEnd(z)), Z(z)]), ...levels.map((z) => [X(hullFwdEnd(z)), Z(z)]).reverse()])
const deck = Array.from({ length: 81 }, (_, i) => -6 + (210 * i) / 80).map((x) => [x, hullHalfBreadth(Math.min(x, 203.9), SHIP.depth)])
const DECK = points([...deck.map(([x, b]) => [X(x), Y(-b)]), ...[...deck].reverse().map(([x, b]) => [X(x), Y(b)])])
const halo = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3, pointerEvents: 'none' }
const UNKNOWN_TOP = 270

/** Một két trên hình. level: mực chất lỏng dâng từ đáy; không thì độ đậm của màu cho biết độ đầy */
function Tank({ tank: t, x, y, w, h, clip, pct, showing, level, active, onPick }) {
  const color = TANK_CATEGORIES[t.category].color
  const empty = showing && pct === null
  const text = pct === null ? '' : ` ${fmt(pct, 0)}%`
  // Đủ chỗ thì ghi mã và % trên một dòng, hẹp thì xuống dòng, hoặc chỉ ghi mã
  const lines = !text || (t.code + text).length * 6.4 < w ? [t.code + text] : h > 26 ? [t.code, text.trim()] : [t.code]
  const size = Math.max(6, Math.min(11, h + 1, (w - 3) / (Math.max(...lines.map((l) => l.length)) * 0.62)))
  const status = !showing ? TANK_CATEGORIES[t.category].label : empty ? 'chưa có số đo hợp lệ' : `${fmt(pct, 1)}%`
  return (
    <g
      className="ga-tank" role="button" tabIndex={0} aria-pressed={active} aria-label={`Két ${t.code}, ${status}`}
      onClick={() => onPick(t.id)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(t.id) } }}
    >
      <title>{`${t.code}${t.name !== t.code ? `, ${t.name}` : ''}: ${status}`}</title>
      <g clipPath={clip && `url(#${clip})`}>
        <rect x={x} y={y} width={w} height={h} fill="#fff" />
        {level && pct !== null
          ? <rect x={x} y={y + h * (1 - pct / 100)} width={w} height={(h * pct) / 100} fill={color} fillOpacity="0.72" />
          : !empty && <rect x={x} y={y} width={w} height={h} fill={color} fillOpacity={showing ? 0.06 + (pct / 100) * 0.7 : 0.4} />}
        <rect x={x} y={y} width={w} height={h} fill="none" stroke={active ? '#e11d48' : '#334155'} strokeWidth={active ? 3 : 1.1} strokeDasharray={empty && !active ? '4 3' : undefined} />
      </g>
      {lines.map((l, i) => <text key={l} x={x + w / 2} y={y + h / 2 + size * 0.36 + (i - (lines.length - 1) / 2) * (size + 1)} textAnchor="middle" fontSize={size} fontWeight="800" fill="#0f172a" style={halo}>{l}</text>)}
    </g>
  )
}

/** Bố trí két của tàu người dùng: mặt cắt dọc và mặt bằng. fills: { [id]: % hoặc null }, bỏ trống khi chỉ xem vị trí */
export default function TankPlan({ tanks, layout, fills, activeId, onPick, hint }) {
  const uid = useId()
  const [chosen, setChosen] = useState('P')
  const { places, exact } = layout
  const shapes = useMemo(() => shapesOf(tanks, places, exact), [tanks, places, exact])
  const sideOf = (id) => exact[id]?.side ?? placeTanks(tanks, places)[id]?.side
  const used = Object.entries(TANK_CATEGORIES).filter(([c]) => tanks.some((t) => t.category === c))
  const pick = (id) => {
    const side = sideOf(id)
    if (side === 'P' || side === 'S') setChosen(side) // mặt cắt dọc theo mạn của két vừa bấm
    onPick(id)
  }
  const props = (t) => ({ tank: t, pct: fills?.[t.id] ?? null, showing: Boolean(fills), active: t.id === activeId, onPick: pick })
  const rows = Math.ceil(shapes.unknown.length / 9)
  return (
    <div className="tank-plan">
      <p className="ga-caption">
        {shapes.exact ? 'Két vẽ đúng vị trí theo bảng vị trí két.' : 'Sơ đồ minh họa, vị trí két đoán theo mã và tên, không theo tỷ lệ.'} Thân tàu và cabin là hình minh họa. {hint}
      </p>
      <div className="sample-row tank-plan-head">
        <strong>Mặt cắt dọc</strong>
        {SIDES.filter(([s]) => s !== 'C').map(([s, label]) => (
          <button key={s} type="button" className={`btn btn-sm ${chosen === s ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={chosen === s} onClick={() => setChosen(s)}>{label}</button>
        ))}
      </div>
      <div className="ga-scroll">
        <svg viewBox="0 0 1000 178" role="group" aria-label="Mặt cắt dọc của tàu" className="tank-profile">
          <defs><clipPath id={`${uid}-side`}><polygon points={PROFILE} /></clipPath></defs>
          <g fontSize="11" fontWeight="700" fill="#475569"><text x="6" y="14">← LÁI</text><text x="994" y="14" textAnchor="end">MŨI →</text></g>
          <rect x={X(20)} y={Z(27)} width={14 * PX} height={(27 - SHIP.depth) * PZ} fill="#f8fafc" stroke="#64748b" />
          {[18.5, 21, 23.5].map((z) => <line key={z} x1={X(21)} x2={X(33)} y1={Z(z)} y2={Z(z)} stroke="#64748b" strokeWidth="3" strokeDasharray="5 6" />)}
          <rect x={X(10)} y={Z(24)} width={6 * PX} height={(24 - SHIP.depth) * PZ} fill="#0b1e36" />
          <ellipse cx={X(196)} cy={Z(3.6)} rx={7.5 * PX} ry={2.7 * PZ} fill="#e2e8f0" stroke="#0b1e36" strokeWidth="2" />
          <rect x={X(-2)} y={Z(7)} width={3.6 * PX} height={6 * PZ} fill="#94a3b8" stroke="#0b1e36" />
          <polygon points={PROFILE} fill="#e2e8f0" stroke="#0b1e36" strokeWidth="2.5" />
          {shapes.profile[chosen].map(({ tank, x, z }) => <Tank key={tank.id} {...props(tank)} level clip={`${uid}-side`} x={X(x[0])} y={Z(z[1])} w={(x[1] - x[0]) * PX} h={(z[1] - z[0]) * PZ} />)}
        </svg>
      </div>
      <div className="tank-plan-head"><strong>Mặt bằng két</strong>{fills && <span className="field-hint"> Màu càng đậm thì két càng đầy.</span>}</div>
      <div className="ga-scroll">
        <svg viewBox={`0 0 1000 ${rows ? UNKNOWN_TOP + 12 + rows * 40 : 240}`} role="group" aria-label="Mặt bằng két của tàu">
          <defs><clipPath id={`${uid}-deck`}><polygon points={DECK} /></clipPath></defs>
          <polygon points={DECK} fill="#e2e8f0" stroke="#0b1e36" strokeWidth="2.5" />
          {shapes.plan.map(({ tank, x, y }) => <Tank key={tank.id} {...props(tank)} clip={`${uid}-deck`} x={X(x[0])} y={Y(y[0])} w={(x[1] - x[0]) * PX} h={(y[1] - y[0]) * PY} />)}
          <line x1={X(-6)} x2={X(204)} y1={Y(0)} y2={Y(0)} stroke="#64748b" strokeDasharray="7 4" pointerEvents="none" />
          <g fontSize="11" fontWeight="700" fill="#475569">
            <text x="6" y="14" fill="#b91c1c">MẠN TRÁI (P)</text>
            <text x="6" y="236" fill="#0f766e">MẠN PHẢI (S)</text>
            {shapes.numbers.map(({ n, x }) => <text key={n} x={X(x)} y="22" textAnchor="middle">Số {n}</text>)}
            {rows > 0 && <text x="6" y={UNKNOWN_TOP - 6}>{shapes.exact ? 'CHƯA CÓ TRONG BẢNG VỊ TRÍ' : 'CHƯA RÕ VỊ TRÍ'} ({shapes.unknown.length} két)</text>}
          </g>
          {shapes.unknown.map((t, i) => <Tank key={t.id} {...props(t)} level x={6 + (i % 9) * 110} y={UNKNOWN_TOP + Math.floor(i / 9) * 40} w={104} h={34} />)}
        </svg>
      </div>
      <div className="tank-plan-legend">
        {used.map(([c, d]) => <span key={c}><i style={{ background: d.color }} />{d.label}</span>)}
        {fills && <span className="field-hint">Viền nét đứt: két chưa có số đo, hoặc số đo ngoài bảng.</span>}
      </div>
    </div>
  )
}

/** Bố trí két ở bước Hồ sơ tàu. Chưa có bảng vị trí thì bấm vào két để sửa chỗ đoán sai */
export function TankPlaces({ tanks, waiting, layout, activeId, onPick, onChange }) {
  const { places, exact, problems } = layout
  const known = Object.keys(exact).length > 0
  const tank = tanks.find((t) => t.id === activeId)
  const at = tank && placeTanks(tanks, places)[tank.id]
  const set = (p) => onChange({ ...places, [tank.id]: { ...places?.[tank.id], ...p } })
  const select = (label, value, options, change) => (
    <div className="field">
      <label>{label}
        <select className="select" style={{ marginTop: 5 }} value={value} onChange={(e) => change(e.target.value)}>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
      </label>
    </div>
  )
  return (
    <section>
      <h3 className="ship-sub">Bố trí két của tàu</h3>
      {problems.length > 0 && <div className="alert alert-warning" style={{ marginBottom: 10 }}><span><strong>Bảng vị trí két:</strong> {problems.slice(0, 8).join('; ')}{problems.length > 8 && ` … và ${problems.length - 8} mục khác`}. Phần này chỉ ảnh hưởng tới hình vẽ.</span></div>}
      <TankPlan tanks={tanks} layout={layout} activeId={activeId} onPick={onPick} hint={known ? '' : 'Bấm vào két để sửa vị trí.'} />
      {waiting > 0 && <div className="field-hint">{waiting} két chưa vẽ được vì bảng còn thiếu hoặc có lỗi.</div>}
      {tank && (
        <div className="grid-3 tank-plan-edit">
          <div><strong>{tank.code}</strong>{tank.name !== tank.code && `, ${tank.name}`}<div className="field-hint">{TANK_CATEGORIES[tank.category].label}, tối đa {fmt(tank.maxVolume, 1)} m³</div></div>
          {known ? <div className="field-hint">Sửa vị trí ở bảng vị trí két bên trên.</div> : <>
            {select('Vị trí dọc tàu', at.zone ?? '', ZONE_OPTIONS, (v) => set({ zone: v || null }))}
            {select('Mạn', at.side, SIDES, (v) => set({ side: v }))}
          </>}
        </div>
      )}
    </section>
  )
}
