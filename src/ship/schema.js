/**
 * Hồ sơ tàu người dùng: thông số cơ bản, bảng thủy tĩnh và bảng két.
 * Không tự điền hay ước tính số còn thiếu, chỉ báo để người dùng bổ sung.
 * Form giữ nguyên chữ người dùng gõ; validateShip() đổi thành số để tính.
 */
import { CATEGORY_ALIASES, hydroToText, parseHydroText, parseNumber, parseTankText, tanksToText } from '../utils/samples'
import { fmt, interpolateTankTrimTable } from '../utils/draftCalc'

export const LCF_OPTIONS = [
  { value: 'aft', label: 'Từ giữa tàu, (+) về phía lái' },
  { value: 'fwd', label: 'Từ giữa tàu, (+) về phía mũi' },
  { value: 'ap', label: 'Từ AP, (+) về phía mũi' },
]

const TRIM_OPTIONS = [
  { value: 'aft', label: 'Chúi lái' },
  { value: 'fwd', label: 'Chúi mũi' },
]

export const ALL_FIELDS = [
  { key: 'name', label: 'Tên tàu', en: 'Vessel Name', text: true, req: true, aliases: ['ship name', 'vessel', 'ship', 'mv', 'name of ship', 'name of vessel', 'ten tau'] },
  { key: 'vesselType', label: 'Loại tàu', en: 'Vessel Type', text: true, aliases: ['ship type', 'type of ship', 'loai tau'] },
  { key: 'imo', label: 'Số IMO', en: 'IMO Number', text: true, aliases: ['imo', 'imo no'] },
  { key: 'callSign', label: 'Hô hiệu', en: 'Call Sign', text: true, aliases: ['call sign', 'callsign', 'ho hieu'] },
  { key: 'flag', label: 'Quốc tịch', en: 'Flag', text: true, aliases: ['nationality'] },
  { key: 'portOfRegistry', label: 'Cảng đăng ký', en: 'Port of Registry', text: true, aliases: ['port of registry', 'registry', 'cang dang ky'] },
  { key: 'yearBuilt', label: 'Năm đóng', en: 'Year Built', unit: 'năm', min: 1900, max: 2100, aliases: ['year built', 'built', 'nam dong'] },
  { key: 'loa', label: 'LOA', en: 'Length Overall', unit: 'm', min: 5, max: 550, aliases: ['loa', 'length overall', 'length o a'] },
  { key: 'lbp', label: 'LBP', en: 'Length Between Perpendiculars', unit: 'm', min: 5, max: 500, req: true, aliases: ['lpp', 'length bp'] },
  { key: 'breadth', label: 'Chiều rộng tàu (Breadth)', en: 'Breadth', unit: 'm', min: 2, max: 90, aliases: ['beam', 'breadth moulded', 'breadth mld'] },
  { key: 'depth', label: 'Chiều cao mạn (Depth)', en: 'Depth', unit: 'm', min: 1, max: 60, hint: 'Dùng để vẽ bố trí két', aliases: ['depth moulded', 'depth mld', 'chieu cao man tau', 'height'] },
  { key: 'summerDraft', label: 'Mớn nước mùa hè', en: 'Summer Draft', unit: 'm', min: 0.3, max: 35, aliases: ['summer draught', 'mon mua he'] },
  { key: 'grossTonnage', label: 'Tổng dung tích (GT)', en: 'Gross Tonnage', unit: 'GT', min: 1, max: 500000, big: true, aliases: ['gt', 'grt', 'gross tonnage', 'gross register tonnage', 'tong dung tich'] },
  { key: 'netTonnage', label: 'Dung tích ròng (NT)', en: 'Net Tonnage', unit: 'NT', min: 1, max: 500000, big: true, aliases: ['nt', 'nrt', 'net tonnage', 'net register tonnage', 'dung tich rong'] },
  { key: 'dwt', label: 'Trọng tải (DWT)', en: 'Deadweight', unit: 'MT', min: 1, max: 600000, big: true, aliases: ['dwt', 'summer deadweight', 'trong tai'] },
  { key: 'lightship', label: 'Trọng lượng tàu không', en: 'Lightship', unit: 'MT', min: 1, max: 200000, big: true, req: true, aliases: ['lightship weight', 'light ship', 'lightweight', 'light displacement'] },
  { key: 'constant', label: 'Hằng số khai báo', en: 'Constant', unit: 'MT', min: -5000, max: 20000, aliases: ['ship constant', 'ships constant', 'cs', 'hang so tau', 'hang so'] },
  { key: 'dF', label: 'lF: từ FP đến thước mũi', en: 'lF', unit: 'm', min: -50, max: 100, req: true, hint: '(+) nếu thước nằm sau FP', aliases: ['if', 'l f', 'fd'] },
  { key: 'dM', label: 'lM: từ Midship đến thước giữa', en: 'lM', unit: 'm', min: -50, max: 50, req: true, hint: '(+) nếu thước lệch về lái', aliases: ['im', 'l m', 'md'] },
  { key: 'dA', label: 'lA: từ AP đến thước lái', en: 'lA', unit: 'm', min: -50, max: 100, req: true, hint: '(+) nếu thước nằm trước AP', aliases: ['ia', 'l a', 'ad'] },
  { key: 'lcfRef', label: 'LCF trong bảng đo từ đâu', en: 'LCF reference', options: LCF_OPTIONS, req: true, table: true },
  { key: 'hydroDensity', label: 'Tỷ trọng nước của bảng thủy tĩnh', en: 'Hydrostatic table density', unit: 't/m³', min: 0.99, max: 1.04, req: true, table: true, hint: 'Ghi trên bảng, thường là 1.025' },
  { key: 'trimRef', label: 'Trim dương (+) trong bảng két là', en: 'Tank table trim sign', options: TRIM_OPTIONS, table: true, tank: true, hint: 'Chỉ cần khi bảng két có cột trim' },
]

