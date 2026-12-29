/**
 * Các bước tự tính của người học và phần chấm điểm.
 * Đáp án luôn lấy từ draftCalc.js; file này chỉ mô tả bước tính và so sánh.
 *
 * Mỗi bước: { id, group, label, formula, unit, digits, tol, answer(ctx), inputs(ctx), worked(ctx) }
 *   inputs : [tên, giá trị hiển thị][] — chỉ gồm số đo và kết quả của các bước trước
 *   worked : phép thế số, chỉ hiện sau khi bước đã hoàn thành
 */
import { fmt, fmtSigned } from './draftCalc'

export const EMPTY_PRACTICE = { initial: {}, final: {}, summary: {}, constantBasic: {}, constantAdvanced: {} }

export const STEP_GROUPS = {
  mean: '1. Mớn nước trung bình đọc trên mạn tàu',
  perp: '2. Hiệu chỉnh về các đường vuông góc & Quarter Mean',
  hydro: '3. Tra và nội suy bảng thủy tĩnh (nước biển 1.025 t/m³)',
  corr: '4. Hiệu chỉnh độ chúi & tỷ trọng nước cảng',
  net: '5. Khấu trừ két & lượng giãn nước ròng',
  result: '6. Kết luận khối lượng hàng',
  'lesson-light': 'Tàu không hàng: khấu trừ và lượng giãn nước ròng',
  'lesson-constant': 'Xác định hằng số tàu',
  'lesson-loaded': 'Tàu có hàng: khấu trừ và lượng giãn nước ròng',
  'lesson-cargo': 'Dùng hằng số để tính trọng lượng hàng trên tàu',
}

const m4 = (v) => `${fmt(v, 4)} m`
const s4 = (v) => `${fmtSigned(v, 4)} m`
const mt = (v) => `${fmt(v, 2)} MT`
const smt = (v) => `${fmtSigned(v, 2)} MT`
const p = (v, d = 4) => (v < 0 ? `(${fmt(v, d)})` : fmt(v, d))
const lcfSign = (vessel) => (vessel.lcfConvention === 'fwd' ? '-' : '')

/** Hai dòng kẹp quanh mớn cần tra, để người học tự nội suy */
export function bracketRows(table, draft) {
  const sorted = [...table].sort((a, b) => a.draft - b.draft)
  if (draft <= sorted[0].draft) return [sorted[0]]
  const hi = sorted.findIndex((r) => r.draft >= draft)
  if (hi === -1) return [sorted[sorted.length - 1]]
  return sorted[hi].draft === draft ? [sorted[hi]] : [sorted[hi - 1], sorted[hi]]
}

const meanStep = (id, name, a, b, key) => ({
  id,
  group: 'mean',
  label: `Mớn ${name} trung bình`,
  formula: `(${a.toUpperCase()} + ${b.toUpperCase()}) / 2`,
  unit: 'm',
  digits: 3,
  tol: 0.001,
  answer: ({ calc }) => calc[key],
  inputs: ({ stage }) => [
    [a.toUpperCase(), `${fmt(Number(stage.drafts[a]), 3)} m`],
    [b.toUpperCase(), `${fmt(Number(stage.drafts[b]), 3)} m`],
  ],
  worked: ({ stage }) => `(${fmt(Number(stage.drafts[a]), 3)} + ${fmt(Number(stage.drafts[b]), 3)}) / 2`,
})

// Hiệu chỉnh vuông góc chỉ cỡ vài mm, nên sai số cho phép phải nhỏ hơn thì mới phát hiện được lỗi dấu
// dist là tên trường dữ liệu (dF, dM, dA); trên giao diện hiển thị là lF, lM, lA
const corrStep = (id, name, dist, sign) => ({
  id,
  group: 'perp',
  label: `Hiệu chỉnh ${name} (Corr ${dist[1]})`,
  formula: `${sign}l${dist[1]} × Trim biểu kiến / LBM`,
  unit: 'm',
  digits: 4,
  tol: 0.0006,
  answer: ({ calc }) => calc[id],
  inputs: ({ calc, vessel }) => [
    [`l${dist[1]}`, `${fmt(Number(vessel[dist]), 2)} m`],
    ['Trim biểu kiến', s4(calc.apparentTrim)],
    ['LBM', `${fmt(calc.lbm, 2)} m`],
  ],
  worked: ({ calc, vessel }) =>
    `${sign}${p(Number(vessel[dist]), 2)} × ${p(calc.apparentTrim)} / ${fmt(calc.lbm, 2)}`,
})

