import { useState, useMemo, useEffect } from 'react'
import {
  Anchor,
  Ship,
  FlaskConical,
  Compass,
  Droplets,
  Calculator,
  Database,
  FileText,
  GraduationCap,
  Menu,
  PanelLeftClose,
  X,
  RotateCcw,
  FilePlus2,
  AlertTriangle,
} from 'lucide-react'
import { DEFAULT_HYDROSTATIC_TABLE } from './data/hydrostaticData'
import { DEFAULT_TANKS } from './data/tankData'
import { SCENARIOS } from './data/scenarios'
import { downloadJSON, isHydroEstimated, readSource } from './utils/samples'
import { calculateSurveyStage, calculateSummary, fmt, fmtSigned } from './utils/draftCalc'
import {
  EMPTY_PRACTICE,
  LESSON_BASIC_STEPS,
  LESSON_CARGO_STEPS,
  LESSON_CONSTANT_STEPS,
  STAGE_STEPS,
  SUMMARY_STEPS,
  evaluateSteps,
  lightScopeOf,
  loadedScopeOf,
  reveal,
} from './utils/practiceSteps'
import OverviewView from './components/OverviewView'
import DensitySimulatorView from './components/DensitySimulatorView'
import DraftSimulatorView from './components/DraftSimulatorView'
import TankSimulatorView from './components/TankSimulatorView'
import CalculationsView from './components/CalculationsView'
import ConstantLessonView from './components/ConstantLessonView'
import TablesView from './components/TablesView'
import ReportView from './components/ReportView'
import ShipSurveyView from './ship/ShipSurveyView'
import { loadWork } from './ship/work'

const NAV_KEY = 'draft_survey_nav_hidden'
const STORAGE_KEY = 'draft_survey_pro_state_v2' // v2: bộ két tàu container, ID két khác v1

const NAV_ITEMS = [
  { id: 'profile', label: 'Nhập hồ sơ tàu', icon: FilePlus2, step: 'Mới' },
  { id: 'overview', label: 'Thông số & Tổng quan', icon: Ship, step: '01' },
  { id: 'density', label: 'Đo tỷ trọng nước', icon: FlaskConical, step: '02' },
  { id: 'drafts', label: 'Đọc 6 mớn nước', icon: Compass, step: '03' },
  { id: 'tanks', label: 'Đo két nước & dầu', icon: Droplets, step: '04' },
  { id: 'calculations', label: 'Tính & Hiệu chỉnh', icon: Calculator, step: '05' },
  { id: 'constant', label: 'Bài học hằng số', icon: GraduationCap, step: '06' },
  { id: 'tables', label: 'Bảng thủy tĩnh & két', icon: Database, step: '07' },
  { id: 'report', label: 'Báo cáo & Xuất file', icon: FileText, step: '08' },
]

/** Trả về thông báo lỗi nếu bộ két của một đợt không khớp với tàu đang dùng, ngược lại trả về '' */
function checkStageTanks(stage, label, tanks) {
  if (!stage?.drafts || !stage?.tanks) return `${label}: thiếu số đo mớn nước hoặc két.`
  const tankIds = new Set(tanks.map((t) => t.id))
  const ids = Object.keys(stage.tanks)
  const unknown = ids.filter((id) => !tankIds.has(id))
  if (unknown.length) return `${label}: có két không thuộc tàu này (${unknown.join(', ')}).`
  const missing = [...tankIds].filter((id) => !(id in stage.tanks))
  if (missing.length) return `${label}: thiếu số đo két ${missing.join(', ')}.`
  return ''
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed?.vessel && parsed?.initial && parsed?.final) {
        return parsed
      }
    }
  } catch {
    // ignore invalid storage
  }
  const def = SCENARIOS[0]
  return {
    vessel: def.vessel,
    initial: def.initial,
    final: def.final,
    hydroTable: DEFAULT_HYDROSTATIC_TABLE,
    practice: EMPTY_PRACTICE,
  }
}

