import { useMemo } from 'react'
import { validateShip } from './schema'
import { evaluateSurvey } from './survey'
import { readLayout } from './tankLayout'

/** Mọi thứ suy ra từ tàu người dùng đang nhập, dùng chung cho trang Nhập hồ sơ tàu và mục Đo két */
export function useShip({ ship, survey }) {
  const check = useMemo(() => validateShip(ship), [ship])
  const result = useMemo(() => check.engine && evaluateSurvey(check.engine, survey), [check, survey])
  // Hồ sơ chưa đủ để tính thì vẫn vẽ và nhập số đo được cho các két đọc được
  const tanks = result ? result.tanks : check.lookup.drawable
  const rows = ship.tables.layout
  const layout = useMemo(() => ({ places: ship.places, ...readLayout(rows, tanks, check.lookup.fields) }), [ship.places, rows, tanks, check])
  return { check, result, tanks, layout }
}
