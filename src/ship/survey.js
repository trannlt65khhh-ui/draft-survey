/**
 * Khảo sát mớn nước của tàu người dùng, tính trên bảng thủy tĩnh và bảng két của chính tàu đó.
 * Số đo nào chưa nhập thì báo thiếu, không tự điền.
 */
import { calculateSummary, calculateSurveyStage, fmt, fmtSigned } from '../utils/draftCalc'
import { parseNumber } from '../utils/samples'
import { TANK_CATEGORIES } from '../data/tankData'
import { MARKS } from './schema'

export const STAGES = { initial: 'Ban đầu', final: 'Cuối' }
export const INFO_TEXTS = [
  { key: 'port', label: 'Cảng khảo sát' },
  { key: 'cargo', label: 'Loại hàng' },
  { key: 'surveyor', label: 'Giám định viên' },
  { key: 'master', label: 'Thuyền trưởng' },
]
const OILS = ['FO', 'DO', 'LO']
export const isOil = (category) => OILS.includes(category)

const emptyStage = () => ({ timestamp: '', dockDensity: '', other: '', drafts: Object.fromEntries(MARKS.map((m) => [m.key, ''])), groups: {}, tanks: {} })

export function newSurvey() {
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return {
    info: { date, operation: 'loading', port: '', cargo: '', surveyor: '', master: '', blWeight: '' },
    stages: { initial: emptyStage(), final: emptyStage() },
  }
}

const blank = (v) => v === '' || v === null || v === undefined

function readStage(src, tanks) {
  const missing = []
  const errors = []
  const number = (label, value, min, max, unit = '') => {
    if (blank(value)) { missing.push(label); return null }
    const n = parseNumber(value)
    if (n === null) errors.push(`${label}: "${value}" không phải là số.`)
    else if (n < min || n > max) errors.push(`${label}: ${n} nằm ngoài khoảng ${min} đến ${max}${unit}.`)
    return n
  }
  const stage = { drafts: {}, tanks: {} }
  for (const m of MARKS) stage.drafts[m.key] = number(`Mớn ${m.code}`, src.drafts[m.key], 0.01, 40, ' m')
  stage.dockDensity = number('Tỷ trọng nước cảng', src.dockDensity, 0.98, 1.04, ' t/m³')
  stage.otherDeductible = blank(src.other) ? 0 : number('Khấu trừ khác', src.other, 0, 200000, ' MT')
  const noReading = []
  const noDensity = new Set()
  const noTemp = new Set()
  for (const t of tanks) {
    const r = src.tanks[t.id] || {}
    const group = src.groups[t.category] || {}
    const mode = r.mode === 'ullage' ? 'ullage' : 'sounding'
    const out = { mode, value: 0, density: 1, temp: 15 }
    stage.tanks[t.id] = out
    if (blank(r.value)) { noReading.push(t.code); continue }
    out.value = number(`Két ${t.code}`, r.value, 0, t.maxSounding, ' m') ?? 0
    const sounding = mode === 'ullage' ? t.maxSounding - out.value : out.value
    const bottom = t.trimTable ? t.trimTable[0].vols : [t.calibration[0].volume]
    if (sounding <= 0 && bottom.every((v) => v === 0)) continue // két rỗng, không cần tỷ trọng
    const density = blank(r.density) ? group.density : r.density
    if (blank(density)) noDensity.add(t.category)
    else out.density = number(`Két ${t.code}, tỷ trọng`, density, 0.7, 1.1) ?? 1
    if (isOil(t.category)) {
      const temp = blank(r.temp) ? group.temp : r.temp
      const vcf = blank(r.vcf) ? group.vcf : r.vcf
      if (!blank(vcf)) {
        out.vcf = number(`Két ${t.code}, VCF`, vcf, 0.9, 1.1)
        // VCF ứng với một nhiệt độ, nên két có nhiệt độ riêng không dùng được VCF chung
        if (blank(r.vcf) && !blank(r.temp)) missing.push(`VCF riêng của két ${t.code}, vì két có nhiệt độ riêng`)
      }
      if (blank(temp)) {
        if (blank(vcf)) noTemp.add(t.category)
      } else out.temp = number(`Két ${t.code}, nhiệt độ`, temp, -10, 120, ' °C') ?? 15
    }
  }
  if (noReading.length) missing.push(`Số đo ${noReading.length} két (${noReading.slice(0, 5).join(', ')}${noReading.length > 5 ? '…' : ''})`)
  for (const c of noDensity) missing.push(`Tỷ trọng ${TANK_CATEGORIES[c].label}`)
  for (const c of noTemp) missing.push(`VCF hoặc nhiệt độ ${TANK_CATEGORIES[c].label}`)
  return { stage, missing, errors }
}

const listCodes = (tanks) => `${tanks.slice(0, 5).map((t) => t.code).join(', ')}${tanks.length > 5 ? '…' : ''}`

