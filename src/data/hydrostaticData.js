/**
 * Bảng thủy tĩnh GIẢ ĐỊNH (chỉ để luyện tập) cho tàu container khoảng 2.500 TEU.
 * Tỷ trọng nước biển tiêu chuẩn: 1.025 MT/m³
 * Quy ước LCF mặc định trong bảng: đo từ giữa tàu (Midship)
 *   - Giá trị dương (+)  => LCF nằm về phía Lái (Aft of Midship)
 *   - Giá trị âm (-)     => LCF nằm về phía Mũi (Fwd of Midship)
 * Có thể chuyển đổi quy ước hiển thị & tính toán trong mục Thông số / Tính toán.
 */

export const HYDROSTATIC_META = {
  vesselType: 'Tàu container ~2.500 TEU (số liệu giả định để luyện tập)',
  standardDensity: 1.025,
  lbp: 196.0,
  breadth: 29.8,
  depth: 16.4,
  summerDraft: 11.4,
  lcfNote: 'LCF tính từ Midship (+ về Lái / - về Mũi)',
}

export function generateDefaultHydrostaticTable() {
  const { lbp, breadth, standardDensity } = HYDROSTATIC_META
  const k = lbp * breadth * standardDensity
  const rows = []
  // Mớn nước từ 2.00m đến 12.00m, bước 0.25m
  for (let i = 0; i <= 40; i++) {
    const draft = Number((2.0 + i * 0.25).toFixed(2))
    const t = (draft - 2.0) / 10.0 // 0..1

    // Hệ số béo thể tích Cb: 0.54 -> 0.67 (thân tàu container thon)
    const cb = 0.54 + 0.13 * t * (1.3 - 0.3 * t)
    const dCbdT = 0.013 * (1.3 - 0.6 * t)
    const displacement = Number((k * draft * cb).toFixed(1))

    // TPC là đạo hàm của lượng giãn nước theo mớn, nên khớp với cột Displacement
    const cw = cb + draft * dCbdT
    const tpc = Number(((k * cw) / 100).toFixed(2))

    // LCF dịch dần về lái khi phần đuôi rộng chìm xuống nước
    const lcf = Number((-0.8 + 7.8 * Math.pow(t, 1.1)).toFixed(2))

    // MTC gần đúng theo TPC: MTC ≈ 7.2 × TPC² / B
    const mtc = Number(((7.2 * tpc * tpc) / breadth).toFixed(2))

    const kb = Number((draft * (0.555 - 0.015 * t)).toFixed(2))
    const bm = (cw * cw * breadth * breadth) / (11.9 * draft * cb)
    const kmt = Number((kb + bm).toFixed(2))

    rows.push({ draft, displacement, tpc, lcf, mtc, kb, kmt })
  }
  return rows
}

export const DEFAULT_HYDROSTATIC_TABLE = generateDefaultHydrostaticTable()
