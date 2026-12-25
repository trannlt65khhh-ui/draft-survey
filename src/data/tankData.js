/**
 * Bộ 15 két gọn nhẹ của tàu hàng/container GIẢ ĐỊNH (chỉ để luyện tập).
 * Gồm: APT, FWP/FWS, DO, FOP/FOS, WB4P/S..WB1P/S, FPT.
 *
 * Hình học (mét), dùng để vẽ sơ đồ bố trí chung:
 *   xStart/xEnd    : từ AP, + về mũi
 *   zBottom/zTop   : từ ky, + lên trên
 *   yInner/yOuter  : khoảng cách tới mặt phẳng dọc tâm (két side 'C' đối xứng qua tâm)
 */

function buildCalibrationTable(maxSounding, maxVolume, shapePower = 1.0, steps = 12) {
  const table = []
  for (let i = 0; i <= steps; i++) {
    const sounding = Number(((maxSounding * i) / steps).toFixed(2))
    const ratio = i / steps
    const volume = Number((maxVolume * Math.pow(ratio, shapePower)).toFixed(2))
    table.push({ sounding, volume })
  }
  return table
}

export const TANK_CATEGORIES = {
  BW: { label: 'Nước dằn (BW)', color: '#0d9488', bg: '#ccfbf1', group: 'ballast' },
  FW: { label: 'Nước ngọt (FW)', color: '#0284c7', bg: '#e0f2fe', group: 'freshWater' },
  FO: { label: 'Dầu nặng (HFO)', color: '#78350f', bg: '#fef3c7', group: 'fuelOil' },
  DO: { label: 'Dầu DO (MDO)', color: '#d97706', bg: '#ffedd5', group: 'dieselOil' },
  LO: { label: 'Dầu nhờn (LO)', color: '#6d28d9', bg: '#ede9fe', group: 'lubOil' },
  OT: { label: 'Khác / Slops', color: '#475569', bg: '#f1f5f9', group: 'others' },
}

export const LIQUID_DEFAULTS = {
  BW: { defaultSG: 1.025, defaultTemp: 25 },
  FW: { defaultSG: 1.0, defaultTemp: 26 },
  FO: { defaultSG: 0.968, defaultTemp: 42 },
  DO: { defaultSG: 0.855, defaultTemp: 28 },
  LO: { defaultSG: 0.892, defaultTemp: 35 },
  OT: { defaultSG: 1.0, defaultTemp: 25 },
}

function makeTank({ id, code, name, category, side, x, z, y, maxVolume, shape = 1.0, steps = 12 }) {
  const tankLength = x[1] - x[0]
  const maxSounding = Number((z[1] - z[0]).toFixed(2))
  return {
    id,
    code,
    name,
    category,
    side,
    ...LIQUID_DEFAULTS[category],
    maxSounding,
    maxVolume,
    tankLength,
    // Ống đo đặt gần vách sau két: > 0 nghĩa là ở phía lái so với tâm két
    pipeOffsetFromMid: Number((tankLength * 0.45).toFixed(2)),
    xStart: x[0],
    xEnd: x[1],
    zBottom: z[0],
    zTop: z[1],
    yInner: y[0],
    yOuter: y[1],
    calibration: buildCalibrationTable(maxSounding, maxVolume, shape, steps),
  }
}

/** Tạo cặp két Trái (P) / Phải (S) đối xứng */
const pair = (def) =>
  [
    ['P', 'Trái'],
    ['S', 'Phải'],
  ].map(([side, label]) =>
    makeTank({
      ...def,
      side,
      id: `${def.id}${side}`,
      code: `${def.code}${side}`,
      name: `${def.name} ${label}`,
    })
  )

export const DEFAULT_TANKS = [
  // Lái (Aft) — dạng chữ V thuôn nhọn dưới đáy, mốc 0.50 m tăng đều (0.00 -> 8.00 m)
  makeTank({ id: 'APT', code: 'APT', name: 'Két lái (After Peak)', category: 'BW', side: 'C', x: [-2, 10], z: [6, 14], y: [0, 7], maxVolume: 600, shape: 1.85, steps: 16 }),
  // Nước ngọt (Fresh Water)
  ...pair({ id: 'FW', code: 'FW', name: 'Két nước ngọt', category: 'FW', x: [11, 20], z: [9, 14], y: [7.5, 11.5], maxVolume: 260 }),
  // Dầu DO (Diesel Oil) ở giữa buồng máy
  makeTank({ id: 'DO', code: 'DO', name: 'Két dầu DO', category: 'DO', side: 'C', x: [28, 36], z: [2, 8], y: [0, 3], maxVolume: 240 }),
  // Dầu nặng (Fuel Oil) hai mạn
  ...pair({ id: 'FO', code: 'FO', name: 'Két dầu FO', category: 'FO', x: [36, 48], z: [2, 12], y: [6.8, 13.8], maxVolume: 900, shape: 1.04 }),
  // 4 cặp két nước dằn dọc khu vực hầm hàng (WB4 gần lái -> WB1 gần mũi)
  ...pair({ id: 'WB4', code: 'WB4', name: 'Két dằn số 4', category: 'BW', x: [50, 80], z: [0, 14], y: [2.2, 14.5], maxVolume: 1450, shape: 1.06 }),
  ...pair({ id: 'WB3', code: 'WB3', name: 'Két dằn số 3', category: 'BW', x: [81, 111], z: [0, 14], y: [2.2, 14.5], maxVolume: 1550, shape: 1.05 }),
  ...pair({ id: 'WB2', code: 'WB2', name: 'Két dằn số 2', category: 'BW', x: [112, 142], z: [0, 14], y: [2.2, 14.5], maxVolume: 1500, shape: 1.05 }),
  ...pair({ id: 'WB1', code: 'WB1', name: 'Két dằn số 1', category: 'BW', x: [143, 173], z: [0, 14], y: [2.2, 13.6], maxVolume: 1300, shape: 1.08 }),
  // Mũi (Fore)
  makeTank({ id: 'FPT', code: 'FPT', name: 'Két mũi (Fore Peak)', category: 'BW', side: 'C', x: [181, 196], z: [0, 14], y: [0, 6.8], maxVolume: 950, shape: 1.25 }),
]
