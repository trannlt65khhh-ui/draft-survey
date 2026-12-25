/**
 * Đọc bảng két kiểu sổ tay tàu: nhiều két đặt cạnh nhau trên một sheet, tên két ở trên từng khối cột.
 * Khối thể tích có hai cột Sounding, Volume. Khối trim có cột Sounding rồi mỗi độ chúi một cột,
 * bên trong là số hiệu chỉnh sounding (cột trim 0 toàn số 0) hoặc thể tích.
 */
import { plain } from './tankLayout'
import { trimColumn } from './schema'

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const isText = (v) => typeof v === 'string' && v.trim() !== ''

function typeOf(label) {
  const s = plain(label)
  if (s.length > 40) return ''
  if (/W\s?B\s?T\b|\bW\s?B\b|BALLAST|\bF\s?P\s?T\b|\bA\s?P\s?T\b|PEAK|NUOC DAN/.test(s)) return 'BW'
  if (/\bF\s?W\s?T?\b|FRESH|NUOC NGOT/.test(s)) return 'FW'
  if (/D\s?O\s?T\b|\bM[DG]O\b|DIESEL/.test(s)) return 'DO'
  if (/L\s?O\s?T\b|LUB|DAU NHON/.test(s)) return 'LO'
  if (/F\s?O\s?T\b|\bH?FO\b|FUEL/.test(s)) return 'FO'
  return ''
}

/** Tách tên két thành phần chung và mạn: 'PS' là bảng dùng chung cho cả hai mạn */
function nameOf(label) {
  const s = plain(label).replace(/\s+/g, ' ')
  const rules = [[/\(?\bP\s*[&/+]\s*S\b\)?/, 'PS'], [/\(\s*P\s*\)|\bPORT\s?(SIDE)?\b|\bTRAI\b|\sP$/, 'P'], [/\(\s*S\s*\)|\bSTARBOARD\b|\bSTBD\b|\bPHAI\b|\sS$/, 'S']]
  const [mark, side] = rules.find(([r]) => r.test(s)) || [null, '']
  const base = mark ? s.replace(mark, ' ') : s
  const text = String(label).replace(/\s+/g, ' ').trim()
  const short = mark ? text.replace(/\(.*?\)|\b(port\s?side|port|starboard|stbd)\b/gi, '').replace(/\s[PS]$/, '').trim() : text
  return { side, key: base.replace(/[^A-Z0-9]/g, '').replace(/^NO(?=\d)/, ''), short, type: typeOf(label) }
}

/** Đọc khối có tên ở ô (r, c); hết khối khi sounding không tăng nữa hoặc gặp chữ */
function readBlock(rows, r, c, end) {
  let head = null
  let at = r + 1
  for (; at <= r + 3 && at < rows.length && !isNum(rows[at][c]); at++) {
    const cells = rows[at].slice(c + 1, end)
    if (cells.filter(isNum).length >= 2) head = cells.map((x, i) => (isNum(x) && Math.abs(x) <= 15 ? { x, i } : null)).filter(Boolean)
  }
  const body = []
  let last = -Infinity
  for (; at < rows.length; at++) {
    const s = rows[at][c]
    if (isText(s)) break
    if (!isNum(s)) continue
    if (s <= last) break
    last = s
    body.push({ s, cells: rows[at].slice(c + 1, end) })
  }
  if (body.length < 3 || body[0].s !== 0) return null
  if (!head) {
    const points = body.filter((b) => isNum(b.cells[0])).map((b) => [b.s, b.cells[0]])
    return points.length >= 3 && points[0][0] === 0 && points.every((p, i) => !i || p[1] >= points[i - 1][1]) ? { points } : null
  }
  // Cột trim người dùng tự chèn để tính tay thường gần như trống, không phải của bảng
  const zero = (h) => h.x === 0
  const kept = head.filter((h) => zero(h) || body.filter((b) => isNum(b.cells[h.i])).length * 2 > body.length).sort((a, b) => a.x - b.x)
  if (kept.length < 2 || kept.some((h, i) => i && h.x === kept[i - 1].x)) return null
  const zeroAt = kept.find(zero)
  const correction = Boolean(zeroAt) && body.every((b) => !isNum(b.cells[zeroAt.i]) || b.cells[zeroAt.i] === 0)
  // Ở trim 0 hiệu chỉnh luôn là 0, nên ô trống ở cột đó đọc là 0
  const grid = body
    .map((b) => ({ s: b.s, v: kept.map((h) => (correction && zero(h) ? 0 : b.cells[h.i])) }))
    .filter((g) => g.v.every(isNum))
  return grid.length >= 2 && grid[0].s === 0 ? { trims: kept.map((h) => h.x), grid, correction } : null
}