export const MARKS = [
  { key: 'fp', code: 'FP', label: 'Mũi trái' },
  { key: 'fs', code: 'FS', label: 'Mũi phải' },
  { key: 'mp', code: 'MP', label: 'Giữa trái' },
  { key: 'ms', code: 'MS', label: 'Giữa phải' },
  { key: 'ap', code: 'AP', label: 'Lái trái' },
  { key: 'as', code: 'AS', label: 'Lái phải' },
]

export const TABLES = {
  hydro: {
    key: 'hydro', label: 'Bảng thủy tĩnh', sheet: 'Thuy tinh',
    columns: [
      { key: 'draft', label: 'Draft', unit: 'm', num: true, req: true },
      { key: 'displacement', label: 'Displacement', unit: 'MT', num: true, req: true, big: true },
      { key: 'tpc', label: 'TPC', unit: 'MT/cm', num: true, req: true },
      { key: 'lcf', label: 'LCF', unit: 'm', num: true, req: true },
      { key: 'mtc', label: 'MTC', unit: 'MT.m/cm', num: true, req: true },
      { key: 'kb', label: 'KB', unit: 'm', num: true },
      { key: 'kmt', label: 'KMT', unit: 'm', num: true },
    ],
  },
  tanks: {
    key: 'tanks', label: 'Bảng két', sheet: 'Bang ket',
    columns: [
      { key: 'code', label: 'Mã két', req: true },
      { key: 'name', label: 'Tên két' },
      { key: 'type', label: 'Loại', req: true },
      { key: 'sounding', label: 'Sounding', unit: 'm', num: true, req: true },
      { key: 'volume', label: 'Volume', unit: 'm³', num: true },
      { key: 'offset', label: 'Vị trí ống đo', unit: 'm', num: true },
    ],
  },
}

