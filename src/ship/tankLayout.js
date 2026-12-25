/**
 * Bố trí két của tàu người dùng: theo bảng vị trí két, hoặc đoán theo mã và tên két khi chưa có bảng.
 * Chỉ để xem, không dùng để tính. Két không rõ vị trí thì để null, người dùng tự chọn.
 */
import { calculateTankMeasurement } from '../utils/draftCalc'
import { SHIP } from '../utils/hullForm'
import { parseNumber } from '../utils/samples'
import { TABLES, numberReader } from './schema'

const LAYOUT_COLUMNS = TABLES.layout.columns
const SIDE_NAMES = { P: 'P', PORT: 'P', TRAI: 'P', S: 'S', STBD: 'S', STARBOARD: 'S', PHAI: 'S', C: 'C', CENTER: 'C', CENTRE: 'C', GIUA: 'C' }

export const MAX_NUMBER = 20
export const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/\./g, '').trim()

function sideOf(code, name, codes) {
  for (const s of [code, name]) {
    if (/\bP\s*[&+/]\s*S\b/.test(s)) return 'C'
    const mark = s.match(/\(\s*([PSC])\s*\)/) || s.match(/\d\s*-?([PSC])\b/) || s.match(/[\s-]([PSC])$/)
    if (mark) return mark[1]
    if (/\b(PORT|TRAI)\b/.test(s)) return 'P'
    if (/\b(STBD|STARBOARD|PHAI)\b/.test(s)) return 'S'
    if (/\b(CENTER|CENTRE|GIUA)\b/.test(s)) return 'C'
  }
  // Mã như 1FOP, hoặc cặp FWP và FWS
  const last = code.match(/^(.+)([PSC])$/)
  if (last && !code.endsWith('SLOP') && (/\d/.test(last[1]) || codes.has(last[1] + (last[2] === 'P' ? 'S' : 'P')))) return last[2]
  return 'C'
}

function numberOf(code, name) {
  const both = `${code} ${name}`
  const m = both.match(/\b(?:NO|SO)\s*(\d{1,2})(?!\d)/) || code.match(/(?<!\d)(\d{1,2})(?!\d)/) || name.match(/(?<!\d)(\d{1,2})(?!\d)/)
  const n = m ? Number(m[1]) : 0
  return n >= 1 && n <= MAX_NUMBER ? String(n) : null
}

/** Vùng: 'fore', 'aft', 'engine', số thứ tự khoang ('1' gần mũi nhất), hoặc null khi chưa rõ */
function zoneOf(code, name, category) {
  const both = `${code} ${name}`
  if (/\bF\s?P\s?T|\bFP TANK|FORE\s?PEAK|\bKET MUI\b/.test(both)) return 'fore'
  if (/\bA\s?P\s?T|\bAP TANK|AFT(ER)?\s?PEAK|\bKET LAI\b/.test(both)) return 'aft'
  if (/SETT|SERV|\bDAY T(AN)?K|SUMP|ENGINE|\bE\/?R\b|BUONG MAY|TRUC NHAT/.test(both) || category === 'DO' || category === 'LO') return 'engine'
  return numberOf(code, name)
}

/** Vị trí của mọi két: { [id]: { zone, side } }. places là phần người dùng tự chọn */
export function placeTanks(tanks, places = {}) {
  const codes = new Set(tanks.map((t) => plain(t.code)))
  return Object.fromEntries(tanks.map((t) => {
    const [code, name] = [plain(t.code), plain(t.name)]
    return [t.id, { zone: zoneOf(code, name, t.category), side: sideOf(code, name, codes), ...places[t.id] }]
  }))
}

/** Độ đầy của két theo số đo, hoặc null khi chưa nhập hay số đo ngoài bảng. Chưa biết độ chúi thì lấy độ chúi 0 */
export function fillOf(tank, reading, done) {
  if (done) return done.fillPct
  const value = parseNumber(reading?.value)
  if (value === null || value < 0 || value > tank.maxSounding) return null
  return calculateTankMeasurement(tank, { mode: reading.mode === 'ullage' ? 'ullage' : 'sounding', value, density: 1, temp: 15 }, 0, 1).fillPct
}

// ---------- Hình ----------
// Vẽ trên thân tàu minh họa của hullForm. Két được đổi về tọa độ mét của thân tàu đó: x từ AP, y từ tâm, z từ ky.

