/**
 * Két của tàu container GIẢ ĐỊNH ~2.500 TEU (chỉ để luyện tập).
 * Kèm bảng dung tích Sounding (m) -> Volume (m³).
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
    // Hình dáng két thực tế (đáy hẹp, trên rộng với shapePower > 1; đỉnh nhọn < 1)
    const volume = Number((maxVolume * Math.pow(ratio, shapePower)).toFixed(2))
    table.push({ sounding, volume })
  }
  return table
}

export const TANK_CATEGORIES = {
  BW: { label: 'Nước dằn (BW)', color: '#0284c7', bg: '#e0f2fe', group: 'ballast' },
  FW: { label: 'Nước ngọt (FW)', color: '#0d9488', bg: '#ccfbf1', group: 'freshWater' },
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

function makeTank({ id, code, name, category, side, x, z, y, maxVolume, shape = 1.0 }) {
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
    calibration: buildCalibrationTable(maxSounding, maxVolume, shape, 12),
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
      id: `${def.id}_${side}`,
      code: `${def.code}${side}`,
      name: `${def.name} ${label}`,
    })
  )

export const DEFAULT_TANKS = [
  makeTank({ id: 'FPT', code: 'FPT', name: 'Két mũi (Fore Peak)', category: 'BW', side: 'C', x: [180, 196], z: [0, 14], y: [0, 7], maxVolume: 900, shape: 1.3 }),
  // Két đáy đôi (Double Bottom)
  ...pair({ id: 'DB1', code: 'DB1', name: 'Đáy đôi số 1', category: 'BW', x: [144, 176], z: [0, 1.8], y: [0, 8], maxVolume: 320, shape: 1.12 }),
  ...pair({ id: 'DB2', code: 'DB2', name: 'Đáy đôi số 2', category: 'BW', x: [112, 144], z: [0, 1.8], y: [0, 12.5], maxVolume: 620, shape: 1.05 }),
  ...pair({ id: 'DB3', code: 'DB3', name: 'Đáy đôi số 3', category: 'BW', x: [80, 112], z: [0, 1.8], y: [0, 12.5], maxVolume: 690, shape: 1.03 }),
  ...pair({ id: 'DB4', code: 'DB4', name: 'Đáy đôi số 4', category: 'BW', x: [48, 80], z: [0, 1.8], y: [0, 12.5], maxVolume: 670, shape: 1.04 }),
  // Két mạn (Wing Tank)
  ...pair({ id: 'WT2', code: 'WT2', name: 'Két mạn số 2', category: 'BW', x: [112, 144], z: [1.8, 14], y: [12.5, 14.9], maxVolume: 700, shape: 1.08 }),
  ...pair({ id: 'WT3', code: 'WT3', name: 'Két mạn số 3', category: 'BW', x: [80, 96], z: [1.8, 14], y: [12.5, 14.9], maxVolume: 410, shape: 1.02 }),
  ...pair({ id: 'WT4', code: 'WT4', name: 'Két mạn số 4', category: 'BW', x: [48, 80], z: [1.8, 14], y: [12.5, 14.9], maxVolume: 830, shape: 1.05 }),
  // Két chống nghiêng (Heeling Tank)
  ...pair({ id: 'HT', code: 'HT', name: 'Két chống nghiêng', category: 'BW', x: [96, 112], z: [1.8, 14], y: [12.5, 14.9], maxVolume: 410, shape: 1.02 }),
  makeTank({ id: 'APT', code: 'APT', name: 'Két lái (After Peak)', category: 'BW', side: 'C', x: [-4, 8], z: [7, 14], y: [0, 8], maxVolume: 520, shape: 1.35 }),
  // Nước ngọt
  ...pair({ id: 'FW', code: 'FW', name: 'Két nước ngọt', category: 'FW', x: [8, 14], z: [10.5, 15.5], y: [4, 11], maxVolume: 200 }),
  // Dầu nặng: két sâu trước buồng máy, két lắng và két trực nhật trong buồng máy
  ...pair({ id: 'HFO', code: 'HFO', name: 'Két HFO', category: 'FO', x: [40, 48], z: [1.8, 12], y: [0.5, 11.5], maxVolume: 760, shape: 1.04 }),
  makeTank({ id: 'HFO_SETT', code: 'SETT', name: 'Két lắng HFO (Settling)', category: 'FO', side: 'P', x: [32, 39], z: [8, 13], y: [8, 12.5], maxVolume: 140 }),
  makeTank({ id: 'HFO_SERV', code: 'SERV', name: 'Két trực nhật HFO (Service)', category: 'FO', side: 'S', x: [32, 39], z: [8, 13], y: [8, 12.5], maxVolume: 140 }),
  // Dầu DO và dầu nhờn
  ...pair({ id: 'MDO', code: 'MDO', name: 'Két MDO', category: 'DO', x: [22, 30], z: [8, 12], y: [7.5, 12], maxVolume: 125 }),
  makeTank({ id: 'LO', code: 'LO', name: 'Két dầu nhờn tuần hoàn (LO Sump)', category: 'LO', side: 'C', x: [22, 32], z: [0.3, 1.8], y: [0, 2.2], maxVolume: 58 }),
]