// Bảng không bắt buộc, chỉ dùng để vẽ bố trí chung, nên không nằm trong phần kiểm tra để tính
TABLES.layout = {
  key: 'layout', label: 'Bảng vị trí két', sheet: 'Vi tri ket', optional: true,
  columns: [
    { key: 'code', label: 'Mã két', req: true },
    { key: 'side', label: 'Mạn' },
    { key: 'xStart', label: 'Đầu sau, từ AP', unit: 'm', num: true, req: true },
    { key: 'xEnd', label: 'Đầu trước, từ AP', unit: 'm', num: true, req: true },
    { key: 'zBottom', label: 'Đáy két, từ ky', unit: 'm', num: true, req: true },
    { key: 'zTop', label: 'Đỉnh két, từ ky', unit: 'm', num: true, req: true },
    { key: 'yInner', label: 'Mép trong, từ tâm', unit: 'm', num: true },
    { key: 'yOuter', label: 'Mép ngoài, từ tâm', unit: 'm', num: true, req: true },
  ],
}

// Cột thể tích theo độ chúi của bảng két: khóa "trim:-1" là thể tích khi trim -1 m
const TRIM = 'trim:'
export const trimColumn = (x) => ({ key: `${TRIM}${x}`, label: `Volume tại trim ${x}`, unit: 'm³', num: true, trim: x })
export const trimsOf = (rows) =>
  [...new Set(rows.flatMap((r) => Object.keys(r).filter((k) => k.startsWith(TRIM))))].map((k) => Number(k.slice(TRIM.length))).sort((a, b) => a - b)
/** Cột cố định của bảng, cộng các cột trim đang có nếu là bảng két */
export const columnsOf = (def, rows) => (def.key === 'tanks' ? [...def.columns, ...trimsOf(rows).map(trimColumn)] : def.columns)

export const columnTitle = (c) => (c.unit ? `${c.label} (${c.unit})` : c.label)

export const emptyShip = () => ({ fields: Object.fromEntries(ALL_FIELDS.map((f) => [f.key, ''])), tables: { hydro: [], tanks: [], layout: [] } })

// ---------- Đọc số ----------

const isBlank = (v) => v === null || v === undefined || String(v).trim() === ''
export const isBlankRow = (row) => Object.values(row).every(isBlank)
const NUMERIC = /^[-−–]?[\d.,\s]+$/
const GROUPED = /^-?\d{1,3}([.,]\d{3})+$/
const tidy = (v) => String(v).replace(/\s/g, '').replace(/[−–]/g, '-')

/**
 * Hàm đổi ô chữ thành số theo kiểu dấu thập phân dùng trong cả khối ô.
 * Ô không phải số, hoặc không rõ "1.234" là 1234 hay 1,234, được trả lại nguyên chữ.
 */
export function numberReader(cells) {
  const texts = cells.filter((c) => typeof c === 'string' && NUMERIC.test(c.trim())).map(tidy)
  const decimal = (mark, other) =>
    texts.some((t) =>
      t.includes(mark) && (t.includes(other) ? t.lastIndexOf(mark) > t.lastIndexOf(other) : !GROUPED.test(t) || /^-?0[.,]/.test(t))
    )
  const comma = decimal(',', '.')
  const dot = decimal('.', ',')
  return (cell) => {
    if (typeof cell !== 'string' || !NUMERIC.test(cell.trim())) return cell
    const t = tidy(cell)
    const both = t.includes('.') && t.includes(',')
    if (GROUPED.test(t) && !both) {
      const mark = t.includes('.') ? '.' : ','
      if (t.split(mark).length > 2) return Number(t.split(mark).join(''))
      if (comma === dot) return cell
      if (mark === (comma ? ',' : '.')) return Number(t.replace(mark, '.'))
      return Number(t.replace(mark, ''))
    }
    return parseNumber(t) ?? cell
  }
}

// ---------- Kiểm tra ----------

function imoProblem(imo) {
  if (!/^\d{7}$/.test(imo)) return 'Số IMO phải gồm đúng 7 chữ số.'
  const sum = [...imo.slice(0, 6)].reduce((s, d, i) => s + Number(d) * (7 - i), 0)
  return sum % 10 === Number(imo[6]) ? '' : `Số IMO ${imo} sai chữ số kiểm tra (chữ số cuối).`
}

