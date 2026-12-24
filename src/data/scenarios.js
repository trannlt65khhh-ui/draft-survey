/**
 * Các kịch bản khảo sát mớn nước mẫu trên tàu container GIẢ ĐỊNH ~2.500 TEU.
 * blWeight là tổng khối lượng container theo khai báo VGM / Manifest.
 */

/**
 * Dựng bảng số đo két từ danh sách rút gọn.
 * Sounding cho nước dằn, nước ngọt, MDO, LO; ullage cho các két HFO.
 */
function readings({ sg, temp, ballast, fw, hfoUllage, mdo, lo, oil }) {
  const out = {}
  const put = (ids, values, extra) =>
    ids.forEach((id, i) => {
      out[id] = { mode: 'sounding', value: values[i], ...extra }
    })
  put(
    [
      'FPT', 'DB1_P', 'DB1_S', 'DB2_P', 'DB2_S', 'DB3_P', 'DB3_S', 'DB4_P', 'DB4_S',
      'WT2_P', 'WT2_S', 'WT3_P', 'WT3_S', 'WT4_P', 'WT4_S', 'HT_P', 'HT_S', 'APT',
    ],
    ballast,
    { density: sg, temp }
  )
  put(['FW_P', 'FW_S'], fw, { density: 1.0, temp: temp + 1 })
  put(['HFO_P', 'HFO_S', 'HFO_SETT', 'HFO_SERV'], hfoUllage, { mode: 'ullage', density: oil.fo, temp: oil.foTemp })
  put(['MDO_P', 'MDO_S'], mdo, { density: oil.do, temp: temp + 2 })
  put(['LO'], [lo], { density: 0.892, temp: 36 })
  return out
}

const SHIP_PARTICULARS = {
  lbp: 196.0,
  breadth: 29.8,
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
      flag: 'Panama',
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
        ballast: [6.2, 1.62, 1.64, 1.7, 1.7, 1.72, 1.71, 1.68, 1.7, 8.4, 8.45, 9.1, 9.1, 7.8, 7.75, 6.1, 5.9, 2.4],
        fw: [4.1, 3.9],
        hfoUllage: [2.2, 2.6, 1.1, 0.9],
        mdo: [3.1, 2.9],
        lo: 1.12,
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
        ballast: [0.3, 0.08, 0.08, 0.12, 0.1, 1.7, 1.7, 1.66, 1.68, 0.2, 0.2, 0.25, 0.25, 0.2, 0.2, 6.0, 6.2, 0.4],
        fw: [3.6, 3.5],
        hfoUllage: [2.5, 2.8, 1.3, 1.0],
        mdo: [2.9, 2.8],
        lo: 1.1,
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
      flag: 'Liberia',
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
        ballast: [0.2, 0.1, 0.1, 0.1, 0.12, 1.64, 1.66, 1.6, 1.62, 0.2, 0.2, 0.2, 0.2, 0.25, 0.25, 5.8, 6.2, 0.5],
        fw: [4.4, 4.2],
        hfoUllage: [3.1, 3.3, 1.2, 1.4],
        mdo: [2.9, 2.7],
        lo: 1.05,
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
        ballast: [5.6, 1.66, 1.66, 1.7, 1.72, 1.7, 1.7, 1.7, 1.7, 9.2, 9.2, 9.6, 9.6, 8.1, 8.1, 6.1, 5.9, 3.1],
        fw: [3.8, 3.6],
        hfoUllage: [3.4, 3.5, 1.5, 1.2],
        mdo: [2.6, 2.5],
        lo: 1.02,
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
      flag: 'Singapore',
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
        ballast: [3.4, 1.2, 1.24, 1.68, 1.7, 1.72, 1.72, 1.74, 1.74, 6.4, 6.5, 8.2, 8.2, 9.8, 9.8, 6.3, 5.7, 5.2],
        fw: [3.6, 3.6],
        hfoUllage: [1.9, 2.4, 1.0, 1.2],
        mdo: [3.0, 3.0],
        lo: 1.08,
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
        ballast: [0.4, 0.1, 0.1, 0.15, 0.15, 1.68, 1.7, 1.7, 1.7, 0.3, 0.3, 0.2, 0.2, 0.25, 0.25, 6.2, 5.8, 0.6],
        fw: [3.0, 3.0],
        hfoUllage: [2.3, 2.7, 1.2, 1.4],
        mdo: [2.7, 2.7],
        lo: 1.05,
        oil: { fo: 0.97, foTemp: 48, do: 0.858 },
      }),
    },
  },
]
