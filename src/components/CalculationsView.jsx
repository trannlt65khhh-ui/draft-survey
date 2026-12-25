import { useState } from 'react'
import { Calculator, AlertTriangle, CheckCircle2, Info, Lock, RotateCcw } from 'lucide-react'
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
        </div>
      </div>

      {scope === 'summary' && !bothDone ? (
        <div className="alert alert-info">
          <Lock size={16} style={{ flexShrink: 0 }} />
          <span>Hoàn thành Đợt Ban đầu và Đợt Cuối để mở phần kết luận.</span>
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
