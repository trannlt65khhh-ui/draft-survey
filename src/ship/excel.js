/** Đọc và ghi hồ sơ tàu bằng tệp Excel. Thư viện xlsx chỉ tải khi cần dùng. */
import { ALL_FIELDS, TABLES, columnTitle, columnsOf, isBlankRow, numberReader, trimColumn } from './schema'

const loadXLSX = () => import('xlsx')
const MAX_FILE = 20 * 1024 * 1024

const text = (v) => String(v ?? '').trim()
const norm = (v) =>
  text(v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '')

// ---------- Đơn vị ----------

const UNITS = {
  m: ['m', 'met', 'meter', 'meters', 'metre', 'metres'],
  mm: ['mm'],
  MT: ['mt', 't', 'ton', 'tonne', 'tonnes', 'tons', 'tan'],
  'MT/cm': ['mtcm', 'tcm', 'tonnescm', 'tpercm', 'tonscm'],
  'MT.m/cm': ['mtmcm', 'tmcm', 'mtm', 'tm', 'tonnesmcm'],
  'm³': ['m3', 'cbm', 'cum'],
  't/m³': ['tm3', 'mtm3', 'kgl'],
}
const KNOWN_UNITS = new Set([...Object.values(UNITS).flat(), 'cm', 'ft', 'feet', 'in', 'inch', 'lt', 'kg', 'l', 'litre', 'litres', 'bbl', 'kl', 'kgm3', 'ft3', 'cuft', 'cft', 'tpi', 'tin'])
/** 'ok' | 'wrong' | 'none' */
function checkUnit(found, wanted) {
  const u = norm(found)
  if (!wanted || !u || !KNOWN_UNITS.has(u)) return 'none'
  return UNITS[wanted].includes(u) ? 'ok' : 'wrong'
}
const splitHeader = (cell) => {
  const m = text(cell).match(/^(.*?)\s*[([]([^)\]]*)[)\]]\s*$/)
  return m ? { name: norm(m[1]), full: norm(cell), unit: m[2] } : { name: norm(cell), full: norm(cell), unit: '' }
}

// ---------- Đọc bảng ----------

const HEADER_ALIASES = {
  draft: ['draft', 'draught', 'meandraft', 'mon', 'monnuoc'],
  displacement: ['displacement', 'displ', 'disp', 'displacementsw', 'dispsw', 'luonggiannuoc', 'luongchiemnuoc'],
  tpc: ['tpc'],
  lcf: ['lcf', 'lcffrommidship', 'lcffromap', 'lcfmid', 'lcfap'],
  mtc: ['mtc', 'mct', 'mctc', 'mct1cm', 'mtc1cm'],
  kb: ['kb', 'vcb'],
  kmt: ['kmt', 'tkm'],
  code: ['maket', 'tankcode', 'tankno', 'tank', 'code', 'ket', 'ma'],
  name: ['tenket', 'tankname', 'name', 'description'],
  type: ['loai', 'loaiket', 'type', 'category'],
  sounding: ['sounding', 'soundingdepth', 'sound', 'dosau', 'sodo'],
  volume: ['volume', 'vol', 'capacity', 'thetich', 'dungtich'],
  offset: ['vitriongdo', 'pipeoffset', 'pipeoffsetfrommid', 'soundingpipeoffset'],
}

const ascii = (v) => text(v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[−–]/g, '-').toLowerCase()
// Bảng ghi "Heel 0°" là bảng khi tàu không nghiêng, vẫn dùng được
const UPRIGHT = /\b(?:heel|list|nghieng)\W*0(?:[.,]0+)?(?![\d.,])\s*(?:°|deg\w*)?/g
const notMetres = (t) => /°|\bdeg|\btrim\W*do\W*$|\bheel|\bnghieng/.test(t.replace(UPRIGHT, ''))
const SIDED = /^[+-]?\s*\d[\d.,]*\s*(°|deg|do\b|m?\s*(by\s+)?(stern|head|aft|fwd))/
const TRIM_CELL = /^(?:(?:volume|vol\.?|the tich)\s*)?(?:(?:tai|at)\s*)?(?:(?:do\s+)?(?:chui|trim)\s*)?[:=]?\s*([+-]?\s*\d+(?:[.,]\d+)?)\s*(?:m|met|metres?|meters?)?\s*(?:[([]([^)\]]*)[)\]])?$/

