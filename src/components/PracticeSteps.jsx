import { useState } from 'react'
import { CheckCircle2, Eye, Lock, XCircle } from 'lucide-react'
import { fmt, fmtSigned } from '../utils/draftCalc'
import { STEP_GROUPS, parseAnswer } from '../utils/practiceSteps'

const STATUS_BADGE = {
  correct: ['badge-teal', 'Đúng'],
  revealed: ['badge-amber', 'Đã xem đáp án'],
  auto: ['badge-blue', 'Tự tra bảng'],
  wrong: ['badge-red', 'Chưa đúng'],
  open: ['badge-blue', 'Đang làm'],
  locked: ['badge-slate', 'Chưa mở'],
}

function StepRow({ item, ctx, scope, onAnswer }) {
  const { step, expected, entry, status, solved, diff, hint, stale } = item
  const [text, setText] = useState(entry && !entry.revealed ? String(entry.value) : '')
  const [invalid, setInvalid] = useState(false)
  const [badgeClass, badgeLabel] = STATUS_BADGE[status]
  const inputId = `step-${scope}-${step.id}`

  if (status === 'locked') {
    return (
      <div className="calc-step locked">
        <Lock size={13} />
        <span>{step.label}</span>
      </div>
    )
  }

  const submit = (e) => {
    e.preventDefault()
    const value = parseAnswer(text)
    setInvalid(value === null)
    if (value !== null) onAnswer(step.id, { value })
  }

  return (
    <div className={`calc-step ${status}`}>
      <div className="calc-step-head">
        <label htmlFor={solved ? undefined : inputId} className="calc-step-title">
          {step.label}
        </label>
        <span className={`badge ${badgeClass}`}>{badgeLabel}</span>
      </div>
      <div className="calc-step-formula mono">{step.formula}</div>

      {solved ? (
        <>
          {status === 'auto' && (
            <dl className="calc-inputs calc-inputs-compact">
              {step.inputs(ctx).map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd className="mono">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="calc-step-result mono">
            {step.worked(ctx)} ={' '}
            <strong>
              {fmt(expected, step.digits)} {step.unit}
            </strong>
            {status === 'correct' && <span className="calc-step-own">Bạn nhập: {entry.value}</span>}
          </div>
        </>
      ) : (
        <>
          <dl className="calc-inputs">
            {step.inputs(ctx).map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd className="mono">{value}</dd>
              </div>
            ))}
          </dl>
          <form className="calc-answer" onSubmit={submit}>
            <div className="input-group">
              <input
                id={inputId}
                className="input mono"
                type="text"
                inputMode="text"
                autoComplete="off"
                placeholder="Kết quả bạn tính"
                value={text}
                onChange={(e) => setText(e.target.value)}
                style={{ paddingRight: 78 }}
              />
              <span className="input-unit">{step.unit}</span>
            </div>
            <button type="submit" className="btn btn-teal btn-sm">
              <CheckCircle2 size={14} /> Kiểm tra
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onAnswer(step.id, { value: expected, revealed: true })}
            >
              <Eye size={14} /> Xem đáp án
            </button>
            <span className="field-hint">Sai số cho phép ±{step.tol} {step.unit}</span>
          </form>
          <div aria-live="polite">
            {invalid && <div className="calc-feedback">Hãy nhập một số, ví dụ 5.59 hoặc 5,59.</div>}
            {!invalid && status === 'wrong' && (
              <div className="calc-feedback">
                <XCircle size={14} /> Bạn nhập {entry.value}, lệch {fmtSigned(diff, step.digits)} {step.unit}. {hint}
              </div>
            )}
            {stale && <div className="calc-feedback">Số đo đã thay đổi nên bước này cần tính lại.</div>}
          </div>
        </>
      )}
    </div>
  )
}

export default function StepList({ progress, ctx, scope, onAnswer }) {
  const groups = Object.keys(STEP_GROUPS).filter((g) => progress.items.some((i) => i.step.group === g))
  return groups.map((g) => {
    const items = progress.items.filter((i) => i.step.group === g)
    const done = items.filter((i) => i.solved).length
    const isAutoGroup = items.every((i) => i.step.auto)
    return (
      <section className="card" key={g}>
        <div className="card-header">
          <h2 className="card-title">{STEP_GROUPS[g]}</h2>
          <span className={`badge ${done === items.length ? (isAutoGroup ? 'badge-blue' : 'badge-teal') : 'badge-slate'}`}>
            {isAutoGroup ? (done === items.length ? 'Tự động hiển thị' : 'Chờ tính QM') : `${done}/${items.length}`}
          </span>
        </div>
        <div className="calc-steps">
          {items.map((item) => (
            <StepRow key={`${scope}-${item.step.id}`} item={item} ctx={ctx} scope={scope} onAnswer={onAnswer} />
          ))}
        </div>
      </section>
    )
  })
}
