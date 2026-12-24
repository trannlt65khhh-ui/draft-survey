/**
 * Tra nhanh bảng thủy tĩnh tại một mớn bất kỳ.
 * Khác với phép tính khảo sát, ở đây cho phép ngoại suy một đoạn ngắn ngoài bảng, và luôn ghi rõ đó là số ước tính.
 */
import { fmt, lookupHydrostatic } from './draftCalc'
import { STAGE_STEPS } from './practiceSteps'

export const MAX_OUTSIDE = 1 // m, ngoại suy xa hơn thì số không còn đáng tin

const tolOf = (stepId) => STAGE_STEPS.find((s) => s.id === stepId).tol
/** Các cột người học tự tính rồi kiểm tra; sai số cho phép giống bài tập tra bảng */
export const QUERY_COLUMNS = [
  { key: 'displacement', label: 'Displacement', unit: 'MT', tol: tolOf('dispSW') },
  { key: 'tpc', label: 'TPC', unit: 'MT/cm', tol: tolOf('tpc') },
  { key: 'lcf', label: 'LCF', unit: 'm', tol: tolOf('lcf') },
  { key: 'mtc', label: 'MTC', unit: 'MT·m/cm', tol: tolOf('mtc1') },
]
const KEYS = ['displacement', 'tpc', 'lcf', 'mtc', 'kb', 'kmt']

/**
 * { kind: 'exact' | 'inside' | 'outside' | 'invalid', row, lo, hi, message }. lo và hi là hai dòng dùng để tính.
 * maxOutside = 0: không ngoại suy, dùng cho bảng của tàu thật
 */
export function queryHydro(table, draft, maxOutside = MAX_OUTSIDE) {
  const rows = [...table].sort((a, b) => a.draft - b.draft)
  const [first, last] = [rows[0], rows.at(-1)]
  const range = `Bảng có mớn từ ${fmt(first.draft, 2)} đến ${fmt(last.draft, 2)} m.`
  const invalid = (message) => ({ kind: 'invalid', row: null, lo: null, hi: null, message })
  if (draft === null || !Number.isFinite(draft) || draft <= 0) return invalid(`Nhập mớn nước lớn hơn 0. ${range}`)

  const same = rows.find((r) => Math.abs(r.draft - draft) < 1e-9)
  if (same) return { kind: 'exact', row: same, lo: same, hi: same, message: '' }
  if (draft > first.draft && draft < last.draft) {
    const h = lookupHydrostatic(rows, draft)
    return { kind: 'inside', row: h, lo: h.lowRow, hi: h.highRow, message: '' }
  }

  const below = draft < first.draft
  if ((below ? first.draft - draft : draft - last.draft) > maxOutside + 1e-9) {
    return invalid(maxOutside ? `Mớn này nằm ngoài bảng quá ${maxOutside} m nên không ước tính được. ${range}` : `Mớn này nằm ngoài bảng của tàu nên không tra được. ${range}`)
  }
  const lo = below ? first : rows.findLast((r) => r.draft < last.draft)
  const hi = below ? rows.find((r) => r.draft > first.draft) : last
  if (!lo || !hi) return invalid(`Bảng cần ít nhất hai mớn khác nhau. ${range}`)
  const ratio = (draft - lo.draft) / (hi.draft - lo.draft)
  const row = { draft, ...Object.fromEntries(KEYS.map((k) => [k, lo[k] + ratio * (hi[k] - lo[k])])) }
  if (row.displacement <= 0 || row.tpc <= 0 || row.mtc <= 0) return invalid(`Không ước tính được ở mớn này. ${range}`)
  return { kind: 'outside', row, lo, hi, message: `Mớn nằm ngoài bảng. Đây là số ước tính theo hai dòng ở biên, không dùng để tính khối lượng hàng. ${range}` }
}

/** Phép thế số của một cột */
export function workedQuery({ row, lo, hi }, key) {
  const n = (v, d) => (v < 0 ? `(${fmt(v, d)})` : fmt(v, d))
  return `${fmt(lo[key], 2)} + (${fmt(row.draft, 3)} - ${fmt(lo.draft, 3)}) / ${fmt(hi.draft - lo.draft, 3)} × (${fmt(hi[key], 2)} - ${n(lo[key], 2)}) = ${fmt(row[key], 2)}`
}