/** Ô tiêu đề là độ chúi bằng mét: { x, unit, plain }. { bad } nếu nói đến trim mà không hiểu, null nếu không phải cột trim */
function trimCell(cell) {
  if (typeof cell === 'number') return Math.abs(cell) <= 15 ? { x: cell, unit: '', plain: true } : null
  const t = ascii(cell)
  if (!/\d/.test(t.replace(/m3/g, ''))) return null
  const worded = /\btrim|\bchui\b/.test(t)
  const m = t.match(TRIM_CELL)
  if (!m || notMetres(t)) return worded || SIDED.test(t) ? { bad: true } : null
  const x = Number(m[1].replace(/\s/g, '').replace(',', '.'))
  const unit = m[2] && norm(m[2]) !== 'm' ? m[2] : ''
  if (Math.abs(x) > 15 || (unit && !KNOWN_UNITS.has(norm(unit)))) return worded ? { bad: true } : null
  return { x, unit, plain: !worded }
}

/** Các cột trim của bảng két, ở ngay dòng tiêu đề hoặc một, hai dòng dưới nó */
function findTrims(rows, index, map) {
  if (!map.sounding) return null
  const used = new Set(Object.entries(map).filter(([k]) => k !== 'volume').map(([, m]) => m.col))
  for (let at = index; at <= index + 2 && at < rows.length; at++) {
    if (at > index && /\d/.test(text(rows[at][map.sounding.col]))) break // đã tới dòng số liệu
    const cells = rows[at].flatMap((cell, col) => {
      const c = used.has(col) ? null : trimCell(cell)
      return c ? [{ ...c, col }] : []
    })
    const columns = cells.filter((c) => !c.bad).sort((a, b) => a.x - b.x)
    if (columns.length < 2 && !cells.some((c) => c.bad || !c.plain)) continue
    const near = rows.slice(Math.max(0, index - 2), at + 1).flat().map(ascii)
    return { at, columns, bad: cells.some((c) => c.bad) || near.some(notMetres) }
  }
  return null
}

function findHeader(rows, columns) {
  let best = null
  rows.slice(0, 40).forEach((cells, index) => {
    const map = {}
    cells.forEach((cell, col) => {
      if (typeof cell !== 'string') return
      const h = splitHeader(cell)
      const c = columns.find((x) => !(x.key in map) && (HEADER_ALIASES[x.key].includes(h.name) || HEADER_ALIASES[x.key].includes(h.full)))
      if (c) map[c.key] = { col, unit: h.unit }
    })
    const trims = findTrims(rows, index, map)
    const count = Object.keys(map).length + (trims ? 1 : 0)
    if (count >= 2 && (!best || count > best.count)) best = { index, map, count, trims }
  })
  return best
}