const perpDraftStep = (id, name, meanKey, corrKey) => ({
  id,
  group: 'perp',
  label: `Mớn ${name} sau hiệu chỉnh`,
  formula: `Mớn ${name} trung bình + Hiệu chỉnh ${name}`,
  unit: 'm',
  digits: 4,
  tol: 0.001,
  answer: ({ calc }) => calc[id],
  inputs: ({ calc }) => [
    ['Trung bình', m4(calc[meanKey])],
    ['Hiệu chỉnh', s4(calc[corrKey])],
  ],
  worked: ({ calc }) => `${fmt(calc[meanKey], 4)} + ${p(calc[corrKey])}`,
})

const lookupStep = (id, label, unit, tol, column, draftOf, draftLabel, answer) => ({
  id,
  group: 'hydro',
  auto: true,
  label,
  formula: 'Dưới + (Mớn - Mớn dưới) / (Mớn trên - Mớn dưới) × (Trên - Dưới)',
  unit,
  digits: 2,
  tol,
  answer,
  inputs: ({ calc, hydroTable }) => {
    const d = draftOf(calc)
    return [
      [draftLabel, m4(d)],
      ...bracketRows(hydroTable, d).map((r) => [`Bảng tại ${fmt(r.draft, 2)} m`, fmt(r[column], 2)]),
    ]
  },
  worked: ({ calc, hydroTable }) => {
    const d = draftOf(calc)
    const [lo, hi] = bracketRows(hydroTable, d)
    if (!hi) return `Lấy thẳng giá trị trong bảng: ${fmt(lo[column], 2)}`
    return `${fmt(lo[column], 2)} + (${fmt(d, 4)} - ${fmt(lo.draft, 2)}) / ${fmt(hi.draft - lo.draft, 2)} × (${fmt(hi[column], 2)} - ${p(lo[column], 2)})`
  },
})

const qmOf = (c) => c.quarterMean

