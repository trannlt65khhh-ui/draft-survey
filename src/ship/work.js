import { emptyShip } from './schema'
import { newSurvey } from './survey'

export const KEY = 'draft_survey_ship_work_v1'
export const newWork = () => ({ mode: null, step: 'ship', ship: emptyShip(), survey: newSurvey() })

/** Tàu và số đo đang nhập, giữ trong trình duyệt nên tải lại trang vẫn còn */
export function loadWork() {
  try {
    const w = JSON.parse(localStorage.getItem(KEY))
    if (w?.ship?.fields && w.ship.tables?.hydro && w.ship.tables.tanks && w.survey?.stages?.initial && w.survey.stages.final) {
      return { ...w, ship: { ...w.ship, fields: { ...emptyShip().fields, ...w.ship.fields } } } // bản lưu cũ có thể thiếu trường mới
    }
  } catch {
    // dữ liệu hỏng thì bắt đầu lại
  }
  return newWork()
}