/** Các khối két trong một sheet, hoặc mảng trống nếu sheet không có dạng này */
export function findBlocks(rows) {
  const blocks = []
  for (let r = 0; r < Math.min(12, rows.length); r++) {
    const labels = rows[r].flatMap((v, c) => (isText(v) && typeOf(v) ? [c] : []))
    if (labels.length < 2) continue
    labels.forEach((c, i) => {
      const block = readBlock(rows, r, c, labels[i + 1] ?? c + 40)
      if (block) blocks.push({ ...nameOf(rows[r][c]), ...block })
    })
    if (blocks.length) break
  }
  return blocks.length >= 2 ? blocks : []
}

/** Nội suy trong lưới đã xếp tăng dần; ngoài lưới trả về null */
function between(list, at, get, x) {
  if (x < at(list[0]) || x > at(list.at(-1))) return null
  let [a, b] = [0, list.length - 1]
  while (b - a > 1) { const m = (a + b) >> 1; if (at(list[m]) <= x) a = m; else b = m }
  const [p, q] = [list[a], list[b]]
  return get(p) + ((x - at(p)) / (at(q) - at(p) || 1)) * (get(q) - get(p))
}
const round = (n) => Number(n.toFixed(3))

/** Thể tích theo từng trim, tính từ bảng thể tích và bảng hiệu chỉnh sounding của chính két đó */
function applyCorrection(points, { trims, grid }, unit) {
  const out = []
  for (const [s] of points) {
    const vols = trims.map((_, k) => {
      const c = between(grid, (g) => g.s, (g) => g.v[k], s)
      return c === null ? null : between(points, (p) => p[0], (p) => p[1], Math.max(0, s + c * unit))
    })
    // Sounding đã hiệu chỉnh vượt khỏi bảng thể tích thì bỏ dòng, không ước tính phần ngoài bảng
    if (vols.every((v) => v !== null)) out.push([s, vols.map(round)])
  }
  return out
}

/** Ghép các khối của mọi sheet thành bảng két. Trả về { rows, notes } */
export function mergeBlocks(blocks) {
  const notes = []
  const rows = []
  const volumes = blocks.filter((b) => b.points)
  const grids = blocks.filter((b) => b.grid)
  const used = new Set()
  const corrections = grids.filter((g) => g.correction)
  const largest = Math.max(0, ...corrections.flatMap((g) => g.grid.flatMap((x) => x.v.map(Math.abs))))
  const unit = largest > 2 ? 0.001 : 1
  const shared = []
  const cut = []
  const add = (b, side, write) => {
    const code = side ? `${b.short} ${side}` : b.short
    write((sounding, values) => rows.push({ code, name: code, type: b.type, sounding, volume: '', offset: '', ...values }))
  }
  const byTrim = (trims, vols) => Object.fromEntries(trims.map((x, k) => [trimColumn(x).key, vols[k]]))
  for (const v of volumes) {
    const near = corrections.filter((g) => g.key === v.key && (v.side === g.side || ['', 'PS'].includes(v.side) || ['', 'PS'].includes(g.side)))
    near.forEach((g) => used.add(g))
    const own = near.map((g) => g.side).filter((s) => s === 'P' || s === 'S')
    const both = v.side === 'PS' || (v.side === '' && near.some((g) => g.side === 'PS'))
    const sides = v.side === 'P' || v.side === 'S' ? [v.side] : both ? ['P', 'S'] : own.length ? own : ['']
    if (both) shared.push(v.short)
    for (const side of sides) {
      const grid = near.find((g) => g.side === side) || near.find((g) => g.side === 'PS' || g.side === '')
      add(v, side, (put) => {
        if (!grid) return v.points.forEach(([s, vol]) => put(s, { volume: vol }))
        const lines = applyCorrection(v.points, grid, unit)
        lines.forEach(([s, vols]) => put(s, byTrim(grid.trims, vols)))
        if (v.points.at(-1)[0] - (lines.at(-1)?.[0] ?? 0) > 0.005) cut.push(`${v.short}${side && ` ${side}`} đến ${lines.at(-1)?.[0] ?? 0} m`)
      })
    }
  }
  for (const g of grids.filter((x) => !x.correction)) {
    for (const side of g.side === 'PS' ? ['P', 'S'] : [g.side]) add(g, side, (put) => g.grid.forEach((x) => put(x.s, byTrim(g.trims, x.v))))
    if (g.side === 'PS') shared.push(g.short)
  }
  const lost = corrections.filter((g) => !used.has(g))
  if (used.size) notes.push(`Đã ghép bảng thể tích với bảng hiệu chỉnh sounding theo trim. Số hiệu chỉnh được hiểu là ${unit === 1 ? 'mét' : 'milimét'}.`)
  if (shared.length) notes.push(`Bảng ghi chung hai mạn (P&S) được tách thành két P và két S: ${shared.join(', ')}.`)
  if (cut.length) notes.push(`Phần trên của bảng không đủ số hiệu chỉnh hoặc thể tích nên chỉ dùng tới: ${cut.join('; ')}.`)
  if (lost.length) notes.push(`Có bảng hiệu chỉnh nhưng không thấy bảng thể tích của: ${lost.map((g) => g.short).join(', ')}.`)
  return { rows, notes, tanks: new Set(rows.map((r) => r.code)).size }
}