export const STAGE_STEPS = [
  meanStep('fwdMean', 'mũi', 'fp', 'fs', 'fwdMean'),
  meanStep('midMean', 'giữa', 'mp', 'ms', 'midMean'),
  meanStep('aftMean', 'lái', 'ap', 'as', 'aftMean'),
  {
    id: 'apparentTrim',
    group: 'mean',
    label: 'Độ chúi biểu kiến (Apparent Trim)',
    formula: 'Mớn lái TB - Mớn mũi TB   (+ là chúi lái)',
    unit: 'm',
    digits: 3,
    tol: 0.001,
    answer: ({ calc }) => calc.apparentTrim,
    inputs: ({ calc }) => [
      ['Lái TB', m4(calc.aftMean)],
      ['Mũi TB', m4(calc.fwdMean)],
    ],
    worked: ({ calc }) => `${fmt(calc.aftMean, 4)} - ${fmt(calc.fwdMean, 4)}`,
  },

  corrStep('corrF', 'mũi', 'dF', '-'),
  corrStep('corrM', 'giữa', 'dM', '-'),
  corrStep('corrA', 'lái', 'dA', '+'),
  perpDraftStep('fwdCorr', 'mũi', 'fwdMean', 'corrF'),
  perpDraftStep('midCorr', 'giữa', 'midMean', 'corrM'),
  perpDraftStep('aftCorr', 'lái', 'aftMean', 'corrA'),
  {
    id: 'trueTrim',
    group: 'perp',
    label: 'Độ chúi thực (True Trim)',
    formula: 'Mớn lái sau HC - Mớn mũi sau HC',
    unit: 'm',
    digits: 4,
    tol: 0.001,
    answer: ({ calc }) => calc.trueTrim,
    inputs: ({ calc }) => [
      ['Lái', m4(calc.aftCorr)],
      ['Mũi', m4(calc.fwdCorr)],
    ],
    worked: ({ calc }) => `${fmt(calc.aftCorr, 4)} - ${fmt(calc.fwdCorr, 4)}`,
  },
  {
    id: 'deflection',
    group: 'perp',
    label: 'Độ võng / vồng thân tàu',
    formula: 'Mớn giữa - (Mớn mũi + Mớn lái) / 2   (+ là võng)',
    unit: 'm',
    digits: 4,
    tol: 0.001,
    answer: ({ calc }) => calc.deflection,
    inputs: ({ calc }) => [
      ['Mũi', m4(calc.fwdCorr)],
      ['Giữa', m4(calc.midCorr)],
      ['Lái', m4(calc.aftCorr)],
    ],
    worked: ({ calc }) => `${fmt(calc.midCorr, 4)} - (${fmt(calc.fwdCorr, 4)} + ${fmt(calc.aftCorr, 4)}) / 2`,
  },
  {
    id: 'quarterMean',
    group: 'perp',
    label: 'Mớn nước Quarter Mean (QM)',
    formula: '(Mũi + 6 × Giữa + Lái) / 8',
    unit: 'm',
    digits: 4,
    tol: 0.001,
    answer: ({ calc }) => calc.quarterMean,
    inputs: ({ calc }) => [
      ['Mũi', m4(calc.fwdCorr)],
      ['Giữa', m4(calc.midCorr)],
      ['Lái', m4(calc.aftCorr)],
    ],
    worked: ({ calc }) => `(${fmt(calc.fwdCorr, 4)} + 6 × ${fmt(calc.midCorr, 4)} + ${fmt(calc.aftCorr, 4)}) / 8`,
  },

  lookupStep('dispSW', 'Lượng giãn nước tra bảng', 'MT', 1, 'displacement', qmOf, 'QM', ({ calc }) => calc.hydro.displacement),
  lookupStep('tpc', 'TPC tại QM', 'MT/cm', 0.02, 'tpc', qmOf, 'QM', ({ calc }) => calc.hydro.tpc),
  lookupStep('lcf', 'LCF tại QM', 'm', 0.02, 'lcf', qmOf, 'QM', ({ calc }) => calc.hydro.lcf),
  lookupStep('mtc1', 'MTC₁ tại QM + 0.50 m', 'MT·m/cm', 0.02, 'mtc', (c) => c.quarterMean + 0.5, 'QM + 0.50', ({ calc }) => calc.mtc1),
  lookupStep('mtc2', 'MTC₂ tại QM - 0.50 m', 'MT·m/cm', 0.02, 'mtc', (c) => c.quarterMean - 0.5, 'QM - 0.50', ({ calc }) => calc.mtc2),
  {
    id: 'dMtcDz',
    group: 'hydro',
    auto: true,
    label: 'Lượng thay đổi mômen chênh mớn (dMTC/dZ = ΔMTC)',
    formula: 'MTC₁ - MTC₂   (MTC tại QM + 0.50 m − MTC tại QM - 0.50 m)',
    unit: 'MT·m/cm',
    digits: 2,
    tol: 0.02,
    answer: ({ calc }) => calc.dMtcDz,
    inputs: ({ calc }) => [
      ['MTC₁ (QM + 0.50)', `${fmt(calc.mtc1, 2)} MT·m/cm`],
      ['MTC₂ (QM - 0.50)', `${fmt(calc.mtc2, 2)} MT·m/cm`],
    ],
    worked: ({ calc }) => `${fmt(calc.mtc1, 2)} - ${p(calc.mtc2, 2)}`,
  },

  {
    id: 'trimCorr1',
    group: 'corr',
    label: 'Hiệu chỉnh chúi lần 1',
    formula: 'Trim × TPC × LCF × 100 / LBP   (đổi dấu nếu LCF + về mũi)',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ calc }) => calc.trimCorr1,
    inputs: ({ calc, vessel }) => [
      ['Trim thực', s4(calc.trueTrim)],
      ['TPC', fmt(calc.hydro.tpc, 4)],
      [`LCF (+ về ${vessel.lcfConvention === 'fwd' ? 'mũi' : 'lái'})`, s4(calc.hydro.lcf)],
      ['LBP', `${fmt(Number(vessel.lbp), 2)} m`],
    ],
    worked: ({ calc, vessel }) =>
      `${lcfSign(vessel)}${p(calc.trueTrim)} × ${fmt(calc.hydro.tpc, 4)} × ${p(calc.hydro.lcf)} × 100 / ${fmt(Number(vessel.lbp), 2)}`,
  },
  {
    id: 'trimCorr2',
    group: 'corr',
    label: 'Hiệu chỉnh chúi lần 2 (Nemoto)',
    formula: '50 × Trim² × (dMTC/dZ) / LBP   với dMTC/dZ = MTC₁ - MTC₂',
    unit: 'MT',
    digits: 2,
    tol: 0.1,
    answer: ({ calc }) => calc.trimCorr2,
    inputs: ({ calc, vessel }) => [
      ['Trim thực', s4(calc.trueTrim)],
      ['MTC₁', fmt(calc.mtc1, 4)],
      ['MTC₂', fmt(calc.mtc2, 4)],
      ['dMTC/dZ (ΔMTC)', fmt(calc.dMtcDz, 4)],
      ['LBP', `${fmt(Number(vessel.lbp), 2)} m`],
    ],
    worked: ({ calc, vessel }) =>
      `50 × ${p(calc.trueTrim)}² × ${p(calc.dMtcDz)} / ${fmt(Number(vessel.lbp), 2)}`,
  },
  {
    id: 'densityCorr',
    group: 'corr',
    label: 'Hiệu chỉnh tỷ trọng nước cảng',
    formula: '(Disp tra bảng + HC chúi 1 + HC chúi 2) × (ρ - 1.025) / 1.025',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ calc }) => calc.densityCorr,
    inputs: ({ calc }) => [
      ['Disp tra bảng', mt(calc.hydro.displacement)],
      ['HC chúi 1', smt(calc.trimCorr1)],
      ['HC chúi 2', smt(calc.trimCorr2)],
      ['ρ', `${fmt(calc.dockDensity, 4)} t/m³`],
    ],
    worked: ({ calc }) => `${fmt(calc.dispTrimCorrected, 2)} × (${fmt(calc.dockDensity, 4)} - 1.025) / 1.025`,
  },
  {
    id: 'dispCorrected',
    group: 'corr',
    label: 'Lượng giãn nước sau mọi hiệu chỉnh',
    formula: 'Disp tra bảng + HC chúi 1 + HC chúi 2 + HC tỷ trọng',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ calc }) => calc.dispCorrected,
    inputs: ({ calc }) => [
      ['Disp tra bảng', mt(calc.hydro.displacement)],
      ['HC chúi 1', smt(calc.trimCorr1)],
      ['HC chúi 2', smt(calc.trimCorr2)],
      ['HC tỷ trọng', smt(calc.densityCorr)],
    ],
    worked: ({ calc }) =>
      `${fmt(calc.hydro.displacement, 2)} + ${p(calc.trimCorr1, 2)} + ${p(calc.trimCorr2, 2)} + ${p(calc.densityCorr, 2)}`,
  },

  {
    id: 'totalDeductibles',
    group: 'net',
    label: 'Tổng khấu trừ (Total Deductibles)',
    formula: 'BW + FW + HFO + MDO + LO + Khác',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ calc }) => calc.totalDeductibles,
    inputs: ({ calc }) => {
      const g = calc.deductiblesByGroup
      return [
        ['BW', mt(g.ballast)],
        ['FW', mt(g.freshWater)],
        ['HFO', mt(g.fuelOil)],
        ['MDO', mt(g.dieselOil)],
        ['LO', mt(g.lubOil)],
        ['Khác', mt(g.others)],
      ]
    },
    worked: ({ calc }) => Object.values(calc.deductiblesByGroup).map((v) => fmt(v, 2)).join(' + '),
  },
  {
    id: 'netDisplacement',
    group: 'net',
    label: 'Lượng giãn nước ròng (Net Displacement)',
    formula: 'Lượng giãn nước sau hiệu chỉnh - Tổng khấu trừ',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ calc }) => calc.netDisplacement,
    inputs: ({ calc }) => [
      ['Disp sau HC', mt(calc.dispCorrected)],
      ['Tổng khấu trừ', mt(calc.totalDeductibles)],
    ],
    worked: ({ calc }) => `${fmt(calc.dispCorrected, 2)} - ${fmt(calc.totalDeductibles, 2)}`,
  },
]

