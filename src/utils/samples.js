/**
 * Mẫu do người dùng tự thêm: tàu, bảng thủy tĩnh, bộ két và số đo hai đợt.
 * Mẫu lưu trong trình duyệt; chia sẻ cho người khác bằng tệp JSON.
 *
 * Bản nháp (draft) giữ nguyên chữ người dùng gõ. buildSample() là nơi duy nhất kiểm tra và đổi
 * bản nháp thành mẫu dùng được, kể cả khi mở tệp của người khác.
 */
import { DEFAULT_HYDROSTATIC_TABLE } from '../data/hydrostaticData'
import { DEFAULT_TANKS, LIQUID_DEFAULTS } from '../data/tankData'
import { calculateSurveyStage, fmt } from './draftCalc'

const SAMPLES_KEY = 'draft_survey_pro_samples_v1'
const DRAFT_KEY = 'draft_survey_pro_sample_draft_v1'
const FILE_FORMAT = 'draft-survey-sample'

export const DRAFT_MARKS = ['fp', 'fs', 'mp', 'ms', 'ap', 'as']
export const STAGE_LABELS = { initial: 'Ban đầu', final: 'Cuối' }

// ---------- Đọc số và bảng dán từ Excel ----------

const THOUSANDS = /^-?\d{1,3}([.,]\d{3})+$/

/** Đọc một ô số, chấp nhận dấu phẩy thập phân. big: số tấn lớn, nên 19.480 và 19,480 đều là 19480 */
export function parseNumber(value, big = false) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  let t = String(value ?? '').replace(/\s/g, '').replace(/[−–]/g, '-')
  if (!t) return null
  if (big && THOUSANDS.test(t)) t = t.replace(/[.,]/g, '')
  else if (t.includes('.') && t.includes(',')) {
    t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  } else t = t.replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Tách bảng dán vào thành ô chữ, kèm hàm đọc số theo dấu thập phân dùng trong chính bảng đó */
function splitTable(text) {
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .map((raw, i) => ({ no: i + 1, raw }))
    .filter((l) => l.raw.trim())
    .map(({ no, raw }) => {
      const sep = raw.includes('\t') ? '\t' : raw.includes(';') ? ';' : ','
      return { no, sep, cells: raw.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim()) }
    })
  const numeric = lines
    .filter((l) => l.sep !== ',')
    .flatMap((l) => l.cells)
    .filter((c) => /^-?[\d.,\s]+$/.test(c))
    .map((c) => c.replace(/\s/g, ''))
  const commaDecimal = numeric.some((c) =>
    c.includes('.') ? c.lastIndexOf(',') > c.lastIndexOf('.') : c.includes(',') && !THOUSANDS.test(c)
  )
  const dotDecimal = numeric.some((c) =>
    c.includes(',') ? c.lastIndexOf('.') > c.lastIndexOf(',') : c.includes('.') && !THOUSANDS.test(c)
  )
  const read = (cell) => {
    const t = String(cell ?? '').replace(/\s/g, '')
    if (commaDecimal && !dotDecimal && THOUSANDS.test(t) && !t.includes(',')) return Number(t.replace(/\./g, ''))
    if (dotDecimal && !commaDecimal && THOUSANDS.test(t) && !t.includes('.')) return Number(t.replace(/,/g, ''))
    return parseNumber(t)
  }
  return { lines, read }
}

const listLines = (nos) => `${nos.slice(0, 5).join(', ')}${nos.length > 5 ? '…' : ''}`