function cleanTable(def, source, errors, warnings) {
  const columns = columnsOf(def, source)
  const nums = columns.filter((c) => c.num)
  const rows = source.map((r, i) => ({ r, no: i + 1 })).filter(({ r }) => !isBlankRow(r))
  const read = numberReader(rows.flatMap(({ r }) => nums.map((c) => r[c.key])))
  const problems = []
  let unclear = 0
  const clean = rows.map(({ r, no }) => {
    const out = {}
    for (const c of columns) {
      const raw = r[c.key]
      if (isBlank(raw)) {
        out[c.key] = c.num ? null : ''
        if (c.req) problems.push(`dòng ${no} thiếu ${c.label}`)
      } else if (c.num) {
        const v = read(raw)
        if (typeof v === 'string' && NUMERIC.test(v)) unclear++
        out[c.key] = parseNumber(v, c.big)
        if (out[c.key] === null) problems.push(`dòng ${no}, ${c.label} "${raw}" không phải là số`)
      } else out[c.key] = String(raw).trim()
    }
    if (def.key === 'tanks') {
      const type = CATEGORY_ALIASES[out.type.toUpperCase()]
      if (out.type && !type) problems.push(`dòng ${no}, Loại "${out.type}" không hợp lệ (dùng BW, FW, FO, DO, LO, OT)`)
      out.type = type || out.type
      if (nums.some((c) => c.key !== 'offset' && out[c.key] < 0)) problems.push(`dòng ${no} có số âm`)
    }
    return out
  })
  if (problems.length) errors.push(`${def.label}: ${problems.slice(0, 4).join('; ')}${problems.length > 4 ? ` … và ${problems.length - 4} lỗi khác` : ''}.`)
  if (unclear) warnings.push(`${def.label}: ${unclear} ô có dạng "1.234" không rõ là dấu thập phân hay hàng nghìn, hãy xem lại bảng.`)
  return { rows: clean, ok: !problems.length }
}

function groupTanks(rows) {
  const byCode = new Map()
  for (const r of rows) {
    if (!byCode.has(r.code)) byCode.set(r.code, { code: r.code, name: '', type: r.type, offset: null, rows: [] })
    const tank = byCode.get(r.code)
    tank.name ||= r.name
    tank.offset ??= r.offset
    tank.rows.push(r)
  }
  const tanks = [...byCode.values()]
  for (const t of tanks) {
    t.rows.sort((a, b) => a.sounding - b.sounding)
    // Bảng chung có thể có cột trim mà két này không dùng
    t.trims = trimsOf(t.rows).filter((x) => t.rows.some((r) => r[trimColumn(x).key] !== null))
  }
  return tanks
}

/** Mỗi két dùng cột Volume, hoặc từ 2 cột trim trở lên */
function checkVolumes(t, errors, missing) {
  const where = `Két ${t.code}`
  if (t.trims.length && t.rows.some((r) => r.volume !== null)) return errors.push(`${where}: có cả cột Volume và cột trim, chỉ dùng một kiểu.`)
  if (t.trims.length === 1) return missing.push(`${where}: cần ít nhất 2 cột trim, hoặc dùng cột Volume`)
  const columns = t.trims.length ? t.trims.map(trimColumn) : [{ key: 'volume', label: 'Volume' }]
  for (const c of columns) {
    const gap = t.rows.find((r) => r[c.key] === null)
    if (gap) return missing.push(`${where}: ${c.label} ở sounding ${gap.sounding}`)
  }
  for (const c of columns) {
    if (t.rows.some((r, i) => i && r[c.key] < t.rows[i - 1][c.key])) return errors.push(`${where}: ${c.label} phải tăng dần theo sounding.`)
    if (t.rows.at(-1)[c.key] <= 0) return errors.push(`${where}: thể tích lớn nhất phải lớn hơn 0.`)
  }
}

const STANDARD = 1.025 // máy tính Draft Survey dùng bảng ở tỷ trọng này
const exact = (n) => Number(n.toFixed(4))