function readTable(def, rows, sheetName) {
  const problems = []
  const notes = []
  const header = findHeader(rows, def.columns)
  if (!header) return { rows: [], problems: ['Không tìm thấy dòng tiêu đề cột.'], notes }
  const { map, trims } = header
  if (trims?.bad) {
    return { rows: [], problems: ['Không hiểu tiêu đề các cột trim. Mỗi cột cần ghi độ chúi bằng mét, có dấu âm dương, ví dụ -1, 0, 1. Bảng theo độ (°) hoặc theo độ nghiêng chưa dùng được.'], notes }
  }
  const columns = [...def.columns]
  if (trims) {
    if (trims.columns.some((c, i) => i && c.x === trims.columns[i - 1].x)) problems.push('Có hai cột trim giống nhau.')
    // "Volume" đứng trên hàng số trim chỉ là tiêu đề nhóm
    if (map.volume && (trims.at > header.index || trims.columns.some((c) => c.col === map.volume.col))) delete map.volume
    for (const c of trims.columns) {
      const column = trimColumn(c.x)
      columns.push(column)
      map[column.key] = { col: c.col, unit: c.unit }
    }
    notes.push(`Có ${trims.columns.length} cột thể tích theo trim: ${trims.columns.map((c) => c.x).join('; ')} m.`)
  }
  let start = (trims?.at ?? header.index) + 1
  // Đơn vị có thể nằm ở dòng ngay dưới tiêu đề
  const below = rows[start] || []
  if (!below.some((c) => typeof c === 'number') && below.some((c) => KNOWN_UNITS.has(norm(c)))) {
    for (const m of Object.values(map)) m.unit ||= text(below[m.col])
    start++
  }
  const isTank = def.key === 'tanks'
  const sheetType = isTank && !map.type ? typeFromName(sheetName) : ''
  const absent = def.columns.filter((c) => (c.req || (c.key === 'volume' && !trims)) && !(c.key in map) && c.key !== 'code' && !(c.key === 'type' && sheetType))
  if (absent.length) problems.push(`Thiếu cột: ${absent.map((c) => c.label).join(', ')}.`)
  const noUnit = []
  for (const c of columns) {
    if (!(c.key in map) || !c.unit) continue
    const state = checkUnit(map[c.key].unit, c.unit)
    if (state === 'wrong') problems.push(`Cột ${c.label} dùng đơn vị "${map[c.key].unit}", cần ${c.unit}. Hãy đổi đơn vị trong tệp rồi tải lại.`)
    else if (state === 'none' && c.trim === undefined) noUnit.push(`${c.label} (${c.unit})`)
    else if (state === 'none' && c.trim === trims.columns[0].x) noUnit.push(`thể tích ở các cột trim (${c.unit})`)
  }
  if (noUnit.length) notes.push(`Tệp không ghi đơn vị, đang hiểu là: ${noUnit.join(', ')}.`)
  if (sheetType) notes.push(`Không có cột Loại, đang hiểu cả bảng là két ${sheetType} theo tên "${sheetName}".`)
  if (isTank && !map.code) notes.push(`Không có cột mã két, đang dùng tên sheet "${sheetName}" làm mã két.`)

  const body = rows.slice(start)
  const nums = columns.filter((c) => c.num && map[c.key])
  const vital = columns.filter((c) => c.num && (c.req || c.key === 'volume' || c.trim !== undefined))
  const read = numberReader(body.flatMap((r) => nums.map((c) => r[map[c.key].col])))
  const out = []
  let skipped = 0
  let last = {}
  for (const cells of body) {
    if (cells.every((c) => text(c) === '')) continue
    const row = Object.fromEntries(columns.map((c) => [c.key, '']))
    for (const c of columns) {
      if (!map[c.key]) continue
      const raw = cells[map[c.key].col]
      row[c.key] = c.num ? read(typeof raw === 'string' ? raw.trim() : raw ?? '') : text(raw)
    }
    // Dòng ghi chú hoặc tiêu đề nhóm: không có số nào ở các cột bắt buộc
    if (vital.every((c) => typeof row[c.key] !== 'number' && !/\d/.test(row[c.key]))) {
      if (isTank && row.code) last = { code: row.code, name: row.name, type: row.type }
      skipped++
      continue
    }
    if (isTank) {
      if (!map.code) row.code = sheetName
      else if (!row.code && last.code) Object.assign(row, { code: last.code, name: row.name || last.name, type: row.type || last.type })
      row.type ||= sheetType
      last = { code: row.code, name: row.name, type: row.type }
    }
    out.push(row)
  }
  if (skipped) notes.push(`Bỏ qua ${skipped} dòng không có số liệu.`)
  if (!out.length && !problems.length) notes.push('Sheet này chưa có dòng số liệu nào.')
  return { rows: out, problems, notes }
}

const FIELD_NAMES = new Map(
  ALL_FIELDS.flatMap((f) => [f.key, f.label, f.en, `${f.label} ${f.en}`, ...(f.aliases || [])].map((a) => [norm(a), f]))
)

