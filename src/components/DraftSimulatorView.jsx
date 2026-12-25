import { Suspense, lazy, useCallback, useRef, useState, useEffect } from 'react'
import {
  Waves,
  Eye,
  Target,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  ZoomIn,
} from 'lucide-react'
import { fmt } from '../utils/draftCalc'
import ShipSide2D from './ShipSide2D'

// Three.js nặng, nên chỉ tải khi mở trang này
const Ship3DView = lazy(() => import('./Ship3DView'))

function hasWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(gl)
  } catch {
    return false
  }
}

const STATIONS = [
  { key: 'fp', label: 'Mũi Trái (FP)', short: 'FP', side: 'P', pos: 'fwd' },
  { key: 'fs', label: 'Mũi Phải (FS)', short: 'FS', side: 'S', pos: 'fwd' },
  { key: 'mp', label: 'Giữa Trái (MP)', short: 'MP', side: 'P', pos: 'mid' },
  { key: 'ms', label: 'Giữa Phải (MS)', short: 'MS', side: 'S', pos: 'mid' },
  { key: 'ap', label: 'Lái Trái (AP)', short: 'AP', side: 'P', pos: 'aft' },
  { key: 'as', label: 'Lái Phải (AS)', short: 'AS', side: 'S', pos: 'aft' },
]