export const SUMMARY_STEPS = [
  {
    id: 'constant',
    group: 'result',
    label: 'Hằng số tàu (Constant)',
    formula: 'Net Displacement lúc tàu không hàng - Lightship',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ summary }) => summary.calculatedConstant,
    inputs: ({ summary, initialCalc, finalCalc }) => [
      ['Nghiệp vụ', summary.operation === 'loading' ? 'Xếp hàng' : 'Dỡ hàng'],
      ['Net Ban đầu', mt(initialCalc.netDisplacement)],
      ['Net Cuối', mt(finalCalc.netDisplacement)],
      ['Lightship', mt(summary.lightship)],
    ],
    worked: ({ summary, initialCalc, finalCalc }) =>
      `${fmt((summary.operation === 'loading' ? initialCalc : finalCalc).netDisplacement, 2)} - ${fmt(summary.lightship, 2)}`,
  },
  {
    id: 'cargoWeight',
    group: 'result',
    label: 'Khối lượng hàng',
    formula: 'Net lúc có hàng - Net lúc không hàng',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ summary }) => summary.cargoWeight,
    inputs: ({ summary, initialCalc, finalCalc }) => [
      ['Nghiệp vụ', summary.operation === 'loading' ? 'Xếp hàng' : 'Dỡ hàng'],
      ['Net Ban đầu', mt(initialCalc.netDisplacement)],
      ['Net Cuối', mt(finalCalc.netDisplacement)],
    ],
    worked: ({ summary, initialCalc, finalCalc }) => {
      const nets = [finalCalc.netDisplacement, initialCalc.netDisplacement]
      if (summary.operation !== 'loading') nets.reverse()
      return `${fmt(nets[0], 2)} - ${fmt(nets[1], 2)}`
    },
  },
  {
    id: 'blDiffPct',
    group: 'result',
    label: 'Chênh lệch so với B/L',
    formula: '(Khối lượng hàng - B/L) / B/L × 100',
    unit: '%',
    digits: 3,
    tol: 0.01,
    answer: ({ summary }) => summary.blDiffPct,
    inputs: ({ summary }) => [
      ['Khối lượng hàng', mt(summary.cargoWeight)],
      ['B/L', mt(summary.blWeight)],
    ],
    worked: ({ summary }) =>
      `(${fmt(summary.cargoWeight, 2)} - ${fmt(summary.blWeight, 2)}) / ${fmt(summary.blWeight, 2)} × 100`,
  },
]

