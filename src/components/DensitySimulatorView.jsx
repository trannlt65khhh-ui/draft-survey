import { useState, useEffect } from 'react'
import {
  FlaskConical,
  Thermometer,
  Target,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Droplet,
  Waves,
  Info,
  ArrowRight,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { fmt, fmtSigned } from '../utils/draftCalc'

const SAMPLE_POINTS = [
  { key: 'fwd', label: 'Mẫu Mũi (Fwd)', short: 'Mũi (Fwd)', xSvg: 650 },
  { key: 'mid', label: 'Mẫu Giữa (Mid)', short: 'Giữa (Mid)', xSvg: 430 },
  { key: 'aft', label: 'Mẫu Lái (Aft)', short: 'Lái (Aft)', xSvg: 210 },
]

const DEPTH_OPTIONS = [
  { id: 'surface', label: 'Mặt nước', factor: -0.001, yOffset: 0 },
  { id: 'mid', label: 'Nửa mớn (Chuẩn)', factor: 0, yOffset: 24 },
  { id: 'bottom', label: 'Gần đáy tàu', factor: 0.0015, yOffset: 48 },
]

const ZOOM_MIN = 0.6
const ZOOM_MAX = 4
const ZOOM_STEP = 0.4

/** Ô nhập tỷ trọng cục bộ để gõ mượt, chỉ định dạng & kẹp khoảng khi rời ô hoặc nhấn Enter */
function FormattedDensityInput({ value, onCommit }) {
  const [text, setText] = useState(Number(value).toFixed(4))
  const [focused, setFocused] = useState(false)
  const displayed = focused ? text : Number(value).toFixed(4)
  const commit = (raw) => {
    const n = Number(String(raw).replace(',', '.'))
    if (Number.isFinite(n)) {
      const clamped = Math.max(0.998, Math.min(1.032, n))
      onCommit(Number(clamped.toFixed(4)))
      setText(clamped.toFixed(4))
    } else {
      setText(Number(value).toFixed(4))
    }
  }
  return (
    <input
      className="input mono"
      type="number"
      step="0.0005"
      min="0.998"
      max="1.032"
      value={displayed}
      onFocus={() => {
        setText(Number(value).toFixed(4))
        setFocused(true)
      }}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value !== '' && Number.isFinite(n) && n >= 0.998 && n <= 1.032) {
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
 * Mô phỏng ống đong + Tỷ trọng kế Zeals (Draft Survey Hydrometer) có vạch chia phóng to
 * Tỷ trọng nhỏ (nước ngọt) -> Tỷ trọng kế chìm sâu hơn.
 * Tỷ trọng lớn (nước biển mặn) -> Tỷ trọng kế nổi cao hơn.
 */
function HydrometerGauge({
  density,
  waterTemp,
  calTemp,
  bobOffset,
  quizMode,
  showMeniscusGuide,
  onChangeDensity,
  zoom,
  onZoom,
  large,
}) {
  const minD = 0.998
  const maxD = 1.032

  // Ánh xạ màu nước từ nước ngọt/lợ xanh lục nhạt -> nước biển xanh dương đậm
  const saltRatio = Math.max(0, Math.min(1, (density - 1.0) / 0.028))
  const waterTopColor = `rgba(${Math.round(45 - saltRatio * 31)}, ${Math.round(180 - saltRatio * 15)}, ${Math.round(168 + saltRatio * 65)}, 0.58)`
  const waterBotColor = `rgba(${Math.round(15 - saltRatio * 12)}, ${Math.round(118 - saltRatio * 13)}, ${Math.round(110 + saltRatio * 51)}, 0.90)`

  // ==== 1. Toàn cảnh ống đong (Cylinder Overview) ====
  const cylW = 190
  const cylH = 340
  const waterSurfaceY = 128

  // Chuyển đổi vị trí nổi của tỷ trọng kế dựa theo mật độ
  // Mật độ tăng -> thân tỷ trọng kế dịch LÊN trên (giá trị lớn hơn nằm phía dưới thân!)
  const stemMinY = 38 // đầu trên vạch chia (0.998)
  const stemPxPerUnit = 3800 // 0.001 -> 3.8px
  const targetFloatOffset = (density + bobOffset - 1.015) * stemPxPerUnit
  const hydroGroupTranslateY = -targetFloatOffset

  // ==== 2. Kính lúp đọc vạch chia tại mặt khum (Meniscus Zoom Loupe) ====
  const loupeW = 240
  const loupeH = 300
  const loupeWaterY = 152
  const pxPer0001 = 23 * zoom // 0.001 = 23px ở mức 100%
  const yZoom = (val) => loupeWaterY + (val - (density + bobOffset)) * (pxPer0001 / 0.001)
  // Thân và chữ to theo mức phóng, nhưng có giới hạn để còn chỗ cho nhãn hai bên
  const partScale = Math.max(0.9, Math.min(1.5, 1 + 0.3 * (zoom - 1)))
  const stemLeft = loupeW / 2 - 38 * partScale
  const stemRight = loupeW / 2 + 38 * partScale
  const halfRange = (loupeH / pxPer0001) * 0.001

  const zoomTicks = []
  const startStep = Math.floor((density - halfRange) / 0.0005)
  const endStep = Math.ceil((density + halfRange) / 0.0005)
  for (let i = startStep; i <= endStep; i++) {
    const val = Number((i * 0.0005).toFixed(4))
    if (val < 0.995 || val > 1.036) continue
    const isMajor = Math.round(val * 10000) % 50 === 0 // 1.000, 1.005, 1.010...
    const isMedium = Math.round(val * 10000) % 10 === 0 // 1.001, 1.002...
    zoomTicks.push({ val, isMajor, isMedium, y: yZoom(val) })
  }
  const meniscus = `L ${stemLeft - 14} ${loupeWaterY} Q ${stemLeft - 3} ${loupeWaterY} ${stemLeft} ${loupeWaterY - 9} L ${stemRight} ${loupeWaterY - 9} Q ${stemRight + 3} ${loupeWaterY} ${stemRight + 14} ${loupeWaterY} L ${loupeW + 600} ${loupeWaterY}`
  return (
    <div className={`hydrometer-grid ${large ? 'large' : ''}`}>
      {/* Overview Cylinder */}
      <div
        style={{
          background: 'linear-gradient(180deg, #0b1e36 0%, #132d4f 100%)',
          borderRadius: 12,
          border: '2px solid #1e416e',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            padding: '7px 10px',
            background: '#061221',
            color: '#cbd5e1',
            fontSize: 11,
            fontWeight: 700,
            textAlign: 'center',
            borderBottom: '1px solid #1e3a5f',
          }}
        >
          Ống đong &amp; Tỷ trọng kế
        </div>
        <svg viewBox={`0 0 ${cylW} ${cylH}`} style={{ width: '100%', flex: 1, minHeight: 280, display: 'block' }}>
          <defs>
            <clipPath id="jarClip">
              <rect x="46" y="74" width="98" height="238" rx="4" />
            </clipPath>
            <linearGradient id="sampleWaterGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={waterTopColor} />
              <stop offset="100%" stopColor={waterBotColor} />
            </linearGradient>
            <linearGradient id="glassReflect" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="22%" stopColor="#ffffff" stopOpacity="0.04" />
              <stop offset="80%" stopColor="#ffffff" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.16" />
            </linearGradient>
          </defs>

          {/* Stand Base */}
          <rect x="30" y="312" width="130" height="10" rx="4" fill="#334155" stroke="#475569" />

          {/* Back Glass Wall */}
          <rect x="46" y="74" width="98" height="238" rx="4" fill="#0f172a" fillOpacity="0.55" stroke="#64748b" strokeWidth="2" />

          {/* Sample Water */}
          <g clipPath="url(#jarClip)">
            <rect x="46" y={waterSurfaceY} width="98" height={312 - waterSurfaceY} fill="url(#sampleWaterGrad)" />
            <ellipse cx="95" cy={waterSurfaceY} rx="49" ry="4.5" fill="#e0f2fe" fillOpacity="0.45" />
          </g>

          {/* Floating Glass Hydrometer */}
          <g transform={`translate(0, ${hydroGroupTranslateY})`}>
            {/* Graduated Stem */}
            <rect x="89" y={stemMinY} width="12" height="132" rx="5" fill="#f8fafc" stroke="#475569" strokeWidth="1.2" />
            {/* Stem fine ticks (clipped to graduated glass stem height) */}
            {Array.from({ length: 7 }).map((_, idx) => {
              const d = 1.0 + idx * 0.005
              const y = waterSurfaceY + (d - 1.015) * stemPxPerUnit
              if (y < stemMinY + 6 || y > stemMinY + 126) return null
              return (
                <g key={d}>
                  <line x1="90" y1={y} x2="96" y2={y} stroke="#0f172a" strokeWidth={idx % 2 === 0 ? 1.2 : 0.7} />
                  {idx % 2 === 0 && (
                    <text x="97" y={y + 2} fontSize="4.6" fill="#0f172a" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                      {String(Math.round((d - 1) * 1000)).padStart(2, '0')}
                    </text>
                  )}
                </g>
              )
            })}
            {/* Hydrometer Buoyancy Body */}
            <path
              d="M 89 168 Q 89 178 81 186 L 81 242 Q 81 258 95 262 Q 109 258 109 242 L 109 186 Q 101 178 101 168 Z"
              fill="#f1f5f9"
              fillOpacity="0.92"
              stroke="#475569"
              strokeWidth="1.2"
            />
            {/* Bottom Weighted Lead Shot Bulb */}
            <path
              d="M 84 248 Q 84 274 95 276 Q 106 274 106 248 Z"
              fill="#1e293b"
              stroke="#0f172a"
              strokeWidth="1"
            />
            <circle cx="91" cy="260" r="2.1" fill="#64748b" />
            <circle cx="96" cy="265" r="2.1" fill="#64748b" />
            <circle cx="100" cy="259" r="2" fill="#475569" />
            <text x="95" y="216" textAnchor="middle" fontSize="6.5" fill="#0f172a" fontWeight="800">
              ZEAL
            </text>
            <text x="95" y="225" textAnchor="middle" fontSize="5" fill="#475569" fontWeight="600">
              {calTemp}°C
            </text>
          </g>

          {/* Meniscus rim in front */}
          <path d={`M 46 ${waterSurfaceY} Q 95 ${waterSurfaceY + 5} 144 ${waterSurfaceY}`} fill="none" stroke="#bae6fd" strokeWidth="1.8" opacity="0.85" />

          {/* Front Glass Shine */}
          <rect x="46" y="74" width="98" height="238" rx="4" fill="url(#glassReflect)" pointerEvents="none" />
          {/* Lip Rim */}
          <ellipse cx="95" cy="74" rx="49" ry="5" fill="none" stroke="#94a3b8" strokeWidth="2.2" />

          {/* Callout Arrow */}
          <rect x="13" y={waterSurfaceY - 10} width="28" height="20" rx="4" fill="#0ea5e9" />
          <text x="27" y={waterSurfaceY + 3.5} textAnchor="middle" fontSize="9.5" fill="#fff" fontWeight="800">
            Đọc
          </text>
          <line x1="41" y1={waterSurfaceY} x2="88" y2={waterSurfaceY} stroke="#fde047" strokeWidth="1.3" strokeDasharray="3 2" />

          {/* Water Temp badge inside cylinder bottom */}
          <rect x="52" y="286" width="86" height="19" rx="4" fill="#061221" fillOpacity="0.72" />
          <text x="95" y="299" textAnchor="middle" fontSize="10" fill="#bae6fd" fontFamily="JetBrains Mono, monospace">
            T = {fmt(waterTemp, 0)}°C
          </text>
        </svg>
      </div>

      {/* Magnified Meniscus Loupe */}
      <div
        style={{
          background: '#0f172a',
          borderRadius: 12,
          border: '3px solid #334155',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            padding: '7px 12px',
            background: '#1e293b',
            color: '#e2e8f0',
            fontSize: 11.5,
            fontWeight: 700,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            borderBottom: '1px solid #334155',
          }}
        >
          <span>Kính lúp vạch chia (Zoom)</span>
          <span className="mono" style={{ color: '#fde047', fontWeight: 800 }}>
            {quizMode ? '1.???' : fmt(density, 4)}
          </span>
        </div>

        <div className="hydrometer-loupe-view">
          {/* Các mảng nền vẽ rộng hơn khung để lấp kín khi khung không cùng tỷ lệ */}
          <svg viewBox={`0 0 ${loupeW} ${loupeH}`} role="img" aria-label="Vạch chia tỷ trọng kế phóng to">
            <defs>
              <linearGradient id="loupeWaterGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={waterTopColor} />
                <stop offset="100%" stopColor={waterBotColor} />
              </linearGradient>
              <clipPath id="hydrometerStemClip">
                <rect x={stemLeft} y={-loupeH} width={stemRight - stemLeft} height={loupeH * 3} />
              </clipPath>
            </defs>

            <rect x="-600" y={-loupeH} width={loupeW + 1200} height={loupeH * 3} fill="#0b1526" />
            <rect x="-600" y={loupeWaterY} width={loupeW + 1200} height={loupeH * 2} fill="url(#loupeWaterGrad)" />

            {/* Thân tỷ trọng kế; phần chìm chỉ phủ màu nước nhạt để vẫn đọc được số */}
            <rect x={stemLeft} y={-loupeH} width={stemRight - stemLeft} height={loupeH * 3} fill="#f8fafc" stroke="#64748b" strokeWidth="2" />
            <rect x={stemLeft} y={-loupeH} width="10" height={loupeH * 3} fill="#cbd5e1" opacity="0.35" />
            <rect x={stemLeft} y={loupeWaterY - 9} width={stemRight - stemLeft} height={loupeH * 2} fill={waterTopColor} opacity="0.45" />

            <g clipPath="url(#hydrometerStemClip)">
              {zoomTicks.map((t) => (
                <g key={t.val}>
                  <line
                    x1={stemLeft}
                    y1={t.y}
                    x2={stemLeft + (t.isMajor ? 26 : t.isMedium ? 19 : 11) * partScale}
                    y2={t.y}
                    stroke={t.isMajor ? '#0f172a' : '#334155'}
                    strokeWidth={t.isMajor ? 2.1 : t.isMedium ? 1.4 : 0.9}
                  />
                  {t.isMedium && (
                    <text
                      x={stemRight - 5}
                      y={t.y + 3.5 * partScale}
                      textAnchor="end"
                      fontSize={(t.isMajor ? 10.2 : 8.8) * partScale}
                      fontWeight={t.isMajor ? 800 : 700}
                      fill={t.isMajor ? '#0b1e36' : '#334155'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {/* Phóng to đủ chỗ thì ghi đủ số thay vì hai chữ số cuối */}
                      {t.isMajor || zoom >= 2 ? fmt(t.val, 3) : String(Math.round((t.val - 1) * 1000)).padStart(2, '0')}
                    </text>
                  )}
                </g>
              ))}
            </g>

            {/* Mặt khum: nước dâng lên ở chỗ chạm thân kính */}
            <path d={`M -600 ${loupeWaterY} ${meniscus}`} fill="none" stroke="#e0f2fe" strokeWidth="2.4" />

            {/* Vạch đọc đúng ở đáy mặt khum */}
            {showMeniscusGuide && !quizMode && (
              <g>
                <line x1="-600" y1={loupeWaterY} x2={loupeW + 600} y2={loupeWaterY} stroke="#fde047" strokeWidth="1.8" strokeDasharray="5 3" />
                <rect x="180" y={loupeWaterY + 5} width="57" height="20" rx="4" fill="#061221" fillOpacity="0.9" stroke="#fde047" strokeWidth="1" />
                <text x="208.5" y={loupeWaterY + 19} textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                  {fmt(density, 4)}
                </text>
              </g>
            )}

            <text x="3" y={loupeWaterY - 16} fill="#7dd3fc" fontSize="9" fontWeight="600">
              ↑ Màng dính
            </text>
            <text x="3" y={loupeWaterY + 14} fill="#fde047" fontSize="9" fontWeight="700">
              ← Đáy khum
            </text>
          </svg>
        </div>

        <div className="hydrometer-zoom">
          <button type="button" className="btn btn-secondary btn-sm" aria-label="Thu nhỏ vạch chia" disabled={zoom <= ZOOM_MIN} onClick={() => onZoom(zoom - ZOOM_STEP)}>
            <ZoomOut size={15} />
          </button>
          <input
            type="range"
            className="maritime-range"
            aria-label="Mức phóng vạch chia"
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step="0.1"
            value={zoom}
            onChange={(e) => onZoom(Number(e.target.value))}
          />
          <button type="button" className="btn btn-secondary btn-sm" aria-label="Phóng to vạch chia" disabled={zoom >= ZOOM_MAX} onClick={() => onZoom(zoom + ZOOM_STEP)}>
            <ZoomIn size={15} />
          </button>
          <span className="mono">{Math.round(zoom * 100)}%</span>
        </div>
        {!quizMode && (
          <div style={{ padding: '9px 12px', background: '#0f172a', borderTop: '1px solid #334155' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>
              <span>Điều chỉnh tỷ trọng mẫu</span>
              <span className="mono" style={{ color: '#e2e8f0' }}>
                0.998 – 1.032 t/m³
              </span>
            </div>
            <input
              type="range"
              className="maritime-range"
              min={minD}
              max={maxD}
              step="0.0005"
              value={density}
              onChange={(e) => onChangeDensity(Number(e.target.value))}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export default function DensitySimulatorView({
  stageData,
  stageCalc,
  known,
  updateStageField,
  onNavigate,
}) {
  const baseDensity = Number(stageData.dockDensity) || 1.025
  const [samples, setSamples] = useState({
    fwd: Number(Math.max(0.998, baseDensity - 0.001).toFixed(4)),
    mid: Number(baseDensity.toFixed(4)),
    aft: Number(Math.min(1.032, baseDensity + 0.001).toFixed(4)),
  })
  const [selectedPoint, setSelectedPoint] = useState('mid')
  const [sampleDepth, setSampleDepth] = useState('mid')
  const [waterTemp, setWaterTemp] = useState(26)
  const [calTemp, setCalTemp] = useState(15)
  const [applyGlassCorr, setApplyGlassCorr] = useState(false)
  const [showMeniscusGuide, setShowMeniscusGuide] = useState(true)
  const [bobPhase, setBobPhase] = useState(0)
  const [isBobbing, setIsBobbing] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [large, setLarge] = useState(false)
  const handleZoom = (v) => setZoom(Number(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v)).toFixed(1)))

  // Quiz state
  const [quizMode, setQuizMode] = useState(false)
  const [quizTarget, setQuizTarget] = useState(1.0165)
  const [quizGuess, setQuizGuess] = useState('')
  const [quizError, setQuizError] = useState('')
  const [quizResult, setQuizResult] = useState(null)

  useEffect(() => {
    if (!isBobbing) return
    let rafId
    const start = performance.now()
    const tick = (now) => {
      setBobPhase(((now - start) / 1000) * 2.1)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [isBobbing])

  const meanSampleDensity = (samples.fwd + samples.mid + samples.aft) / 3
  // Hiệu chỉnh giãn nở thủy tinh tỷ trọng kế (hệ số soda-lime glass ~0.000025 / °C)
  const glassFactor = 1 - 0.000025 * (waterTemp - calTemp)
  const apparentDensity = Number(meanSampleDensity.toFixed(4))
  const trueDensity = Number((meanSampleDensity * glassFactor).toFixed(4))
  const finalRecommendedDensity = applyGlassCorr ? trueDensity : apparentDensity

  const bobOffset = isBobbing ? Math.sin(bobPhase) * 0.00025 : 0
  const displayedDensity = quizMode ? quizTarget : samples[selectedPoint]

  const WATER_PRESETS = [
    { label: 'Nước ngọt (1.0000)', v: 1.0 },
    { label: 'Cửa sông (1.0120)', v: 1.012 },
    { label: 'Nước lợ (1.0180)', v: 1.018 },
    { label: 'Biển chuẩn (1.0250)', v: 1.025 },
  ]

  const randomDensityStep = () => {
    const stepCount = Math.round((1.032 - 0.998) / 0.0005)
    return Number((0.998 + Math.floor(Math.random() * (stepCount + 1)) * 0.0005).toFixed(4))
  }

  // Ảnh hưởng trực tiếp lên lượng giãn nước (MT)
  const dispTrimSW = stageCalc.dispTrimCorrected
  const currentDensityCorr = dispTrimSW * ((baseDensity - 1.025) / 1.025)
  const simDensityCorr = dispTrimSW * ((finalRecommendedDensity - 1.025) / 1.025)
  const deltaDispMT = simDensityCorr - currentDensityCorr

  const handleSampleChange = (pointKey, val) => {
    const safe = Math.max(0.998, Math.min(1.032, Number.isFinite(val) ? val : 1.025))
    setSamples((prev) => ({ ...prev, [pointKey]: Number(safe.toFixed(4)) }))
  }

  const handleChangeDepth = (depthId) => {
    const oldDepth = DEPTH_OPTIONS.find((d) => d.id === sampleDepth) || DEPTH_OPTIONS[1]
    const newDepth = DEPTH_OPTIONS.find((d) => d.id === depthId) || DEPTH_OPTIONS[1]
    const shift = newDepth.factor - oldDepth.factor
    setSampleDepth(depthId)
    setSamples((prev) => ({
      fwd: Number(Math.max(0.998, Math.min(1.032, prev.fwd + shift)).toFixed(4)),
      mid: Number(Math.max(0.998, Math.min(1.032, prev.mid + shift)).toFixed(4)),
      aft: Number(Math.max(0.998, Math.min(1.032, prev.aft + shift)).toFixed(4)),
    }))
  }

  const handleApplyPresetWater = (val) => {
    const exact = Number(val.toFixed(4))
    setSamples({ fwd: exact, mid: exact, aft: exact })
    if (quizMode) {
      setQuizMode(false)
      setQuizResult(null)
    }
  }

  const handleRandomSample = () => {
    const rand = randomDensityStep()
    if (quizMode) {
      setQuizTarget(rand)
      setQuizGuess('')
      setQuizError('')
      setQuizResult(null)
    } else {
      setSamples((prev) => ({ ...prev, [selectedPoint]: rand }))
    }
  }

  const handleApplyToSurvey = () => {
    updateStageField('dockDensity', finalRecommendedDensity)
  }

  const startNewQuiz = () => {
    const rand = randomDensityStep()
    setQuizTarget(rand)
    setQuizGuess('')
    setQuizError('')
    setQuizResult(null)
    setQuizMode(true)
  }

  const submitQuiz = (e) => {
    e.preventDefault()
    const g = Number(String(quizGuess).trim().replace(',', '.'))
    if (!quizGuess.trim() || !Number.isFinite(g) || g < 0.9 || g > 1.1) {
      setQuizError('Hãy nhập tỷ trọng hợp lệ trong khoảng 0.900 – 1.100 (VD: 1.0165).')
      return
    }
    setQuizError('')
    const diff = Math.abs(g - quizTarget)
    let grade = 'Cần luyện thêm'
    if (diff <= 0.0006) grade = 'Xuất sắc (Chuẩn giám định)'
    else if (diff <= 0.0015) grade = 'Đạt yêu cầu'
    setQuizResult({ guess: g, target: quizTarget, diff, grade })
  }

  const activeDepthObj = DEPTH_OPTIONS.find((d) => d.id === sampleDepth) || DEPTH_OPTIONS[1]

  return (
    <div className="stack-md">
      {/* Main Grid */}
      <div className={`sim-grid-density ${large ? 'large' : ''}`}>
        {/* Left: Sampling Diagram + 3 Stations + Water Presets */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <FlaskConical size={16} color="#0284c7" />
              Sơ đồ lấy mẫu nước cảng (3 vị trí quanh tàu)
            </h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${isBobbing ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setIsBobbing((b) => !b)}
              >
                <Waves size={13} /> {isBobbing ? 'Dừng nổi' : 'Bật nổi'}
              </button>
              <button type="button" className="btn btn-teal btn-sm" onClick={handleApplyToSurvey}>
                <CheckCircle2 size={14} /> Áp dụng vào khảo sát ({fmt(finalRecommendedDensity, 4)})
              </button>
            </div>
          </div>

          <div className="card-body stack-md">
            {/* Ship-side Sampling Bucket SVG */}
            <div className="draft-canvas-wrap">
              <svg viewBox="0 0 860 250" style={{ width: '100%', display: 'block' }}>
                <defs>
                  <linearGradient id="dSky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#bae6fd" />
                    <stop offset="100%" stopColor="#f0f9ff" />
                  </linearGradient>
                  <linearGradient id="dWater" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.52" />
                    <stop offset="100%" stopColor="#0c4a6e" stopOpacity="0.92" />
                  </linearGradient>
                </defs>

                <rect x="0" y="0" width="860" height="250" fill="url(#dSky)" />

                {/* Hull Silhouette */}
                <rect x="148" y="34" width="60" height="36" fill="#f8fafc" stroke="#94a3b8" rx="2" />
                {[226, 274, 322, 370, 418, 466, 514, 562, 610, 658].map((hx, i) =>
                  [0, 1, 2].map((tier) => (
                    <rect
                      key={`${hx}-${tier}`}
                      x={hx}
                      y={58 - tier * 12}
                      width="42"
                      height="11"
                      fill={['#b91c1c', '#0369a1', '#b45309', '#15803d'][(i + tier * 3) % 4]}
                      stroke="#1e293b"
                      strokeWidth="0.8"
                    />
                  ))
                )}
                <path
                  d="M 102 70 L 758 70 Q 774 70 768 92 Q 748 145 734 176 L 124 176 Q 100 176 96 150 Z"
                  fill="#0f172a"
                  stroke="#020617"
                  strokeWidth="1.5"
                />

                {/* Water zone */}
                <rect x="0" y="132" width="860" height="118" fill="url(#dWater)" />
                <line x1="0" y1="132" x2="860" y2="132" stroke="#e0f2fe" strokeWidth="2.5" />

                {/* Sea floor hint */}
                <path d="M 0 236 Q 200 228 430 236 T 860 232 L 860 250 L 0 250 Z" fill="#1e293b" opacity="0.65" />

                {/* Depth labels */}
                <text x="16" y="148" fontSize="9.5" fill="#e0f2fe" fontWeight="600">Mặt nước</text>
                <text x="16" y="172" fontSize="9.5" fill="#bae6fd" fontWeight="600">Nửa mớn</text>
                <text x="16" y="198" fontSize="9.5" fill="#7dd3fc" fontWeight="600">Gần đáy</text>

                {/* 3 Interactive Sampling Buckets */}
                {SAMPLE_POINTS.map((pt) => {
                  const active = selectedPoint === pt.key
                  const bucketY = 148 + activeDepthObj.yOffset
                  return (
                    <g
                      key={pt.key}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedPoint(pt.key)}
                    >
                      {/* Rope */}
                      <line x1={pt.xSvg} y1="68" x2={pt.xSvg} y2={bucketY} stroke={active ? '#fde047' : '#cbd5e1'} strokeWidth={active ? 2.4 : 1.5} strokeDasharray="3 2" />
                      {/* Sampling Can */}
                      <rect
                        x={pt.xSvg - 9}
                        y={bucketY}
                        width="18"
                        height="20"
                        rx="3"
                        fill={active ? '#fde047' : '#38bdf8'}
                        stroke="#0f172a"
                        strokeWidth="1.6"
                      />
                      {/* Clickable Readout Card */}
                      <rect
                        x={pt.xSvg - 52}
                        y="82"
                        width="104"
                        height="38"
                        rx="7"
                        fill={active ? '#0284c7' : '#0f172a'}
                        fillOpacity="0.92"
                        stroke={active ? '#fde047' : '#64748b'}
                        strokeWidth={active ? 2.2 : 1}
                      />
                      <text x={pt.xSvg} y="97" textAnchor="middle" fontSize="10" fill="#bae6fd" fontWeight="700">
                        {pt.short}
                      </text>
                      <text x={pt.xSvg} y="112" textAnchor="middle" fontSize="12.5" fill="#ffffff" fontFamily="JetBrains Mono, monospace" fontWeight="800">
                        {fmt(samples[pt.key], 4)}
                      </text>
                    </g>
                  )
                })}

                {/* Mean summary pill */}
                <rect x="295" y="212" width="270" height="28" rx="6" fill="#061221" fillOpacity="0.88" />
                <text x="430" y="230" textAnchor="middle" fontSize="11.5" fill="#fde047" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                  ρ trung bình 3 mẫu: {fmt(meanSampleDensity, 4)} t/m³
                </text>
              </svg>
            </div>

            {/* Depth selector & Quick Water Environment Presets */}
            <div className="grid-2" style={{ gap: 12 }}>
              <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#0f172a' }}>
                  Độ sâu lấy mẫu nước
                </div>
                <div className="seg-tabs" style={{ width: '100%' }}>
                  {DEPTH_OPTIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={`seg-tab ${sampleDepth === d.id ? 'active' : ''}`}
                      style={{ flex: 1, fontSize: 11.5 }}
                      onClick={() => handleChangeDepth(d.id)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#0f172a' }}>
                  Kịch bản vùng nước cảng
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {WATER_PRESETS.map((p) => {
                    const isPresetActive = !quizMode && Math.abs(samples[selectedPoint] - p.v) < 1e-6
                    return (
                      <button
                        key={p.label}
                        type="button"
                        aria-pressed={isPresetActive}
                        className={`btn btn-sm ${isPresetActive ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => handleApplyPresetWater(p.v)}
                      >
                        {p.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* 3 Editable Sample Cards */}
            <div className="grid-3">
              {SAMPLE_POINTS.map((pt) => {
                const active = selectedPoint === pt.key
                return (
                  <div
                    key={pt.key}
                    className={`mark-station-btn ${active ? 'selected' : ''}`}
                    onClick={() => setSelectedPoint(pt.key)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 700 }}>{pt.label}</span>
                      <Droplet size={13} color="#0284c7" />
                    </div>
                    <div className="input-group" onClick={(e) => e.stopPropagation()}>
                      <FormattedDensityInput
                        value={samples[pt.key]}
                        onCommit={(val) => handleSampleChange(pt.key, val)}
                      />
                      <span className="input-unit">t/m³</span>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Temperature & Hydrometer Calibration */}
            <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, alignItems: 'end' }}>
                <div className="field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Thermometer size={12} /> Nhiệt độ mẫu nước
                  </label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      min="0"
                      max="45"
                      step="1"
                      value={waterTemp}
                      onChange={(e) => setWaterTemp(Number(e.target.value))}
                    />
                    <span className="input-unit">°C</span>
                  </div>
                </div>
                <div className="field" style={{ minWidth: 220 }}>
                  <label>Nhiệt độ chuẩn tỷ trọng kế</label>
                  <select
                    className="select mono"
                    style={{ width: '100%' }}
                    value={calTemp}
                    onChange={(e) => setCalTemp(Number(e.target.value))}
                  >
                    <option value={15}>15°C (Zeal Standard)</option>
                    <option value={20}>20°C (ISO Standard)</option>
                  </select>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, paddingBottom: 8 }}>
                  <input
                    type="checkbox"
                    checked={applyGlassCorr}
                    onChange={(e) => setApplyGlassCorr(e.target.checked)}
                  />
                  Áp dụng hiệu chỉnh giãn nở thủy tinh
                </label>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>Tỷ trọng biểu kiến (Apparent Density)</div>
                  <div className="mono" style={{ fontSize: 15.5, fontWeight: 800, color: '#0f172a' }}>
                    {fmt(apparentDensity, 4)} <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>t/m³</span>
                  </div>
                </div>
                <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8, padding: '8px 12px' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#0369a1' }}>
                    Tỷ trọng thực (True Density · chuẩn {calTemp}°C)
                  </div>
                  <div className="mono" style={{ fontSize: 15.5, fontWeight: 800, color: '#0c4a6e' }}>
                    {fmt(trueDensity, 4)} <span style={{ fontSize: 11, fontWeight: 600, color: '#0369a1' }}>t/m³</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Impact Summary */}
            <div className="alert alert-info" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Info size={16} style={{ flexShrink: 0 }} />
                <span>
                  Tỷ trọng đang dùng trong khảo sát: <strong className="mono">{fmt(baseDensity, 4)} t/m³</strong> → Mẫu mới:{' '}
                  <strong className="mono">{fmt(finalRecommendedDensity, 4)} t/m³</strong>.{' '}
                  {known.densityCorr ? (
                    <>
                      Hiệu chỉnh tỷ trọng: <strong className="mono">{fmtSigned(currentDensityCorr, 1)} MT</strong> →{' '}
                      <strong className="mono">{fmtSigned(simDensityCorr, 1)} MT</strong> (lệch{' '}
                      <strong className="mono">{fmtSigned(deltaDispMT, 1)} MT</strong>).
                    </>
                  ) : (
                    'Ảnh hưởng tới lượng giãn nước sẽ hiện sau khi bạn tự tính bước hiệu chỉnh tỷ trọng.'
                  )}
                  {Math.abs(finalRecommendedDensity - baseDensity) >= 0.00005 && (
                    <>
                      {' '}
                      <strong>Chưa áp dụng mẫu mới — hãy bấm &quot;Áp dụng vào khảo sát&quot; ở trên để cập nhật.</strong>
                    </>
                  )}
                </span>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('drafts')}>
                Sang đọc 6 mớn nước <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Hydrometer Simulation + Quiz */}
        <div className="stack-md hydrometer-col">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Target size={16} color="#0d9488" />
                Mô phỏng Tỷ trọng kế Zeals
              </h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleRandomSample}>
                  <RotateCcw size={13} /> Tạo mẫu ngẫu nhiên
                </button>
                <button type="button" className="btn btn-secondary btn-sm" aria-pressed={large} onClick={() => setLarge((v) => !v)}>
                  {large ? <Minimize2 size={13} /> : <Maximize2 size={13} />} {large ? 'Thu gọn' : 'Mở lớn'}
                </button>
                {!quizMode && (
                  <button
                    type="button"
                    className={`btn btn-sm ${showMeniscusGuide ? 'btn-secondary' : 'btn-primary'}`}
                    onClick={() => setShowMeniscusGuide((s) => !s)}
                  >
                    {showMeniscusGuide ? 'Ẩn vạch gợi ý' : 'Hiện vạch'}
                  </button>
                )}
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 600,
                    padding: '5px 9px',
                    borderRadius: 7,
                    border: `1px solid ${quizMode ? '#0d9488' : '#cbd5e1'}`,
                    background: quizMode ? '#ccfbf1' : '#fff',
                    color: quizMode ? '#0f766e' : '#334155',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={quizMode}
                    onChange={(e) => {
                      if (e.target.checked) startNewQuiz()
                      else {
                        setQuizMode(false)
                        setQuizResult(null)
                        setQuizError('')
                      }
                    }}
                  />
                  Chế độ kiểm tra
                </label>
              </div>
            </div>

            <div className="card-body stack-md">
              <HydrometerGauge
                density={displayedDensity}
                waterTemp={waterTemp}
                calTemp={calTemp}
                bobOffset={bobOffset}
                quizMode={quizMode}
                showMeniscusGuide={showMeniscusGuide}
                onChangeDensity={(val) => handleSampleChange(selectedPoint, val)}
                zoom={zoom}
                onZoom={handleZoom}
                large={large}
              />

              {quizMode && (
                <form onSubmit={submitQuiz} className="stack-md" style={{ gap: 10 }}>
                  <div className="alert alert-info">
                    <span>
                      Quan sát <strong>đáy mặt khum (bottom of meniscus)</strong> cắt vạch chia nào trên thân tỷ trọng kế (mỗi vạch nhỏ = <strong>0.0005</strong>, vạch vừa = <strong>0.001</strong>).
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <input
                      className="input mono"
                      style={{ flex: '1 1 130px', width: 'auto' }}
                      type="number"
                      step="0.0005"
                      placeholder="VD: 1.0165"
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
                        quizResult.diff <= 0.0006
                          ? 'alert-success'
                          : quizResult.diff <= 0.0015
                            ? 'alert-warning'
                            : 'alert-danger'
                      }`}
                    >
                      {quizResult.diff <= 0.0015 ? (
                        <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                      ) : (
                        <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                      )}
                      <div>
                        <div style={{ fontWeight: 700 }}>{quizResult.grade}</div>
                        <div className="mono" style={{ fontSize: 12 }}>
                          Bạn đọc: {fmt(quizResult.guess, 4)} · Đáp án: {fmt(quizResult.target, 4)} · Sai số: {fmt(quizResult.diff, 4)} t/m³
                        </div>
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
