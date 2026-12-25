/**
 * Bộ máy tính toán Khảo sát mớn nước (Draft Survey Calculation Engine)
 * Chuẩn hóa theo quy trình UNECE / Hàng hải quốc tế
 */

export function round(num, digits = 3) {
  if (!Number.isFinite(num)) return 0
  const factor = Math.pow(10, digits)
  return Math.round(num * factor) / factor
}

export function fmt(num, digits = 2) {
  if (!Number.isFinite(num)) return '—'
  return num.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function fmtSigned(num, digits = 2) {
  if (!Number.isFinite(num)) return '—'
  const prefix = num > 0 ? '+' : ''
  return prefix + fmt(num, digits)
}

/**
 * Nội suy tuyến tính tổng quát trên mảng đã sắp xếp theo xKey
 */
export function interpolateTable(table, xKey, yKey, xValue) {
  if (!table || table.length === 0) {
    return { value: 0, low: null, high: null, clamped: false, ratio: 0 }
  }
  const sorted = [...table].sort((a, b) => a[xKey] - b[xKey])
  if (xValue <= sorted[0][xKey]) {
    return {
      value: sorted[0][yKey],
      low: sorted[0],
      high: sorted[0],
      clamped: xValue < sorted[0][xKey],
      ratio: 0,
    }
  }
  if (xValue >= sorted[sorted.length - 1][xKey]) {
    const last = sorted[sorted.length - 1]
    return {
      value: last[yKey],
      low: last,
      high: last,
      clamped: xValue > last[xKey],
      ratio: 1,
    }
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const low = sorted[i]
    const high = sorted[i + 1]
    if (xValue >= low[xKey] && xValue <= high[xKey]) {
      const span = high[xKey] - low[xKey]
      const ratio = span === 0 ? 0 : (xValue - low[xKey]) / span
      const value = low[yKey] + ratio * (high[yKey] - low[yKey])
      return { value, low, high, clamped: false, ratio }
    }
  }
  return { value: 0, low: null, high: null, clamped: false, ratio: 0 }
}

/**
 * Tra bảng thủy tĩnh đầy đủ tại một mớn nước cho trước
 */
export function lookupHydrostatic(table, draft) {
  const disp = interpolateTable(table, 'draft', 'displacement', draft)
  const tpc = interpolateTable(table, 'draft', 'tpc', draft)
  const lcf = interpolateTable(table, 'draft', 'lcf', draft)
  const mtc = interpolateTable(table, 'draft', 'mtc', draft)
  const kb = interpolateTable(table, 'draft', 'kb', draft)
  const kmt = interpolateTable(table, 'draft', 'kmt', draft)

  return {
    draft,
    displacement: disp.value,
    tpc: tpc.value,
    lcf: lcf.value,
    mtc: mtc.value,
    kb: kb.value,
    kmt: kmt.value,
    lowRow: disp.low,
    highRow: disp.high,
    ratio: disp.ratio,
    clamped: disp.clamped,
  }
}

/**
 * Hiệu chỉnh tỷ trọng dầu theo nhiệt độ (chuẩn gần đúng ASTM Table 54)
 */
export function correctOilDensityByTemp(densityAt15, tempC, category) {
  if (category === 'BW' || category === 'FW' || category === 'OT') {
    return densityAt15
  }
  // Hệ số giãn nở nhiệt gần đúng cho HFO / DO / LO
  const beta = category === 'FO' ? 0.00064 : category === 'LO' ? 0.00068 : 0.00083
  return Math.max(0.7, densityAt15 - beta * (tempC - 15))
}

/**
 * Nội suy 2 chiều (bilinear) cho bảng dung tích két theo Sounding & Trim
 */
export function interpolateTankTrimTable(tank, sounding, trueTrim) {
  const rawTrims = tank.trimValues
  const rows = tank.trimTable
  if (!rawTrims || !rows || rows.length === 0) return null

  const trimOrder = rawTrims
    .map((trim, idx) => ({ trim: Number(trim), idx }))
    .sort((a, b) => a.trim - b.trim)
  const sorted = [...rows].sort((a, b) => a.sounding - b.sounding)

  // Helper nội suy theo cột trim đã sắp xếp tăng dần trên 1 dòng
  const interpAtTrim = (row) => {
    if (trueTrim <= trimOrder[0].trim) return row.vols[trimOrder[0].idx]
    const lastTrim = trimOrder[trimOrder.length - 1]
    if (trueTrim >= lastTrim.trim) return row.vols[lastTrim.idx]
    for (let j = 0; j < trimOrder.length - 1; j++) {
      const tLow = trimOrder[j]
      const tHigh = trimOrder[j + 1]
      if (trueTrim >= tLow.trim && trueTrim <= tHigh.trim) {
        const span = tHigh.trim - tLow.trim
        const r = span === 0 ? 0 : (trueTrim - tLow.trim) / span
        const vLow = row.vols[tLow.idx]
        const vHigh = row.vols[tHigh.idx]
        return vLow + r * (vHigh - vLow)
      }
    }
    return row.vols[trimOrder[0].idx]
  }

  if (sounding <= sorted[0].sounding) {
    return {
      value: interpAtTrim(sorted[0]),
      low: { sounding: sorted[0].sounding, volume: interpAtTrim(sorted[0]) },
      high: { sounding: sorted[0].sounding, volume: interpAtTrim(sorted[0]) },
      ratio: 0,
    }
  }
  const last = sorted[sorted.length - 1]
  if (sounding >= last.sounding) {
    return {
      value: interpAtTrim(last),
      low: { sounding: last.sounding, volume: interpAtTrim(last) },
      high: { sounding: last.sounding, volume: interpAtTrim(last) },
      ratio: 1,
    }
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const rLow = sorted[i]
    const rHigh = sorted[i + 1]
    if (sounding >= rLow.sounding && sounding <= rHigh.sounding) {
      const span = rHigh.sounding - rLow.sounding
      const ratio = span === 0 ? 0 : (sounding - rLow.sounding) / span
      const vLow = interpAtTrim(rLow)
      const vHigh = interpAtTrim(rHigh)
      return {
        value: vLow + ratio * (vHigh - vLow),
        low: { sounding: rLow.sounding, volume: vLow },
        high: { sounding: rHigh.sounding, volume: vHigh },
        ratio,
      }
    }
  }
  return null
}

/**
 * Tính toán khối lượng một két từ đo Sounding / Ullage
 */
export function calculateTankMeasurement(tank, reading, trueTrim = 0, lbp = 196) {
  const mode = reading?.mode || 'sounding'
  const rawVal = Number(reading?.value ?? 0)
  const sg15 = Number(reading?.density ?? tank.defaultSG)
  const temp = Number(reading?.temp ?? tank.defaultTemp)
  const rawVcf = reading?.vcf !== '' && reading?.vcf != null ? Number(reading.vcf) : tank.defaultVCF
  const explicitVcf = rawVcf !== '' && rawVcf != null && Number.isFinite(Number(rawVcf)) ? Number(rawVcf) : null

  // Đổi Ullage -> Sounding nếu người dùng đo kiểu Ullage
  const rawSounding =
    mode === 'ullage' ? Math.max(0, tank.maxSounding - rawVal) : Math.max(0, rawVal)

  // Nếu có bảng 2 chiều theo Trim (như tàu HACHINOHE MARU), dùng nội suy song tuyến trực tiếp
  const trimInterp =
    tank.trimTable && tank.trimValues
      ? interpolateTankTrimTable(tank, rawSounding, trueTrim)
      : null

  // Nếu không có bảng trim 2D, áp dụng hiệu chỉnh chúi ống đo đơn giản
  const trimCorrM =
    !trimInterp && rawSounding > 0.01 && rawSounding < tank.maxSounding - 0.01
      ? -(trueTrim / lbp) * (tank.pipeOffsetFromMid || 0)
      : 0

  const correctedSounding = Math.max(0, Math.min(tank.maxSounding, rawSounding + trimCorrM))
  const interp =
    trimInterp || interpolateTable(tank.calibration, 'sounding', 'volume', correctedSounding)
  const volume = interp.value

  // Nếu có hệ số VCF chuẩn (từ Excel FO/DO), dùng Volume * VCF * D15; ngược lại hiệu chỉnh nhiệt độ gần đúng
  const effectiveDensity =
    explicitVcf !== null
      ? sg15 * Number(explicitVcf)
      : correctOilDensityByTemp(sg15, temp, tank.category)
  const weight = volume * effectiveDensity
  const fillPct = tank.maxVolume > 0 ? Math.min(100, (volume / tank.maxVolume) * 100) : 0

  return {
    tankId: tank.id,
    mode,
    rawVal,
    rawSounding,
    trimCorrM,
    correctedSounding,
    volume,
    sg15,
    vcf: explicitVcf,
    temp,
    effectiveDensity,
    weight,
    fillPct,
    lowRow: interp.low,
    highRow: interp.high,
    ratio: interp.ratio,
    usedTrimTable: Boolean(trimInterp),
  }
}

/**
 * Tính toán toàn bộ một đợt khảo sát (Initial hoặc Final)
 */
export function calculateSurveyStage(stage, vessel, hydroTable, tanks) {
  const d = stage.drafts
  const lbp = Number(vessel.lbp) || 196
  const dF = Number(vessel.dF) || 0
  const dA = Number(vessel.dA) || 0
  const dM = Number(vessel.dM) || 0
  const dockDensity = Number(stage.dockDensity) || 1.025
  const stdDensity = 1.025
  const lcfConvention = vessel.lcfConvention || 'aft' // 'aft' (+ về lái) hoặc 'fwd' (+ về mũi)

  // Trung bình mạn trái / phải
  const fwdMean = (Number(d.fp) + Number(d.fs)) / 2
  const midMean = (Number(d.mp) + Number(d.ms)) / 2
  const aftMean = (Number(d.ap) + Number(d.as)) / 2

  // Độ nghiêng (List/Heel): + nghiêng Trái, - nghiêng Phải
  const heelFwd = Number(d.fp) - Number(d.fs)
  const heelMid = Number(d.mp) - Number(d.ms)
  const heelAft = Number(d.ap) - Number(d.as)

  // Khoảng cách giữa thước mớn mũi và thước mớn lái
  const lbm = Math.max(1, lbp - dF - dA)

  // Độ chúi biểu kiến (Apparent Trim): + chúi lái (by stern), - chúi mũi (by head)
  const apparentTrim = aftMean - fwdMean

  // Hiệu chỉnh đưa về các đường vuông góc (FP, Midship, AP)
  const corrF = -(dF * apparentTrim) / lbm
  const corrM = -(dM * apparentTrim) / lbm
  const corrA = (dA * apparentTrim) / lbm

  const fwdCorr = fwdMean + corrF
  const midCorr = midMean + corrM
  const aftCorr = aftMean + corrA

  // Độ chúi thực (True Trim)
  const trueTrim = aftCorr - fwdCorr

  // Mớn nước trung bình cơ học & độ võng/cong (Hogging/Sagging)
  const meanFA = (fwdCorr + aftCorr) / 2
  const deflection = midCorr - meanFA // >0 Sagging (võng), <0 Hogging (vồng)
  const deflectionType =
    Math.abs(deflection) < 0.01 ? 'Cân bằng' : deflection > 0 ? 'Sagging (Võng giữa)' : 'Hogging (Vồng giữa)'

  // Quarter Mean (Mean of Means)
  const quarterMean = (fwdCorr + 6 * midCorr + aftCorr) / 8

  // Tra cứu bảng thủy tĩnh
  const hydro = lookupHydrostatic(hydroTable, quarterMean)
  const hydroPlus = lookupHydrostatic(hydroTable, quarterMean + 0.5)
  const hydroMinus = lookupHydrostatic(hydroTable, quarterMean - 0.5)

  const mtc1 = hydroPlus.mtc
  const mtc2 = hydroMinus.mtc
  const dMtcDz = mtc1 - mtc2 // MTC(QM+0.5) - MTC(QM-0.5)

  // Hiệu chỉnh chúi lần 1 (First Trim Correction)
  const lcfSign = lcfConvention === 'aft' ? 1 : -1
  const trimCorr1 = (lcfSign * trueTrim * hydro.tpc * hydro.lcf * 100) / lbp

  // Hiệu chỉnh chúi lần 2 (Second Trim Correction / Nemoto)
  const trimCorr2 = (50 * trueTrim * trueTrim * dMtcDz) / lbp

  // Lượng giãn nước sau hiệu chỉnh chúi (ở tỷ trọng 1.025)
  const dispTrimCorrected = hydro.displacement + trimCorr1 + trimCorr2

  // Hiệu chỉnh tỷ trọng nước cảng
  const densityCorr = dispTrimCorrected * ((dockDensity - stdDensity) / stdDensity)
  const dispCorrected = dispTrimCorrected + densityCorr

  // Tính toán toàn bộ các két khấu trừ (Deductibles)
  const tankResults = tanks.map((tank) =>
    calculateTankMeasurement(tank, stage.tanks?.[tank.id], trueTrim, lbp)
  )

  const deductiblesByGroup = {
    ballast: 0,
    freshWater: 0,
    fuelOil: 0,
    dieselOil: 0,
    lubOil: 0,
    others: 0,
  }

  for (let i = 0; i < tanks.length; i++) {
    const cat = tanks[i].category
    const w = tankResults[i].weight
    if (cat === 'BW') deductiblesByGroup.ballast += w
    else if (cat === 'FW') deductiblesByGroup.freshWater += w
    else if (cat === 'FO') deductiblesByGroup.fuelOil += w
    else if (cat === 'DO') deductiblesByGroup.dieselOil += w
    else if (cat === 'LO') deductiblesByGroup.lubOil += w
    else deductiblesByGroup.others += w
  }

  const otherDeductible = Number(stage.otherDeductible) || 0
  deductiblesByGroup.others += otherDeductible

  const totalDeductibles =
    deductiblesByGroup.ballast +
    deductiblesByGroup.freshWater +
    deductiblesByGroup.fuelOil +
    deductiblesByGroup.dieselOil +
    deductiblesByGroup.lubOil +
    deductiblesByGroup.others

  const netDisplacement = dispCorrected - totalDeductibles

  return {
    fwdMean,
    midMean,
    aftMean,
    heelFwd,
    heelMid,
    heelAft,
    lbm,
    apparentTrim,
    corrF,
    corrM,
    corrA,
    fwdCorr,
    midCorr,
    aftCorr,
    trueTrim,
    meanFA,
    deflection,
    deflectionType,
    quarterMean,
    hydro,
    mtc1,
    mtc2,
    dMtcDz,
    trimCorr1,
    trimCorr2,
    dispTrimCorrected,
    densityCorr,
    dispCorrected,
    tankResults,
    deductiblesByGroup,
    otherDeductible,
    totalDeductibles,
    netDisplacement,
    dockDensity,
  }
}

/**
 * Tính toán tổng hợp so sánh Initial vs Final và B/L
 */
export function calculateSummary(initialCalc, finalCalc, vessel) {
  const lightship = Number(vessel.lightship) || 0
  const declaredConstant = Number(vessel.declaredConstant) || 0
  const blWeight = Number(vessel.blWeight) || 0
  const operation = vessel.operation || 'loading' // 'loading' | 'discharging'

  // Hằng số tàu được xác định ở đợt tàu rỗng/dằn (Loading -> Initial, Discharging -> Final)
  const calculatedConstant =
    operation === 'loading'
      ? initialCalc.netDisplacement - lightship
      : finalCalc.netDisplacement - lightship
  const finalConstant = finalCalc.netDisplacement - lightship
  const constantDiff = calculatedConstant - declaredConstant

  const cargoWeight =
    operation === 'loading'
      ? finalCalc.netDisplacement - initialCalc.netDisplacement
      : initialCalc.netDisplacement - finalCalc.netDisplacement

  const blDiff = cargoWeight - blWeight
  const blDiffPct = blWeight > 0 ? (blDiff / blWeight) * 100 : 0

  // Cảnh báo kiểm tra chuyên môn
  const warnings = []
  if (Math.abs(initialCalc.trueTrim) > 2.5) {
    warnings.push({
      level: 'warning',
      text: `Độ chúi ban đầu khá lớn (${fmt(initialCalc.trueTrim, 2)} m). Nên kiểm tra lại sai số hiệu chỉnh chúi lần 2.`,
    })
  }
  if (Math.abs(finalCalc.trueTrim) > 2.5) {
    warnings.push({
      level: 'warning',
      text: `Độ chúi cuối cùng khá lớn (${fmt(finalCalc.trueTrim, 2)} m). Nên kiểm tra độ nghiêng và bảng két.`,
    })
  }
  if (Math.abs(initialCalc.deflection) > 0.15 || Math.abs(finalCalc.deflection) > 0.15) {
    warnings.push({
      level: 'warning',
      text: `Phát hiện độ võng/vồng thân tàu vượt 0.15 m (Ban đầu: ${fmtSigned(initialCalc.deflection, 3)} m, Cuối: ${fmtSigned(finalCalc.deflection, 3)} m).`,
    })
  }
  if (Math.abs(initialCalc.heelMid) > 0.25 || Math.abs(finalCalc.heelMid) > 0.25) {
    warnings.push({
      level: 'warning',
      text: `Tàu bị nghiêng ngang đáng kể ở giữa tàu (Ban đầu: ${fmtSigned(initialCalc.heelMid, 2)} m, Cuối: ${fmtSigned(finalCalc.heelMid, 2)} m). Cần kiểm tra hiệu chỉnh nghiêng cho két.`,
    })
  }
  if (calculatedConstant < 0) {
    warnings.push({
      level: 'danger',
      text: `Hằng số tàu (Constant) bị âm (${fmt(calculatedConstant, 1)} MT). Kiểm tra lại mớn nước, Lightship hoặc khấu trừ két.`,
    })
  }
  if (blWeight > 0 && Math.abs(blDiffPct) > 0.5) {
    warnings.push({
      level: 'warning',
      text: `Chênh lệch so với Vận đơn (B/L) là ${fmtSigned(blDiffPct, 2)}% (vượt ngưỡng ±0.5% thông lệ giám định).`,
    })
  }
  if (cargoWeight < 0) {
    warnings.push({
      level: 'danger',
      text: `Khối lượng hàng bị âm (${fmt(cargoWeight, 1)} MT). Kiểm tra lại chế độ Xếp hàng / Dỡ hàng hoặc số liệu Ban đầu / Cuối cùng.`,
    })
  }
  if (initialCalc.hydro.clamped || finalCalc.hydro.clamped) {
    warnings.push({
      level: 'danger',
      isInputIssue: true,
      text: `Mớn nước QM nằm ngoài phạm vi bảng thủy tĩnh hiện tại.`,
    })
  }

  return {
    lightship,
    declaredConstant,
    calculatedConstant,
    finalConstant,
    constantDiff,
    cargoWeight,
    blWeight,
    blDiff,
    blDiffPct,
    operation,
    warnings,
  }
}

/**
 * Chuyển CSV text -> mảng bảng thủy tĩnh
 */
export function parseHydrostaticCSV(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const rows = []
  for (const line of lines) {
    const parts = line.split(/[,;\t]+/).map((p) => p.trim())
    if (parts.length < 5) continue
    const draft = Number(parts[0])
    const displacement = Number(parts[1])
    const tpc = Number(parts[2])
    const lcf = Number(parts[3])
    const mtc = Number(parts[4])
    if ([draft, displacement, tpc, lcf, mtc].some((n) => !Number.isFinite(n))) continue
    rows.push({
      draft,
      displacement,
      tpc,
      lcf,
      mtc,
      kb: Number(parts[5]) || 0,
      kmt: Number(parts[6]) || 0,
    })
  }
  return rows.sort((a, b) => a.draft - b.draft)
}

/**
 * Tạo nội dung CSV báo cáo kết quả khảo sát
 */
export function buildReportCSV(
  vessel,
  initialCalc,
  finalCalc,
  summary,
  hydroEstimated = false,
  initialStage = null,
  finalStage = null
) {
  const draftVal = (stage, key) => {
    const v = Number(stage?.drafts?.[key])
    return stage?.drafts?.[key] != null && stage.drafts[key] !== '' && Number.isFinite(v) ? round(v, 3) : ''
  }
  const rows = [
    ['BIÊN BẢN KHẢO SÁT MỚN NƯỚC (DRAFT SURVEY REPORT)'],
    ...(hydroEstimated ? [['Lưu ý', 'Bảng thủy tĩnh là ước tính, chỉ để luyện tập']] : []),
    ['Tên tàu', vessel.name, 'IMO', vessel.imo],
    ['Cảng khảo sát', vessel.port, 'Loại hàng', vessel.cargoType],
    ['Nghiệp vụ', vessel.operation === 'loading' ? 'Xếp hàng' : 'Dỡ hàng', 'Ngày khảo sát', vessel.surveyDate],
    ['Giám định viên', vessel.surveyor, 'Thuyền trưởng', vessel.master],
    [''],
    ['THÔNG SỐ', 'BAN ĐẦU (INITIAL)', 'CUỐI CÙNG (FINAL)', 'ĐƠN VỊ'],
    ['Mớn Mũi Trái (FP)', draftVal(initialStage, 'fp'), draftVal(finalStage, 'fp'), 'm'],
    ['Mớn Mũi Phải (FS)', draftVal(initialStage, 'fs'), draftVal(finalStage, 'fs'), 'm'],
    ['Mớn Giữa Trái (MP)', draftVal(initialStage, 'mp'), draftVal(finalStage, 'mp'), 'm'],
    ['Mớn Giữa Phải (MS)', draftVal(initialStage, 'ms'), draftVal(finalStage, 'ms'), 'm'],
    ['Mớn Lái Trái (AP)', draftVal(initialStage, 'ap'), draftVal(finalStage, 'ap'), 'm'],
    ['Mớn Lái Phải (AS)', draftVal(initialStage, 'as'), draftVal(finalStage, 'as'), 'm'],
    ['Mớn Mũi TB (F_mean)', round(initialCalc.fwdMean, 3), round(finalCalc.fwdMean, 3), 'm'],
    ['Mớn Giữa TB (M_mean)', round(initialCalc.midMean, 3), round(finalCalc.midMean, 3), 'm'],
    ['Mớn Lái TB (A_mean)', round(initialCalc.aftMean, 3), round(finalCalc.aftMean, 3), 'm'],
    ['Hiệu chỉnh FP (Corr_F)', round(initialCalc.corrF, 4), round(finalCalc.corrF, 4), 'm'],
    ['Hiệu chỉnh Giữa (Corr_M)', round(initialCalc.corrM, 4), round(finalCalc.corrM, 4), 'm'],
    ['Hiệu chỉnh AP (Corr_A)', round(initialCalc.corrA, 4), round(finalCalc.corrA, 4), 'm'],
    ['Độ chúi thực (True Trim)', round(initialCalc.trueTrim, 3), round(finalCalc.trueTrim, 3), 'm'],
    ['Quarter Mean (QM)', round(initialCalc.quarterMean, 4), round(finalCalc.quarterMean, 4), 'm'],
    ['Lượng giãn nước tra bảng (SW)', round(initialCalc.hydro.displacement, 2), round(finalCalc.hydro.displacement, 2), 'MT'],
    ['TPC', round(initialCalc.hydro.tpc, 2), round(finalCalc.hydro.tpc, 2), 'MT/cm'],
    ['LCF', round(initialCalc.hydro.lcf, 2), round(finalCalc.hydro.lcf, 2), 'm'],
    ['Hiệu chỉnh chúi lần 1', round(initialCalc.trimCorr1, 2), round(finalCalc.trimCorr1, 2), 'MT'],
    ['Hiệu chỉnh chúi lần 2 (Nemoto)', round(initialCalc.trimCorr2, 2), round(finalCalc.trimCorr2, 2), 'MT'],
    ['Tỷ trọng nước cảng', round(initialCalc.dockDensity, 4), round(finalCalc.dockDensity, 4), 't/m3'],
    ['Hiệu chỉnh tỷ trọng', round(initialCalc.densityCorr, 2), round(finalCalc.densityCorr, 2), 'MT'],
    ['Lượng giãn nước hiệu chỉnh', round(initialCalc.dispCorrected, 2), round(finalCalc.dispCorrected, 2), 'MT'],
    ['Nước dằn (BW)', round(initialCalc.deductiblesByGroup.ballast, 2), round(finalCalc.deductiblesByGroup.ballast, 2), 'MT'],
    ['Nước ngọt (FW)', round(initialCalc.deductiblesByGroup.freshWater, 2), round(finalCalc.deductiblesByGroup.freshWater, 2), 'MT'],
    ['Dầu nặng (HFO)', round(initialCalc.deductiblesByGroup.fuelOil, 2), round(finalCalc.deductiblesByGroup.fuelOil, 2), 'MT'],
    ['Dầu DO (MDO)', round(initialCalc.deductiblesByGroup.dieselOil, 2), round(finalCalc.deductiblesByGroup.dieselOil, 2), 'MT'],
    ['Dầu nhờn (LO)', round(initialCalc.deductiblesByGroup.lubOil, 2), round(finalCalc.deductiblesByGroup.lubOil, 2), 'MT'],
    ['Khấu trừ khác', round(initialCalc.deductiblesByGroup.others, 2), round(finalCalc.deductiblesByGroup.others, 2), 'MT'],
    ['Tổng khấu trừ (Deductibles)', round(initialCalc.totalDeductibles, 2), round(finalCalc.totalDeductibles, 2), 'MT'],
    ['Lượng giãn nước ròng (Net Disp)', round(initialCalc.netDisplacement, 2), round(finalCalc.netDisplacement, 2), 'MT'],
    [''],
    ['KẾT QUẢ CUỐI CÙNG'],
    ['Lightship (Tàu không)', round(summary.lightship, 2), 'MT'],
    ['Hằng số tính toán (Constant)', round(summary.calculatedConstant, 2), 'MT'],
    ['Khối lượng hàng khảo sát', round(summary.cargoWeight, 2), 'MT'],
    ['Khối lượng theo vận đơn (B/L)', round(summary.blWeight, 2), 'MT'],
    ['Chênh lệch so với B/L', round(summary.blDiff, 2), 'MT'],
    ['Chênh lệch (%)', round(summary.blDiffPct, 3), '%'],
  ]
  return rows.map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
}
