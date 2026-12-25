import { useState } from 'react'
import { AlertTriangle, CheckCircle2, GraduationCap, Info, Lock, RotateCcw } from 'lucide-react'
import { fmt, fmtSigned } from '../utils/draftCalc'
import StepList from './PracticeSteps'

const STAGE_LABEL = { initial: 'Đợt Ban đầu', final: 'Đợt Cuối' }

/** Cộng tiến độ của nhiều phần thành một */
const combine = (parts) => ({
  solvedCount: parts.reduce((n, x) => n + x.solvedCount, 0),
  score: parts.reduce((n, x) => n + x.score, 0),
  total: parts.reduce((n, x) => n + x.total, 0),
  complete: parts.every((x) => x.complete),
})

function Intro({ vessel, lightScope, loadedScope }) {
  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">
          <GraduationCap size={17} color="#0284c7" />
          Hằng số tàu là gì và dùng để làm gì?
        </h2>
      </div>
      <div className="card-body stack-md">
        <p className="lesson-text">
          Hằng số tàu (Constant) là phần trọng lượng có thật trên tàu nhưng không nằm trong Lightship và không đo được
          như một két: cặn két, bùn, lớp sơn thêm, phụ tùng, vật tư. Muốn tìm nó, ta khảo sát lúc tàu{' '}
          <strong>không có hàng</strong>. Sau đó trừ nó ra khi tàu <strong>có hàng</strong> để còn lại đúng trọng lượng hàng.
        </p>
        <div className="lesson-formulas mono">
          <div>Net = Lượng giãn nước sau hiệu chỉnh - Tổng khấu trừ</div>
          <div>
            <strong>Hằng số = Net không hàng - Lightship</strong>
          </div>
          <div>
            <strong>Trọng lượng hàng = Net có hàng - Lightship - Hằng số</strong>
          </div>
        </div>
        <div>
          <div className="lesson-bar-label">Lượng giãn nước khi tàu không hàng</div>
          <div className="lesson-bar">
            <span className="lightship">Lightship</span>
            <span className="constant">Hằng số</span>
            <span className="deductible">Khấu trừ</span>
          </div>
        </div>
        <div>
          <div className="lesson-bar-label">Lượng giãn nước khi tàu có hàng</div>
          <div className="lesson-bar">
            <span className="lightship">Lightship</span>
            <span className="constant">Hằng số</span>
            <span className="deductible">Khấu trừ</span>
            <span className="cargo">Hàng</span>
          </div>
          <div className="field-hint" style={{ marginTop: 6 }}>
            Hình minh họa, không theo tỷ lệ. Khấu trừ gồm nước dằn, nước ngọt, dầu và các khoản khác, thay đổi giữa hai đợt.
          </div>
        </div>
        <div className="calc-convention" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          <Info size={15} style={{ flexShrink: 0 }} />
          <span>
            Kịch bản đang mở: {vessel.name}, {vessel.operation === 'discharging' ? 'dỡ hàng' : 'xếp hàng'}. Tàu không hàng là{' '}
            <strong>{STAGE_LABEL[lightScope]}</strong>, tàu có hàng là <strong>{STAGE_LABEL[loadedScope]}</strong>. Kết quả chỉ
            đúng khi ở đợt không hàng, trên tàu thật sự không còn hàng.
          </span>
        </div>
      </div>
    </div>
  )
}

function Conclusion({ summary, contexts }) {
  const { light, loaded } = contexts.lesson
  const { calculatedConstant: constant, declaredConstant, constantDiff, cargoWeight, blDiffPct } = summary
  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">
          <CheckCircle2 size={16} color="#0d9488" />
          Kết quả bài học
        </h2>
      </div>
      <div className="card-body stack-md" style={{ gap: 10 }}>
        <dl className="calc-inputs" style={{ margin: 0 }}>
          <div>
            <dt>Hằng số tàu</dt>
            <dd className="mono">{fmt(constant, 2)} MT</dd>
          </div>
          <div>
            <dt>So với khai báo {fmt(declaredConstant, 0)} MT</dt>
            <dd className="mono">{fmtSigned(constantDiff, 2)} MT</dd>
          </div>
          <div>
            <dt>Trọng lượng hàng trên tàu</dt>
            <dd className="mono">{fmt(cargoWeight, 2)} MT</dd>
          </div>
          <div>
            <dt>So với B/L</dt>
            <dd className="mono">{fmtSigned(blDiffPct, 3)}%</dd>
          </div>
        </dl>
        <p className="lesson-text">
          Kiểm tra chéo: Net có hàng - Net không hàng ={' '}
          <span className="mono">
            {fmt(loaded.calc.netDisplacement, 2)} - {fmt(light.calc.netDisplacement, 2)} = {fmt(cargoWeight, 2)} MT
          </span>
          . Hai cách cho cùng kết quả vì Lightship và hằng số có mặt ở cả hai đợt.
        </p>
        {constant < 0 && (
          <div className="alert alert-danger">
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <span>Hằng số bị âm. Hãy kiểm tra lại mớn nước, số đo két và Lightship trước khi dùng để tính hàng.</span>
          </div>
        )}
      </div>
    </div>
  )
}

