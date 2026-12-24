import { fmt } from '../utils/draftCalc'

/** Hình mạn tàu 2D, dùng thay cho mô hình 3D khi trình duyệt không có WebGL */
export default function ShipSide2D({
  activeStage,
  drafts,
  sideView,
  selectedKey,
  onSelectStation,
  waveOffset,
  isWaving,
}) {
  // Tọa độ mực nước động trên mô hình tàu chính SVG (mớn 2m..12m)
  const hullDraftY = (draftM) => {
    const minD = 1.5
    const maxD = 12.0
    const keelY = 232
    const deckY = 104
    const ratio = Math.max(0, Math.min(1, (draftM - minD) / (maxD - minD)))
    return keelY - ratio * (keelY - deckY)
  }

  const fDraft = Number(sideView === 'P' ? drafts.fp : drafts.fs)
  const mDraft = Number(sideView === 'P' ? drafts.mp : drafts.ms)
  const aDraft = Number(sideView === 'P' ? drafts.ap : drafts.as)

  const yFwd = hullDraftY(fDraft + waveOffset * 0.6)
  const yMid = hullDraftY(mDraft + waveOffset * 0.8)
  const yAft = hullDraftY(aDraft - waveOffset * 0.5)

  // Chọn 3 station ở mạn đang xem
  const portOrStbdKeys = sideView === 'P' ? { f: 'fp', m: 'mp', a: 'ap' } : { f: 'fs', m: 'ms', a: 'as' }

  return (
    <div className="draft-canvas-wrap">
      <svg viewBox="0 0 860 320" style={{ width: '100%', display: 'block' }}>
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#bae6fd" />
            <stop offset="65%" stopColor="#e0f2fe" />
            <stop offset="100%" stopColor="#f8fafc" />
          </linearGradient>
          <linearGradient id="oceanGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.58" />
            <stop offset="45%" stopColor="#0284c7" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#0c4a6e" stopOpacity="0.94" />
          </linearGradient>
          <linearGradient id="shipHullGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="62%" stopColor="#0f172a" />
            <stop offset="63%" stopColor="#991b1b" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </linearGradient>
        </defs>

        {/* Sky */}
        <rect x="0" y="0" width="860" height="320" fill="url(#skyGrad)" />

        {/* Distant clouds */}
        <g opacity="0.65" fill="#ffffff">
          <ellipse cx="180" cy="44" rx="52" ry="13" />
          <ellipse cx="212" cy="36" rx="34" ry="14" />
          <ellipse cx="640" cy="54" rx="64" ry="12" />
          <ellipse cx="680" cy="46" rx="32" ry="13" />
        </g>

        {/* Ship Orientation Labels */}
        <text x="86" y="26" fontSize="11" fontWeight="700" fill="#475569">
          ← LÁI (AFT / AP)
        </text>
        <text x="430" y="26" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#0b1e36">
          {sideView === 'S' ? 'MẠN PHẢI (STARBOARD SIDE)' : 'MẠN TRÁI (PORT SIDE)'} ·{' '}
          {activeStage === 'initial' ? 'BAN ĐẦU' : 'CUỐI CÙNG'}
        </text>
        <text x="774" y="26" textAnchor="end" fontSize="11" fontWeight="700" fill="#475569">
          MŨI (FWD / FP) →
        </text>

        {/* Ship Hull SVG (tilted lightly for visual trim clarity) */}
        <g>
          {/* Superstructure & Bridge (Aft) */}
          <rect x="132" y="64" width="66" height="44" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.4" rx="2" />
          <rect x="140" y="46" width="48" height="20" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.3" rx="2" />
          <rect x="172" y="49" width="22" height="10" fill="#0284c7" opacity="0.8" />
          {/* Bridge windows */}
          <rect x="144" y="72" width="12" height="6" fill="#334155" rx="1" />
          <rect x="160" y="72" width="12" height="6" fill="#334155" rx="1" />
          <rect x="176" y="72" width="12" height="6" fill="#334155" rx="1" />
          {/* Funnel */}
          <path d="M 118 82 L 138 82 L 146 108 L 116 108 Z" fill="#0b1e36" stroke="#0f172a" />
          <rect x="118" y="84" width="22" height="7" fill="#0ea5e9" />
          {/* Radar mast */}
          <line x1="164" y1="46" x2="164" y2="24" stroke="#475569" strokeWidth="2" />
          <line x1="152" y1="30" x2="176" y2="30" stroke="#475569" strokeWidth="2" />

          {/* Container trên boong */}
          {[214, 270, 326, 382, 438, 494, 550, 606, 662].map((bx, i) =>
            [0, 1, 2].map((tier) => (
              <rect
                key={`${bx}-${tier}`}
                x={bx}
                y={94 - tier * 14}
                width="50"
                height="13"
                fill={['#b45309', '#0369a1', '#b91c1c', '#15803d'][(i + tier * 3) % 4]}
                stroke="#1e293b"
                strokeWidth="0.8"
              />
            ))
          )}

          {/* Main Hull Body */}
          <path
            d="M 88 108 L 762 108 Q 782 108 776 130 Q 752 192 738 228 Q 754 232 746 244 L 116 244 Q 90 244 82 222 L 78 162 Z"
            fill="url(#shipHullGrad)"
            stroke="#020617"
            strokeWidth="1.8"
          />

          {/* Rudder & Propeller */}
          <rect x="86" y="216" width="12" height="24" fill="#334155" stroke="#0f172a" rx="1" />
          <circle cx="106" cy="230" r="6" fill="#ca8a04" stroke="#713f12" />

          {/* Ship Name on Bow */}
          <text x="690" y="132" fontSize="10" fontWeight="700" fill="#e2e8f0" letterSpacing="1">
            DRAFT MARK
          </text>

          {/* Plimsoll Load Line Mark at Midship */}
          <g transform="translate(442, 168)" opacity="0.9">
            <circle cx="0" cy="0" r="7" fill="none" stroke="#f8fafc" strokeWidth="1.5" />
            <line x1="-11" y1="0" x2="11" y2="0" stroke="#f8fafc" strokeWidth="1.5" />
            <line x1="15" y1="-10" x2="15" y2="10" stroke="#f8fafc" strokeWidth="1.3" />
            <line x1="15" y1="-6" x2="22" y2="-6" stroke="#f8fafc" strokeWidth="1.3" />
            <line x1="15" y1="0" x2="22" y2="0" stroke="#f8fafc" strokeWidth="1.3" />
            <line x1="15" y1="6" x2="22" y2="6" stroke="#f8fafc" strokeWidth="1.3" />
          </g>

          {/* Vertical Perpendicular & Draft Mark Lines */}
          {[
            { x: 132, key: portOrStbdKeys.a, label: `A${sideView}`, draft: aDraft, y: yAft },
            { x: 430, key: portOrStbdKeys.m, label: `M${sideView}`, draft: mDraft, y: yMid },
            { x: 726, key: portOrStbdKeys.f, label: `F${sideView}`, draft: fDraft, y: yFwd },
          ].map((pt) => {
            const active = selectedKey === pt.key
            return (
              <g
                key={pt.key}
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectStation(pt.key)}
              >
                <line
                  x1={pt.x}
                  y1="108"
                  x2={pt.x}
                  y2="244"
                  stroke={active ? '#fde047' : '#e2e8f0'}
                  strokeWidth={active ? 2.5 : 1.5}
                  strokeDasharray={active ? 'none' : '4 3'}
                />
                {/* Painted white ticks on hull */}
                {[130, 148, 166, 184, 202, 220].map((ty) => (
                  <line key={ty} x1={pt.x - 5} y1={ty} x2={pt.x + 5} y2={ty} stroke="#ffffff" strokeWidth="1.4" opacity="0.7" />
                ))}
                {/* Clickable badge above mark */}
                <rect
                  x={pt.x - 36}
                  y="114"
                  width="72"
                  height="34"
                  rx="6"
                  fill={active ? '#0284c7' : '#0f172a'}
                  fillOpacity="0.92"
                  stroke={active ? '#fde047' : '#64748b'}
                  strokeWidth={active ? 2 : 1}
                />
                <text x={pt.x} y="128" textAnchor="middle" fill="#bae6fd" fontSize="9.5" fontWeight="700">
                  {pt.label}
                </text>
                <text
                  x={pt.x}
                  y="142"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="12"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {fmt(pt.draft, 2)}m
                </text>
              </g>
            )
          })}
        </g>

        {/* Dynamic Waterline across entire vessel (reacting to F, M, A + Hogging/Sagging!) */}
        <path
          d={`M 0 ${yAft} L 132 ${yAft} Q 430 ${2 * yMid - (yAft + yFwd) / 2} 726 ${yFwd} L 860 ${yFwd} L 860 320 L 0 320 Z`}
          fill="url(#oceanGrad)"
        />
        <path
          d={`M 0 ${yAft} L 132 ${yAft} Q 430 ${2 * yMid - (yAft + yFwd) / 2} 726 ${yFwd} L 860 ${yFwd}`}
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="3"
        />

        {/* Animated underwater wave highlights */}
        <g className={isWaving ? 'wave-anim' : ''} opacity="0.28" stroke="#e0f2fe" strokeWidth="1.5" fill="none">
          <path d="M 0 264 Q 20 258 40 264 T 80 264 T 120 264 T 160 264 T 200 264 T 240 264 T 280 264 T 320 264 T 360 264 T 400 264 T 440 264 T 480 264 T 520 264 T 560 264 T 600 264 T 640 264 T 680 264 T 720 264 T 760 264 T 800 264 T 840 264 T 880 264 T 920 264" />
          <path d="M -20 286 Q 0 280 20 286 T 60 286 T 100 286 T 140 286 T 180 286 T 220 286 T 260 286 T 300 286 T 340 286 T 380 286 T 420 286 T 460 286 T 500 286 T 540 286 T 580 286 T 620 286 T 660 286 T 700 286 T 740 286 T 780 286 T 820 286 T 860 286 T 900 286 T 940 286" />
        </g>

        {/* Highlight dot on waterline at each mark */}
        {[
          { x: 132, y: yAft, key: portOrStbdKeys.a },
          { x: 430, y: yMid, key: portOrStbdKeys.m },
          { x: 726, y: yFwd, key: portOrStbdKeys.f },
        ].map((pt) => (
          <circle
            key={pt.key}
            cx={pt.x}
            cy={pt.y}
            r={selectedKey === pt.key ? 7 : 5}
            fill={selectedKey === pt.key ? '#fde047' : '#38bdf8'}
            stroke="#0f172a"
            strokeWidth="2"
          />
        ))}
      </svg>
    </div>
  )
}
