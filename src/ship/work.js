import { useEffect, useState } from 'react'
import { emptyShip } from './schema'
import { newSurvey } from './survey'

const KEY = 'draft_survey_ship_work_v1'
export const newWork = () => ({ mode: null, step: 'ship', ship: emptyShip(), survey: newSurvey() })

/** Tàu và số đo đang nhập, giữ trong trình duyệt nên tải lại trang vẫn còn */
export function loadWork() {
  try {
    const w = JSON.parse(localStorage.getItem(KEY))
    if (w?.ship?.fields && w.ship.tables?.hydro && w.ship.tables.tanks && w.survey?.stages?.initial && w.survey.stages.final) {
      return { ...w, ship: { ...w.ship, fields: { ...emptyShip().fields, ...w.ship.fields }, tables: { ...emptyShip().tables, ...w.ship.tables } } } // bản lưu cũ có thể thiếu trường hoặc bảng mới
    }
  } catch {
    // dữ liệu hỏng thì bắt đầu lại
  }
  return newWork()
}

/** Giữ phần đang nhập trong trình duyệt, dù người dùng đang ở trang nào. Trả về thông báo lỗi nếu không lưu được */
export function useSavedWork(work) {
  const [error, setError] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(work))
        setError('')
      } catch {
        setError('Bộ nhớ của trình duyệt đã đầy nên phần đang nhập không được giữ lại khi đóng trang. Hãy tải hồ sơ tàu và kết quả ra Excel.')
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [work])
  return error
}