/** Cột: Draft, Displacement, TPC, LCF, MTC, [KB], [KMT] */
export function parseHydroText(text) {
  const { lines, read } = splitTable(text)
  const rows = []
  const bad = []
  lines.forEach(({ no, cells }, i) => {
    const nums = cells.slice(0, 7).map(read)
    if (nums.length < 5 || nums.slice(0, 5).some((n) => n === null)) {
      if (i > 0 || nums[0] !== null) bad.push(no) // dòng đầu toàn chữ là tiêu đề cột
      return
    }
    const [draft, displacement, tpc, lcf, mtc, kb, kmt] = nums
    rows.push({ draft, displacement, tpc, lcf, mtc, kb: kb ?? 0, kmt: kmt ?? 0 })
  })
  rows.sort((a, b) => a.draft - b.draft)

  const errors = []
  if (bad.length) errors.push(`Bảng thủy tĩnh: không đọc được dòng ${listLines(bad)}. Mỗi dòng cần ít nhất 5 cột số.`)
  if (rows.length < 2) {
    errors.push('Bảng thủy tĩnh: cần ít nhất 2 dòng số liệu.')
    return { rows, errors }
  }
  const dup = rows.find((r, i) => i && r.draft === rows[i - 1].draft)
  if (dup) errors.push(`Bảng thủy tĩnh: mớn ${dup.draft} m bị lặp lại.`)
  if (rows[0].draft < 0 || rows.at(-1).draft > 40) errors.push('Bảng thủy tĩnh: cột mớn nước phải tính bằng mét, từ 0 đến 40.')
  if (rows.some((r, i) => i && r.displacement <= rows[i - 1].displacement)) {
    errors.push('Bảng thủy tĩnh: lượng giãn nước phải tăng dần theo mớn.')
  }
  if (rows.some((r) => r.tpc <= 0 || r.mtc <= 0)) errors.push('Bảng thủy tĩnh: TPC và MTC phải lớn hơn 0.')
  if (!errors.length) {
    // TPC là số tấn làm tàu chìm thêm 1 cm, nên phải khớp với cột Displacement; bắt lỗi nhầm cột hoặc nhầm dấu phẩy
    const meanTpc = rows.reduce((s, r) => s + r.tpc, 0) / rows.length
    const slope = (rows.at(-1).displacement - rows[0].displacement) / ((rows.at(-1).draft - rows[0].draft) * 100)
    if (slope / meanTpc > 1.5 || slope / meanTpc < 0.6) {
      errors.push(
        `Bảng thủy tĩnh: cột Displacement tăng ${fmt(slope, 2)} MT mỗi cm nhưng TPC trung bình là ${fmt(meanTpc, 2)}. Kiểm tra thứ tự cột và dấu phân cách hàng nghìn.`
      )
    }
  }
  return { rows, errors }
}

export const CATEGORY_ALIASES = {
  BW: 'BW', WB: 'BW', WBT: 'BW', BALLAST: 'BW',
  FW: 'FW', FWT: 'FW',
  FO: 'FO', HFO: 'FO', LSFO: 'FO', VLSFO: 'FO', IFO: 'FO',
  DO: 'DO', MDO: 'DO', MGO: 'DO', LSMGO: 'DO', GO: 'DO',
  LO: 'LO', LUB: 'LO',
  OT: 'OT', SLOP: 'OT', SLOPS: 'OT', BILGE: 'OT',
}

/** ID suy ra từ mã két, chỉ gồm ký tự an toàn, nên số đo vẫn khớp sau khi xuất rồi nhập lại */
const tankIdOf = (code) => `T_${code.replace(/[^A-Za-z0-9]/g, (c) => `_${c.charCodeAt(0).toString(16)}_`)}`

/** Cột: Mã két, Tên két, Loại, Sounding, Volume, [Vị trí ống đo]. Ô mã để trống nghĩa là két ở dòng trên */
export function parseTankText(text) {
  const { lines, read } = splitTable(text)
  const byCode = new Map()
  const errors = []
  const bad = []
  let current = null
  lines.forEach(({ no, cells }, i) => {
    const [codeCell, name, type, s, v, offset] = cells
    const sounding = read(s)
    const volume = read(v)
    if (cells.length < 5 || cells.length > 6 || sounding === null || volume === null) {
      if (i > 0 || sounding !== null || volume !== null) bad.push(no) // dòng đầu toàn chữ là tiêu đề cột
      return
    }
    const code = codeCell || current?.code
    if (!code) return void bad.push(no)
    current = byCode.get(code)
    if (!current) {
      const category = CATEGORY_ALIASES[(type || '').toUpperCase()]
      if (!category) errors.push(`Két ${code}: loại "${type || 'trống'}" không hợp lệ. Dùng BW, FW, FO, DO, LO hoặc OT.`)
      current = { code, name: name || code, category: category || 'OT', offset: 0, calibration: [] }
      byCode.set(code, current)
    }
    if (offset) current.offset = read(offset) ?? 0
    current.calibration.push({ sounding, volume })
  })
  if (bad.length) {
    errors.push(`Bảng két: không đọc được dòng ${listLines(bad)}. Mỗi dòng cần 5 hoặc 6 cột: Mã, Tên, Loại, Sounding, Volume, Vị trí ống đo.`)
  }
  if (!byCode.size) errors.push('Bảng két: chưa có két nào.')

  const tanks = [...byCode.values()].map(({ code, name, category, offset, calibration }) => {
    calibration.sort((a, b) => a.sounding - b.sounding)
    const last = calibration.at(-1)
    if (calibration.length < 2) errors.push(`Két ${code}: cần ít nhất 2 dòng dung tích.`)
    else if (calibration[0].sounding !== 0) errors.push(`Két ${code}: bảng phải bắt đầu từ sounding 0.`)
    else if (calibration.some((r, i) => i && r.sounding === calibration[i - 1].sounding)) {
      errors.push(`Két ${code}: có sounding bị lặp lại.`)
    } else if (calibration.some((r, i) => i && r.volume < calibration[i - 1].volume) || calibration[0].volume < 0 || last.volume <= 0) {
      errors.push(`Két ${code}: thể tích phải tăng dần theo sounding.`)
    }
    return {
      id: tankIdOf(code),
      code,
      name,
      category,
      ...LIQUID_DEFAULTS[category],
      maxSounding: last.sounding,
      maxVolume: last.volume,
      // Hình cắt két chỉ cần tỷ lệ, nên chiều dài suy ra để ống đo nằm trong két
      tankLength: Math.max(1, Math.abs(offset) / 0.45),
      pipeOffsetFromMid: offset,
      calibration,
    }
  })
  return { tanks, errors }
}