function Part({ title, part, children }) {
  return (
    <details className="lesson-part" open={!part.complete}>
      <summary>
        {title}
        <span className={`badge ${part.complete ? 'badge-teal' : 'badge-slate'}`}>
          {part.solvedCount}/{part.total}
        </span>
      </summary>
      <div className="stack-md">{children}</div>
    </details>
  )
}

function LockedNote({ children }) {
  return (
    <div className="alert alert-info">
      <Lock size={16} style={{ flexShrink: 0 }} />
      <span>{children}</span>
    </div>
  )
}

export default function ConstantLessonView({
  vessel,
  lightScope,
  loadedScope,
  progress,
  contexts,
  summary,
  onAnswer,
  onResetScope,
}) {
  const [level, setLevel] = useState('basic')
  const [basicOpen, setBasicOpen] = useState(progress.lessonBasic.items.some((i) => i.entry))
  const [resetCount, setResetCount] = useState(0)

  const light = progress[lightScope]
  const loaded = progress[loadedScope]
  const advanced = combine([light, progress.lessonConstant, loaded, progress.lessonCargo])
  const current = level === 'basic' ? progress.lessonBasic : advanced
  const scope = level === 'basic' ? 'constantBasic' : 'constantAdvanced'

  const list = (part, ctx, answerScope) => (
    <StepList
      key={`${answerScope}-${resetCount}`}
      progress={part}
      ctx={ctx}
      scope={answerScope}
      onAnswer={(id, entry) => onAnswer(answerScope, id, entry)}
    />
  )

  const reset = () => {
    const text =
      level === 'basic'
        ? 'Xóa mọi kết quả đã nhập ở mức cơ bản và làm lại?'
        : 'Xóa kết quả hằng số và trọng lượng hàng ở mức nâng cao? Bài tính hai đợt ở trang 05 được giữ nguyên.'
    if (!confirm(text)) return
    onResetScope(scope)
    setResetCount((n) => n + 1)
  }

  return (
    <div className="stack-md">
      <Intro vessel={vessel} lightScope={lightScope} loadedScope={loadedScope} />

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Bài tập tự tính</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reset}>
            <RotateCcw size={13} /> Làm lại mức này
          </button>
        </div>
        <div className="card-body stack-md" style={{ gap: 12 }}>
          <div className="seg-tabs" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
            {[
              ['basic', 'Cơ bản', progress.lessonBasic],
              ['advanced', 'Nâng cao', advanced],
            ].map(([id, label, part]) => (
              <button
                key={id}
                type="button"
                className={`seg-tab ${level === id ? 'active' : ''}`}
                aria-pressed={level === id}
                onClick={() => setLevel(id)}
              >
                {label} ({part.solvedCount}/{part.total})
              </button>
            ))}
          </div>
          <div className="calc-progress">
            <progress max={current.total} value={current.solvedCount} aria-label="Tiến độ" />
            <span>
              Đã xong <strong className="mono">{current.solvedCount}/{current.total}</strong> · Tự tính đúng{' '}
              <strong className="mono">{current.score}/{current.total}</strong> bước
            </span>
          </div>
          <div className="field-hint">
            {level === 'basic'
              ? 'Đề cho sẵn lượng giãn nước sau hiệu chỉnh của hai đợt.'
              : 'Bắt đầu từ 6 số đọc mớn nước. Bài tính hai đợt dùng chung với trang 05, làm ở đâu cũng được tính.'}
          </div>
        </div>
      </div>

      {level === 'basic' &&
        (basicOpen ? (
          list(progress.lessonBasic, contexts.lesson, 'constantBasic')
        ) : (
          <div className="alert alert-warning">
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <div className="stack-md" style={{ gap: 10 }}>
              <span>
                Mức cơ bản cho sẵn lượng giãn nước sau hiệu chỉnh, cũng là đáp án của một bước ở trang 05. Nếu bạn muốn tự
                tính trọn trang 05, hãy làm trang đó hoặc mức nâng cao trước.
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => setBasicOpen(true)}
              >
                Mở đề cơ bản
              </button>
            </div>
          </div>
        ))}

      {level === 'advanced' && (
        <>
          <Part title={`Phần 1. Tàu không hàng (${STAGE_LABEL[lightScope]})`} part={light}>
            {list(light, contexts[lightScope], lightScope)}
          </Part>
          <Part title="Phần 2. Hằng số tàu" part={progress.lessonConstant}>
            {light.complete ? (
              list(progress.lessonConstant, contexts.lesson, 'constantAdvanced')
            ) : (
              <LockedNote>Hoàn thành phần 1 để mở phần này.</LockedNote>
            )}
          </Part>
          <Part title={`Phần 3. Tàu có hàng (${STAGE_LABEL[loadedScope]})`} part={loaded}>
            {progress.lessonConstant.complete ? (
              list(loaded, contexts[loadedScope], loadedScope)
            ) : (
              <LockedNote>Hoàn thành phần 2 để mở phần này.</LockedNote>
            )}
          </Part>
          <Part title="Phần 4. Trọng lượng hàng trên tàu" part={progress.lessonCargo}>
            {progress.lessonConstant.complete && loaded.complete ? (
              list(progress.lessonCargo, contexts.lesson, 'constantAdvanced')
            ) : (
              <LockedNote>Hoàn thành phần 2 và phần 3 để mở phần này.</LockedNote>
            )}
          </Part>
        </>
      )}

      {current.complete && <Conclusion summary={summary} contexts={contexts} />}
    </div>
  )
}
