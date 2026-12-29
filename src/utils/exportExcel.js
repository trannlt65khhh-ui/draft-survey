/**
 * Xuất báo cáo Khảo sát Mớn nước sang Excel (.xlsx) gồm 5 sheet:
 *   1. "Du lieu dau vao"   — Thông số tàu, 6 mớn nước, tỷ trọng và số đo các két
 *   2. "Du lieu tinh toan" — Toàn bộ bước tính bằng công thức Excel sống + mô tả công thức + nguồn rõ ràng
 *   3. "Bang ket qua"      — Biên bản tổng hợp kết quả cuối cùng, so sánh B/L, cảnh báo và chữ ký
 *   4. "Bang thuy tinh"    — Toàn bộ bảng thủy tĩnh (Draft, Disp, TPC, LCF, MTC, KB, KMT) kèm đánh dấu vùng QM
 *   5. "Bang ket"          — Toàn bộ bảng dung tích (Sounding / Ullage → Volume) của tất cả các két
 *
 * Thư viện xlsx chỉ được tải khi người dùng bấm Xuất Excel để không làm nặng bundle chính.
 */
import { fmt, round } from './draftCalc'
import { bracketRows } from './practiceSteps'

const loadXLSX = () => import('xlsx')
const IN_SHEET = 'Du lieu dau vao'
const CALC_SHEET = 'Du lieu tinh toan'
const OUT_SHEET = 'Bang ket qua'
const HYDRO_SHEET = 'Bang thuy tinh'
const TANK_SHEET = 'Bang ket'

const q = (sheet) => `'${sheet}'`
const fCell = (formula, value, z) => ({
  t: 'n',
  f: formula,
  v: Number.isFinite(Number(value)) ? Number(value) : 0,
  ...(z ? { z } : {}),
})
const fStrCell = (formula, value) => ({ t: 's', f: formula, v: String(value ?? '') })
const nCell = (value, z) => ({
  t: 'n',
  v: Number.isFinite(Number(value)) ? Number(value) : 0,
  ...(z ? { z } : {}),
})

function safeFileName(name) {
  return String(name || 'Tau')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
}

function makeSheet(aoa, colWidths, merges = []) {
  const ws = {}
  let maxR = aoa.length
  let maxC = 0
  aoa.forEach((row, r) => {
    if (!row) return
    if (row.length > maxC) maxC = row.length
    row.forEach((val, c) => {
      if (val === undefined || val === null || val === '') return
      const addr = encodeCell(r, c)
      if (typeof val === 'object' && ('v' in val || 'f' in val)) {
        ws[addr] = val
      } else if (typeof val === 'number' && Number.isFinite(val)) {
        ws[addr] = { t: 'n', v: val }
      } else if (typeof val === 'boolean') {
        ws[addr] = { t: 'b', v: val }
      } else {
        ws[addr] = { t: 's', v: String(val) }
      }
    })
  })
  ws['!ref'] = `A1:${encodeCell(Math.max(0, maxR - 1), Math.max(0, maxC - 1))}`
  if (colWidths?.length) ws['!cols'] = colWidths.map((wch) => ({ wch }))
  if (merges.length) ws['!merges'] = merges
  return ws
}

