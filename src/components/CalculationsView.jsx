import { useState } from 'react'
import {
  Calculator,
  AlertTriangle,
  CheckCircle2,
  Info,
  Lock,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  Compass,
  Droplets,
  FlaskConical,
} from 'lucide-react'
import StepList from './PracticeSteps'

export default function CalculationsView({
  vessel,
  setVessel,
  activeStage,
  setActiveStage,
  progress,
  contexts,
  onAnswer,
  onResetScope,
  summary,
  onNavigate,
}) {
  const [showSummary, setShowSummary] = useState(false)
  const [resetCount, setResetCount] = useState(0)
  const scope = showSummary ? 'summary' : activeStage
  const current = progress[scope]
  const isAftConv = vessel.lcfConvention !== 'fwd'
  const bothDone = progress.initial.complete && progress.final.complete

  const tabs = [
    { id: 'initial', label: 'Đợt Ban đầu' },
    { id: 'final', label: 'Đợt Cuối' },
    { id: 'summary', label: 'Kết luận' },
  ]

  const selectTab = (id) => {
    setShowSummary(id === 'summary')
    if (id !== 'summary') setActiveStage(id)
  }

  const goStageStep = (targetStage, tabId) => {
    setActiveStage(targetStage)
    onNavigate?.(tabId)
  }

  const stageLabel = scope === 'final' ? 'Đợt Cuối' : 'Đợt Ban đầu'
  const fieldShortcuts = [
    { id: 'density', step: '02', label: 'Đo tỷ trọng nước', icon: FlaskConical },
    { id: 'drafts', step: '03', label: 'Đọc 6 mớn nước', icon: Compass },
    { id: 'tanks', step: '04', label: 'Đo két nước & dầu', icon: Droplets },
  ]

  return (
    <div className="stack-md">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Calculator size={16} color="#0284c7" />
            Tự tính từng bước
          </h2>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (!confirm('Xóa mọi kết quả đã nhập trong phần này và làm lại?')) return
              onResetScope(scope)
              setResetCount((n) => n + 1)
            }}
          >
            <RotateCcw size={13} /> Làm lại phần này
          </button>
        </div>
        <div className="card-body stack-md" style={{ gap: 12 }}>
          <div className="seg-tabs" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`seg-tab ${scope === t.id ? 'active' : ''}`}
                onClick={() => selectTab(t.id)}
              >
                {t.label} ({progress[t.id].solvedCount}/{progress[t.id].total})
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
          <div className="calc-convention">
            <Info size={15} style={{ flexShrink: 0 }} />
            <span>
              Trim dương là chúi lái. Độ võng dương là Sagging. LCF tính từ giữa tàu, dương về {isAftConv ? 'lái' : 'mũi'}.
            </span>
            <select
              className="select"
              style={{ width: 'auto' }}
              aria-label="Quy ước dấu LCF"
              value={vessel.lcfConvention}
              onChange={(e) => {
                const next = e.target.value
                if (
                  next !== vessel.lcfConvention &&
                  !confirm(
                    'Đổi quy ước dấu LCF sẽ đổi dấu phép tính Hiệu chỉnh chúi lần 1 trên bảng thủy tĩnh hiện tại (chỉ đổi khi bảng của bạn dùng quy ước gốc ngược lại). Tiếp tục?'
                  )
                ) {
                  return
                }
                setVessel((prev) => ({ ...prev, lcfConvention: next }))
              }}
            >
              <option value="aft">LCF (+) về phía Lái</option>
              <option value="fwd">LCF (+) về phía Mũi</option>
            </select>
          </div>

          {onNavigate && (scope === 'initial' || scope === 'final') && (
            <div className={`calc-stage-jumps ${scope}`}>
              <span className="calc-stage-jumps-label">
                Quay lại số liệu <strong>{stageLabel}</strong>:
              </span>
              <div className="calc-stage-jumps-btns">
                {fieldShortcuts.map(({ id, step, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => goStageStep(scope, id)}
                  >
                    <ArrowLeft size={13} />
                    <Icon size={13} />
                    <span>{step} {label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {onNavigate && scope === 'initial' && progress.initial.complete && (
            <div className="alert alert-success calc-next-stage">
              <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              <div className="calc-next-stage-body">
                <span>
                  Đã hoàn thành <strong>Đợt Ban đầu</strong>. Chuyển sang đo số liệu <strong>Đợt Cuối (Final)</strong> trước khi tính tiếp:
                </span>
                <div className="calc-stage-jumps-btns">
                  <button
                    type="button"
                    className="btn btn-teal btn-sm"
                    onClick={() => goStageStep('final', 'drafts')}
                  >
                    Đọc 6 mớn nước Đợt Cuối <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => goStageStep('final', 'density')}
                  >
                    Đo tỷ trọng Đợt Cuối <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => goStageStep('final', 'tanks')}
                  >
                    Đo két Đợt Cuối <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {scope === 'final' && progress.final.complete && (
            <div className="alert alert-success calc-next-stage">
              <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              <div className="calc-next-stage-body">
                <span>
                  Đã hoàn thành <strong>Đợt Cuối (Final)</strong>.
                  {progress.initial.complete ? ' Sẵn sàng xem kết luận khối lượng hàng.' : ' Hãy hoàn thành nốt Đợt Ban đầu để mở Kết luận.'}
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => selectTab(progress.initial.complete ? 'summary' : 'initial')}
                >
                  {progress.initial.complete ? 'Sang phần Kết luận' : 'Quay lại Đợt Ban đầu'} <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {scope === 'summary' && !bothDone ? (
        <div className="alert alert-info">
          <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div className="calc-next-stage-body">
            <span>Hoàn thành Đợt Ban đầu và Đợt Cuối để mở phần kết luận.</span>
            <div className="calc-stage-jumps-btns">
              {!progress.initial.complete && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => selectTab('initial')}>
                  Tiếp tục tính Đợt Ban đầu <ArrowRight size={13} />
                </button>
              )}
              {!progress.final.complete && (
                <>
                  {onNavigate && (
                    <button type="button" className="btn btn-teal btn-sm" onClick={() => goStageStep('final', 'drafts')}>
                      <ArrowLeft size={13} /> Đọc 6 mớn nước Đợt Cuối
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => selectTab('final')}>
                    Tiếp tục tính Đợt Cuối <ArrowRight size={13} />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <StepList
          key={`${scope}-${resetCount}`}
          progress={current}
          ctx={contexts[scope]}
          scope={scope}
          onAnswer={(id, entry) => onAnswer(scope, id, entry)}
        />
      )}

      {progress.summary.complete && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Kiểm tra chất lượng &amp; cảnh báo giám định</h2>
          </div>
          <div className="card-body stack-md" style={{ gap: 8 }}>
            {summary.warnings.length === 0 ? (
              <div className="alert alert-success">
                <CheckCircle2 size={16} />
                <span>Không có cảnh báo nào với số liệu hiện tại.</span>
              </div>
            ) : (
              summary.warnings.map((w) => (
                <div key={w.text} className={`alert ${w.level === 'danger' ? 'alert-danger' : 'alert-warning'}`}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span>{w.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