/** Bảng két theo trim ở dạng máy tính dùng: trim tăng dần, (+) là chúi lái */
function trimTableOf(t, sign) {
  if (!t.trims.length) return null
  const columns = t.trims.map((x) => ({ key: trimColumn(x).key, x: x * sign || 0 })).sort((a, b) => a.x - b.x)
  return { trimValues: columns.map((c) => c.x), trimTable: t.rows.map((r) => ({ sounding: r.sounding, vols: columns.map((c) => r[c.key]) })) }
}

/** Két ở dạng máy tính dùng */
function buildTanks(tanks, trimRef) {
  const tables = tanks.map((t) => trimTableOf(t, trimRef === 'fwd' ? -1 : 1))
  // Két có bảng trim: calibration chỉ cho biết sounding lớn nhất, thể tích luôn tra từ trimTable
  const evenKeel = (table) => table.trimTable.map((r) => ({ sounding: r.sounding, volume: interpolateTankTrimTable(table, r.sounding, 0).value }))
  const text = tanksToText(tanks.map((t, i) => ({
    code: t.code, name: t.name || t.code, category: t.type, pipeOffsetFromMid: t.offset, calibration: tables[i] ? evenKeel(tables[i]) : t.rows,
  })))
  return parseTankText(text).tanks.map((t, i) => ({ ...t, ...tables[i], noPipe: !tables[i] && tanks[i].offset === null }))
}

/** Đổi bảng của tàu sang dạng máy tính dùng: tỷ trọng 1.025 và LCF từ giữa tàu. Đây là phép đổi chính xác, không ước tính */
function toEngine(f, hydro, tanks) {
  const k = STANDARD / f.hydroDensity
  const rows = hydro.map((r) => ({
    ...r,
    displacement: exact(r.displacement * k),
    tpc: exact(r.tpc * k),
    mtc: exact(r.mtc * k),
    lcf: f.lcfRef === 'ap' ? exact(f.lbp / 2 - r.lcf) : r.lcf,
  }))
  return { fields: f, rows, tanks }
}

/** Giữ kết quả của lần gọi gần nhất: gõ một ô thông số thì không phải xử lý lại bảng hàng nghìn dòng */
function remember(fn) {
  let args = null
  let result
  return (...now) => {
    if (!args || now.some((x, i) => x !== args[i])) [args, result] = [now, fn(...now)]
    return result
  }
}

/**
 * Kiểm tra và dựng các két. usable: tra và tính được.
 * drawable: vẽ và nhập số đo được, dù chưa biết trim dương là chúi lái hay chúi mũi
 */
const checkTanks = remember((source, trimRef) => {
  const errors = []
  const missing = []
  const warnings = []
  const table = cleanTable(TABLES.tanks, source, errors, warnings)
  const tanks = table.ok ? groupTanks(table.rows) : []
  if (!table.rows.length) missing.push('Bảng két')
  const good = []
  for (const t of tanks) {
    const where = `Két ${t.code}`
    const before = errors.length + missing.length
    if (t.rows.some((r) => r.type !== t.type)) errors.push(`${where}: có nhiều loại khác nhau.`)
    else if (t.rows.some((r, i) => i && r.sounding === t.rows[i - 1].sounding)) errors.push(`${where}: có dòng sounding bị trùng.`)
    else if (t.rows.length < 2) missing.push(`${where}: cần ít nhất 2 dòng dung tích`)
    else if (t.rows[0].sounding !== 0) missing.push(`${where}: dòng sounding 0`)
    else checkVolumes(t, errors, missing)
    if (errors.length + missing.length === before) good.push(t)
  }
  if (!trimRef && tanks.some((t) => t.trims.length)) missing.push('Trim dương trong bảng két là chúi lái hay chúi mũi')
  const drawable = buildTanks(good, trimRef)
  return { errors, missing, warnings, count: tanks.length, drawable, usable: trimRef ? drawable : drawable.filter((t) => !t.trimTable) }
})
const cleanHydro = remember((source) => {
  const errors = []
  const warnings = []
  return { ...cleanTable(TABLES.hydro, source, errors, warnings), errors, warnings }
})

/**
 * engine là null khi hồ sơ còn lỗi hoặc còn thiếu.
 * lookup là các bảng tra được ngay, kể cả khi hồ sơ chưa đủ: { fields, hydro, tanks, waiting }; hydro giữ đúng số trong bảng của tàu
 */