/** Đợt tàu không hàng dùng để xác định hằng số: Ban đầu khi xếp, Cuối khi dỡ */
export const lightScopeOf = (vessel) => (vessel.operation === 'discharging' ? 'final' : 'initial')
export const loadedScopeOf = (vessel) => (vessel.operation === 'discharging' ? 'initial' : 'final')

// Bài học hằng số. ctx = { light, loaded, summary }, trong đó light / loaded là ngữ cảnh của từng đợt
const onStage = (side, stepId) => {
  const base = STAGE_STEPS.find((s) => s.id === stepId)
  return {
    ...base,
    id: `${side}-${stepId}`,
    group: `lesson-${side}`,
    answer: (ctx) => base.answer(ctx[side]),
    inputs: (ctx) => base.inputs(ctx[side]),
    worked: (ctx) => base.worked(ctx[side]),
  }
}

export const LESSON_CONSTANT_STEPS = [
  {
    id: 'constant',
    group: 'lesson-constant',
    label: 'Hằng số tàu (Constant)',
    formula: 'Net không hàng - Lightship',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ summary }) => summary.calculatedConstant,
    inputs: ({ light, summary }) => [
      ['Net không hàng', mt(light.calc.netDisplacement)],
      ['Lightship', mt(summary.lightship)],
    ],
    worked: ({ light, summary }) => `${fmt(light.calc.netDisplacement, 2)} - ${fmt(summary.lightship, 2)}`,
  },
  {
    id: 'constantDiff',
    group: 'lesson-constant',
    label: 'Chênh lệch so với hằng số khai báo',
    formula: 'Hằng số tính được - Hằng số khai báo   (+ là lớn hơn khai báo)',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ summary }) => summary.constantDiff,
    inputs: ({ summary }) => [
      ['Hằng số tính được', mt(summary.calculatedConstant)],
      ['Hằng số khai báo', mt(summary.declaredConstant)],
    ],
    worked: ({ summary }) => `${p(summary.calculatedConstant, 2)} - ${p(summary.declaredConstant, 2)}`,
  },
]

