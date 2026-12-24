import { TANK_CATEGORIES } from '../data/tankData'
import { fmt } from '../utils/draftCalc'

/** Danh sách két dạng ô, dùng cho tàu không có tọa độ két để vẽ sơ đồ bố trí */
export default function TankTiles({ tanks, results, selectedId, onSelect }) {
  if (!tanks.length) return <p className="field-hint">Tàu này không có két thuộc loại đang chọn.</p>
  return (
    <div className="tank-tiles">
      {tanks.map((t) => {
        const pct = results.find((r) => r.tankId === t.id)?.fillPct || 0
        const { color } = TANK_CATEGORIES[t.category] || TANK_CATEGORIES.OT
        return (
          <button
            key={t.id}
            type="button"
            className="tank-tile"
            aria-pressed={t.id === selectedId}
            aria-label={`${t.name}, ${fmt(pct, 0)}%`}
            onClick={() => onSelect(t.id)}
          >
            <span className="tank-tile-head">
              <strong>{t.code}</strong>
              <span className="mono">{fmt(pct, 0)}%</span>
            </span>
            <span className="tank-tile-name">{t.name}</span>
            <span className="tank-tile-bar">
              <span style={{ width: `${pct}%`, background: color }} />
            </span>
          </button>
        )
      })}
    </div>
  )
}