function encodeCol(c) {
  let s = ''
  let n = c
  do {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return s
}
const encodeCell = (r, c) => `${encodeCol(c)}${r + 1}`

function hydroBracketNote(hydroTable, draft, hydroSource) {
  if (!Array.isArray(hydroTable) || !hydroTable.length) return hydroSource
  const rows = bracketRows(hydroTable, draft)
  if (rows.length === 1) return `Tra trực tiếp mốc ${fmt(rows[0].draft, 2)} m (${hydroSource})`
  return `Nội suy tuyến tính giữa mớn ${fmt(rows[0].draft, 2)} m và ${fmt(rows[1].draft, 2)} m (${hydroSource})`
}

/** Công thức nội suy tuyến tính chuẩn Excel (INDEX + MATCH, tương thích Excel 2007–365 / Google Sheets / LibreOffice) */
function linearInterpFormula(qRef, xRange, yRange) {
  return `IF(${qRef}<=MIN(${xRange}),INDEX(${yRange},1),IF(${qRef}>=MAX(${xRange}),INDEX(${yRange},ROWS(${xRange})),INDEX(${yRange},MATCH(${qRef},${xRange},1))+(${qRef}-INDEX(${xRange},MATCH(${qRef},${xRange},1)))/(INDEX(${xRange},MATCH(${qRef},${xRange},1)+1)-INDEX(${xRange},MATCH(${qRef},${xRange},1)))*(INDEX(${yRange},MATCH(${qRef},${xRange},1)+1)-INDEX(${yRange},MATCH(${qRef},${xRange},1)))))`
}

function oilTempSource(tank, reading) {
  const hasVcf = reading?.vcf !== '' && reading?.vcf != null && Number.isFinite(Number(reading.vcf))
  if (hasVcf || (tank.defaultVCF !== undefined && tank.defaultVCF !== null)) {
    return 'Dùng trực tiếp VCF đã nhập: ρ_eff = SG15 × VCF'
  }
  if (tank.category === 'BW' || tank.category === 'FW' || tank.category === 'OT') {
    return 'Nước / khác: không hiệu chỉnh giãn nở nhiệt (ρ_eff = SG)'
  }
  const beta = tank.category === 'FO' ? '0.00064' : tank.category === 'LO' ? '0.00068' : '0.00083'
  return `Gần đúng ASTM Table 54 (β=${beta}/°C): ρ_eff = SG15 - β×(T - 15)`
}

export function buildDraftSurveyWorkbookData({
  vessel,
  initialStage,
  finalStage,
  initialCalc,
  finalCalc,
  summary,
  tanks,
  hydroTable,
  isCustomShip = false,
  hydroEstimated = false,
  referenceOnly = false,
}) {
  const vesselSource = isCustomShip
    ? 'Hồ sơ tàu người dùng nhập / tải từ tệp'
    : 'Dữ liệu mẫu luyện tập (src/data/scenarios.js)'
  const hydroSource = hydroEstimated
    ? 'Bảng thủy tĩnh ước tính (chỉ để luyện tập)'
    : isCustomShip
      ? 'Bảng thủy tĩnh người dùng nhập / tải từ tệp'
      : 'Bảng thủy tĩnh giả định ~2.500 TEU (src/data/hydrostaticData.js)'
  const tankSource = isCustomShip
    ? 'Bảng dung tích két người dùng nhập / tải từ tệp'
    : 'Bảng dung tích 15 két giả định (src/data/tankData.js)'
  const readingSource = isCustomShip
    ? 'Số đo thực tế người dùng nhập'
    : 'Số đo mô phỏng mẫu (src/data/scenarios.js) / chỉnh trên giao diện'

  const lcfSignVal = vessel.lcfConvention === 'fwd' ? -1 : 1
  const lcfConvText =
    vessel.lcfConvention === 'fwd'
      ? 'LCF (+) về phía Mũi / (-) về phía Lái (từ Midship)'
      : 'LCF (+) về phía Lái / (-) về phía Mũi (từ Midship)'

  // Tính trước vị trí các dòng trong sheet "Bang thuy tinh" và "Bang ket"
  // để gắn công thức nội suy tuyến tính Excel sống (INDEX/MATCH) ở sheet "Du lieu tinh toan"
  const sortedHydro = [...(hydroTable || [])].sort((a, b) => a.draft - b.draft)
  const hydroStartRow = 5
  const hydroEndRow = hydroStartRow + Math.max(0, sortedHydro.length - 1)
  const hRef = (col) => `${q(HYDRO_SHEET)}!$${col}$${hydroStartRow}:$${col}$${hydroEndRow}`
  const hasHydroRange = sortedHydro.length >= 2

  const tankSliceMap = new Map()
  let nextTankRow = 5
  for (const tank of tanks) {
    const count = tank.trimTable && Array.isArray(tank.trimValues) ? tank.trimTable.length : (tank.calibration || []).length
    tankSliceMap.set(tank.id, { start: nextTankRow, end: nextTankRow + Math.max(0, count - 1), count })
    nextTankRow += count
  }

  // =========================================================================
  // SHEET 1: Du lieu dau vao
  // =========================================================================
  const inRows = []
  const pushIn = (row) => {
    inRows.push(row)
    return inRows.length // 1-indexed Excel row number
  }
  const inRef = { vessel: {}, init: {}, final: {} }

  pushIn(['DỮ LIỆU ĐẦU VÀO KHẢO SÁT MỚN NƯỚC (INPUT DATA)'])
  pushIn([`Nguồn tổng quan: ${vesselSource} | ${hydroSource} | ${tankSource}`])
  pushIn([])

  pushIn(['I. THÔNG TIN TÀU & THÔNG SỐ HÌNH HỌC'])
  pushIn(['Thông số', 'Giá trị', 'Đơn vị', 'Nguồn dữ liệu / Ghi chú'])
  const addVessel = (label, key, value, unit = '', note = vesselSource) => {
    const r = pushIn([label, value, unit, note])
    if (key) inRef.vessel[key] = `${q(IN_SHEET)}!B${r}`
  }
  addVessel('Tên tàu', 'name', vessel.name)
  addVessel('Loại tàu (Vessel Type)', 'vesselType', vessel.vesselType || '')
  addVessel('Số IMO', 'imo', vessel.imo)
  addVessel('Hô hiệu (Call Sign)', 'callSign', vessel.callSign || '')
  addVessel('Quốc tịch (Flag)', 'flag', vessel.flag)
  addVessel('Cảng đăng ký (Port of Registry)', 'portOfRegistry', vessel.portOfRegistry || '')
  addVessel('Năm đóng (Year Built)', 'yearBuilt', vessel.yearBuilt ? Number(vessel.yearBuilt) : '')
  addVessel('Cảng khảo sát', 'port', vessel.port)
  addVessel('Loại hàng', 'cargoType', vessel.cargoType)
  addVessel('Nghiệp vụ', 'operation', vessel.operation === 'loading' ? 'Xếp hàng' : 'Dỡ hàng')
  addVessel('Ngày khảo sát', 'surveyDate', vessel.surveyDate)
  addVessel('Giám định viên', 'surveyor', vessel.surveyor)
  addVessel('Thuyền trưởng', 'master', vessel.master)
  addVessel('Chiều dài toàn bộ (LOA)', 'loa', vessel.loa ? Number(vessel.loa) : '', 'm')
  addVessel('Chiều dài giữa 2 đường vuông góc (LBP)', 'lbp', Number(vessel.lbp) || 0, 'm')
  addVessel('Chiều rộng thiết kế (Breadth)', 'breadth', vessel.breadth ? Number(vessel.breadth) : '', 'm')
  addVessel('Chiều cao mạn (Depth)', 'depth', vessel.depth ? Number(vessel.depth) : '', 'm')
  addVessel('Mớn nước mùa hè (Summer Draft)', 'summerDraft', vessel.summerDraft ? Number(vessel.summerDraft) : '', 'm')
  addVessel('Tổng dung tích (Gross Tonnage - GT)', 'grossTonnage', vessel.grossTonnage ? Number(vessel.grossTonnage) : '', 'GT')
  addVessel('Dung tích ròng (Net Tonnage - NT)', 'netTonnage', vessel.netTonnage ? Number(vessel.netTonnage) : '', 'NT')
  addVessel('Trọng tải toàn phần (DWT)', 'dwt', vessel.dwt ? Number(vessel.dwt) : '', 'MT')
  addVessel('Trọng lượng tàu không (Lightship)', 'lightship', Number(vessel.lightship) || 0, 'MT')
  addVessel('Hằng số khai báo (Declared Constant)', 'declaredConstant', Number(vessel.declaredConstant) || 0, 'MT')
  addVessel('Khối lượng vận đơn (B/L)', 'blWeight', Number(vessel.blWeight) || 0, 'MT')
  addVessel('lF (từ FP → thước mũi, + sau FP)', 'dF', Number(vessel.dF) || 0, 'm')
  addVessel('lM (từ Midship → thước giữa, + về lái)', 'dM', Number(vessel.dM) || 0, 'm')
  addVessel('lA (từ AP → thước lái, + trước AP)', 'dA', Number(vessel.dA) || 0, 'm')
  addVessel('Quy ước dấu LCF', 'lcfConv', lcfConvText, '', 'Cấu hình bảng thủy tĩnh')
  addVessel('Hệ số dấu LCF (+1 aft / -1 fwd)', 'lcfSign', lcfSignVal, '', 'Tự động theo quy ước dấu LCF')
  addVessel('Tỷ trọng nước biển tiêu chuẩn', 'stdDensity', 1.025, 't/m³', 'Chuẩn quốc tế / UNECE')
  pushIn([])

  pushIn(['II. SỐ ĐO MỚN NƯỚC, TỶ TRỌNG & KHẤU TRỪ KHÁC'])
  pushIn(['Hạng mục', 'Ban đầu (Initial)', 'Cuối cùng (Final)', 'Đơn vị', 'Nguồn dữ liệu'])
  const addStageIn = (label, key, iVal, fVal, unit) => {
    const r = pushIn([label, iVal, fVal, unit, readingSource])
    inRef.init[key] = `${q(IN_SHEET)}!B${r}`
    inRef.final[key] = `${q(IN_SHEET)}!C${r}`
  }
  addStageIn('Thời điểm đo', 'timestamp', (initialStage?.timestamp || '').replace('T', ' '), (finalStage?.timestamp || '').replace('T', ' '), '')
  addStageIn('Tỷ trọng nước cảng (ρ)', 'dockDensity', Number(initialStage?.dockDensity ?? 1.025), Number(finalStage?.dockDensity ?? 1.025), 't/m³')
  addStageIn('Khấu trừ khác (Others / Slops)', 'otherDeductible', Number(initialStage?.otherDeductible ?? 0), Number(finalStage?.otherDeductible ?? 0), 'MT')
  addStageIn('Mớn Mũi Trái (FP)', 'fp', Number(initialStage?.drafts?.fp ?? 0), Number(finalStage?.drafts?.fp ?? 0), 'm')
  addStageIn('Mớn Mũi Phải (FS)', 'fs', Number(initialStage?.drafts?.fs ?? 0), Number(finalStage?.drafts?.fs ?? 0), 'm')
  addStageIn('Mớn Giữa Trái (MP)', 'mp', Number(initialStage?.drafts?.mp ?? 0), Number(finalStage?.drafts?.mp ?? 0), 'm')
  addStageIn('Mớn Giữa Phải (MS)', 'ms', Number(initialStage?.drafts?.ms ?? 0), Number(finalStage?.drafts?.ms ?? 0), 'm')
  addStageIn('Mớn Lái Trái (AP)', 'ap', Number(initialStage?.drafts?.ap ?? 0), Number(finalStage?.drafts?.ap ?? 0), 'm')
  addStageIn('Mớn Lái Phải (AS)', 'as', Number(initialStage?.drafts?.as ?? 0), Number(finalStage?.drafts?.as ?? 0), 'm')
  pushIn([])

  pushIn(['III. SỐ ĐO ĐẦU VÀO CÁC KÉT (SOUNDING / ULLAGE)'])
  pushIn([
    'Mã két',
    'Tên két',
    'Loại',
    'Kiểu đo (BĐ)',
    'Số đo BĐ (m)',
    'SG@15°C (BĐ)',
    'VCF (BĐ)',
    'T°C (BĐ)',
    'Kiểu đo (Cuối)',
    'Số đo Cuối (m)',
    'SG@15°C (Cuối)',
    'VCF (Cuối)',
    'T°C (Cuối)',
    'Nguồn dữ liệu',
  ])
  tanks.forEach((tank, i) => {
    const ri = initialCalc.tankResults[i]
    const rf = finalCalc.tankResults[i]
    pushIn([
      tank.code,
      tank.name,
      tank.category,
      ri?.mode === 'ullage' ? 'Ullage' : 'Sounding',
      nCell(ri?.rawVal ?? 0, '0.00'),
      nCell(ri?.sg15 ?? tank.defaultSG, '0.000'),
      ri?.vcf !== null && ri?.vcf !== undefined ? nCell(ri.vcf, '0.0000') : '—',
      nCell(ri?.temp ?? tank.defaultTemp, '0.0'),
      rf?.mode === 'ullage' ? 'Ullage' : 'Sounding',
      nCell(rf?.rawVal ?? 0, '0.00'),
      nCell(rf?.sg15 ?? tank.defaultSG, '0.000'),
      rf?.vcf !== null && rf?.vcf !== undefined ? nCell(rf.vcf, '0.0000') : '—',
      nCell(rf?.temp ?? tank.defaultTemp, '0.0'),
      readingSource,
    ])
  })

  // =========================================================================
  // SHEET 2: Du lieu tinh toan (live Excel formulas + human formulas + sources)
  // =========================================================================
  const calcRows = []
  const cRef = {}
  const pushCalc = (row) => {
    calcRows.push(row)
    return calcRows.length
  }

  pushCalc(['DỮ LIỆU TÍNH TOÁN CHI TIẾT, CÔNG THỨC & NGUỒN (CALCULATIONS)'])
  pushCalc(['Lưu ý: Các bước đại số đều gắn công thức Excel sống (=...). Các giá trị tra bảng thủy tĩnh và dung tích két ghi rõ 2 mốc nội suy & file/nguồn.'])
  pushCalc([])
  pushCalc(['STT', 'Nhóm', 'Chỉ tiêu', 'Đơn vị', 'Ban đầu (Initial)', 'Cuối cùng (Final)', 'Công thức tính cụ thể', 'Nguồn dữ liệu / Chuẩn công thức'])

  const addCalcRow = (stt, group, label, unit, initCell, finalCell, formulaText, sourceText, refKey) => {
    const r = pushCalc([stt, group, label, unit, initCell, finalCell, formulaText, sourceText])
    if (refKey) cRef[refKey] = { row: r, i: `${q(CALC_SHEET)}!E${r}`, f: `${q(CALC_SHEET)}!F${r}` }
    return r
  }

  const I = inRef.init
  const F = inRef.final
  const V = inRef.vessel

  // 1. Trung bình mớn nước & LBM
  addCalcRow(1, '1. Mớn trung bình', 'Mớn Mũi TB (F_mean)', 'm',
    fCell(`(${I.fp}+${I.fs})/2`, initialCalc.fwdMean, '0.000'),
    fCell(`(${F.fp}+${F.fs})/2`, finalCalc.fwdMean, '0.000'),
    '(FP + FS) / 2', 'Chuẩn UNECE Draft Survey (mớn TB hai mạn); số liệu từ "Du lieu dau vao"', 'fwdMean')
  addCalcRow(2, '1. Mớn trung bình', 'Mớn Giữa TB (M_mean)', 'm',
    fCell(`(${I.mp}+${I.ms})/2`, initialCalc.midMean, '0.000'),
    fCell(`(${F.mp}+${F.ms})/2`, finalCalc.midMean, '0.000'),
    '(MP + MS) / 2', 'Chuẩn UNECE Draft Survey (mớn TB hai mạn); số liệu từ "Du lieu dau vao"', 'midMean')
  addCalcRow(3, '1. Mớn trung bình', 'Mớn Lái TB (A_mean)', 'm',
    fCell(`(${I.ap}+${I.as})/2`, initialCalc.aftMean, '0.000'),
    fCell(`(${F.ap}+${F.as})/2`, finalCalc.aftMean, '0.000'),
    '(AP + AS) / 2', 'Chuẩn UNECE Draft Survey (mớn TB hai mạn); số liệu từ "Du lieu dau vao"', 'aftMean')
  addCalcRow(4, '1. Mớn trung bình', 'Độ nghiêng Giữa (Heel Mid)', 'm',
    fCell(`${I.mp}-${I.ms}`, initialCalc.heelMid, '+0.00;-0.00;0.00'),
    fCell(`${F.mp}-${F.ms}`, finalCalc.heelMid, '+0.00;-0.00;0.00'),
    'MP - MS  (+ nghiêng Trái, - nghiêng Phải)', 'Đánh giá cân bằng ngang; số liệu từ "Du lieu dau vao"', 'heelMid')
  addCalcRow(5, '1. Mớn trung bình', 'Khoảng cách giữa 2 thước mớn (LBM)', 'm',
    fCell(`MAX(1,${V.lbp}-${V.dF}-${V.dA})`, initialCalc.lbm, '0.00'),
    fCell(`MAX(1,${V.lbp}-${V.dF}-${V.dA})`, finalCalc.lbm, '0.00'),
    'LBP - lF - lA', 'Chuẩn UNECE Draft Survey; thông số tàu từ "Du lieu dau vao"', 'lbm')
  addCalcRow(6, '1. Mớn trung bình', 'Độ chúi biểu kiến (Apparent Trim)', 'm',
    fCell(`E${cRef.aftMean.row}-E${cRef.fwdMean.row}`, initialCalc.apparentTrim, '+0.000;-0.000;0.000'),
    fCell(`F${cRef.aftMean.row}-F${cRef.fwdMean.row}`, finalCalc.apparentTrim, '+0.000;-0.000;0.000'),
    'A_mean - F_mean  (+ chúi lái, - chúi mũi)', 'Chuẩn UNECE Draft Survey', 'apparentTrim')

  // 2. Hiệu chỉnh vuông góc & QM
  addCalcRow(7, '2. Đường vuông góc & QM', 'Hiệu chỉnh FP (Corr_F)', 'm',
    fCell(`-(${V.dF}*E${cRef.apparentTrim.row})/E${cRef.lbm.row}`, initialCalc.corrF, '+0.0000;-0.0000;0.0000'),
    fCell(`-(${V.dF}*F${cRef.apparentTrim.row})/F${cRef.lbm.row}`, finalCalc.corrF, '+0.0000;-0.0000;0.0000'),
    '-lF × Apparent Trim / LBM', 'Chuẩn UNECE Draft Survey (Stem/Forward correction)', 'corrF')
  addCalcRow(8, '2. Đường vuông góc & QM', 'Hiệu chỉnh Giữa (Corr_M)', 'm',
    fCell(`-(${V.dM}*E${cRef.apparentTrim.row})/E${cRef.lbm.row}`, initialCalc.corrM, '+0.0000;-0.0000;0.0000'),
    fCell(`-(${V.dM}*F${cRef.apparentTrim.row})/F${cRef.lbm.row}`, finalCalc.corrM, '+0.0000;-0.0000;0.0000'),
    '-lM × Apparent Trim / LBM', 'Chuẩn UNECE Draft Survey (Midship correction)', 'corrM')
  addCalcRow(9, '2. Đường vuông góc & QM', 'Hiệu chỉnh AP (Corr_A)', 'm',
    fCell(`(${V.dA}*E${cRef.apparentTrim.row})/E${cRef.lbm.row}`, initialCalc.corrA, '+0.0000;-0.0000;0.0000'),
    fCell(`(${V.dA}*F${cRef.apparentTrim.row})/F${cRef.lbm.row}`, finalCalc.corrA, '+0.0000;-0.0000;0.0000'),
    '+lA × Apparent Trim / LBM', 'Chuẩn UNECE Draft Survey (Stern/Aft correction)', 'corrA')
  addCalcRow(10, '2. Đường vuông góc & QM', 'Mớn Mũi tại FP (F_corr)', 'm',
    fCell(`E${cRef.fwdMean.row}+E${cRef.corrF.row}`, initialCalc.fwdCorr, '0.0000'),
    fCell(`F${cRef.fwdMean.row}+F${cRef.corrF.row}`, finalCalc.fwdCorr, '0.0000'),
    'F_mean + Corr_F', 'Chuẩn UNECE Draft Survey', 'fwdCorr')
  addCalcRow(11, '2. Đường vuông góc & QM', 'Mớn Giữa tại Midship (M_corr)', 'm',
    fCell(`E${cRef.midMean.row}+E${cRef.corrM.row}`, initialCalc.midCorr, '0.0000'),
    fCell(`F${cRef.midMean.row}+F${cRef.corrM.row}`, finalCalc.midCorr, '0.0000'),
    'M_mean + Corr_M', 'Chuẩn UNECE Draft Survey', 'midCorr')
  addCalcRow(12, '2. Đường vuông góc & QM', 'Mớn Lái tại AP (A_corr)', 'm',
    fCell(`E${cRef.aftMean.row}+E${cRef.corrA.row}`, initialCalc.aftCorr, '0.0000'),
    fCell(`F${cRef.aftMean.row}+F${cRef.corrA.row}`, finalCalc.aftCorr, '0.0000'),
    'A_mean + Corr_A', 'Chuẩn UNECE Draft Survey', 'aftCorr')
  addCalcRow(13, '2. Đường vuông góc & QM', 'Độ chúi thực (True Trim)', 'm',
    fCell(`E${cRef.aftCorr.row}-E${cRef.fwdCorr.row}`, initialCalc.trueTrim, '+0.0000;-0.0000;0.0000'),
    fCell(`F${cRef.aftCorr.row}-F${cRef.fwdCorr.row}`, finalCalc.trueTrim, '+0.0000;-0.0000;0.0000'),
    'A_corr - F_corr  (+ chúi lái, - chúi mũi)', 'Chuẩn UNECE Draft Survey', 'trueTrim')
  addCalcRow(14, '2. Đường vuông góc & QM', 'Độ võng / vồng (Hogging / Sagging)', 'm',
    fCell(`E${cRef.midCorr.row}-(E${cRef.fwdCorr.row}+E${cRef.aftCorr.row})/2`, initialCalc.deflection, '+0.0000;-0.0000;0.0000'),
    fCell(`F${cRef.midCorr.row}-(F${cRef.fwdCorr.row}+F${cRef.aftCorr.row})/2`, finalCalc.deflection, '+0.0000;-0.0000;0.0000'),
    'M_corr - (F_corr + A_corr) / 2  (+ Sagging, - Hogging)', 'Chuẩn UNECE Draft Survey', 'deflection')
  addCalcRow(15, '2. Đường vuông góc & QM', 'Mớn nước Quarter Mean (QM)', 'm',
    fCell(`(E${cRef.fwdCorr.row}+6*E${cRef.midCorr.row}+E${cRef.aftCorr.row})/8`, initialCalc.quarterMean, '0.0000'),
    fCell(`(F${cRef.fwdCorr.row}+6*F${cRef.midCorr.row}+F${cRef.aftCorr.row})/8`, finalCalc.quarterMean, '0.0000'),
    '(F_corr + 6 × M_corr + A_corr) / 8', 'Chuẩn UNECE Draft Survey (Quarter Mean / Mean of Means)', 'quarterMean')

  // 3. Tra bảng thủy tĩnh (gắn công thức nội suy tuyến tính INDEX/MATCH sống sang sheet "Bang thuy tinh")
  const initNote = hydroBracketNote(sortedHydro, initialCalc.quarterMean, hydroSource)
  const finNote = hydroBracketNote(sortedHydro, finalCalc.quarterMean, hydroSource)
  const hydroLookupCell = (qRef, col, val, z) =>
    hasHydroRange ? fCell(linearInterpFormula(qRef, hRef('A'), hRef(col)), val, z) : nCell(val, z)
  addCalcRow(16, '3. Tra bảng thủy tĩnh', 'Lượng giãn nước tra bảng (Disp SW)', 'MT',
    hydroLookupCell(`E${cRef.quarterMean.row}`, 'B', initialCalc.hydro.displacement, '#,##0.00'),
    hydroLookupCell(`F${cRef.quarterMean.row}`, 'B', finalCalc.hydro.displacement, '#,##0.00'),
    'INDEX/MATCH nội suy tuyến tính trên "Bang thuy tinh"!A:B theo QM', `BĐ: ${initNote} | Cuối: ${finNote}`, 'dispSW')
  addCalcRow(17, '3. Tra bảng thủy tĩnh', 'TPC tại QM', 'MT/cm',
    hydroLookupCell(`E${cRef.quarterMean.row}`, 'C', initialCalc.hydro.tpc, '0.0000'),
    hydroLookupCell(`F${cRef.quarterMean.row}`, 'C', finalCalc.hydro.tpc, '0.0000'),
    'INDEX/MATCH nội suy tuyến tính trên "Bang thuy tinh"!A:C theo QM', hydroSource, 'tpc')
  addCalcRow(18, '3. Tra bảng thủy tĩnh', 'LCF tại QM', 'm',
    hydroLookupCell(`E${cRef.quarterMean.row}`, 'D', initialCalc.hydro.lcf, '+0.0000;-0.0000;0.0000'),
    hydroLookupCell(`F${cRef.quarterMean.row}`, 'D', finalCalc.hydro.lcf, '+0.0000;-0.0000;0.0000'),
    'INDEX/MATCH nội suy tuyến tính trên "Bang thuy tinh"!A:D theo QM', `${hydroSource} (${lcfConvText})`, 'lcf')
  addCalcRow(19, '3. Tra bảng thủy tĩnh', 'MTC₁ tại QM + 0.50 m', 'MT·m/cm',
    hydroLookupCell(`E${cRef.quarterMean.row}+0.5`, 'E', initialCalc.mtc1, '0.0000'),
    hydroLookupCell(`F${cRef.quarterMean.row}+0.5`, 'E', finalCalc.mtc1, '0.0000'),
    'INDEX/MATCH nội suy cột MTC tại mớn QM + 0.50 m', hydroSource, 'mtc1')
  addCalcRow(20, '3. Tra bảng thủy tĩnh', 'MTC₂ tại QM - 0.50 m', 'MT·m/cm',
    hydroLookupCell(`E${cRef.quarterMean.row}-0.5`, 'E', initialCalc.mtc2, '0.0000'),
    hydroLookupCell(`F${cRef.quarterMean.row}-0.5`, 'E', finalCalc.mtc2, '0.0000'),
    'INDEX/MATCH nội suy cột MTC tại mớn QM - 0.50 m', hydroSource, 'mtc2')
  addCalcRow(21, '3. Tra bảng thủy tĩnh', 'Thay đổi mômen chênh mớn (dMTC/dZ)', 'MT·m/cm',
    fCell(`E${cRef.mtc1.row}-E${cRef.mtc2.row}`, initialCalc.dMtcDz, '+0.0000;-0.0000;0.0000'),
    fCell(`F${cRef.mtc1.row}-F${cRef.mtc2.row}`, finalCalc.dMtcDz, '+0.0000;-0.0000;0.0000'),
    'MTC₁ - MTC₂ (chênh lệch MTC trên 1 m thay đổi mớn)', 'Dùng cho Hiệu chỉnh chúi lần 2 (Nemoto)', 'dMtcDz')

  // 4. Hiệu chỉnh chúi & tỷ trọng
  addCalcRow(22, '4. Hiệu chỉnh chúi & ρ', 'Hiệu chỉnh chúi lần 1 (First Trim Corr)', 'MT',
    fCell(`(${V.lcfSign}*E${cRef.trueTrim.row}*E${cRef.tpc.row}*E${cRef.lcf.row}*100)/${V.lbp}`, initialCalc.trimCorr1, '+0.00;-0.00;0.00'),
    fCell(`(${V.lcfSign}*F${cRef.trueTrim.row}*F${cRef.tpc.row}*F${cRef.lcf.row}*100)/${V.lbp}`, finalCalc.trimCorr1, '+0.00;-0.00;0.00'),
    '(dấu_LCF × True Trim × TPC × LCF × 100) / LBP', 'Chuẩn UNECE Draft Survey (First Trim Correction)', 'trimCorr1')
  addCalcRow(23, '4. Hiệu chỉnh chúi & ρ', 'Hiệu chỉnh chúi lần 2 (Nemoto)', 'MT',
    fCell(`(50*POWER(E${cRef.trueTrim.row},2)*E${cRef.dMtcDz.row})/${V.lbp}`, initialCalc.trimCorr2, '+0.00;-0.00;0.00'),
    fCell(`(50*POWER(F${cRef.trueTrim.row},2)*F${cRef.dMtcDz.row})/${V.lbp}`, finalCalc.trimCorr2, '+0.00;-0.00;0.00'),
    '50 × True Trim² × (dMTC/dZ) / LBP', 'Công thức Nemoto / UNECE (Second Trim Correction)', 'trimCorr2')
  addCalcRow(24, '4. Hiệu chỉnh chúi & ρ', 'Lượng giãn nước sau HC chúi (1.025)', 'MT',
    fCell(`E${cRef.dispSW.row}+E${cRef.trimCorr1.row}+E${cRef.trimCorr2.row}`, initialCalc.dispTrimCorrected, '#,##0.00'),
    fCell(`F${cRef.dispSW.row}+F${cRef.trimCorr1.row}+F${cRef.trimCorr2.row}`, finalCalc.dispTrimCorrected, '#,##0.00'),
    'Disp SW + Trim Corr 1 + Trim Corr 2', 'Chuẩn UNECE Draft Survey', 'dispTrimCorrected')
  addCalcRow(25, '4. Hiệu chỉnh chúi & ρ', 'Hiệu chỉnh tỷ trọng nước cảng', 'MT',
    fCell(`E${cRef.dispTrimCorrected.row}*(${I.dockDensity}-${V.stdDensity})/${V.stdDensity}`, initialCalc.densityCorr, '+#,##0.00;-#,##0.00;0.00'),
    fCell(`F${cRef.dispTrimCorrected.row}*(${F.dockDensity}-${V.stdDensity})/${V.stdDensity}`, finalCalc.densityCorr, '+#,##0.00;-#,##0.00;0.00'),
    'Disp sau HC chúi × (ρ_cảng - 1.025) / 1.025', 'Chuẩn UNECE Draft Survey (Density Correction)', 'densityCorr')
  addCalcRow(26, '4. Hiệu chỉnh chúi & ρ', 'Lượng giãn nước hiệu chỉnh (Disp Corrected)', 'MT',
    fCell(`E${cRef.dispTrimCorrected.row}+E${cRef.densityCorr.row}`, initialCalc.dispCorrected, '#,##0.00'),
    fCell(`F${cRef.dispTrimCorrected.row}+F${cRef.densityCorr.row}`, finalCalc.dispCorrected, '#,##0.00'),
    'Disp sau HC chúi + Density Corr', 'Chuẩn UNECE Draft Survey', 'dispCorrected')

  // 5. Khấu trừ két & Net Displacement (liên kết trực tiếp bằng SUMIF từ bảng chi tiết két bên dưới)
  // 12 dòng tiếp theo (#27..#38) + 1 dòng trống + 1 dòng tiêu đề bảng + 1 dòng header cột
  const tankHeaderTitleRow = calcRows.length + 14
  const tankDetailStartRow = tankHeaderTitleRow + 2
  const tankDetailEndRow = tankDetailStartRow + Math.max(0, tanks.length - 1)
  const tankCatCol = 'C'
  const tankWInitCol = 'I'
  const tankWFinCol = 'O'

  const sumGroupFormula = (col, cat) =>
    tanks.length ? `SUMIF($${tankCatCol}$${tankDetailStartRow}:$${tankCatCol}$${tankDetailEndRow},"${cat}",$${col}$${tankDetailStartRow}:$${col}$${tankDetailEndRow})` : '0'

  addCalcRow(27, '5. Khấu trừ & Net Disp', 'Nước dằn (BW)', 'MT',
    fCell(sumGroupFormula(tankWInitCol, 'BW'), initialCalc.deductiblesByGroup.ballast, '#,##0.00'),
    fCell(sumGroupFormula(tankWFinCol, 'BW'), finalCalc.deductiblesByGroup.ballast, '#,##0.00'),
    'SUMIF(nhóm = "BW", khối lượng két)', `Tổng hợp từ bảng chi tiết két bên dưới (${tankSource})`, 'bw')
  addCalcRow(28, '5. Khấu trừ & Net Disp', 'Nước ngọt (FW)', 'MT',
    fCell(sumGroupFormula(tankWInitCol, 'FW'), initialCalc.deductiblesByGroup.freshWater, '#,##0.00'),
    fCell(sumGroupFormula(tankWFinCol, 'FW'), finalCalc.deductiblesByGroup.freshWater, '#,##0.00'),
    'SUMIF(nhóm = "FW", khối lượng két)', `Tổng hợp từ bảng chi tiết két bên dưới (${tankSource})`, 'fw')
  addCalcRow(29, '5. Khấu trừ & Net Disp', 'Dầu nặng (HFO)', 'MT',
    fCell(sumGroupFormula(tankWInitCol, 'FO'), initialCalc.deductiblesByGroup.fuelOil, '#,##0.00'),
    fCell(sumGroupFormula(tankWFinCol, 'FO'), finalCalc.deductiblesByGroup.fuelOil, '#,##0.00'),
    'SUMIF(nhóm = "FO", khối lượng két)', `Tổng hợp từ bảng chi tiết két bên dưới (${tankSource})`, 'fo')
  addCalcRow(30, '5. Khấu trừ & Net Disp', 'Dầu DO (MDO)', 'MT',
    fCell(sumGroupFormula(tankWInitCol, 'DO'), initialCalc.deductiblesByGroup.dieselOil, '#,##0.00'),
    fCell(sumGroupFormula(tankWFinCol, 'DO'), finalCalc.deductiblesByGroup.dieselOil, '#,##0.00'),
    'SUMIF(nhóm = "DO", khối lượng két)', `Tổng hợp từ bảng chi tiết két bên dưới (${tankSource})`, 'do')
  addCalcRow(31, '5. Khấu trừ & Net Disp', 'Dầu nhờn (LO)', 'MT',
    fCell(sumGroupFormula(tankWInitCol, 'LO'), initialCalc.deductiblesByGroup.lubOil, '#,##0.00'),
    fCell(sumGroupFormula(tankWFinCol, 'LO'), finalCalc.deductiblesByGroup.lubOil, '#,##0.00'),
    'SUMIF(nhóm = "LO", khối lượng két)', `Tổng hợp từ bảng chi tiết két bên dưới (${tankSource})`, 'lo')
  addCalcRow(32, '5. Khấu trừ & Net Disp', 'Khấu trừ khác (Others / Slops)', 'MT',
    fCell(`${I.otherDeductible}+${sumGroupFormula(tankWInitCol, 'OT')}`, initialCalc.deductiblesByGroup.others, '#,##0.00'),
    fCell(`${F.otherDeductible}+${sumGroupFormula(tankWFinCol, 'OT')}`, finalCalc.deductiblesByGroup.others, '#,##0.00'),
    'Khấu trừ khác + SUMIF(nhóm = "OT")', 'Sheet "Du lieu dau vao" + bảng chi tiết két', 'others')
  addCalcRow(33, '5. Khấu trừ & Net Disp', 'Tổng khấu trừ (Total Deductibles)', 'MT',
    fCell(`SUM(E${cRef.bw.row}:E${cRef.others.row})`, initialCalc.totalDeductibles, '#,##0.00'),
    fCell(`SUM(F${cRef.bw.row}:F${cRef.others.row})`, finalCalc.totalDeductibles, '#,##0.00'),
    'BW + FW + HFO + MDO + LO + Khác', 'Chuẩn UNECE Draft Survey', 'totalDeductibles')
  addCalcRow(34, '5. Khấu trừ & Net Disp', 'Lượng giãn nước ròng (Net Displacement)', 'MT',
    fCell(`E${cRef.dispCorrected.row}-E${cRef.totalDeductibles.row}`, initialCalc.netDisplacement, '#,##0.00'),
    fCell(`F${cRef.dispCorrected.row}-F${cRef.totalDeductibles.row}`, finalCalc.netDisplacement, '#,##0.00'),
    'Disp Corrected - Total Deductibles', 'Chuẩn UNECE Draft Survey', 'netDisp')

  // 6. Kết luận
  const isLoading = vessel.operation !== 'discharging'
  addCalcRow(35, '6. Kết luận', 'Hằng số tàu (Constant)', 'MT',
    fCell(`${isLoading ? `E${cRef.netDisp.row}` : `F${cRef.netDisp.row}`}-${V.lightship}`, summary.calculatedConstant, '#,##0.00'),
    '',
    isLoading ? 'Net Disp Ban đầu - Lightship' : 'Net Disp Cuối - Lightship',
    'Xác định tại đợt tàu không hàng (Loading→Initial, Discharging→Final)', 'constant')
  addCalcRow(36, '6. Kết luận', 'Khối lượng hàng khảo sát', 'MT',
    fCell(isLoading ? `F${cRef.netDisp.row}-E${cRef.netDisp.row}` : `E${cRef.netDisp.row}-F${cRef.netDisp.row}`, summary.cargoWeight, '#,##0.00'),
    '',
    isLoading ? 'Net Disp Cuối - Net Disp Ban đầu' : 'Net Disp Ban đầu - Net Disp Cuối',
    'Chuẩn UNECE Draft Survey', 'cargoWeight')
  addCalcRow(37, '6. Kết luận', 'Chênh lệch so với B/L (MT)', 'MT',
    fCell(`E${cRef.cargoWeight.row}-${V.blWeight}`, summary.blDiff, '+#,##0.00;-#,##0.00;0.00'),
    '',
    'Khối lượng hàng - B/L',
    'So sánh với vận đơn (sheet "Du lieu dau vao")', 'blDiff')
  addCalcRow(38, '6. Kết luận', 'Chênh lệch so với B/L (%)', '%',
    fCell(`IF(${V.blWeight}>0,(E${cRef.blDiff.row}/${V.blWeight})*100,0)`, summary.blDiffPct, '+0.000;-0.000;0.000'),
    '',
    '(Chênh lệch / B/L) × 100',
    'Thông lệ giám định quốc tế: ngưỡng cảnh báo ±0.5%', 'blDiffPct')

  pushCalc([])
  const actualTankTitleRow = calcRows.length + 1
  if (actualTankTitleRow !== tankHeaderTitleRow) {
    throw new Error(`Lệch chỉ số dòng bảng két Excel (${actualTankTitleRow} vs ${tankHeaderTitleRow})`)
  }
  pushCalc(['CHI TIẾT TÍNH TOÁN TỪNG KÉT (SOUNDING / ULLAGE → VOLUME → WEIGHT)'])
  pushCalc([
    'Mã két',
    'Tên két',
    'Loại',
    'S quy đổi BĐ (m)',
    'HC chúi BĐ (m)',
    'S.HC BĐ (m)',
    'Thể tích BĐ (m³)',
    'ρ eff BĐ',
    'Khối lượng BĐ (MT)',
    'S quy đổi Cuối (m)',
    'HC chúi Cuối (m)',
    'S.HC Cuối (m)',
    'Thể tích Cuối (m³)',
    'ρ eff Cuối',
    'Khối lượng Cuối (MT)',
    'Công thức tính cụ thể',
    'Nguồn bảng két & hiệu chỉnh',
  ])

  tanks.forEach((tank, i) => {
    const ri = initialCalc.tankResults[i]
    const rf = finalCalc.tankResults[i]
    const r = calcRows.length + 1
    const slice = tankSliceMap.get(tank.id)
    const canLive1D = !ri.usedTrimTable && !rf.usedTrimTable && slice && slice.count >= 2
    const volCell = (sRef, val) =>
      canLive1D
        ? fCell(
            linearInterpFormula(
              sRef,
              `${q(TANK_SHEET)}!$D$${slice.start}:$D$${slice.end}`,
              `${q(TANK_SHEET)}!$F$${slice.start}:$F$${slice.end}`
            ),
            val,
            '0.00'
          )
        : nCell(val, '0.00')
    const baseFormula =
      ri.usedTrimTable || rf.usedTrimTable
        ? 'V = Nội suy 2D(S, Trim); W = V × ρ_eff'
        : 'S.HC = S_quy_đổi + HC_chúi; V = INDEX/MATCH(S.HC, "Bang ket"); W = V × ρ_eff'
    const aptNote = tank.code === 'APT' && !isCustomShip ? ' (dạng chữ V shape=1.85, bước 0.50m)' : ''
    pushCalc([
      tank.code,
      tank.name,
      tank.category,
      nCell(ri.rawSounding, '0.000'),
      nCell(ri.trimCorrM, '+0.000;-0.000;0.000'),
      fCell(`MIN(${tank.maxSounding},MAX(0,D${r}+E${r}))`, ri.correctedSounding, '0.000'),
      volCell(`F${r}`, ri.volume),
      nCell(ri.effectiveDensity, '0.0000'),
      fCell(`G${r}*H${r}`, ri.weight, '#,##0.00'),
      nCell(rf.rawSounding, '0.000'),
      nCell(rf.trimCorrM, '+0.000;-0.000;0.000'),
      fCell(`MIN(${tank.maxSounding},MAX(0,J${r}+K${r}))`, rf.correctedSounding, '0.000'),
      volCell(`L${r}`, rf.volume),
      nCell(rf.effectiveDensity, '0.0000'),
      fCell(`M${r}*N${r}`, rf.weight, '#,##0.00'),
      baseFormula,
      `${tankSource}${aptNote} | ${oilTempSource(tank, ri)}`,
    ])
  })

  // =========================================================================
  // SHEET 3: Bang ket qua
  // =========================================================================
  const outRows = []
  const pushOut = (row) => {
    outRows.push(row)
    return outRows.length
  }

  pushOut(['BIÊN BẢN KẾT QUẢ KHẢO SÁT MỚN NƯỚC (DRAFT SURVEY REPORT)'])
  pushOut([
    isCustomShip
      ? `Số liệu người dùng nhập${hydroEstimated ? ' — Bảng thủy tĩnh là ước tính' : ''}`
      : 'Bài luyện tập — Số liệu tàu & bảng thủy tĩnh giả định (không dùng cho giám định tàu thật)',
  ])
  pushOut([])
  pushOut(['I. THÔNG TIN TÀU & CHUYẾN HÀNG (SHIP\'S PARTICULARS)'])
  pushOut(['Tên tàu', vessel.name, 'Loại tàu', vessel.vesselType || ''])
  pushOut(['Số IMO', vessel.imo, 'Hô hiệu (Call Sign)', vessel.callSign || ''])
  pushOut(['Quốc tịch', vessel.flag, 'Cảng đăng ký / Năm đóng', `${vessel.portOfRegistry || '—'} / ${vessel.yearBuilt || '—'}`])
  pushOut(['LOA / LBP / LBM (m)', `${vessel.loa ? fmt(vessel.loa, 2) : '—'} / ${fmt(vessel.lbp, 2)} / ${fmt(initialCalc.lbm, 2)}`, 'Breadth / Depth / Mớn hè (m)', `${vessel.breadth ? fmt(vessel.breadth, 2) : '—'} / ${vessel.depth ? fmt(vessel.depth, 2) : '—'} / ${vessel.summerDraft ? fmt(vessel.summerDraft, 2) : '—'}`])
  pushOut(['Gross / Net Tonnage', `${vessel.grossTonnage ? fmt(vessel.grossTonnage, 0) : '—'} GT / ${vessel.netTonnage ? fmt(vessel.netTonnage, 0) : '—'} NT`, 'DWT / Lightship (MT)', `${vessel.dwt ? fmt(vessel.dwt, 0) : '—'} / ${fmt(vessel.lightship, 1)}`])
  pushOut(['Cảng khảo sát', vessel.port, 'Loại hàng', vessel.cargoType])
  pushOut(['Ngày khảo sát', vessel.surveyDate, 'Nghiệp vụ', isLoading ? 'Xếp hàng (Loading)' : 'Dỡ hàng (Discharging)'])
  pushOut(['Giám định viên', vessel.surveyor, 'Thuyền trưởng', vessel.master])
  pushOut(['Nguồn bảng thủy tĩnh', hydroSource, 'Nguồn bảng két', tankSource])
  pushOut([])

  pushOut(['II. TỔNG HỢP KẾT QUẢ KHẢO SÁT (LIÊN KẾT TỪ SHEET "Du lieu tinh toan")'])
  pushOut(['Chỉ tiêu', 'Đơn vị', 'Ban đầu (Initial)', 'Cuối cùng (Final)'])
  const summaryMatrix = [
    ['Mớn Mũi TB (F_mean)', 'm', 'fwdMean', '0.000'],
    ['Mớn Giữa TB (M_mean)', 'm', 'midMean', '0.000'],
    ['Mớn Lái TB (A_mean)', 'm', 'aftMean', '0.000'],
    ['Mớn Mũi tại FP (F_corr)', 'm', 'fwdCorr', '0.000'],
    ['Mớn Giữa tại Midship (M_corr)', 'm', 'midCorr', '0.000'],
    ['Mớn Lái tại AP (A_corr)', 'm', 'aftCorr', '0.000'],
    ['Độ chúi thực (True Trim)', 'm', 'trueTrim', '+0.000;-0.000;0.000'],
    ['Độ võng / vồng (Hog/Sag)', 'm', 'deflection', '+0.000;-0.000;0.000'],
    ['Mớn nước Quarter Mean (QM)', 'm', 'quarterMean', '0.0000'],
    ['Lượng giãn nước tra bảng (SW 1.025)', 'MT', 'dispSW', '#,##0.00'],
    ['Hiệu chỉnh chúi lần 1', 'MT', 'trimCorr1', '+#,##0.00;-#,##0.00;0.00'],
    ['Hiệu chỉnh chúi lần 2 (Nemoto)', 'MT', 'trimCorr2', '+#,##0.00;-#,##0.00;0.00'],
    ['Hiệu chỉnh tỷ trọng nước cảng', 'MT', 'densityCorr', '+#,##0.00;-#,##0.00;0.00'],
    ['Lượng giãn nước hiệu chỉnh hoàn chỉnh', 'MT', 'dispCorrected', '#,##0.00'],
    ['(-) Nước dằn (BW)', 'MT', 'bw', '#,##0.00'],
    ['(-) Nước ngọt (FW)', 'MT', 'fw', '#,##0.00'],
    ['(-) Dầu nặng (HFO)', 'MT', 'fo', '#,##0.00'],
    ['(-) Dầu DO (MDO)', 'MT', 'do', '#,##0.00'],
    ['(-) Dầu nhờn (LO)', 'MT', 'lo', '#,##0.00'],
    ['(-) Khấu trừ khác', 'MT', 'others', '#,##0.00'],
    ['Tổng khấu trừ (Total Deductibles)', 'MT', 'totalDeductibles', '#,##0.00'],
    ['LƯỢNG GIÃN NƯỚC RÒNG (NET DISPLACEMENT)', 'MT', 'netDisp', '#,##0.00'],
  ]
  const valMap = (key, stage) => {
    const c = stage === 'initial' ? initialCalc : finalCalc
    return {
      fwdMean: c.fwdMean,
      midMean: c.midMean,
      aftMean: c.aftMean,
      fwdCorr: c.fwdCorr,
      midCorr: c.midCorr,
      aftCorr: c.aftCorr,
      trueTrim: c.trueTrim,
      deflection: c.deflection,
      quarterMean: c.quarterMean,
      dispSW: c.hydro.displacement,
      trimCorr1: c.trimCorr1,
      trimCorr2: c.trimCorr2,
      densityCorr: c.densityCorr,
      dispCorrected: c.dispCorrected,
      bw: c.deductiblesByGroup.ballast,
      fw: c.deductiblesByGroup.freshWater,
      fo: c.deductiblesByGroup.fuelOil,
      do: c.deductiblesByGroup.dieselOil,
      lo: c.deductiblesByGroup.lubOil,
      others: c.deductiblesByGroup.others,
      totalDeductibles: c.totalDeductibles,
      netDisp: c.netDisplacement,
    }[key]
  }
  for (const [label, unit, key, z] of summaryMatrix) {
    pushOut([
      label,
      unit,
      fCell(cRef[key].i, valMap(key, 'initial'), z),
      fCell(cRef[key].f, valMap(key, 'final'), z),
    ])
  }
  pushOut([])

  pushOut(['III. KẾT LUẬN KHỐI LƯỢNG HÀNG'])
  pushOut(['Chỉ tiêu', 'Giá trị', 'Đơn vị', 'Ghi chú'])
  pushOut(['Lightship (Trọng lượng tàu không)', fCell(V.lightship, summary.lightship, '#,##0.0'), 'MT', vesselSource])
  pushOut(['Hằng số khai báo (Declared Constant)', fCell(V.declaredConstant, summary.declaredConstant, '#,##0.0'), 'MT', vesselSource])
  pushOut(['Hằng số tính được (Calculated Constant)', fCell(cRef.constant.i, summary.calculatedConstant, '#,##0.0'), 'MT', 'Từ sheet "Du lieu tinh toan"'])
  pushOut([`KHỐI LƯỢNG HÀNG ${isLoading ? 'XẾP (LOADED)' : 'DỠ (DISCHARGED)'}`, fCell(cRef.cargoWeight.i, summary.cargoWeight, '#,##0.0'), 'MT', 'Kết quả giám định mớn nước'])
  pushOut(['Khối lượng theo vận đơn (B/L)', fCell(V.blWeight, summary.blWeight, '#,##0.0'), 'MT', vesselSource])
  pushOut(['Chênh lệch so với B/L (MT)', fCell(cRef.blDiff.i, summary.blDiff, '+#,##0.0;-#,##0.0;0.0'), 'MT', 'Hàng giám định - B/L'])
  pushOut(['Chênh lệch so với B/L (%)', fCell(cRef.blDiffPct.i, summary.blDiffPct, '+0.000;-0.000;0.000'), '%', 'Ngưỡng thông lệ ±0.5%'])
  const evalText =
    summary.blWeight <= 0
      ? 'Chưa có B/L để so sánh'
      : Math.abs(summary.blDiffPct) <= 0.5
        ? 'Đạt (trong ngưỡng ±0.5%)'
        : 'Vượt ngưỡng ±0.5% — cần rà soát'
  pushOut([
    'Đánh giá so với B/L',
    fStrCell(
      `IF(${V.blWeight}<=0,"Chưa có B/L để so sánh",IF(ABS(${cRef.blDiffPct.i})<=0.5,"Đạt (trong ngưỡng ±0.5%)","Vượt ngưỡng ±0.5% — cần rà soát"))`,
      evalText
    ),
    '',
    'Chuẩn thông lệ giám định',
  ])
  pushOut([])

  if (summary.warnings?.length) {
    pushOut(['IV. CẢNH BÁO CHẤT LƯỢNG'])
    summary.warnings.forEach((w) => pushOut([w.text]))
    pushOut([])
  }

  pushOut(['V. XÁC NHẬN CHỮ KÝ'])
  pushOut(['THUYỀN TRƯỞNG (MASTER)', 'ĐẠI PHÓ (CHIEF OFFICER)', 'GIÁM ĐỊNH VIÊN (SURVEYOR)', ''])
  pushOut([vessel.master || '', 'Ký & ghi rõ họ tên', vessel.surveyor || '', ''])

  // =========================================================================
  // SHEET 4: Bang thuy tinh (dùng đúng sortedHydro đã tính chỉ số dòng ở trên)
  // =========================================================================
  const nearInitSet = new Set(sortedHydro.length ? bracketRows(sortedHydro, initialCalc.quarterMean).map((r) => r.draft) : [])
  const nearFinSet = new Set(sortedHydro.length ? bracketRows(sortedHydro, finalCalc.quarterMean).map((r) => r.draft) : [])
  const hydroRows = [
    ['BẢNG THỦY TĨNH (HYDROSTATIC TABLE) — NƯỚC BIỂN CHUẨN 1.025 t/m³'],
    [`Nguồn: ${hydroSource} | Quy ước: ${lcfConvText}`],
    [],
    [
      'Draft (m)',
      'Displacement (MT)',
      'TPC (MT/cm)',
      `LCF (m, +${vessel.lcfConvention === 'fwd' ? 'Fwd' : 'Aft'})`,
      'MTC (MT·m/cm)',
      'KB (m)',
      'KMT (m)',
      'Ghi chú mốc tra',
    ],
  ]
  for (const row of sortedHydro) {
    const notes = []
    if (nearInitSet.has(row.draft)) notes.push('Vùng QM Ban đầu')
    if (nearFinSet.has(row.draft)) notes.push('Vùng QM Cuối')
    hydroRows.push([
      nCell(row.draft, '0.00'),
      nCell(row.displacement, '#,##0.0'),
      nCell(row.tpc, '0.00'),
      nCell(row.lcf, '+0.00;-0.00;0.00'),
      nCell(row.mtc, '0.00'),
      nCell(row.kb ?? 0, '0.00'),
      nCell(row.kmt ?? 0, '0.00'),
      notes.join(' · '),
    ])
  }

  // =========================================================================
  // SHEET 5: Bang ket
  // =========================================================================
  const allTrims = [...new Set(tanks.flatMap((t) => (Array.isArray(t.trimValues) ? t.trimValues : [])))].sort((a, b) => a - b)
  const hasTrimTables = allTrims.length > 0
  const tankRows = [
    ['BẢNG DUNG TÍCH CÁC KÉT (TANK CALIBRATION TABLE)'],
    [`Nguồn: ${tankSource} | Tổng số két: ${tanks.length} két`],
    [],
    [
      'Mã két',
      'Tên két',
      'Loại',
      'Sounding (m)',
      'Ullage (m)',
      'Volume (m³)',
      'Tỷ lệ đầy (%)',
      'Vị trí ống đo (m)',
      ...(hasTrimTables ? allTrims.map((x) => `Trim ${x > 0 ? '+' : ''}${x}m (m³)`) : []),
      'Nguồn / Ghi chú',
    ],
  ]
  for (const tank of tanks) {
    const maxS = Number(tank.maxSounding) || 0
    const maxV = Number(tank.maxVolume) || 0
    const aptNote = tank.code === 'APT' && !isCustomShip ? ' (dạng chữ V shape=1.85, bước 0.50m)' : ''
    const noteText = `${tankSource}${aptNote}`
    if (tank.trimTable && Array.isArray(tank.trimValues)) {
      for (const r of tank.trimTable) {
        const trimMap = new Map(tank.trimValues.map((tv, idx) => [tv, r.vols[idx]]))
        const evenVol = trimMap.get(0) ?? r.vols[0] ?? 0
        tankRows.push([
          tank.code,
          tank.name,
          tank.category,
          nCell(r.sounding, '0.00'),
          nCell(Math.max(0, maxS - r.sounding), '0.00'),
          nCell(evenVol, '0.00'),
          nCell(maxV > 0 ? (evenVol / maxV) * 100 : 0, '0.0"%"'),
          nCell(tank.pipeOffsetFromMid ?? 0, '0.00'),
          ...allTrims.map((tv) => (trimMap.has(tv) ? nCell(trimMap.get(tv), '0.00') : '')),
          noteText,
        ])
      }
    } else {
      for (const r of tank.calibration || []) {
        tankRows.push([
          tank.code,
          tank.name,
          tank.category,
          nCell(r.sounding, '0.00'),
          nCell(Math.max(0, maxS - r.sounding), '0.00'),
          nCell(r.volume, '0.00'),
          nCell(maxV > 0 ? (r.volume / maxV) * 100 : 0, '0.0"%"'),
          nCell(tank.pipeOffsetFromMid ?? 0, '0.00'),
          ...(hasTrimTables ? allTrims.map(() => '') : []),
          noteText,
        ])
      }
    }
  }

  const inSheet = makeSheet(inRows, [38, 22, 22, 16, 46, 14, 12, 12, 14, 14, 14, 12, 12, 38], [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }])
  const calcSheet = makeSheet(calcRows, [6, 22, 34, 11, 18, 18, 42, 48, 18, 16, 14, 14, 16, 12, 18, 38, 48], [{ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } }])
  const outSheet = makeSheet(outRows, [40, 26, 22, 32], [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } }])
  const hydroSheet = makeSheet(hydroRows, [12, 18, 14, 18, 16, 10, 10, 32], [{ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } }])
  const tankSheet = makeSheet(
    tankRows,
    [11, 28, 8, 13, 12, 14, 14, 16, ...(hasTrimTables ? allTrims.map(() => 15) : []), 46],
    [{ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } }]
  )

  const sheets = referenceOnly
    ? [
        [IN_SHEET, inSheet],
        [HYDRO_SHEET, hydroSheet],
        [TANK_SHEET, tankSheet],
      ]
    : [
        [IN_SHEET, inSheet],
        [CALC_SHEET, calcSheet],
        [OUT_SHEET, outSheet],
        [HYDRO_SHEET, hydroSheet],
        [TANK_SHEET, tankSheet],
      ]
  const suffix = referenceOnly ? '_BangTra' : ''

  return {
    sheets,
    fileName: `DraftSurvey_${safeFileName(vessel.name)}_${vessel.surveyDate || 'report'}${suffix}.xlsx`,
    meta: { roundCheck: round(summary.cargoWeight, 2), tankDetailStartRow, tankDetailEndRow, hydroStartRow, hydroEndRow, hydroRows: sortedHydro.length, tankCalRows: tankRows.length - 4 },
  }
}

export async function exportDraftSurveyExcel(params) {
  const XLSX = await loadXLSX()
  const { sheets, fileName } = buildDraftSurveyWorkbookData(params)
  const wb = XLSX.utils.book_new()
  for (const [name, ws] of sheets) {
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  XLSX.writeFile(wb, fileName, { compression: true })
  return fileName
}