const HALF = SHIP.breadth / 2
const HOLDS = [SHIP.holdStart, SHIP.holdEnd]
const ZONES = {
  aft: { x: [-4, 8], z: [7, 14], y: 8 },
  engine: { x: [SHIP.engineRoomStart, 46], z: [0.4, 13], y: 12.5 },
  fore: { x: [180, 196], z: [0, 14], y: 7 },
}

const isBottom = (t) => /\bDB|DOUBLE BOTTOM|\bDAY\b/.test(`${plain(t.code)} ${plain(t.name)}`)
const isWing = (t) => /\bWT|\bWING|\bSIDE|\bMAN\b|\bHT|HEEL|CHONG NGHIENG|TOPSIDE|\bTST/.test(`${plain(t.code)} ${plain(t.name)}`)

/** Chia ô cho các két chung một chỗ: v là phương ngang tàu hoặc phương cao */
function split(tanks, [x0, x1], [v0, v1]) {
  const rows = Math.min(tanks.length, Math.max(1, Math.floor((v1 - v0) / 4.4)))
  const cols = Math.ceil(tanks.length / rows)
  const used = Math.ceil(tanks.length / cols)
  const [w, h] = [(x1 - x0) / cols, (v1 - v0) / used]
  return tanks.map((t, i) => {
    const [c, r] = [i % cols, Math.floor(i / cols)]
    return [t.id, { x: [x0 + c * w, x0 + (c + 1) * w], v: [v0 + r * h, v0 + (r + 1) * h] }]
  })
}

function guessShapes(tanks, placed) {
  const numbers = [...new Set(tanks.map((t) => placed[t.id].zone).filter((z) => /^\d+$/.test(z ?? '')))].sort((a, b) => b - a)
  const step = (HOLDS[1] - HOLDS[0]) / (numbers.length || 1)
  const zones = { ...ZONES, ...Object.fromEntries(numbers.map((n, i) => [n, { x: [HOLDS[0] + i * step, HOLDS[0] + (i + 1) * step], z: [0, 14], y: 14.4 }])) }
  const plan = {}
  const profile = {}
  for (const [zone, at] of Object.entries(zones)) {
    const here = tanks.filter((t) => placed[t.id].zone === zone)
    const by = (side) => here.filter((t) => placed[t.id].side === side)
    const paired = here.some((t) => placed[t.id].side !== 'C')
    const middle = !by('C').length ? 0 : paired ? at.y / 3 : at.y
    for (const [id, b] of split(by('C'), at.x, [-middle, middle])) plan[id] = { x: b.x, y: b.v }
    for (const side of ['P', 'S']) {
      const all = by(side)
      const inner = all.filter((t) => !isWing(t))
      const wings = all.filter(isWing)
      const edge = wings.length && inner.length ? at.y - 2.4 : wings.length ? middle : at.y
      const sign = side === 'P' ? -1 : 1
      for (const [id, b] of [...split(inner, at.x, [middle, edge]), ...split(wings, at.x, [edge, at.y])]) plan[id] = { x: b.x, y: sign < 0 ? [-b.v[1], -b.v[0]] : b.v }
      // Mặt cắt dọc: đáy đôi ở dưới, két khác ở trên. Két giữa có mặt ở cả hai mạn
      const seen = [...all, ...by('C')]
      const low = seen.filter(isBottom)
      const high = seen.filter((t) => !isBottom(t)).sort((a, b) => (b.category === 'BW') - (a.category === 'BW'))
      const floor = at.z[0] + (low.length ? SHIP.doubleBottom : 0)
      const cells = [...low.map((t, i) => [t.id, { x: [0, 1].map((k) => at.x[0] + ((i + k) * (at.x[1] - at.x[0])) / low.length), v: [at.z[0], floor] }]), ...split(high, at.x, [floor, at.z[1]])]
      for (const [id, b] of cells) (profile[id] ??= {})[side] = { x: b.x, z: b.v }
    }
  }
  return { plan, profile, numbers: numbers.map((n) => ({ n, x: (zones[n].x[0] + zones[n].x[1]) / 2 })) }
}

/**
 * Đọc bảng vị trí két. Trả về { exact: { [id]: { x, y, z, side } }, problems }.
 * Dòng nào thiếu hoặc sai thì két đó không được vẽ theo bảng, chỉ báo; không ảnh hưởng tới phép tính.
 */
