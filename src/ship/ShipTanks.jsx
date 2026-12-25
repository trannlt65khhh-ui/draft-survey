import { AlertTriangle } from 'lucide-react'
import './ship.css'
import { fmt } from '../utils/draftCalc'
import { Stage } from './SurveyParts'
import { STAGES } from './survey'
import { useShip } from './useShip'

/** Mục Đo két nước & dầu của tàu người dùng: bố trí két theo Excel và số đo của đợt đang thao tác */
export default function ShipTanks({ work, setWork, stage, onOpenShip }) {
  const { check, result, tanks, layout } = useShip(work)
  const { survey, ship } = work
  const other = stage === 'initial' ? 'final' : 'initial'
  const state = result ? result.stages[stage] : { calc: null, missing: [], errors: [] }
  const gaps = (result ? [...state.errors, ...state.missing] : [...check.errors, ...check.missing]).map((t) => t.replace(/\.$/, ''))
  const setStage = (p) => setWork((w) => ({ ...w, survey: { ...w.survey, stages: { ...w.survey.stages, [stage]: { ...w.survey.stages[stage], ...p } } } }))
  return (
    <div className="card">
      <div className="card-header"><h2 className="card-title">Bố trí két của tàu {ship.fields.name || 'bạn'}: đợt {STAGES[stage].toLowerCase()}</h2></div>
      <div className="card-body stack-md">
        {state.calc && <div className="alert alert-success">Tổng khấu trừ đợt này: {fmt(state.calc.totalDeductibles, 1)} MT.</div>}
        {gaps.length > 0 && (
          <div className="alert alert-warning">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              <strong>Số đo két vẫn được lưu, nhưng chưa tính được khấu trừ.</strong> Cần bổ sung hoặc sửa: {gaps.slice(0, 10).join('; ')}{gaps.length > 10 && ` … và ${gaps.length - 10} mục khác`}.{' '}
              <button type="button" className="cm-link" onClick={() => onOpenShip(result ? stage : 'ship')}>{result ? 'Tới số đo mớn nước' : 'Tới hồ sơ tàu'}</button>
            </span>
          </div>
        )}
        <Stage
          key={stage} tanksOnly stage={survey.stages[stage]} result={state} tanks={tanks} layout={layout} otherLabel={STAGES[other].toLowerCase()} onChange={setStage}
          onCopyTanks={() => confirm(`Thay số đo két đợt này bằng số đo đợt ${STAGES[other].toLowerCase()}?`) && setStage({ tanks: survey.stages[other].tanks, groups: survey.stages[other].groups })}
        />
      </div>
    </div>
  )
}