/** Những chỗ kết quả dựa trên số gần đúng hoặc nằm ngoài bảng của tàu */
function stageNotes(calc, rows, tanks) {
  const notes = []
  const used = tanks.filter((_, i) => calc.tankResults[i].volume > 0)
  const outside = used.filter((t) => t.trimValues && (calc.trueTrim < t.trimValues[0] || calc.trueTrim > t.trimValues.at(-1)))
  if (outside.length) notes.push(`độ chúi ${fmtSigned(calc.trueTrim, 2)} m nằm ngoài các cột trim của ${outside.length} két (${listCodes(outside)}), thể tích lấy theo cột biên.`)
  const rough = used.filter((t) => isOil(t.category) && calc.tankResults[tanks.indexOf(t)].vcf === null)
  if (rough.length) notes.push(`${rough.length} két dầu (${listCodes(rough)}) chưa có VCF, tỷ trọng được hiệu chỉnh gần đúng theo nhiệt độ.`)
  const steps = rows.slice(1).map((r, i) => r.draft - rows[i].draft)
  const usual = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)]
  const at = rows.findIndex((r) => r.draft >= calc.quarterMean)
  if (at > 0 && rows[at].draft !== calc.quarterMean && steps[at - 1] > usual * 3) {
    notes.push(`bảng thủy tĩnh trống từ ${rows[at - 1].draft} đến ${rows[at].draft} m, số liệu ở mớn ${fmt(calc.quarterMean, 3)} m được nội suy qua khoảng này.`)
  }
  return notes
}

/** Tính trọn một đợt khảo sát. calc của mỗi lần đo, và summary, là null khi số liệu chưa đủ hoặc chưa hợp lệ */
export function evaluateSurvey({ fields: f, rows, tanks }, survey) {
  const vessel = {
    lbp: f.lbp, lightship: f.lightship, declaredConstant: f.constant ?? 0, dF: f.dF, dM: f.dM, dA: f.dA,
    lcfConvention: f.lcfRef === 'fwd' ? 'fwd' : 'aft', operation: survey.info.operation,
    blWeight: parseNumber(survey.info.blWeight, true) ?? 0,
  }
  const notes = []
  const [lo, hi] = [rows[0].draft, rows.at(-1).draft]
  const stages = {}
  for (const key of Object.keys(STAGES)) {
    const { stage, missing, errors } = readStage(survey.stages[key], tanks)
    let calc = !missing.length && !errors.length ? calculateSurveyStage(stage, vessel, rows, tanks) : null
    if (calc?.hydro.clamped) {
      errors.push(`Mớn trung bình ${fmt(calc.quarterMean, 3)} m nằm ngoài bảng thủy tĩnh (${lo} đến ${hi} m), không tính được.`)
      calc = null
    } else if (calc && Math.abs(calc.trueTrim) > 0.001 && (calc.quarterMean - 0.5 < lo || calc.quarterMean + 0.5 > hi)) {
      notes.push(`Đợt ${STAGES[key]}: bảng thủy tĩnh không phủ đủ mớn trung bình ± 0,5 m, hiệu chỉnh chúi lần 2 dùng MTC ở biên bảng.`)
    }
    if (calc) notes.push(...stageNotes(calc, rows, tanks).map((n) => `Đợt ${STAGES[key]}: ${n}`))
    stages[key] = { calc, missing, errors }
  }
  if (!blank(survey.info.blWeight) && !(vessel.blWeight > 0)) notes.push('Khối lượng B/L không hợp lệ, chưa được dùng để so sánh.')
  const noPipe = tanks.filter((t) => t.noPipe).length
  if (noPipe) notes.push(`${noPipe} két chưa có vị trí ống đo trong bảng két nên không được hiệu chỉnh chúi.`)
  const { initial, final } = stages
  const summary = initial.calc && final.calc ? calculateSummary(initial.calc, final.calc, vessel) : null
  if (summary) notes.push(...summary.warnings.map((w) => w.text))
  return { tanks, stages, summary, notes, vessel, hasConstant: f.constant !== null }
}

