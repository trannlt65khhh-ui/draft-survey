/**
 * Các kịch bản khảo sát mớn nước mẫu trên tàu container GIẢ ĐỊNH ~2.500 TEU (bộ 15 két gọn nhẹ).
 * blWeight là tổng khối lượng container theo khai báo VGM / Manifest.
 */

/**
 * Dựng bảng số đo 15 két: APT, FWP/FWS, DO, FOP/FOS, WB4P/S..WB1P/S, FPT.
 * Sounding cho nước dằn, nước ngọt, DO; ullage cho hai két FO.
 */
function readings({ sg, temp, ballast, fw, foUllage, doVal, oil }) {
  const out = {}
  const put = (ids, values, extra) =>
    ids.forEach((id, i) => {
      out[id] = { mode: 'sounding', value: values[i], ...extra }
    })
  put(
    ['APT', 'WB4P', 'WB4S', 'WB3P', 'WB3S', 'WB2P', 'WB2S', 'WB1P', 'WB1S', 'FPT'],
    ballast,
    { density: sg, temp }
  )
  put(['FWP', 'FWS'], fw, { density: 1.0, temp: temp + 1 })
  put(['FOP', 'FOS'], foUllage, { mode: 'ullage', density: oil.fo, temp: oil.foTemp })
  put(['DO'], [doVal], { density: oil.do, temp: temp + 2 })
  return out
}

const SHIP_PARTICULARS = {
  vesselType: 'Container Ship',
  loa: 210.5,
  lbp: 196.0,
  breadth: 29.8,
  depth: 16.4,
  summerDraft: 11.4,
  dwt: 33550,
  grossTonnage: 26800,
  netTonnage: 13900,
  lightship: 11800,
  dF: 1.6,
  dM: 0.35,
  dA: 12.0,
  lcfConvention: 'aft',
}