export function validateShip(form) {
  const errors = []
  const missing = []
  const warnings = []
  const v = {}
  for (const f of ALL_FIELDS) {
    const raw = form.fields[f.key]
    if (isBlank(raw)) {
      v[f.key] = f.text ? '' : null
      if (f.req) missing.push(f.label)
    } else if (f.text) v[f.key] = String(raw).trim()
    else if (f.options) {
      v[f.key] = f.options.some((o) => o.value === raw) ? raw : null
      if (!v[f.key]) errors.push(`${f.label}: "${raw}" không hợp lệ.`)
    } else {
      const n = parseNumber(raw, f.big)
      v[f.key] = n
      if (n === null) errors.push(`${f.label}: "${raw}" không phải là số.`)
      else if (n < f.min || n > f.max) errors.push(`${f.label}: ${n} nằm ngoài khoảng ${f.min} đến ${f.max} ${f.unit}. Kiểm tra lại đơn vị.`)
    }
  }
  if (v.imo) {
    v.imo = v.imo.replace(/^IMO[\s.:-]*/i, '').replace(/\s/g, '')
    const problem = imoProblem(v.imo)
    if (problem) errors.push(problem)
  }
  if (v.lbp !== null && v.breadth !== null && v.breadth >= v.lbp) errors.push('Chiều rộng tàu phải nhỏ hơn LBP.')
  if (v.lbp !== null && v.dF !== null && v.dA !== null && v.lbp - v.dF - v.dA < v.lbp / 2) errors.push('lF và lA quá lớn so với LBP.')

  const hydro = cleanHydro(form.tables.hydro)
  errors.push(...hydro.errors)
  warnings.push(...hydro.warnings)
  let hydroReady = false
  if (!hydro.rows.length) missing.push('Bảng thủy tĩnh')
  else if (hydro.ok) {
    hydro.rows.sort((a, b) => a.draft - b.draft)
    const problems = parseHydroText(hydroToText(hydro.rows)).errors
    hydroReady = !problems.length
    errors.push(...problems)
    const maxLcf = Math.max(...hydro.rows.map((r) => Math.abs(r.lcf)))
    if (v.lbp && v.lcfRef && maxLcf > (v.lcfRef === 'ap' ? v.lbp : v.lbp / 2)) errors.push('Bảng thủy tĩnh: LCF vượt ra ngoài thân tàu. Kiểm tra lại mục "LCF trong bảng đo từ đâu".')
    if (v.lbp && v.lcfRef === 'ap' && hydro.rows.some((r) => r.lcf < v.lbp * 0.25)) errors.push('Bảng thủy tĩnh: LCF tính từ AP phải gần giữa tàu. Có thể bảng này đo từ giữa tàu.')
    const b = v.summerDraft === null ? -1 : hydro.rows.findIndex((r) => r.draft >= v.summerDraft)
    if (b > 0 && v.dwt !== null && v.lightship !== null) {
      const [lo, hi] = [hydro.rows[b - 1], hydro.rows[b]]
      const disp = lo.displacement + ((v.summerDraft - lo.draft) / (hi.draft - lo.draft)) * (hi.displacement - lo.displacement)
      const sum = v.dwt + v.lightship
      if (Math.abs(disp - sum) / sum > 0.02) warnings.push(`DWT + Lightship là ${fmt(sum, 0)} MT nhưng bảng thủy tĩnh ở mớn mùa hè cho ${fmt(disp, 0)} MT. Kiểm tra lại số liệu.`)
    }
  }

  const part = checkTanks(form.tables.tanks, v.trimRef)
  errors.push(...part.errors)
  missing.push(...part.missing)
  warnings.push(...part.warnings)
  const engine = errors.length || missing.length ? null : toEngine(v, hydro.rows, part.usable)
  const lookup = { fields: v, hydro: hydroReady ? hydro.rows : null, tanks: part.usable, drawable: part.drawable, waiting: part.count - part.usable.length }
  return { errors, missing, warnings, engine, lookup }
}