const HYDRO_HEADER = 'Draft\tDisplacement\tTPC\tLCF\tMTC\tKB\tKMT'
export const hydroToText = (rows) =>
  [HYDRO_HEADER, ...rows.filter(Boolean).map((r) => [r.draft, r.displacement, r.tpc, r.lcf, r.mtc, r.kb ?? 0, r.kmt ?? 0].join('\t'))].join('\n')

const TANK_HEADER = 'Mã két\tTên két\tLoại\tSounding\tVolume\tVị trí ống đo'
const cleanCell = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim()
export const tanksToText = (tanks) =>
  [
    TANK_HEADER,
    ...tanks.filter(Boolean).flatMap((t) =>
      (Array.isArray(t.calibration) ? t.calibration.filter(Boolean) : []).map((r) =>
        [cleanCell(t.code), cleanCell(t.name), t.category, r.sounding, r.volume, t.pipeOffsetFromMid || 0].join('\t')
      )
    ),
  ].join('\n')

export const EXAMPLE_HYDRO_TEXT = hydroToText(DEFAULT_HYDROSTATIC_TABLE)
export const EXAMPLE_TANK_TEXT = tanksToText(DEFAULT_TANKS)

// ---------- Bản nháp ----------

export const VESSEL_NUMBERS = [
  { key: 'loa', label: 'LOA', unit: 'm', min: 10, max: 550, optional: true },
  { key: 'lbp', label: 'LBP', unit: 'm', min: 10, max: 500 },
  { key: 'breadth', label: 'Breadth (Chiều rộng)', unit: 'm', min: 2, max: 90, optional: true },
  { key: 'depth', label: 'Depth (Chiều cao mạn)', unit: 'm', min: 1, max: 60, optional: true },
  { key: 'summerDraft', label: 'Mớn nước mùa hè', unit: 'm', min: 0.3, max: 35, optional: true },
  { key: 'grossTonnage', label: 'Gross Tonnage (GT)', unit: 'GT', min: 1, max: 500000, big: true, optional: true },
  { key: 'netTonnage', label: 'Net Tonnage (NT)', unit: 'NT', min: 1, max: 500000, big: true, optional: true },
  { key: 'dwt', label: 'Deadweight (DWT)', unit: 'MT', min: 1, max: 600000, big: true, optional: true },
  { key: 'yearBuilt', label: 'Năm đóng', unit: 'năm', min: 1900, max: 2100, optional: true },
  { key: 'lightship', label: 'Lightship', unit: 'MT', min: 10, max: 200000, big: true },
  { key: 'declaredConstant', label: 'Hằng số khai báo', unit: 'MT', min: -5000, max: 20000 },
  { key: 'dF', label: 'lF (từ FP → thước mũi)', unit: 'm', min: -50, max: 100, hint: '+ nếu thước sau FP' },
  { key: 'dM', label: 'lM (từ Mid → thước giữa)', unit: 'm', min: -50, max: 50, hint: '+ nếu về phía lái' },
  { key: 'dA', label: 'lA (từ AP → thước lái)', unit: 'm', min: -50, max: 100, hint: '+ nếu thước trước AP' },
  { key: 'blWeight', label: 'Khối lượng theo B/L', unit: 'MT', min: 1, max: 500000, big: true },
]
export const VESSEL_TEXTS = [
  { key: 'name', label: 'Tên tàu' },
  { key: 'vesselType', label: 'Loại tàu' },
  { key: 'imo', label: 'Số IMO' },
  { key: 'callSign', label: 'Hô hiệu (Call Sign)' },
  { key: 'flag', label: 'Quốc tịch' },
  { key: 'portOfRegistry', label: 'Cảng đăng ký' },
  { key: 'port', label: 'Cảng khảo sát' },
  { key: 'cargoType', label: 'Loại hàng' },
  { key: 'surveyor', label: 'Giám định viên' },
  { key: 'master', label: 'Thuyền trưởng' },
]
export const STAGE_NUMBERS = [
  { key: 'dockDensity', label: 'Tỷ trọng nước cảng', unit: 't/m³', min: 0.998, max: 1.032 },
  { key: 'waveHeight', label: 'Biên độ sóng', unit: 'm', min: 0, max: 0.45 },
  { key: 'otherDeductible', label: 'Khấu trừ khác', unit: 'MT', min: 0, max: 100000 },
]