function readInfo(rows) {
  const fields = {}
  const problems = []
  const head = rows.findIndex((r) => r.some((c) => norm(c) === 'giatri'))
  const own = head >= 0 ? { value: rows[head].findIndex((c) => norm(c) === 'giatri'), unit: rows[head].findIndex((c) => norm(c) === 'donvi') } : null
  for (const cells of rows.slice(head + 1)) {
    const at = cells.findIndex((c) => typeof c === 'string' && (FIELD_NAMES.has(splitHeader(c).name) || FIELD_NAMES.has(splitHeader(c).full)))
    if (at < 0) continue
    const h = splitHeader(cells[at])
    const f = FIELD_NAMES.get(h.full) || FIELD_NAMES.get(h.name)
    const col = own ? own.value : cells.findIndex((c, i) => i > at && text(c).replace(/^:$/, '') !== '')
    let value = col >= 0 ? cells[col] : ''
    if (typeof value === 'string') value = value.trim()
    if (value === '' || value === undefined || (!own && KNOWN_UNITS.has(norm(value)) && typeof value === 'string')) continue
    if (f.key in fields) continue
    let unit = own ? cells[own.unit] : h.unit || cells[col + 1]
    if (f.unit && typeof value === 'string') {
      const m = value.match(/^([-−]?[\d.,\s]+?)\s*([^\d.,\s].*)$/) // "182.5 m"
      if (m) { value = m[1].trim(); unit = m[2] }
    }
    if (checkUnit(unit, f.unit) === 'wrong') {
      problems.push(`${f.label} dùng đơn vị "${text(unit)}", cần ${f.unit}. Trường này không được lấy.`)
      continue
    }
    if (f.options) value = f.options.find((o) => o.value === value || norm(o.label) === norm(value))?.value ?? value
    fields[f.key] = f.text ? text(value) : value
  }
  return { fields, count: Object.keys(fields).length, problems, notes: [] }
}

/** Loại két suy từ tên sheet hoặc tên tệp, dùng khi bảng không có cột Loại */
function typeFromName(name) {
  const n = norm(name)
  if (/ballast|wbt|nuocdan|dan|^bw/.test(n)) return 'BW'
  if (/fresh|nuocngot|fwt|^fw/.test(n)) return 'FW'
  if (/diesel|mdo|mgo|^do/.test(n)) return 'DO'
  if (/lub|daunhon|^lo/.test(n)) return 'LO'
  if (/fuel|hfo|fot|dau|^fo/.test(n)) return 'FO'
  return ''
}

const has = (def, rows, keys) => {
  const h = findHeader(rows, def.columns)
  return Boolean(h && keys.every((k) => h.map[k] || (k === 'volume' && h.trims)))
}
function kindOf({ name, rows }) {
  if (norm(name) === 'ghichu') return null
  if (has(TABLES.hydro, rows, ['draft', 'displacement'])) return 'hydro'
  if (has(TABLES.tanks, rows, ['sounding', 'volume'])) return 'tanks'
  return readInfo(rows).count >= 2 ? 'info' : null
}

async function readSheets(file) {
  if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name)) throw new Error(`${file.name}: chỉ nhận tệp Excel (.xlsx, .xlsm, .xls) hoặc .csv.`)
  if (file.size > MAX_FILE) throw new Error(`${file.name}: tệp lớn hơn 20 MB.`)
  const XLSX = await loadXLSX()
  const csv = /\.csv$/i.test(file.name)
  let wb
  try {
    const buffer = await file.arrayBuffer()
    // CSV đọc dạng chữ thô, để dấu phẩy thập phân không bị thư viện hiểu sai
    wb = csv ? XLSX.read(new TextDecoder().decode(buffer), { type: 'string', raw: true }) : XLSX.read(buffer)
  } catch {
    throw new Error(`${file.name}: không đọc được. Tệp có thể bị hỏng hoặc được đặt mật khẩu.`)
  }
  return wb.SheetNames.map((name) => ({
    file: file.name,
    name: csv ? file.name.replace(/\.csv$/i, '') : name,
    rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false }),
  })).filter((s) => s.rows.length)
}

const NEEDED = {
  hydro: 'Draft, Displacement, TPC, LCF, MTC',
  tanks: 'Mã két, Loại, Sounding, Volume (hoặc các cột trim)',
}

/**
 * Đọc các tệp và tự nhận từng sheet là thông số tàu, bảng thủy tĩnh hay bảng két.
 * only: chỉ lấy một loại bảng. Trả về { fields, tables, report }; bảng có lỗi thì không được lấy.
 */
