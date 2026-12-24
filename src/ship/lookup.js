/** Tra bảng két của tàu người dùng. Ngoài phạm vi bảng thì báo, không ước tính */
import { calculateTankMeasurement, fmt, fmtSigned } from '../utils/draftCalc'

/** Độ chúi có ảnh hưởng tới két này không: két có cột trim, hoặc có vị trí ống đo */
export const usesTrim = (tank) => Boolean(tank.trimValues) || Boolean(tank.pipeOffsetFromMid)

/** Trả về { volume, sounding, sums, message }. sums là thể tích ở từng cột trim, tại đúng sounding đó */
export function queryTank(tank, { mode, value, trim }, lbp) {
  const fail = (message) => ({ volume: null, message })
  const max = tank.maxSounding
  if (value === null) return fail('')
  if (value < 0 || value > max) return fail(`${mode === 'ullage' ? 'Ullage' : 'Sounding'} nằm ngoài bảng của két. Bảng có từ 0 đến ${fmt(max, 2)} m.`)
  // LBP chỉ có tác dụng với két có vị trí ống đo; trường hợp đó đã chặn bên dưới nếu chưa có LBP
  const measure = (x) => calculateTankMeasurement(tank, { mode, value, density: 1, temp: 15 }, x, lbp || 1)
  if (!usesTrim(tank)) return done(measure(0))

  if (trim === null) return fail('Nhập độ chúi của tàu, vì thể tích két này thay đổi theo độ chúi.')
  if (tank.trimValues) {
    const [lo, hi] = [tank.trimValues[0], tank.trimValues.at(-1)]
    if (trim < lo || trim > hi) return fail(`Độ chúi nằm ngoài bảng của két. Bảng có từ ${fmtSigned(lo, 2)} đến ${fmtSigned(hi, 2)} m.`)
    return done(measure(trim), tank.trimValues.map((x) => measure(x).volume))
  }
  if (!lbp) return fail('Cần LBP ở bước Hồ sơ tàu để hiệu chỉnh độ chúi cho ống đo.')
  return done(measure(trim))
}

const done = (r, sums = [r.volume]) => ({ volume: r.volume, sounding: r.correctedSounding, sums, message: '' })