const pad = (n) => String(n).padStart(2, '0')
function today() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const emptyStage = (date) => ({
  timestamp: `${date}T08:00`,
  dockDensity: 1.025,
  waveHeight: 0.1,
  otherDeductible: 0,
  drafts: Object.fromEntries(DRAFT_MARKS.map((k) => [k, ''])),
  tanks: {},
})

export function newDraft() {
  const date = today()
  return {
    id: null,
    title: '',
    subtitle: '',
    vessel: {
      name: '', vesselType: '', imo: '', callSign: '', flag: '', portOfRegistry: '', port: '', cargoType: '', surveyor: '', master: '',
      operation: 'loading', surveyDate: date, lcfConvention: 'aft',
      loa: '', lbp: '', breadth: '', depth: '', summerDraft: '', grossTonnage: '', netTonnage: '', dwt: '', yearBuilt: '',
      lightship: '', declaredConstant: 0, dF: '', dM: '', dA: '', blWeight: '',
    },
    hydroMode: 'own',
    hydroText: '',
    hydroEstimateText: '', // bảng do trang Nhập hồ sơ tàu ước tính; còn trùng hydroText nghĩa là chưa thay bằng bảng thật
    tankMode: 'own',
    tankText: '',
    stages: { initial: emptyStage(date), final: emptyStage(date) },
  }
}

/** Dựng bản nháp từ mẫu đã lưu, từ số liệu đang mở hoặc từ tệp của người khác */
export function draftFrom(raw, { id = null, title = '' } = {}) {
  const base = newDraft()
  const ownTanks = Array.isArray(raw?.tanks) && raw.tanks.length ? raw.tanks : null
  const hasHydro = Array.isArray(raw?.hydroTable) && raw.hydroTable.length
  const ownHydro = hasHydro && hydroToText(raw.hydroTable) !== EXAMPLE_HYDRO_TEXT ? raw.hydroTable : null
  const stage = (key) => {
    const s = raw?.[key] || {}
    const readings = s.tanks || {}
    return {
      ...base.stages[key],
      ...Object.fromEntries(Object.keys(base.stages[key]).filter((k) => s[k] !== undefined && k !== 'tanks').map((k) => [k, s[k]])),
      drafts: { ...base.stages[key].drafts, ...s.drafts },
      tanks: ownTanks
        ? Object.fromEntries(ownTanks.filter((t) => readings[t?.id]).map((t) => [tankIdOf(cleanCell(t.code)), readings[t.id]]))
        : readings,
    }
  }
  return {
    id,
    title: title || String(raw?.title ?? raw?.vessel?.name ?? ''),
    subtitle: String(raw?.subtitle ?? ''),
    vessel: { ...base.vessel, ...raw?.vessel },
    hydroMode: ownHydro ? 'own' : 'builtin',
    hydroText: ownHydro ? hydroToText(ownHydro) : '',
    hydroEstimateText: ownHydro && raw.hydroEstimated ? hydroToText(ownHydro) : '',
    tankMode: ownTanks ? 'own' : 'builtin',
    tankText: ownTanks ? tanksToText(ownTanks) : '',
    stages: { initial: stage('initial'), final: stage('final') },
  }
}

export const readingOf = (stage, tank) => ({
  mode: 'sounding',
  value: 0,
  density: tank.defaultSG,
  temp: tank.defaultTemp,
  ...stage.tanks[tank.id],
})