/** Ô nhập số cục bộ để người dùng xóa/gõ tự do, chỉ định dạng & kẹp khoảng khi rời ô hoặc nhấn Enter */
function FormattedDraftInput({ value, min, max, onCommit }) {
  const [text, setText] = useState(Number(value).toFixed(2))
  const [focused, setFocused] = useState(false)
  const displayed = focused ? text : Number(value).toFixed(2)
  const commit = (raw) => {
    const n = Number(String(raw).replace(',', '.'))
    if (Number.isFinite(n)) {
      const clamped = Math.max(min, Math.min(max, n))
      onCommit(Number(clamped.toFixed(2)))
      setText(clamped.toFixed(2))
    } else {
      setText(Number(value).toFixed(2))
    }
  }
  return (
    <input
      className="input mono"
      type="number"
      step="0.01"
      min={min}
      max={max}
      value={displayed}
      onFocus={() => {
        setText(Number(value).toFixed(2))
        setFocused(true)
      }}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value !== '' && Number.isFinite(n) && n >= min && n <= max) {
          onCommit(n)
        }
      }}
      onBlur={() => {
        setFocused(false)
        commit(text)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

/**
 * Kính lúp thước mớn nước hệ Mét (chuẩn IMO / Hàng hải: mỗi chữ số cao 10cm, khoảng cách giữa các số 10cm)
 */
function DraftMarkLoupe({
  station,
  actualDraft,
  waveOffset,
  waveHeight,
  quizMode,
  draftRange,
  onChangeDraft,
}) {
  const minView = Math.max(0, Math.floor((actualDraft - 0.85) * 5) / 5)
  const maxView = minView + 1.8
  const pxPerMeter = 180
  const svgHeight = Math.round((maxView - minView) * pxPerMeter)
  const svgWidth = 280

  const yOf = (draftM) => (maxView - draftM) * pxPerMeter

  // Sinh các mốc vạch 0.2m (20cm) — mỗi vạch là chân chữ số cao 10cm
  const marks = []
  const startStep = Math.ceil(minView / 0.2)
  const endStep = Math.floor(maxView / 0.2)
  for (let s = startStep; s <= endStep; s++) {
    const val = Number((s * 0.2).toFixed(1))
    const whole = Math.floor(val + 1e-6)
    const dec = Math.round((val - whole) * 10)
    const isMeter = dec === 0
    marks.push({
      val,
      label: isMeter ? `${whole}M` : `${dec}`,
      isMeter,
      yBottom: yOf(val),
    })
  }

  const waterSurfaceY = yOf(actualDraft + waveOffset)
  const meanLineY = yOf(actualDraft)
  const crestY = yOf(actualDraft + waveHeight)
  const troughY = yOf(actualDraft - waveHeight)

  // Đường sóng mặt nước động
  const wavePath = `M 0 ${waterSurfaceY} Q 45 ${waterSurfaceY - 5} 90 ${waterSurfaceY} T 180 ${waterSurfaceY} T 270 ${waterSurfaceY} T 360 ${waterSurfaceY} L 360 ${svgHeight + 40} L 0 ${svgHeight + 40} Z`

  return (
    <div className="loupe-frame">
      <div
        style={{
          background: '#1e293b',
          color: '#e2e8f0',
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 12,
          borderBottom: '1px solid #334155',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
          <ZoomIn size={14} color="#38bdf8" />
          Thước mớn {station.label}
        </div>
        <span className="mono" style={{ color: '#7dd3fc', fontWeight: 700, whiteSpace: 'nowrap' }}>
          {quizMode ? '??.?? m' : `${fmt(actualDraft, 2)} m`}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ width: '100%', height: 'auto', maxHeight: 320, display: 'block', userSelect: 'none' }}
      >
        <defs>
          <linearGradient id="hullSteel" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="45%" stopColor="#263449" />
            <stop offset="100%" stopColor="#152033" />
          </linearGradient>
          <linearGradient id="hullBootTop" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#7f1d1d" />
            <stop offset="50%" stopColor="#991b1b" />
            <stop offset="100%" stopColor="#711a1a" />
          </linearGradient>
          <linearGradient id="seaWater" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#0369a1" stopOpacity="0.92" />
          </linearGradient>
        </defs>

        {/* Steel hull background */}
        <rect x="0" y="0" width={svgWidth} height={svgHeight} fill="url(#hullSteel)" />
        {/* Boot-top anti-fouling red zone (fixed in quiz mode so it never leaks the answer) */}
        <rect
          x="0"
          y={quizMode ? 0 : yOf(actualDraft + 0.35)}
          width={svgWidth}
          height={svgHeight}
          fill="url(#hullBootTop)"
          opacity={quizMode ? 0.45 : 0.65}
        />

        {/* Subtle weld seams */}
        <line x1="0" y1={svgHeight * 0.28} x2={svgWidth} y2={svgHeight * 0.28} stroke="#475569" strokeWidth="1" opacity="0.35" />
        <line x1="0" y1={svgHeight * 0.72} x2={svgWidth} y2={svgHeight * 0.72} stroke="#475569" strokeWidth="1" opacity="0.35" />

        {/* Minor 5cm reference ruler on left edge */}
        {Array.from({ length: Math.round((maxView - minView) / 0.05) + 1 }).map((_, idx) => {
          const v = minView + idx * 0.05
          const y = yOf(v)
          const isTen = Math.round(v * 100) % 10 === 0
          return (
            <line
              key={idx}
              x1="0"
              y1={y}
              x2={isTen ? 20 : 10}
              y2={y}
              stroke="#94a3b8"
              strokeWidth={isTen ? 1.3 : 0.8}
              opacity="0.55"
            />
          )
        })}

        {/* Authentic Metric Draft Figures (10cm tall => 18px) */}
        {marks.map((m) => (
          <g key={m.val}>
            {/* Bottom tick marker of the figure (exact value!) */}
            <line
              x1="78"
              y1={m.yBottom}
              x2="96"
              y2={m.yBottom}
              stroke="#f8fafc"
              strokeWidth="1.2"
              opacity="0.5"
            />
            <text
              x="140"
              y={m.yBottom}
              textAnchor="middle"
              fill={m.isMeter ? '#fef08a' : '#f8fafc'}
              fontFamily="JetBrains Mono, monospace"
              fontWeight="800"
              fontSize={m.isMeter ? '21' : '22'}
              dominantBaseline="ideographic"
              letterSpacing="1"
              style={{ paintOrder: 'stroke', stroke: '#0f172a', strokeWidth: 2 }}
            >
              {m.label}
            </text>
            {/* Subtle top-of-figure (+10cm) reference mark */}
            <line
              x1="184"
              y1={m.yBottom - pxPerMeter * 0.1}
              x2="196"
              y2={m.yBottom - pxPerMeter * 0.1}
              stroke="#cbd5e1"
              strokeWidth="0.9"
              opacity="0.35"
            />
          </g>
        ))}

        {/* Wave peak/trough envelope */}
        {waveHeight > 0.01 && (
          <>
            <line x1="0" y1={crestY} x2={svgWidth} y2={crestY} stroke="#7dd3fc" strokeDasharray="4 4" strokeWidth="1" opacity="0.7" />
            <line x1="0" y1={troughY} x2={svgWidth} y2={troughY} stroke="#bae6fd" strokeDasharray="4 4" strokeWidth="1" opacity="0.7" />
          </>
        )}

        {/* Dynamic Water Surface */}
        <path d={wavePath} fill="url(#seaWater)" />
        <path
          d={`M 0 ${waterSurfaceY} Q 45 ${waterSurfaceY - 5} 90 ${waterSurfaceY} T 180 ${waterSurfaceY} T 270 ${waterSurfaceY} T 360 ${waterSurfaceY}`}
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="2.4"
        />

        {/* True Mean Waterline Guide (hidden in quiz mode) */}
        {!quizMode && (
          <g>
            <line x1="0" y1={meanLineY} x2={svgWidth} y2={meanLineY} stroke="#fde047" strokeWidth="1.8" strokeDasharray="6 3" />
            <rect x="198" y={meanLineY - 11} width="76" height="20" rx="4" fill="#0f172a" fillOpacity="0.88" stroke="#fde047" strokeWidth="1" />
            <text
              x="236"
              y={meanLineY + 3}
              textAnchor="middle"
              fill="#fde047"
              fontFamily="JetBrains Mono, monospace"
              fontSize="11"
              fontWeight="700"
            >
              {fmt(actualDraft, 2)}m
            </text>
          </g>
        )}
      </svg>

      {!quizMode && (
        <div style={{ padding: '10px 12px', background: '#0f172a', borderTop: '1px solid #334155' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>
            <span>Chỉnh mớn</span>
            <span className="mono" style={{ color: '#e2e8f0', whiteSpace: 'nowrap' }}>
              Bước: 0.01 m
            </span>
          </div>
          <input
            type="range"
            className="maritime-range"
            min={draftRange.min}
            max={draftRange.max}
            step="0.01"
            value={actualDraft}
            onChange={(e) => onChangeDraft(station.key, Number(e.target.value))}
          />
          <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 4 }}>
            Chân chữ số = vạch chẵn 20cm · Chiều cao chữ số = 10cm · Khoảng hở giữa 2 số = 10cm
          </div>
        </div>
      )}
    </div>
  )
}

export default function DraftSimulatorView({
  activeStage,
  stageData,
  stageCalc,
  vessel,
  updateDraft,
  draftRange,
  isCustomShip,
  updateStageField,
}) {
  const [use3D, setUse3D] = useState(hasWebGL)
  const disable3D = useCallback(() => setUse3D(false), [])
  // Đợt có hàng: cuối cùng khi xếp, ban đầu khi dỡ
  const hasCargo = (vessel.operation === 'loading') === (activeStage === 'final')
  const [selectedKey, setSelectedKey] = useState('fs')
  const [sideView, setSideView] = useState('S') // 'S' = Mạn phải (Starboard), 'P' = Mạn trái (Port)
  const [wavePhase, setWavePhase] = useState(0)
  const wavePhaseRef = useRef(0)
  const [isWaving, setIsWaving] = useState(true)

  // Chế độ luyện đọc thước mớn nước
  const [quizMode, setQuizMode] = useState(false)
  const [quizTarget, setQuizTarget] = useState(6.34)
  const [quizGuess, setQuizGuess] = useState('')
  const [quizError, setQuizError] = useState('')
  const [quizResult, setQuizResult] = useState(null)

  // Bộ lấy mẫu sóng đỉnh/đáy
  const [samples, setSamples] = useState([])

  const waveHeight = Number(stageData.waveHeight ?? 0.12)

  useEffect(() => {
    if (!isWaving) return
    let rafId
    let last = performance.now()
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      wavePhaseRef.current += dt * 1.45
      setWavePhase(wavePhaseRef.current)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [isWaving])

  const selectedStation = STATIONS.find((s) => s.key === selectedKey) || STATIONS[0]
  const waveOffset = isWaving ? Math.sin(wavePhase) * waveHeight : 0
  const displayedDraftForLoupe = quizMode ? quizTarget : Number(stageData.drafts[selectedKey])

  const handleSelectStation = useCallback((key) => {
    setSelectedKey(key)
    const st = STATIONS.find((s) => s.key === key)
    if (st) setSideView(st.side)
    setSamples([])
    setQuizResult(null)
  }, [])

  const handleTakeWaveSample = () => {
    const reading = Number((displayedDraftForLoupe + waveOffset).toFixed(2))
    setSamples((prev) => [...prev.slice(-7), reading])
  }

  const avgSample = samples.length > 0 ? samples.reduce((a, b) => a + b, 0) / samples.length : null

  const startNewQuiz = () => {
    const rand = Number((3.0 + Math.random() * 6.8).toFixed(2))
    setQuizTarget(rand)
    setQuizGuess('')
    setQuizError('')
    setQuizResult(null)
    setQuizMode(true)
    setSamples([])
  }

  const submitQuiz = (e) => {
    e.preventDefault()
    const g = Number(String(quizGuess).trim().replace(',', '.'))
    if (!quizGuess.trim() || !Number.isFinite(g) || g <= 0) {
      setQuizError('Hãy nhập một mớn nước hợp lệ lớn hơn 0 (VD: 6.34).')
      return
    }
    setQuizError('')
    const diffCm = Math.abs(g - quizTarget) * 100
    let grade = 'Cần luyện thêm'
    let badge = 'badge-red'
    if (diffCm <= 1.2) {
      grade = 'Xuất sắc (Chuẩn giám định)'
      badge = 'badge-teal'
    } else if (diffCm <= 3.0) {
      grade = 'Đạt yêu cầu'
      badge = 'badge-amber'
    }
    setQuizResult({ guess: g, target: quizTarget, diffCm, grade, badge })
  }

  // Góc nghiêng ngang mặt cắt giữa tàu (phóng đại trực quan để thấy rõ độ nghiêng trái/phải)
  const heelDiff = stageCalc.heelMid // + nghiêng Trái
  const heelDeg = Math.max(-14, Math.min(14, Math.atan2(heelDiff, 27) * (180 / Math.PI) * 18))

  return (
    <div className="stack-md">
      {/* Main Ship Side Profile + Loupe */}
      <div className="sim-grid-draft">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Eye size={16} color="#0284c7" />
              Tàu container {use3D ? '3D' : '2D'} & 6 vị trí đọc mớn nước
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {!use3D && (
                <div className="seg-tabs">
                  <button
                    type="button"
                    className={`seg-tab ${sideView === 'S' ? 'active' : ''}`}
                    onClick={() => setSideView('S')}
                  >
                    Mạn phải (Starboard)
                  </button>
                  <button
                    type="button"
                    className={`seg-tab ${sideView === 'P' ? 'active' : ''}`}
                    onClick={() => setSideView('P')}
                  >
                    Mạn trái (Port)
                  </button>
                </div>
              )}
              <button
                type="button"
                className={`btn btn-sm ${isWaving ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setIsWaving((w) => !w)}
              >
                <Waves size={14} /> {isWaving ? 'Dừng sóng' : 'Bật sóng'}
              </button>
            </div>
          </div>

          <div className="card-body stack-md">
            {use3D ? (
              <Suspense fallback={<div className="ship3d ship3d-loading">Đang tải tàu 3D…</div>}>
                <Ship3DView
                  drafts={stageData.drafts}
                  marks={vessel}
                  port={vessel.port}
                  surveyor={vessel.surveyor}
                  master={vessel.master}
                  selectedKey={selectedKey}
                  onSelectStation={handleSelectStation}
                  waveHeight={waveHeight}
                  isWaving={isWaving}
                  deckTiers={hasCargo ? 5 : 1}
                  onError={disable3D}
                />
              </Suspense>
            ) : (
              <>
                <div className="alert alert-info">
                  Trình duyệt không chạy được WebGL, nên đang hiển thị hình 2D.
                </div>
                <ShipSide2D
                  activeStage={activeStage}
                  drafts={stageData.drafts}
                  sideView={sideView}
                  selectedKey={selectedKey}
                  onSelectStation={handleSelectStation}
                  waveOffset={waveOffset}
                  isWaving={isWaving}
                />
              </>
            )}

            {isCustomShip && (
              <p className="field-hint" style={{ margin: 0 }}>
                Hình tàu là tàu container minh họa, không theo kích thước tàu của bạn. Số trên thước mớn vẫn đúng theo số liệu bạn nhập.
              </p>
            )}

            {/* Wave Height Slider */}
            <div className="grid-2" style={{ alignItems: 'center', background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Waves size={14} color="#0284c7" /> Biên độ sóng mặt nước (Swell)
                  </span>
                  <span className="mono" style={{ color: '#0284c7' }}>±{fmt(waveHeight, 2)} m</span>
                </div>
                <input
                  type="range"
                  className="maritime-range"
                  min="0"
                  max="0.45"
                  step="0.01"
                  value={waveHeight}
                  onChange={(e) => updateStageField('waveHeight', Number(e.target.value))}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={quizMode}
                  title={quizMode ? 'Tắt trong chế độ luyện đọc mớn để không lộ đáp án' : 'Lấy mẫu mực nước tức thời'}
                  onClick={handleTakeWaveSample}
                >
                  <Plus size={14} /> Lấy mẫu sóng ({samples.length})
                </button>
                {samples.length > 0 && !quizMode && (
                  <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => setSamples([])}>
                    <Trash2 size={14} /> Xóa
                  </button>
                )}
                {avgSample !== null && !quizMode && (
                  <span className="badge badge-blue mono">TB mẫu: {fmt(avgSample, 2)} m</span>
                )}
              </div>
            </div>

            {/* 6 Interactive Draft Mark Input Cards */}
            <div className="grid-3">
              {STATIONS.map((st) => {
                const isSelected = selectedKey === st.key
                return (
                  <div
                    key={st.key}
                    className={`mark-station-btn ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelectStation(st.key)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>{st.label}</span>
                      <span className={`badge ${st.side === 'P' ? 'badge-red' : 'badge-teal'}`}>
                        {st.side === 'P' ? 'Trái (P)' : 'Phải (S)'}
                      </span>
                    </div>
                    <div className="input-group" onClick={(e) => e.stopPropagation()}>
                      <FormattedDraftInput
                        value={stageData.drafts[st.key]}
                        min={draftRange.min}
                        max={draftRange.max}
                        onCommit={(val) => updateDraft(st.key, val)}
                      />
                      <span className="input-unit">m</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Zoom Loupe + Quiz Practice + Cross-section Heel */}
        <div className="stack-md">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Target size={16} color="#0d9488" />
                Kính lúp đọc thước mớn
              </h2>
              <button
                type="button"
                className={`btn btn-sm ${quizMode ? 'btn-secondary' : 'btn-teal'}`}
                onClick={() => {
                  if (quizMode) {
                    setQuizMode(false)
                    setQuizResult(null)
                  } else {
                    startNewQuiz()
                  }
                }}
              >
                {quizMode ? (
                  <>
                    <RotateCcw size={13} /> Thoát luyện tập
                  </>
                ) : (
                  <>
                    <Target size={13} /> Luyện đọc mớn
                  </>
                )}
              </button>
            </div>
            <div className="card-body stack-md">
              <DraftMarkLoupe
                station={selectedStation}
                actualDraft={displayedDraftForLoupe}
                waveOffset={waveOffset}
                waveHeight={waveHeight}
                quizMode={quizMode}
                draftRange={draftRange}
                onChangeDraft={updateDraft}
              />

              {quizMode && (
                <form onSubmit={submitQuiz} className="stack-md" style={{ gap: 10 }}>
                  <div className="alert alert-info">
                    <span>
                      Quan sát mực nước dao động trung bình trên thước mớn ở trên (mỗi chữ số cao <strong>10 cm</strong>, khoảng trống <strong>10 cm</strong>) rồi nhập kết quả bạn đọc được.
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <input
                      className="input mono"
                      style={{ flex: '1 1 100%' }}
                      type="number"
                      step="0.01"
                      placeholder="VD: 6.34"
                      value={quizGuess}
                      onChange={(e) => setQuizGuess(e.target.value)}
                    />
                    <button type="submit" className="btn btn-teal">
                      Chấm điểm
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={startNewQuiz}>
                      Đề mới
                    </button>
                  </div>
                  {quizError && (
                    <div className="alert alert-danger" role="alert">
                      <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                      <span>{quizError}</span>
                    </div>
                  )}
                  {quizResult && (
                    <div
                      className={`alert ${
                        quizResult.diffCm <= 1.2
                          ? 'alert-success'
                          : quizResult.diffCm <= 3.0
                            ? 'alert-warning'
                            : 'alert-danger'
                      }`}
                    >
                      {quizResult.diffCm <= 3 ? (
                        <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                      ) : (
                        <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                      )}
                      <div>
                        <div style={{ fontWeight: 700 }}>{quizResult.grade}</div>
                        <div className="mono" style={{ fontSize: 12 }}>
                          Bạn đọc: {fmt(quizResult.guess, 2)}m · Đáp án đúng: {fmt(quizResult.target, 2)}m · Sai số: {fmt(quizResult.diffCm, 1)} cm
                        </div>
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>

          {/* Cross-section Midship Heel Indicator */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Mặt cắt ngang giữa tàu (Heel / List)</h2>
              <span className={`badge ${Math.abs(stageCalc.heelMid) > 0.2 ? 'badge-amber' : 'badge-teal'}`}>
                {Math.abs(stageCalc.heelMid) < 0.01
                  ? 'Cân bằng'
                  : stageCalc.heelMid > 0
                    ? `Nghiêng Trái ${fmt(Math.abs(stageCalc.heelMid), 2)}m`
                    : `Nghiêng Phải ${fmt(Math.abs(stageCalc.heelMid), 2)}m`}
              </span>
            </div>
            <div className="card-body">
              <svg viewBox="0 0 280 124" style={{ width: '100%', display: 'block', background: '#eff6ff', borderRadius: 8, border: '1px solid #cbd5e1' }}>
                <rect x="0" y="68" width="280" height="56" fill="#0284c7" opacity="0.35" />
                <line x1="0" y1="68" x2="280" y2="68" stroke="#0284c7" strokeWidth="2" />
                <g transform={`translate(140, 62) rotate(${-heelDeg})`}>
                  <path d="M -68 -24 L 68 -24 L 62 24 Q 0 30 -62 24 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="1.5" />
                  {[0, 1].map((tier) =>
                    [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4].map((row) => (
                      <rect
                        key={`${tier}-${row}`}
                        x={row * 12}
                        y={-35 - tier * 10}
                        width="11.5"
                        height="9.5"
                        fill={['#b45309', '#0369a1', '#b91c1c', '#15803d'][(row + 5 + tier * 3) % 4]}
                      />
                    ))
                  )}
                  {/* Két mạn và đáy đôi */}
                  <path d="M -58 -24 L -58 16 L 58 16 L 58 -24" fill="none" stroke="#7dd3fc" strokeWidth="1.2" />
                  <line x1="0" y1="-50" x2="0" y2="30" stroke="#fde047" strokeWidth="1.2" strokeDasharray="3 2" />
                  <text x="-52" y="-3" fill="#f8fafc" fontSize="10" fontWeight="700">P</text>
                  <text x="44" y="-3" fill="#f8fafc" fontSize="10" fontWeight="700">S</text>
                </g>
                <text x="16" y="110" fontSize="10.5" fill="#0c4a6e" fontFamily="JetBrains Mono, monospace">
                  MP: {fmt(Number(stageData.drafts.mp), 2)}m
                </text>
                <text x="264" y="110" textAnchor="end" fontSize="10.5" fill="#0c4a6e" fontFamily="JetBrains Mono, monospace">
                  MS: {fmt(Number(stageData.drafts.ms), 2)}m
                </text>
              </svg>

              <div className="grid-3" style={{ marginTop: 12 }}>
                <div style={{ background: '#f8fafc', padding: 8, borderRadius: 7, textAlign: 'center', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>Mũi TB</div>
                  <div className="mono" style={{ fontWeight: 700 }}>{fmt(stageCalc.fwdMean, 3)}m</div>
                </div>
                <div style={{ background: '#f8fafc', padding: 8, borderRadius: 7, textAlign: 'center', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>Giữa TB</div>
                  <div className="mono" style={{ fontWeight: 700 }}>{fmt(stageCalc.midMean, 3)}m</div>
                </div>
                <div style={{ background: '#f8fafc', padding: 8, borderRadius: 7, textAlign: 'center', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>Lái TB</div>
                  <div className="mono" style={{ fontWeight: 700 }}>{fmt(stageCalc.aftMean, 3)}m</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