export const SCENARIOS = [
  {
    id: 'loading-containers',
    title: 'Xếp container — Cảng Cái Mép',
    subtitle: 'Tàu M/V PACIFIC HORIZON (~2.500 TEU, giả định) · Xếp ~19,400 MT',
    badge: 'Xếp hàng',
    badgeType: 'blue',
    vessel: {
      ...SHIP_PARTICULARS,
      name: 'M/V PACIFIC HORIZON',
      imo: 'MẪU-01',
      callSign: '3FPH8',
      flag: 'Panama',
      portOfRegistry: 'Panama',
      yearBuilt: 2018,
      port: 'Cảng Quốc tế Cái Mép (Việt Nam)',
      cargoType: 'Container hỗn hợp 20ft / 40ft',
      operation: 'loading',
      blWeight: 19480,
      surveyDate: '2026-12-22',
      surveyor: 'Nguyễn Minh Quân',
      master: 'Capt. Trần Đức Hải',
      declaredConstant: 270,
    },
    initial: {
      timestamp: '2026-12-22T07:30',
      dockDensity: 1.018,
      waveHeight: 0.14,
      drafts: { fp: 5.08, fs: 5.04, mp: 5.98, ms: 5.94, ap: 6.78, as: 6.74 },
      otherDeductible: 35,
      tanks: readings({
        sg: 1.022,
        temp: 26,
        ballast: [4.2, 8.6, 8.5, 9.2, 9.2, 8.4, 8.4, 7.6, 7.5, 7.6],
        fw: [3.1, 3.0],
        foUllage: [2.4, 2.6],
        doVal: 4.5,
        oil: { fo: 0.968, foTemp: 44, do: 0.855 },
      }),
    },
    final: {
      timestamp: '2026-12-23T15:10',
      dockDensity: 1.019,
      waveHeight: 0.1,
      drafts: { fp: 9.12, fs: 9.08, mp: 9.48, ms: 9.44, ap: 9.72, as: 9.68 },
      otherDeductible: 32,
      tanks: readings({
        sg: 1.022,
        temp: 26,
        ballast: [1.3, 3.1, 3.1, 5.5, 5.4, 3.9, 3.8, 2.6, 2.6, 1.9],
        fw: [2.8, 2.7],
        foUllage: [2.7, 2.9],
        doVal: 4.2,
        oil: { fo: 0.968, foTemp: 45, do: 0.855 },
      }),
    },
  },
  {
    id: 'discharging-containers',
    title: 'Dỡ container — Cảng Lạch Huyện',
    subtitle: 'Tàu M/V EASTERN TRADER (giả định) · Dỡ từ mớn đầy xuống trạng thái dằn',
    badge: 'Dỡ hàng',
    badgeType: 'teal',
    vessel: {
      ...SHIP_PARTICULARS,
      name: 'M/V EASTERN TRADER',
      imo: 'MẪU-02',
      callSign: 'D5ET2',
      flag: 'Liberia',
      portOfRegistry: 'Monrovia',
      yearBuilt: 2016,
      port: 'Cảng Lạch Huyện — Hải Phòng',
      cargoType: 'Container nhập khẩu',
      operation: 'discharging',
      blWeight: 20310,
      surveyDate: '2026-12-20',
      surveyor: 'Lê Hoàng Nam',
      master: 'Capt. Oleg Petrov',
      declaredConstant: 235,
      dF: 1.5,
      dM: -0.25,
      dA: 11.4,
    },
    initial: {
      timestamp: '2026-12-20T08:00',
      dockDensity: 1.012,
      waveHeight: 0.2,
      drafts: { fp: 9.38, fs: 9.42, mp: 9.66, ms: 9.7, ap: 9.83, as: 9.87 },
      otherDeductible: 28,
      tanks: readings({
        sg: 1.015,
        temp: 22,
        ballast: [1.3, 3.1, 3.1, 5.4, 5.5, 3.8, 3.9, 2.6, 2.6, 1.3],
        fw: [3.2, 3.1],
        foUllage: [3.0, 3.1],
        doVal: 4.3,
        oil: { fo: 0.962, foTemp: 46, do: 0.85 },
      }),
    },
    final: {
      timestamp: '2026-12-21T19:45',
      dockDensity: 1.014,
      waveHeight: 0.12,
      drafts: { fp: 5.0, fs: 5.04, mp: 5.89, ms: 5.93, ap: 6.9, as: 6.94 },
      otherDeductible: 28,
      tanks: readings({
        sg: 1.014,
        temp: 22,
        ballast: [4.5, 8.8, 8.8, 9.6, 9.6, 8.5, 8.5, 7.5, 7.6, 7.4],
        fw: [2.8, 2.7],
        foUllage: [3.2, 3.4],
        doVal: 4.0,
        oil: { fo: 0.962, foTemp: 45, do: 0.85 },
      }),
    },
  },
  {
    id: 'heavy-swell-practice',
    title: 'Thực hành sóng lớn & Chúi mạnh',
    subtitle: 'Sóng ±0.35m, tàu chúi lái >2.5m, có Hogging rõ rệt',
    badge: 'Nâng cao',
    badgeType: 'amber',
    vessel: {
      ...SHIP_PARTICULARS,
      name: 'M/V OCEAN SURVEYOR',
      imo: 'MẪU-03',
      callSign: '9VOS4',
      flag: 'Singapore',
      portOfRegistry: 'Singapore',
      yearBuilt: 2020,
      port: 'Cảng Vũng Tàu (Neo ngoài khơi)',
      cargoType: 'Container chuyển tải',
      operation: 'loading',
      blWeight: 17640,
      surveyDate: '2026-12-22',
      surveyor: 'Thực tập sinh',
      master: 'Capt. Phạm Văn Minh',
      declaredConstant: 250,
      dF: 2.1,
      dM: 0.65,
      dA: 12.6,
    },
    initial: {
      timestamp: '2026-12-22T06:00',
      dockDensity: 1.024,
      waveHeight: 0.35,
      drafts: { fp: 4.58, fs: 4.5, mp: 5.84, ms: 5.76, ap: 7.28, as: 7.2 },
      otherDeductible: 42,
      tanks: readings({
        sg: 1.024,
        temp: 27,
        ballast: [5.4, 8.9, 8.7, 8.9, 8.8, 7.9, 7.9, 6.9, 7.0, 6.3],
        fw: [2.7, 2.7],
        foUllage: [2.1, 2.4],
        doVal: 4.4,
        oil: { fo: 0.97, foTemp: 48, do: 0.858 },
      }),
    },
    final: {
      timestamp: '2026-12-23T18:30',
      dockDensity: 1.025,
      waveHeight: 0.28,
      drafts: { fp: 8.59, fs: 8.53, mp: 8.99, ms: 8.93, ap: 9.49, as: 9.43 },
      otherDeductible: 40,
      tanks: readings({
        sg: 1.024,
        temp: 27,
        ballast: [1.7, 3.3, 3.2, 5.4, 5.3, 3.8, 3.7, 2.5, 2.5, 1.8],
        fw: [2.3, 2.3],
        foUllage: [2.5, 2.7],
        doVal: 4.0,
        oil: { fo: 0.97, foTemp: 48, do: 0.858 },
      }),
    },
  },
]