export default function App() {
  const saved = useMemo(() => loadInitialState(), [])
  const [vessel, setVessel] = useState(saved.vessel)
  const [initialStage, setInitialStage] = useState(saved.initial)
  const [finalStage, setFinalStage] = useState(saved.final)
  const [hydroTable, setHydroTable] = useState(saved.hydroTable || DEFAULT_HYDROSTATIC_TABLE)

  // Mẫu của người dùng đang mở: { id, title, tanks, hydroTable }; null khi dùng tàu mẫu có sẵn.
  // tanks / hydroTable là null nếu mẫu đó dùng lại bộ két hoặc bảng thủy tĩnh có sẵn
  const [source, setSource] = useState(saved.source || null)
  const tanks = source?.tanks || DEFAULT_TANKS
  const hydroEstimated = useMemo(() => isHydroEstimated(source, hydroTable), [source, hydroTable])
  const [shipWork, setShipWork] = useState(loadWork) // tàu người dùng, tách riêng với tàu mẫu; giữ ở đây để đổi trang không mất phần đang nhập
  // Dải mớn cho phép nhập theo bảng thủy tĩnh đang dùng, tối thiểu là 2-12 m
  const draftRange = useMemo(() => {
    const drafts = hydroTable.map((r) => r.draft)
    return { min: Math.min(2, ...drafts), max: Math.max(12, ...drafts) }
  }, [hydroTable])

  // Kết quả người học tự nhập: { initial, final, summary } -> { [stepId]: { value, revealed? } }
  const [practice, setPractice] = useState({ ...EMPTY_PRACTICE, ...saved.practice })

  // Đổi khi nạp bộ số liệu khác, để các ô đang gõ dở không giữ lại chữ của đề cũ
  const [sessionId, setSessionId] = useState(0)

  const [activeTab, setActiveTab] = useState('drafts')
  const [activeStage, setActiveStage] = useState('initial') // 'initial' | 'final'
  const [mobileOpen, setMobileOpen] = useState(false)
  const [navHidden, setNavHidden] = useState(() => {
    try { return localStorage.getItem(NAV_KEY) === '1' } catch { return false }
  })
  // Màn hình hẹp: thanh bên trượt đè lên trang. Màn hình rộng: đóng thì trang giãn ra, và nhớ cho lần sau
  const toggleNav = () => {
    if (window.matchMedia('(max-width: 960px)').matches) return setMobileOpen((o) => !o)
    setNavHidden(!navHidden)
    try { localStorage.setItem(NAV_KEY, navHidden ? '0' : '1') } catch { /* không lưu được thì chỉ mất ghi nhớ */ }
  }
  const isOwnShip = activeTab === 'profile' // trang này có tàu và kết quả riêng, không hiện số của tàu mẫu

  // Save changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ vessel, initial: initialStage, final: finalStage, hydroTable, practice, source })
      )
    } catch {
      // ignore quota errors
    }
  }, [vessel, initialStage, finalStage, hydroTable, practice, source])

  const initialCalc = useMemo(
    () => calculateSurveyStage(initialStage, vessel, hydroTable, tanks),
    [initialStage, vessel, hydroTable, tanks]
  )
  const finalCalc = useMemo(
    () => calculateSurveyStage(finalStage, vessel, hydroTable, tanks),
    [finalStage, vessel, hydroTable, tanks]
  )
  const summary = useMemo(
    () => calculateSummary(initialCalc, finalCalc, vessel),
    [initialCalc, finalCalc, vessel]
  )

  const lightScope = lightScopeOf(vessel)
  const loadedScope = loadedScopeOf(vessel)
  const contexts = useMemo(() => {
    const stages = {
      initial: { calc: initialCalc, stage: initialStage, vessel, hydroTable },
      final: { calc: finalCalc, stage: finalStage, vessel, hydroTable },
    }
    return {
      ...stages,
      summary: { summary, initialCalc, finalCalc },
      lesson: { light: stages[lightScope], loaded: stages[loadedScope], summary },
    }
  },
    [initialCalc, finalCalc, initialStage, finalStage, vessel, hydroTable, summary, lightScope, loadedScope]
  )
  const progress = useMemo(() => {
    const initial = evaluateSteps(STAGE_STEPS, contexts.initial, practice.initial)
    const final = evaluateSteps(STAGE_STEPS, contexts.final, practice.final)
    const stages = { initial, final }
    const lessonConstant = evaluateSteps(
      LESSON_CONSTANT_STEPS,
      contexts.lesson,
      practice.constantAdvanced,
      stages[lightScope].complete
    )
    return {
      initial,
      final,
      lessonBasic: evaluateSteps(LESSON_BASIC_STEPS, contexts.lesson, practice.constantBasic),
      lessonConstant,
      lessonCargo: evaluateSteps(
        LESSON_CARGO_STEPS,
        contexts.lesson,
        practice.constantAdvanced,
        lessonConstant.complete && stages[loadedScope].complete
      ),
      summary: evaluateSteps(SUMMARY_STEPS, contexts.summary, practice.summary, initial.complete && final.complete),
    }
  }, [contexts, practice, lightScope, loadedScope])
  // Những giá trị người học đã tính xong, được phép hiển thị ở các trang khác
  const known = { initial: progress.initial.known, final: progress.final.known, summary: progress.summary.known }

  const handleAnswer = (scope, stepId, entry) =>
    setPractice((prev) => ({ ...prev, [scope]: { ...prev[scope], [stepId]: entry } }))
  const handleResetScope = (scope) => setPractice((prev) => ({ ...prev, [scope]: {} }))

  const stageKnown = known[activeStage]
  const stageData = activeStage === 'initial' ? initialStage : finalStage
  const stageCalc = activeStage === 'initial' ? initialCalc : finalCalc
  const setStageData = activeStage === 'initial' ? setInitialStage : setFinalStage

  const updateDraft = (key, val) => {
    const { min, max } = draftRange
    const safeVal = Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : min
    setStageData((prev) => ({
      ...prev,
      drafts: { ...prev.drafts, [key]: safeVal },
    }))
  }

  const updateStageField = (key, val) => {
    setStageData((prev) => ({ ...prev, [key]: val }))
  }

  const updateTankReading = (tankId, patch) => {
    setStageData((prev) => ({
      ...prev,
      tanks: {
        ...prev.tanks,
        [tankId]: { ...(prev.tanks?.[tankId] || {}), ...patch },
      },
    }))
  }

  const handleCopyTanksFromOtherStage = () => {
    const other = activeStage === 'initial' ? finalStage : initialStage
    setStageData((prev) => ({
      ...prev,
      tanks: JSON.parse(JSON.stringify(other.tanks || {})),
    }))
  }

  // Nạp trọn một bộ số liệu, kể cả bảng thủy tĩnh và bộ két. custom: mẫu do người dùng thêm
  const handleLoadScenario = (sc, custom = false) => {
    setSource(custom ? { id: sc.id, title: sc.title, tanks: sc.tanks || null, hydroTable: sc.hydroTable || null, hydroEstimated: Boolean(sc.hydroEstimated) } : null)
    setHydroTable(sc.hydroTable || DEFAULT_HYDROSTATIC_TABLE)
    setVessel(JSON.parse(JSON.stringify(sc.vessel)))
    setInitialStage(JSON.parse(JSON.stringify(sc.initial)))
    setFinalStage(JSON.parse(JSON.stringify(sc.final)))
    setPractice(EMPTY_PRACTICE)
    setSessionId((n) => n + 1)
    setActiveStage('initial')
  }

  const handleResetAll = () => {
    if (!confirm('Khôi phục toàn bộ dữ liệu về kịch bản mẫu mặc định?')) return
    handleLoadScenario(SCENARIOS[0])
  }

  const handleExportJSON = () =>
    downloadJSON(
      { vessel, initial: initialStage, final: finalStage, hydroTable, practice, source },
      `DraftSurvey_${vessel.name.replace(/[^a-zA-Z0-9]/g, '_')}_${vessel.surveyDate}.json`
    )

  const handleImportJSON = (parsed) => {
    // Két lạ hoặc thiếu sẽ bị tính bằng 0 mà không báo, nên từ chối ngay khi mở file
    if (!parsed?.vessel && !parsed?.initial && !parsed?.final) {
      throw new Error('Không mở được file: không có dữ liệu khảo sát.')
    }
    const nextSource = readSource(parsed.source)
    const nextTanks = nextSource?.tanks || DEFAULT_TANKS
    // Tệp thiếu một đợt thì đợt đang mở được giữ lại, nên đợt đó cũng phải khớp với bộ két trong tệp
    const problem =
      checkStageTanks(parsed.initial || initialStage, 'Đợt Ban đầu', nextTanks) ||
      checkStageTanks(parsed.final || finalStage, 'Đợt Cuối', nextTanks)
    if (problem) throw new Error(`Không mở được file. ${problem}`)
    setSource(nextSource)
    setPractice({ ...EMPTY_PRACTICE, ...parsed.practice })
    setSessionId((n) => n + 1)
    if (parsed.vessel) setVessel(parsed.vessel)
    if (parsed.initial) setInitialStage(parsed.initial)
    if (parsed.final) setFinalStage(parsed.final)
    if (Array.isArray(parsed.hydroTable) && parsed.hydroTable.length > 1) {
      setHydroTable(parsed.hydroTable)
    } else if (nextSource || source) {
      setHydroTable(nextSource?.hydroTable || DEFAULT_HYDROSTATIC_TABLE)
    }
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0]

  const navigateTab = (tabId) => {
    setActiveTab(tabId)
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      {/* Sidebar */}
      <aside className={`sidebar ${mobileOpen ? 'open' : ''} ${navHidden ? 'nav-hidden' : ''}`}>
        <div className="brand">
          <div className="brand-icon">
            <Anchor size={21} />
          </div>
          <div>
            <div className="brand-title">DraftSurvey Pro</div>
            <div className="brand-sub">Mô phỏng Khảo sát Mớn nước</div>
          </div>
          <button type="button" className="nav-close" onClick={toggleNav} aria-label="Đóng thanh menu" title="Đóng thanh menu">
            <PanelLeftClose size={18} />
          </button>
        </div>

        <div className="stage-switcher-box">
          <div className="stage-label">Đợt khảo sát đang thao tác</div>
          <div className="stage-pills">
            <button
              type="button"
              className={`stage-pill ${activeStage === 'initial' ? 'active-initial' : ''}`}
              onClick={() => setActiveStage('initial')}
            >
              Ban đầu (Init)
            </button>
            <button
              type="button"
              className={`stage-pill ${activeStage === 'final' ? 'active-final' : ''}`}
              onClick={() => setActiveStage('final')}
            >
              Cuối (Final)
            </button>
          </div>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => navigateTab(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                <span className="nav-step">{item.step}</span>
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-vessel-name">{vessel.name}</div>
          <div>IMO {vessel.imo} · LBP {fmt(vessel.lbp, 1)} m</div>
          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{
                width: '100%',
                background: 'rgba(255,255,255,0.08)',
                color: '#e2e8f0',
                borderColor: 'rgba(255,255,255,0.14)',
              }}
              onClick={handleResetAll}
            >
              <RotateCcw size={13} /> Đặt lại mẫu
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={toggleNav}
              aria-label="Đóng hoặc mở thanh menu"
              title="Đóng hoặc mở thanh menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <h1 className="topbar-title" style={{ margin: 0 }}>
              {currentNav.label}
            </h1>
            {!isOwnShip && <span className={`stage-badge ${activeStage}`}>
              {activeStage === 'initial' ? '● Ban đầu (Initial)' : '● Cuối cùng (Final)'}
            </span>}
          </div>

          {!isOwnShip && <div className="topbar-actions">
            <span className="badge badge-slate">
              {vessel.operation === 'loading' ? 'Xếp hàng' : 'Dỡ hàng'} · ρ={fmt(stageData.dockDensity, 3)}
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigateTab('report')}
            >
              <FileText size={14} /> Xem &amp; Xuất báo cáo
            </button>
          </div>}
        </header>

        {/* Live KPI Strip */}
        {!isOwnShip && <section className="kpi-strip">
          <div className="kpi-card">
            <div className="kpi-label">QM ({activeStage === 'initial' ? 'Ban đầu' : 'Cuối'})</div>
            <div className="kpi-value">{reveal(stageKnown.quarterMean, `${fmt(stageCalc.quarterMean, 3)} m`)}</div>
            <div className="kpi-sub">{stageKnown.quarterMean ? 'Mean of Means' : 'Chưa tính'}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Độ chúi thực (Trim)</div>
            <div className="kpi-value">{reveal(stageKnown.trueTrim, `${fmtSigned(stageCalc.trueTrim, 2)} m`)}</div>
            <div className="kpi-sub">
              {!stageKnown.trueTrim ? 'Chưa tính' : stageCalc.trueTrim > 0.01 ? 'Chúi lái (Stern)' : stageCalc.trueTrim < -0.01 ? 'Chúi mũi (Head)' : 'Cân bằng'}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Khấu trừ két</div>
            <div className="kpi-value">{reveal(stageKnown.totalDeductibles, `${fmt(stageCalc.totalDeductibles, 1)} MT`)}</div>
            <div className="kpi-sub">BW + FW + FO/DO/LO</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Hằng số (Constant)</div>
            <div className="kpi-value">{reveal(known.summary.constant, `${fmt(summary.calculatedConstant, 1)} MT`)}</div>
            <div className="kpi-sub">Khai báo: {fmt(summary.declaredConstant, 0)} MT</div>
          </div>
          <div className="kpi-card highlight">
            <div>
              <div className="kpi-label">Khối lượng hàng</div>
              <div className="kpi-value">{reveal(known.summary.cargoWeight, `${fmt(summary.cargoWeight, 1)} MT`)}</div>
            </div>
            <div className="kpi-sub">
              So B/L: {reveal(known.summary.blDiffPct, `${fmtSigned(summary.blDiffPct, 2)}%`)}
            </div>
          </div>
        </section>}

        <main className="content">
          {hydroEstimated && !isOwnShip && (
            <div className="alert alert-warning no-print" style={{ marginBottom: 16 }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Bảng thủy tĩnh của tàu này là ước tính từ hồ sơ tàu. Mớn nước và số đo két ban đầu chỉ là số khởi đầu, hãy nhập số đo của bạn.
              </span>
            </div>
          )}

          {activeTab === 'profile' && (
            <ShipSurveyView work={shipWork} setWork={setShipWork} />
          )}

          {activeTab === 'overview' && (
            <OverviewView
              vessel={vessel}
              setVessel={setVessel}
              activeStage={activeStage}
              setActiveStage={setActiveStage}
              stageData={stageData}
              updateStageField={updateStageField}
              initialCalc={initialCalc}
              finalCalc={finalCalc}
              summary={summary}
              known={known}
              onLoadScenario={handleLoadScenario}
              current={{ vessel, initial: initialStage, final: finalStage, hydroTable, tanks: source?.tanks, hydroEstimated }}
              source={source}
              onNavigate={navigateTab}
            />
          )}

          {activeTab === 'density' && (
            <DensitySimulatorView
              key={activeStage}
              stageData={stageData}
              stageCalc={stageCalc}
              known={stageKnown}
              updateStageField={updateStageField}
              onNavigate={navigateTab}
            />
          )}

          {activeTab === 'drafts' && (
            <DraftSimulatorView
              activeStage={activeStage}
              stageData={stageData}
              stageCalc={stageCalc}
              known={stageKnown}
              vessel={vessel}
              updateDraft={updateDraft}
              draftRange={draftRange}
              isCustomShip={Boolean(source)}
              updateStageField={updateStageField}
            />
          )}

          {activeTab === 'tanks' && (
            <TankSimulatorView
              key={sessionId}
              activeStage={activeStage}
              tanks={tanks}
              stageCalc={stageCalc}
              known={stageKnown}
              updateTankReading={updateTankReading}
              onCopyTanksFromOtherStage={handleCopyTanksFromOtherStage}
            />
          )}

          {activeTab === 'calculations' && (
            <CalculationsView
              key={sessionId}
              vessel={vessel}
              setVessel={setVessel}
              activeStage={activeStage}
              setActiveStage={setActiveStage}
              progress={progress}
              contexts={contexts}
              onAnswer={handleAnswer}
              onResetScope={handleResetScope}
              summary={summary}
            />
          )}

          {activeTab === 'constant' && (
            <ConstantLessonView
              key={sessionId}
              vessel={vessel}
              lightScope={lightScope}
              loadedScope={loadedScope}
              progress={progress}
              contexts={contexts}
              summary={summary}
              onAnswer={handleAnswer}
              onResetScope={handleResetScope}
            />
          )}

          {activeTab === 'tables' && (
            <TablesView
              key={sessionId}
              hydroTable={hydroTable}
              setHydroTable={setHydroTable}
              onResetHydro={() => setHydroTable(source?.hydroTable || DEFAULT_HYDROSTATIC_TABLE)}
              tanks={tanks}
              initialCalc={initialCalc}
              finalCalc={finalCalc}
              known={known}
              vessel={vessel}
            />
          )}

          {activeTab === 'report' && (
            <ReportView
              isCustomShip={Boolean(source)}
              hydroEstimated={hydroEstimated}
              vessel={vessel}
              initialStage={initialStage}
              finalStage={finalStage}
              initialCalc={initialCalc}
              finalCalc={finalCalc}
              summary={summary}
              progress={progress}
              onNavigate={navigateTab}
              onExportJSON={handleExportJSON}
              onImportJSON={handleImportJSON}
            />
          )}
        </main>
      </div>
    </div>
  )
}