/** Các dòng kết quả, dùng chung cho màn hình và tệp Excel: [nhãn, đơn vị, hàm lấy số, số lẻ, có dấu] */
export const resultRows = (vessel) => [
  ['Mớn mũi trung bình', 'm', (c) => c.fwdMean, 3],
  ['Mớn giữa trung bình', 'm', (c) => c.midMean, 3],
  ['Mớn lái trung bình', 'm', (c) => c.aftMean, 3],
  ['Mớn mũi tại FP', 'm', (c) => c.fwdCorr, 3],
  ['Mớn giữa tại Midship', 'm', (c) => c.midCorr, 3],
  ['Mớn lái tại AP', 'm', (c) => c.aftCorr, 3],
  ['Độ chúi thực, (+) chúi lái', 'm', (c) => c.trueTrim, 3, true],
  ['Mớn trung bình của trung bình (QM)', 'm', (c) => c.quarterMean, 3],
  ['Lượng giãn nước tra bảng ở 1.025', 'MT', (c) => c.hydro.displacement, 1],
  ['TPC', 'MT/cm', (c) => c.hydro.tpc, 2],
  [`LCF từ giữa tàu, (+) về ${vessel.lcfConvention === 'fwd' ? 'mũi' : 'lái'}`, 'm', (c) => c.hydro.lcf, 2, true],
  ['Hiệu chỉnh chúi lần 1', 'MT', (c) => c.trimCorr1, 1, true],
  ['Hiệu chỉnh chúi lần 2', 'MT', (c) => c.trimCorr2, 1, true],
  ['Hiệu chỉnh tỷ trọng nước', 'MT', (c) => c.densityCorr, 1, true],
  ['Lượng giãn nước đã hiệu chỉnh', 'MT', (c) => c.dispCorrected, 1],
  ['Nước dằn', 'MT', (c) => c.deductiblesByGroup.ballast, 1],
  ['Nước ngọt', 'MT', (c) => c.deductiblesByGroup.freshWater, 1],
  ['Dầu FO', 'MT', (c) => c.deductiblesByGroup.fuelOil, 1],
  ['Dầu DO', 'MT', (c) => c.deductiblesByGroup.dieselOil, 1],
  ['Dầu nhờn', 'MT', (c) => c.deductiblesByGroup.lubOil, 1],
  ['Khấu trừ khác', 'MT', (c) => c.deductiblesByGroup.others, 1],
  ['Tổng khấu trừ', 'MT', (c) => c.totalDeductibles, 1],
  ['Lượng giãn nước ròng', 'MT', (c) => c.netDisplacement, 1],
]
export const showNumber = (n, digits, signed) => (signed ? fmtSigned : fmt)(Number(n.toFixed(digits)) === 0 ? 0 : n, digits) // không để hiện "-0.0"

export function surveySheets(fields, survey, result) {
  const { info } = survey
  const { stages, summary, notes, tanks, vessel } = result
  const num = (n, d) => (Number.isFinite(n) ? Number(n.toFixed(d)) : '')
  const cell = (key, get, d) => (stages[key].calc ? num(get(stages[key].calc), d) : 'Chưa đủ số liệu')
  const main = [
    ['KẾT QUẢ KHẢO SÁT MỚN NƯỚC'],
    ['Tàu', fields.name], ['Số IMO', fields.imo], ['Quốc tịch', fields.flag],
    ['Ngày khảo sát', info.date], ['Nghiệp vụ', info.operation === 'loading' ? 'Xếp hàng' : 'Dỡ hàng'],
    ...INFO_TEXTS.map((f) => [f.label, info[f.key]]),
    [],
    ['Chỉ tiêu', 'Đơn vị', 'Ban đầu', 'Cuối'],
    ...resultRows(vessel).map(([label, unit, get, d]) => [label, unit, cell('initial', get, d), cell('final', get, d)]),
    [],
  ]
  if (summary) {
    main.push(
      ['Lightship', 'MT', num(summary.lightship, 1)],
      ['Hằng số khai báo', 'MT', result.hasConstant ? num(summary.declaredConstant, 1) : 'Chưa khai báo'],
      ['Hằng số tính được', 'MT', num(summary.calculatedConstant, 1)],
      ['KHỐI LƯỢNG HÀNG', 'MT', num(summary.cargoWeight, 1)]
    )
    if (summary.blWeight > 0) main.push(['Khối lượng B/L', 'MT', summary.blWeight], ['Chênh lệch so với B/L', 'MT', num(summary.blDiff, 1)], ['Chênh lệch so với B/L', '%', num(summary.blDiffPct, 3)])
  }
  if (notes.length) main.push([], ['Lưu ý'], ...notes.map((n) => [n]))
  const readings = [
    ['Số đo', 'Ban đầu', 'Cuối'],
    ...[['Thời điểm đo', 'timestamp'], ['Tỷ trọng nước cảng (t/m³)', 'dockDensity'], ['Khấu trừ khác (MT)', 'other']].map(([l, k]) => [l, survey.stages.initial[k], survey.stages.final[k]]),
    ...MARKS.map((m) => [`Mớn ${m.code}, ${m.label.toLowerCase()} (m)`, survey.stages.initial.drafts[m.key], survey.stages.final.drafts[m.key]]),
  ]
  const tankRows = [['Đợt', 'Mã két', 'Tên két', 'Loại', 'Kiểu đo', 'Số đo (m)', 'Sounding sau hiệu chỉnh (m)', 'Tra thể tích theo', 'Thể tích (m³)', 'VCF', 'Tỷ trọng áp dụng', 'Khối lượng (MT)']]
  for (const key of Object.keys(STAGES)) {
    stages[key].calc?.tankResults.forEach((r, i) => {
      const t = tanks[i]
      tankRows.push([STAGES[key], t.code, t.name, t.category, r.mode, r.rawVal, num(r.correctedSounding, 3), r.usedTrimTable ? 'Bảng trim' : 'Cột Volume', num(r.volume, 2), r.vcf ?? '', r.volume > 0 ? num(r.effectiveDensity, 4) : '', num(r.weight, 2)])
    })
  }
  return [['Ket qua', main], ['So do', readings], ['Ket', tankRows]]
}
