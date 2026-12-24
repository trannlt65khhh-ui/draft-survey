/**
 * Hình dáng thân tàu container giả định, dùng chung cho mô hình 3D và sơ đồ bố trí chung.
 * Hệ tọa độ (mét): x từ AP (+ về mũi), z từ ky (+ lên trên), nửa chiều rộng tính từ mặt phẳng dọc tâm.
 */
export const SHIP = {
  lbp: 196,
  breadth: 29.8,
  depth: 16.4,
  holdStart: 48,
  holdEnd: 176,
  engineRoomStart: 14,
  engineRoomEnd: 40,
  doubleBottom: 1.8,
}

const HALF_B = SHIP.breadth / 2
const RUN_START = 55 // phía sau vị trí này thân tàu thon dần về lái
const ENTRANCE_START = 130 // phía trước vị trí này thân tàu thon dần về mũi
const BILGE_R = 2.5

const clamp01 = (v) => Math.max(0, Math.min(1, v))
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Điểm mút phía lái của thân tàu ở cao độ z */
export const hullAftEnd = (z) => 5 - 11 * smooth(6, 9.5, z)
/** Điểm mút phía mũi (sống mũi nghiêng) ở cao độ z */
export const hullFwdEnd = (z) => 197 + 7 * Math.pow(clamp01(z / SHIP.depth), 1.8)

/** Nửa chiều rộng thân tàu tại (x, z), chưa kể mũi quả lê */
export function hullHalfBreadth(x, z) {
  const fwdEnd = hullFwdEnd(z)
  if (x > fwdEnd || x < hullAftEnd(z) - 1e-6) return 0
  let hb = HALF_B
  if (x > ENTRANCE_START) {
    const s = clamp01((x - ENTRANCE_START) / (fwdEnd - ENTRANCE_START))
    hb *= 1 - Math.pow(s, 1.7 + 1.9 * clamp01(z / SHIP.depth))
  } else if (x < RUN_START) {
    const s = clamp01((RUN_START - x) / (RUN_START - 5))
    const keep = 0.86 * smooth(2, 13, z)
    hb *= 1 - Math.pow(s, 2.2) * (1 - keep)
  }
  if (z < BILGE_R) {
    const k = (BILGE_R - z) / BILGE_R
    hb -= Math.min(hb, BILGE_R) * (1 - Math.sqrt(Math.max(0, 1 - k * k)))
  }
  return Math.max(0, hb)
}

export const BULB = { x: 196, z: 3.6, rx: 7.5, rz: 2.7, ry: 2.1 }

/** Nửa chiều rộng ngoài cùng, có kể mũi quả lê (nơi kẻ thước mớn) */
export function outerHalfBreadth(x, z) {
  const u = 1 - ((x - BULB.x) / BULB.rx) ** 2 - ((z - BULB.z) / BULB.rz) ** 2
  return Math.max(hullHalfBreadth(x, z), u > 0 ? BULB.ry * Math.sqrt(u) : 0)
}