export const READING_FIELDS = [
  { key: 'value', label: 'số đo' },
  { key: 'density', label: 'tỷ trọng', min: 0.7, max: 1.1 },
  { key: 'temp', label: 'nhiệt độ', min: -5, max: 95 },
]

/** Kiểm tra bản nháp. errors chặn việc lưu, warnings chỉ nhắc; mỗi mục có tab để mở đúng chỗ cần sửa */
export function buildSample(draft) {
  const errors = []
  const warnings = []
  const number = (tab, label, value, { min, max, big }) => {
    const n = parseNumber(value, big)
    if (n === null) errors.push({ tab, text: `${label}: chưa nhập số.` })
    else if (n < min || n > max) errors.push({ tab, text: `${label}: ${n} nằm ngoài khoảng ${min} đến ${max}.` })
    return n ?? 0
  }

  // 1. Tàu
  const title = draft.title.trim()
  if (!title) errors.push({ tab: 'ship', text: 'Tên mẫu: chưa nhập.' })
  const vessel = {
    operation: draft.vessel.operation === 'discharging' ? 'discharging' : 'loading',
    lcfConvention: draft.vessel.lcfConvention === 'fwd' ? 'fwd' : 'aft',
    surveyDate: String(draft.vessel.surveyDate || today()),
  }
  for (const f of VESSEL_TEXTS) vessel[f.key] = String(draft.vessel[f.key] ?? '').trim()
  for (const f of VESSEL_NUMBERS) {
    const raw = draft.vessel[f.key]
    if (f.optional && (raw === '' || raw === null || raw === undefined)) {
      vessel[f.key] = ''
    } else {
      vessel[f.key] = number('ship', f.label, raw, f)
    }
  }
  if (!vessel.name) errors.push({ tab: 'ship', text: 'Tên tàu: chưa nhập.' })
  if (vessel.lbp && vessel.lbp - vessel.dF - vessel.dA < vessel.lbp / 2) {
    errors.push({ tab: 'ship', text: 'lF và lA quá lớn so với LBP.' })
  }

  // 2. Bảng thủy tĩnh, 3. Két
  const hydro = draft.hydroMode === 'own' ? parseHydroText(draft.hydroText) : { rows: DEFAULT_HYDROSTATIC_TABLE, errors: [] }
  const tankSet = draft.tankMode === 'own' ? parseTankText(draft.tankText) : { tanks: DEFAULT_TANKS, errors: [] }
  errors.push(...hydro.errors.map((text) => ({ tab: 'hydro', text })), ...tankSet.errors.map((text) => ({ tab: 'tanks', text })))

  // 4. Số đo hai đợt
  const stages = {}
  for (const key of ['initial', 'final']) {
    const src = draft.stages[key]
    const where = `Đợt ${STAGE_LABELS[key]}`
    const stage = { timestamp: String(src.timestamp || ''), drafts: {}, tanks: {} }
    for (const f of STAGE_NUMBERS) stage[f.key] = number(key, `${where}, ${f.label.toLowerCase()}`, src[f.key], f)
    for (const m of DRAFT_MARKS) {
      stage.drafts[m] = number(key, `${where}, mớn ${m.toUpperCase()}`, src.drafts[m], { min: 0.1, max: 40 })
    }
    for (const tank of tankSet.tanks) {
      const r = readingOf(src, tank)
      const out = { mode: r.mode === 'ullage' ? 'ullage' : 'sounding' }
      for (const f of READING_FIELDS) {
        const range = f.key === 'value' ? { min: 0, max: tank.maxSounding } : f
        out[f.key] = number(key, `${where}, két ${tank.code}, ${f.label}`, r[f.key], range)
      }
      stage.tanks[tank.id] = out
    }
    stages[key] = stage
  }

  let calcs = null
  if (!errors.length) {
    calcs = Object.fromEntries(
      Object.entries(stages).map(([k, s]) => [k, calculateSurveyStage(s, vessel, hydro.rows, tankSet.tanks)])
    )
    const lo = hydro.rows[0].draft
    const hi = hydro.rows.at(-1).draft
    for (const [key, c] of Object.entries(calcs)) {
      const where = `Đợt ${STAGE_LABELS[key]}`
      if (c.hydro.clamped) {
        errors.push({ tab: 'hydro', text: `${where}: mớn trung bình nằm ngoài bảng thủy tĩnh (${lo} đến ${hi} m).` })
      } else if (c.quarterMean - 0.5 < lo || c.quarterMean + 0.5 > hi) {
        warnings.push({
          tab: 'hydro',
          text: `${where}: bảng thủy tĩnh không phủ đủ mớn trung bình ± 0,5 m, nên hiệu chỉnh chúi lần 2 sẽ dùng MTC ở biên bảng.`,
        })
      }
    }
  }

  const sample = errors.length
    ? null
    : {
        id: draft.id,
        title,
        subtitle: draft.subtitle.trim(),
        vessel,
        ...stages,
        hydroTable: draft.hydroMode === 'own' ? hydro.rows : null,
        hydroEstimated: draft.hydroMode === 'own' && Boolean(draft.hydroText) && draft.hydroText === draft.hydroEstimateText,
        tanks: draft.tankMode === 'own' ? tankSet.tanks : null,
      }
  return { sample, errors, warnings, hydroRows: hydro.rows, tanks: tankSet.tanks, calcs }
}