export async function readShipFiles(files, only = null) {
  const out = { fields: {}, tables: {}, report: [] }
  for (const file of files) {
    for (const sheet of await readSheets(file)) {
      const kind = kindOf(sheet)
      const where = `${sheet.file}, sheet "${sheet.name}"`
      if (!kind || (only && kind !== only)) {
        if (norm(sheet.name) !== 'ghichu') out.report.push({ type: 'skip', text: `${where}: bỏ qua, ${kind ? 'không phải loại bảng đang tải' : 'không nhận ra dữ liệu'}.` })
        continue
      }
      const r = kind === 'info' ? readInfo(sheet.rows) : readTable(TABLES[kind], sheet.rows, sheet.name)
      const label = kind === 'info' ? `${r.count} thông số tàu` : `${TABLES[kind].label}, ${r.rows.length} dòng`
      if (kind === 'info') Object.assign(out.fields, r.fields)
      else if (!r.problems.length && r.rows.length) out.tables[kind] = [...(out.tables[kind] || []), ...r.rows]
      const bad = r.problems.length > 0
      out.report.push({ type: bad ? 'error' : 'ok', text: `${where}: ${bad ? r.problems.join(' ') : `đã đọc ${label}.`} ${r.notes.join(' ')}`.trim() })
    }
  }
  if (only && !out.tables[only] && !out.report.some((x) => x.type === 'error')) {
    out.report.push({ type: 'error', text: `Không tìm thấy ${TABLES[only].label.toLowerCase()}. Bảng cần có dòng tiêu đề với các cột: ${NEEDED[only]}.` })
  }
  return out
}

// ---------- Ghi tệp ----------

const tableSheet = (def, rows) => {
  const columns = columnsOf(def, rows)
  return [columns.map(columnTitle), ...rows.filter((r) => !isBlankRow(r)).map((r) => columns.map((c) => r[c.key] ?? ''))]
}

const GUIDE = [
  ['Cách ghi bảng két (sheet Bang ket)'],
  ['Mỗi dòng là một mức sounding của một két. Bảng của mỗi két phải bắt đầu từ sounding 0.'],
  ['Kiểu 1, két có một cột thể tích: ghi vào cột Volume. Vị trí ống đo có thể để trống.'],
  ['Kiểu 2, két có thể tích theo độ chúi: để trống cột Volume, thêm cho mỗi độ chúi một cột ở bên phải.'],
  ['Tiêu đề cột trim là số mét có dấu, ví dụ:'],
  ['Mã két', 'Tên két', 'Loại', 'Sounding (m)', 'Trim -1', 'Trim 0', 'Trim 1'],
  ['Rồi ghi ở sheet Thong so: trim dương trong bảng két là chúi lái hay chúi mũi.'],
  ['Trong một tàu, két này dùng kiểu 1 và két khác dùng kiểu 2 được.'],
]

/** Tệp hồ sơ tàu: tải lên lại được bằng cách 2. Hồ sơ trống cho ra tệp mẫu để điền */
export const shipSheets = ({ fields, tables }) => [
  ['Thong so', [
    ['Mục', 'Tên tiếng Anh', 'Giá trị', 'Đơn vị', 'Ghi chú'],
    ...ALL_FIELDS.map((f) => [
      f.label, f.en, f.options ? f.options.find((o) => o.value === fields[f.key])?.label ?? '' : fields[f.key] ?? '', f.unit || '',
      f.options ? `Chọn một: ${f.options.map((o) => o.label).join(' / ')}${f.hint ? `. ${f.hint}` : ''}` : f.hint || (f.req ? 'Bắt buộc' : ''),
    ]),
  ]],
  ...Object.values(TABLES).map((t) => [t.sheet, tableSheet(t, tables[t.key])]),
  ['Ghi chu', GUIDE],
]

const safeName = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^a-zA-Z0-9-]+/g, '_')

export async function downloadSheets(sheets, fileName) {
  const XLSX = await loadXLSX()
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(rows)
    const width = Math.max(...rows.map((r) => r.length))
    ws['!cols'] = Array.from({ length: width }, (_, i) => ({ wch: Math.min(46, Math.max(10, ...rows.slice(0, 200).map((r) => text(r[i]).length + 2))) }))
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  XLSX.writeFile(wb, `${safeName(fileName)}.xlsx`, { compression: true })
}