export function readLayout(rows, tanks, { lbp, breadth, depth }) {
  const problems = []
  const exact = {}
  const nums = LAYOUT_COLUMNS.filter((c) => c.num)
  const read = numberReader(rows.flatMap((r) => nums.map((c) => r[c.key])))
  const byCode = new Map(tanks.map((t) => [plain(t.code), t]))
  const seen = new Set()
  const good = []
  for (const r of rows) {
    if (Object.values(r).every((v) => String(v ?? '').trim() === '')) continue
    const code = String(r.code ?? '').trim()
    const tank = byCode.get(plain(code))
    const v = Object.fromEntries(nums.map((c) => [c.key, String(r[c.key] ?? '').trim() === '' ? null : parseNumber(read(r[c.key]))]))
    v.yInner ??= 0
    const side = SIDE_NAMES[plain(r.side)] ?? (plain(r.side) ? null : tank && placeTanks(tanks)[tank.id].side)
    const say = (text) => problems.push(`${code || 'Dòng không có mã két'}: ${text}`)
    if (!tank) { say('không có trong bảng két, hoặc bảng của két này chưa dùng được'); continue }
    if (seen.has(tank.id)) { say('có hai dòng vị trí'); continue }
    seen.add(tank.id)
    const missing = nums.filter((c) => v[c.key] === null).map((c) => c.label.toLowerCase())
    if (missing.length) say(`thiếu ${missing.join(', ')}`)
    else if (!side) say(`mạn "${r.side}" không hợp lệ, dùng P, S hoặc C`)
    else if (v.xEnd <= v.xStart || v.zTop <= v.zBottom || v.yOuter <= v.yInner || v.yInner < 0) say('đầu trước, đỉnh và mép ngoài phải lớn hơn đầu sau, đáy và mép trong')
    else good.push({ tank, side, ...v })
  }
  if (!good.length) return { exact, problems }
  if (!lbp) return { exact, problems: [...problems, 'Cần LBP ở thông số cơ bản để vẽ theo bảng vị trí két'] }
  const halfB = breadth ? breadth / 2 : Math.max(...good.map((g) => g.yOuter))
  const deep = depth || Math.max(...good.map((g) => g.zTop)) / 0.9
  for (const g of good) {
    const wrong = g.xStart < -0.05 * lbp || g.xEnd > 1.05 * lbp ? 'nằm ngoài chiều dài tàu' : g.yOuter > halfB * 1.01 ? 'nằm ngoài chiều rộng tàu' : g.zBottom < 0 || g.zTop > deep * 1.01 ? 'nằm ngoài chiều cao mạn' : ''
    if (wrong) { problems.push(`${g.tank.code}: ${wrong}`); continue }
    const [a, b] = [g.yInner, g.yOuter].map((y) => (y / halfB) * HALF)
    exact[g.tank.id] = {
      side: g.side, x: [g.xStart, g.xEnd].map((x) => (x / lbp) * SHIP.lbp), z: [g.zBottom, g.zTop].map((z) => (z / deep) * SHIP.depth),
      y: g.side === 'C' ? [-b, b] : g.side === 'P' ? [-b, -a] : [a, b],
    }
  }
  return { exact, problems }
}

/**
 * Hình của mọi két: { exact, plan: [{ tank, x, y }], profile: { P: [...], S: [...] }, unknown, numbers }.
 * Có bảng vị trí thì vẽ đúng theo bảng, két không có trong bảng để riêng; chưa có bảng thì đoán theo mã và tên.
 */
export function shapesOf(tanks, places, exact) {
  const known = Object.keys(exact).length > 0
  if (known) {
    const drawn = tanks.filter((t) => exact[t.id]).map((tank) => ({ tank, ...exact[tank.id] }))
    const area = (a, v) => (a.x[1] - a.x[0]) * (a[v][1] - a[v][0])
    const largest = (list, v) => [...list].sort((a, b) => area(b, v) - area(a, v)) // két nhỏ vẽ sau để không bị che
    const side = (s) => largest(drawn.filter((d) => d.side === s || d.side === 'C'), 'z')
    return { exact: true, plan: largest(drawn, 'y'), profile: { P: side('P'), S: side('S') }, unknown: tanks.filter((t) => !exact[t.id]), numbers: [] }
  }
  const placed = placeTanks(tanks, places)
  const { plan, profile, numbers } = guessShapes(tanks, placed)
  const side = (s) => tanks.filter((t) => profile[t.id]?.[s]).map((tank) => ({ tank, ...profile[tank.id][s] }))
  return { exact: false, plan: tanks.filter((t) => plan[t.id]).map((tank) => ({ tank, ...plan[tank.id] })), profile: { P: side('P'), S: side('S') }, unknown: tanks.filter((t) => !placed[t.id].zone), numbers }
}