// ---------- Lưu trữ và tệp chia sẻ ----------

export function loadSamples() {
  try {
    const list = JSON.parse(localStorage.getItem(SAMPLES_KEY) || '[]')
    return Array.isArray(list) ? list.filter((s) => s?.id && s.vessel && s.initial?.tanks && s.final?.tanks) : []
  } catch {
    return []
  }
}

/** Sửa danh sách mẫu trên bản mới nhất, để hai cửa sổ mở cùng lúc không ghi đè mất mẫu của nhau */
export function updateSamples(change) {
  const next = change(loadSamples())
  try {
    localStorage.setItem(SAMPLES_KEY, JSON.stringify(next))
  } catch {
    throw new Error('Không lưu được: bộ nhớ của trình duyệt đã đầy hoặc bị chặn. Hãy xuất bớt mẫu ra tệp rồi xóa.')
  }
  return next
}

export const newSampleId = () => `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

export function loadSavedDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY))
    return d?.stages && d.vessel ? d : null
  } catch {
    return null
  }
}

export function storeDraft(draft) {
  try {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    else localStorage.removeItem(DRAFT_KEY)
  } catch {
    // Không giữ được bản nháp thì vẫn nhập và lưu mẫu bình thường
  }
}

export const sampleFileName = (title) =>
  `MauTau_${title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^a-zA-Z0-9]+/g, '_')}.json`

export const sampleToFile = ({ id: _id, ...sample }) => ({ format: FILE_FORMAT, version: 1, ...sample })

/** Đọc tệp mẫu. Nhận cả tệp "Lưu JSON" ở trang Báo cáo */
export function sampleFromFile(parsed) {
  if (!parsed?.vessel || !parsed.initial || !parsed.final) {
    throw new Error('Tệp này không phải mẫu tàu: thiếu thông tin tàu hoặc số đo hai đợt.')
  }
  const raw = parsed.format === FILE_FORMAT ? parsed : { ...parsed, tanks: parsed.source?.tanks, hydroEstimated: isHydroEstimated(parsed.source, parsed.hydroTable) }
  const { sample, errors } = buildSample(draftFrom(raw))
  if (!sample) {
    const shown = errors.slice(0, 6).map((e) => `• ${e.text}`)
    if (errors.length > 6) shown.push(`… và ${errors.length - 6} lỗi khác`)
    throw new Error(`Không nhập được mẫu:\n${shown.join('\n')}`)
  }
  return { ...sample, id: newSampleId() }
}

/** Bảng thủy tĩnh đang dùng có phải bản ước tính không (false khi đã nhập bảng khác thay vào) */
export const isHydroEstimated = (source, hydroTable) =>
  Boolean(source?.hydroEstimated && source.hydroTable && hydroTable) && hydroToText(source.hydroTable) === hydroToText(hydroTable)

/** Kiểm tra bộ két kèm trong tệp khảo sát; trả về null khi tệp dùng bộ két của tàu mẫu */
export function readSource(source) {
  if (!source) return null
  const tanks = Array.isArray(source.tanks) && source.tanks.length ? parseTankText(tanksToText(source.tanks)) : null
  const hydro = Array.isArray(source.hydroTable) && source.hydroTable.length ? parseHydroText(hydroToText(source.hydroTable)) : null
  const problem = tanks?.errors[0] || hydro?.errors[0]
  if (problem) throw new Error(`Không mở được file. ${problem}`)
  return { id: source.id ?? null, title: String(source.title ?? ''), tanks: tanks?.tanks ?? null, hydroTable: hydro?.rows ?? null, hydroEstimated: Boolean(source.hydroEstimated) }
}

export function downloadJSON(data, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