export const LESSON_CARGO_STEPS = [
  {
    id: 'cargoWeight',
    group: 'lesson-cargo',
    label: 'Trọng lượng hàng trên tàu',
    formula: 'Net có hàng - Lightship - Hằng số',
    unit: 'MT',
    digits: 2,
    tol: 1,
    answer: ({ summary }) => summary.cargoWeight,
    inputs: ({ loaded, summary }) => [
      ['Net có hàng', mt(loaded.calc.netDisplacement)],
      ['Lightship', mt(summary.lightship)],
      ['Hằng số', mt(summary.calculatedConstant)],
    ],
    worked: ({ loaded, summary }) =>
      `${fmt(loaded.calc.netDisplacement, 2)} - ${fmt(summary.lightship, 2)} - ${p(summary.calculatedConstant, 2)}`,
  },
  { ...SUMMARY_STEPS.find((s) => s.id === 'blDiffPct'), group: 'lesson-cargo' },
]

/** Mức cơ bản: đề cho sẵn lượng giãn nước sau hiệu chỉnh của hai đợt */
export const LESSON_BASIC_STEPS = [
  onStage('light', 'totalDeductibles'),
  onStage('light', 'netDisplacement'),
  ...LESSON_CONSTANT_STEPS,
  onStage('loaded', 'totalDeductibles'),
  onStage('loaded', 'netDisplacement'),
  ...LESSON_CARGO_STEPS,
]

/** Đọc số người dùng nhập; hỗ trợ cả dấu thập phân (5,59 / 5.59) và dấu hàng nghìn (12.345,67 / 12,345.67 / 1,234,567) */
export function parseAnswer(text) {
  let t = String(text ?? '').replace(/[\s−–]/g, (c) => (/\s/.test(c) ? '' : '-'))
  if (!t) return null
  if (t.includes('.') && t.includes(',')) {
    t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  } else if ((t.match(/,/g) || []).length > 1) {
    t = t.replace(/,/g, '')
  } else if ((t.match(/\./g) || []).length > 1) {
    t = t.replace(/\./g, '')
  } else {
    t = t.replace(',', '.')
  }
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export const within = (a, b, tol) => Math.abs(a - b) <= tol + 1e-9

/** Gợi ý khi sai: dấu, hoặc đơn vị / dấu phân cách */
export function hintFor(value, expected, tol) {
  if (within(-value, expected, tol)) return 'Đúng độ lớn nhưng sai dấu.'
  for (const k of [100, 1000]) {
    if (within(value / k, expected, tol) || within(value * k, expected, tol * k)) {
      if (Math.abs(expected) > tol * 2) return `Lệch đúng ${k} lần. Kiểm tra đơn vị (cm/m) hoặc dấu phân cách số.`
    }
  }
  return ''
}

/**
 * Chấm lại toàn bộ chuỗi bước theo số liệu hiện tại.
 * Bước chỉ mở khi mọi bước trước đã xong; sửa số đo sẽ làm câu trả lời cũ mất hiệu lực.
 * status: 'locked' | 'open' | 'wrong' | 'correct' | 'revealed'
 */
export function evaluateSteps(steps, ctx, answers, ready = true) {
  let open = ready
  const items = steps.map((step) => {
    const expected = step.answer(ctx)
    const entry = answers?.[step.id]
    if (step.auto) return { step, expected, entry, status: 'auto', solved: true }
    if (!open) return { step, expected, entry, status: 'locked', solved: false }
    const ok = entry != null && within(entry.value, expected, step.tol)
    if (ok) return { step, expected, entry, status: entry.revealed ? 'revealed' : 'correct', solved: true }
    open = false
    // Đáp án đã mở nhưng số liệu đổi thì coi như chưa làm
    if (entry == null || entry.revealed) {
      return { step, expected, entry, status: 'open', solved: false, stale: Boolean(entry?.revealed) }
    }
    return {
      step,
      expected,
      entry,
      status: 'wrong',
      solved: false,
      diff: entry.value - expected,
      hint: hintFor(entry.value, expected, step.tol),
    }
  })
  const manual = items.filter((i) => !i.step.auto)
  return {
    items,
    known: Object.fromEntries(items.map((i) => [i.step.id, i.solved])),
    solvedCount: manual.filter((i) => i.solved).length,
    score: manual.filter((i) => i.status === 'correct').length,
    total: manual.length,
    complete: items.every((i) => i.solved),
  }
}

/** Che giá trị chưa được người học tính ra */
export const reveal = (known, text) => (known ? text : '?')
