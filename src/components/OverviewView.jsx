import { useState } from 'react'
import {
  Ship,
  Compass,
  Droplets,
  Calculator,
  Database,
  FileText,
  FlaskConical,
  GraduationCap,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  ArrowRight,
} from 'lucide-react'
import { fmt, fmtSigned } from '../utils/draftCalc'
import { reveal } from '../utils/practiceSteps'
import { SCENARIOS } from '../data/scenarios'
import { DEFAULT_TANKS } from '../data/tankData'
import { HYDROSTATIC_META } from '../data/hydrostaticData'
import { loadSavedDraft, newSampleId, storeDraft, updateSamples } from '../utils/samples'
import MySamples from './MySamples'
import SampleEditor from './SampleEditor'

export default function OverviewView({
  vessel,
  setVessel,
  activeStage,
  setActiveStage,
  stageData,
  updateStageField,
  initialCalc,
  finalCalc,
  summary,
  known,
  tanks = DEFAULT_TANKS,
  onLoadScenario,
  current,
  source,
  onNavigate,
}) {
  // Bản nháp được giữ trong trình duyệt, nên đổi trang hoặc tải lại vẫn nhập tiếp được
  const [draft, setDraft] = useState(loadSavedDraft)
  const [notice, setNotice] = useState(null)
  const changeDraft = (next) => {
    setDraft(next)
    storeDraft(next)
    setNotice(null)
  }
  const saveSample = (sample) => {
    const saved = { ...sample, id: sample.id || newSampleId() }
    updateSamples((list) =>
      list.some((s) => s.id === saved.id) ? list.map((s) => (s.id === saved.id ? saved : s)) : [...list, saved]
    )
    changeDraft(null)
    setNotice({ type: 'success', text: `Đã lưu mẫu "${saved.title}". Bấm vào thẻ để nạp.` })
  }

  const handleVesselChange = (key, value, isNumber = false) => {
    setVessel((prev) => ({
      ...prev,
      [key]: isNumber ? (value === '' ? 0 : Number(value)) : value,
    }))
  }

  const comparison = [
    { id: 'quarterMean', label: 'Mớn nước Quarter Mean (QM)', get: (c) => c.quarterMean, digits: 3, unit: 'm' },
    { id: 'trueTrim', label: 'Độ chúi thực (True Trim)', get: (c) => c.trueTrim, digits: 3, unit: 'm', signed: true },
    { id: 'dispCorrected', label: 'Lượng giãn nước hiệu chỉnh', get: (c) => c.dispCorrected, digits: 1, unit: 'MT' },
    { id: 'totalDeductibles', label: 'Tổng khấu trừ két (Deductibles)', get: (c) => c.totalDeductibles, digits: 1, unit: 'MT' },
    { id: 'netDisplacement', label: 'Lượng giãn nước ròng (Net Disp)', get: (c) => c.netDisplacement, digits: 1, unit: 'MT', total: true },
  ]
  // Cảnh báo dựa trên kết quả tính, nên chỉ hiện khi đã tính xong; riêng lỗi số liệu đầu vào thì luôn báo
  const warnings = summary.warnings.filter((w) => w.isInputIssue || known.summary.blDiffPct)

  const workflow = [
    {
      num: 1,
      id: 'overview',
      title: 'Thông số tàu',
      desc: 'LBP, Lightship, lF/lM/lA, kịch bản',
      icon: Ship,
    },
    {
      num: 2,
      id: 'density',
      title: 'Đo tỷ trọng nước',
      desc: 'Tỷ trọng kế Zeals & hiệu chỉnh mẫu nước',
      icon: FlaskConical,
    },
    {
      num: 3,
      id: 'drafts',
      title: 'Đọc 6 mớn nước',
      desc: 'Quan sát mạn tàu & kính lúp thước mớn',
      icon: Compass,
    },
    {
      num: 4,
      id: 'tanks',
      title: 'Đo két nước / dầu',
      desc: 'Sounding / Ullage & hiệu chỉnh nhiệt độ',
      icon: Droplets,
    },
    {
      num: 5,
      id: 'calculations',
      title: 'Tính & hiệu chỉnh',
      desc: 'Tự tính QM, Trim 1/2, tỷ trọng, Constant',
      icon: Calculator,
    },
    {
      num: 6,
      id: 'constant',
      title: 'Bài học hằng số',
      desc: 'Tìm Constant rồi tính trọng lượng hàng',
      icon: GraduationCap,
    },
    {
      num: 7,
      id: 'tables',
      title: 'Bảng thủy tĩnh & két',
      desc: 'Tra nhanh, nội suy & nhập CSV',
      icon: Database,
    },
    {
      num: 8,
      id: 'report',
      title: 'Xuất biên bản',
      desc: 'Báo cáo A4, in PDF, CSV & JSON',
      icon: FileText,
    },
  ]

  if (draft) {
    return (
      <SampleEditor
        draft={draft}
        onChange={changeDraft}
        onSave={saveSample}
        onCancel={() => confirm('Bỏ phần đang nhập? Mẫu đã lưu trước đó không bị ảnh hưởng.') && changeDraft(null)}
      />
    )
  }

  const stageCalc = activeStage === 'initial' ? initialCalc : finalCalc
  const stageKnown = known[activeStage]
  const groups = stageCalc.deductiblesByGroup
  const hasLO = tanks.some((t) => t.category === 'LO')
  const hasOthers = tanks.some((t) => t.category === 'OT')
  const groupCards = [
    { key: 'ballast', label: 'Nước dằn (BW)', value: groups.ballast, color: '#0d9488' },
    { key: 'freshWater', label: 'Nước ngọt (FW)', value: groups.freshWater, color: '#0284c7' },
    { key: 'fuelOil', label: 'Dầu nặng (HFO)', value: groups.fuelOil, color: '#92400e' },
    { key: 'dieselOil', label: 'Dầu DO (MDO)', value: groups.dieselOil, color: '#c2410c' },
    ...(hasLO ? [{ key: 'lubOil', label: 'Dầu nhờn (LO)', value: groups.lubOil, color: '#6d28d9' }] : []),
    ...(hasOthers ? [{ key: 'others', label: 'Khác', value: groups.others, color: '#475569' }] : []),
    { key: 'total', label: 'Tổng khấu trừ', value: stageCalc.totalDeductibles, color: '#0b1e36' },
  ]

  return (
    <div className="stack-md">
      {/* Summary KPI Strip (kept in Thông số & Tổng quan) */}
      <section className="kpi-strip" style={{ padding: 0, maxWidth: 'none' }}>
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
          <div className="kpi-sub">{hasLO ? 'BW + FW + FO/DO/LO' : 'BW + FW + FO/DO'}</div>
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
      </section>

      {/* Tank Group Totals Strip */}
      <div className={`tank-group-strip ${groupCards.length === 7 ? 'seven' : groupCards.length === 5 ? 'five' : ''}`}>
        {groupCards.map((gc) => (
          <div
            key={gc.key}
            style={{
              background: gc.key === 'total' ? '#0b1e36' : '#fff',
              border: `1px solid ${gc.key === 'total' ? '#0b1e36' : '#e2e8f0'}`,
              borderRadius: 10,
              padding: '10px 12px',
              boxShadow: '0 1px 2px rgba(15,23,42,0.05)',
            }}
          >
            <div style={{ fontSize: 10.5, fontWeight: 700, color: gc.key === 'total' ? '#bae6fd' : '#64748b', textTransform: 'uppercase' }}>
              {gc.label}
            </div>
            <div className="mono nowrap" style={{ fontSize: 16, fontWeight: 800, color: gc.key === 'total' ? '#fff' : gc.color, marginTop: 2 }}>
              {reveal(gc.key !== 'total' || stageKnown.totalDeductibles, fmt(gc.value, 1))}{' '}
              <span style={{ fontSize: 10.5, fontWeight: 600 }}>MT</span>
            </div>
          </div>
        ))}
      </div>

      {/* Workflow Stepper */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Sparkles size={17} color="#0284c7" />
            Quy trình khảo sát mớn nước và bài học hằng số
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${activeStage === 'initial' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveStage('initial')}
            >
              Đợt Ban đầu (Initial)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeStage === 'final' ? 'btn-teal' : 'btn-secondary'}`}
              onClick={() => setActiveStage('final')}
            >
              Đợt Cuối cùng (Final)
            </button>
          </div>
        </div>
        <div className="card-body">
          <div className="workflow-steps">
            {workflow.map((step) => {
              const Icon = step.icon
              return (
                <button
                  key={step.id}
                  type="button"
                  className="wf-step"
                  onClick={() => onNavigate(step.id)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="wf-num">{step.num}</span>
                    <Icon size={16} color="#64748b" />
                  </div>
                  <div className="wf-title">{step.title}</div>
                  <div className="wf-desc">{step.desc}</div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Scenarios */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Database size={16} color="#0d9488" />
            Nạp kịch bản mô phỏng mẫu
          </h2>
          <span className="field-hint">Nhấn để nạp nhanh đầy đủ 6 mớn nước & số đo {DEFAULT_TANKS.length} két cho cả 2 đợt</span>
        </div>
        <div className="card-body">
          <div className="field-hint" style={{ marginBottom: 12 }}>
            {HYDROSTATIC_META.vesselType}. Không dùng cho giám định thực tế.
          </div>
          <div className="grid-3">
            {SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className="scenario-card"
                onClick={() => onLoadScenario(sc)}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span
                    className={`badge ${
                      sc.badgeType === 'teal'
                        ? 'badge-teal'
                        : sc.badgeType === 'amber'
                          ? 'badge-amber'
                          : 'badge-blue'
                    }`}
                  >
                    {sc.badge}
                  </span>
                  <ArrowRight size={14} color="#64748b" />
                </div>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0f172a' }}>{sc.title}</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>{sc.subtitle}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <MySamples
        notice={notice}
        setNotice={setNotice}
        onEdit={changeDraft}
        onLoad={(s) => {
          onLoadScenario(s, true)
          setNotice({ type: 'success', text: `Đã nạp mẫu "${s.title}". Bài tính bắt đầu lại từ đầu.` })
        }}
        onDeleted={(s) => setNotice({ type: 'success', text: `Đã xóa mẫu "${s.title}".` })}
        current={current}
        currentTitle={source ? `Bản sao của ${source.title}` : vessel.name}
        openId={source?.id}
      />

      {/* Live Warnings */}
      {warnings.length > 0 && (
        <div className="stack-md" style={{ gap: 8 }}>
          {warnings.map((w, idx) => (
            <div key={idx} className={`alert ${w.level === 'danger' ? 'alert-danger' : 'alert-warning'}`}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{w.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Vessel Particulars + Stage Environment */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Ship size={16} color="#0284c7" />
              Thông tin tàu & chuyến hàng
            </h2>
          </div>
          <div className="card-body stack-md">
            <div className="grid-2">
              <div className="field">
                <label>Tên tàu (Vessel Name)</label>
                <input
                  className="input"
                  value={vessel.name}
                  onChange={(e) => handleVesselChange('name', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Số IMO</label>
                <input
                  className="input mono"
                  value={vessel.imo}
                  onChange={(e) => handleVesselChange('imo', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Loại tàu (Vessel Type)</label>
                <input
                  className="input"
                  value={vessel.vesselType ?? ''}
                  onChange={(e) => handleVesselChange('vesselType', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Hô hiệu (Call Sign)</label>
                <input
                  className="input mono"
                  value={vessel.callSign ?? ''}
                  onChange={(e) => handleVesselChange('callSign', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Quốc tịch (Flag)</label>
                <input
                  className="input"
                  value={vessel.flag}
                  onChange={(e) => handleVesselChange('flag', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Cảng đăng ký (Port of Registry)</label>
                <input
                  className="input"
                  value={vessel.portOfRegistry ?? ''}
                  onChange={(e) => handleVesselChange('portOfRegistry', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Năm đóng (Year Built)</label>
                <input
                  className="input mono"
                  type="number"
                  step="1"
                  value={vessel.yearBuilt ?? ''}
                  onChange={(e) => handleVesselChange('yearBuilt', e.target.value, true)}
                />
              </div>
              <div className="field">
                <label>Cảng khảo sát (Port)</label>
                <input
                  className="input"
                  value={vessel.port}
                  onChange={(e) => handleVesselChange('port', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Loại hàng (Cargo)</label>
                <input
                  className="input"
                  value={vessel.cargoType}
                  onChange={(e) => handleVesselChange('cargoType', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Nghiệp vụ</label>
                <select
                  className="select"
                  value={vessel.operation}
                  onChange={(e) => handleVesselChange('operation', e.target.value)}
                >
                  <option value="loading">Xếp hàng (Loading)</option>
                  <option value="discharging">Dỡ hàng (Discharging)</option>
                </select>
              </div>
              <div className="field">
                <label>Khối lượng theo B/L</label>
                <div className="input-group">
                  <input
                    className="input mono"
                    type="number"
                    step="1"
                    value={vessel.blWeight}
                    onChange={(e) => handleVesselChange('blWeight', e.target.value, true)}
                  />
                  <span className="input-unit">MT</span>
                </div>
              </div>
              <div className="field">
                <label>Ngày khảo sát</label>
                <input
                  className="input"
                  type="date"
                  value={vessel.surveyDate}
                  onChange={(e) => handleVesselChange('surveyDate', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Giám định viên (Surveyor)</label>
                <input
                  className="input"
                  value={vessel.surveyor}
                  onChange={(e) => handleVesselChange('surveyor', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Thuyền trưởng (Master)</label>
                <input
                  className="input"
                  value={vessel.master}
                  onChange={(e) => handleVesselChange('master', e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="stack-md">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Compass size={16} color="#0284c7" />
                Thông số kỹ thuật tàu (Ship&apos;s Particulars)
              </h2>
            </div>
            <div className="card-body stack-md">
              <div className="grid-3">
                <div className="field">
                  <label>LOA (Dài toàn bộ)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.1"
                      value={vessel.loa ?? ''}
                      onChange={(e) => handleVesselChange('loa', e.target.value, true)}
                    />
                    <span className="input-unit">m</span>
                  </div>
                </div>
                <div className="field">
                  <label>LBP (Giữa 2 ĐVG)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.1"
                      value={vessel.lbp}
                      onChange={(e) => handleVesselChange('lbp', e.target.value, true)}
                    />
                    <span className="input-unit">m</span>
                  </div>
                </div>
                <div className="field">
                  <label>LBM (Giữa 2 thước)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="text"
                      readOnly
                      value={fmt(stageCalc.lbm, 2)}
                      style={{ background: '#f1f5f9', fontWeight: 700, color: '#0369a1' }}
                    />
                    <span className="input-unit">m</span>
                  </div>
                  <span className="field-hint">Tự tính: LBP - lF - lA</span>
                </div>
                <div className="field">
                  <label>Breadth (Chiều rộng)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.1"
                      value={vessel.breadth ?? ''}
                      onChange={(e) => handleVesselChange('breadth', e.target.value, true)}
                    />
                    <span className="input-unit">m</span>
                  </div>
                </div>
                <div className="field">
                  <label>Depth (Chiều cao mạn)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.1"
                      value={vessel.depth ?? ''}
                      onChange={(e) => handleVesselChange('depth', e.target.value, true)}
                    />
                    <span className="input-unit">m</span>
                  </div>
                </div>
                <div className="field">
                  <label>Summer Draft (Mớn hè)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.01"
                      value={vessel.summerDraft ?? ''}
                      onChange={(e) => handleVesselChange('summerDraft', e.target.value, true)}
                    />
                    <span className="input-unit">m</span>
                  </div>
                </div>
                <div className="field">
                  <label>Gross Tonnage (GT)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="1"
                      value={vessel.grossTonnage ?? ''}
                      onChange={(e) => handleVesselChange('grossTonnage', e.target.value, true)}
                    />
                    <span className="input-unit">GT</span>
                  </div>
                </div>
                <div className="field">
                  <label>Net Tonnage (NT)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="1"
                      value={vessel.netTonnage ?? ''}
                      onChange={(e) => handleVesselChange('netTonnage', e.target.value, true)}
                    />
                    <span className="input-unit">NT</span>
                  </div>
                </div>
                <div className="field">
                  <label>Deadweight (DWT)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="1"
                      value={vessel.dwt ?? ''}
                      onChange={(e) => handleVesselChange('dwt', e.target.value, true)}
                    />
                    <span className="input-unit">MT</span>
                  </div>
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>Lightship (Tàu không)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="1"
                      value={vessel.lightship}
                      onChange={(e) => handleVesselChange('lightship', e.target.value, true)}
                    />
                    <span className="input-unit">MT</span>
                  </div>
                </div>
                <div className="field">
                  <label>Hằng số khai báo</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="1"
                      value={vessel.declaredConstant}
                      onChange={(e) => handleVesselChange('declaredConstant', e.target.value, true)}
                    />
                    <span className="input-unit">MT</span>
                  </div>
                </div>
              </div>

              <div className="grid-3">
                <div className="field">
                  <label>lF (từ FP → thước mũi)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.05"
                      value={vessel.dF}
                      onChange={(e) => handleVesselChange('dF', e.target.value, true)}
                    />
                    <span className="input-unit">m</span>
                  </div>
                  <span className="field-hint">+ nếu thước sau FP</span>
                </div>
                <div className="field">
                  <label>lM (từ Mid → thước giữa)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.05"
                      value={vessel.dM}
                      onChange={(e) => handleVesselChange('dM', e.target.value, true)}
                    />
                    <span className="input-unit">m</span>
                  </div>
                  <span className="field-hint">+ nếu về phía lái</span>
                </div>
                <div className="field">
                  <label>lA (từ AP → thước lái)</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="0.05"
                      value={vessel.dA}
                      onChange={(e) => handleVesselChange('dA', e.target.value, true)}
                    />
                    <span className="input-unit">m</span>
                  </div>
                  <span className="field-hint">+ nếu thước trước AP</span>
                </div>
              </div>

              <div className="field">
                <label>Quy ước dấu LCF trong bảng thủy tĩnh</label>
                <select
                  className="select"
                  value={vessel.lcfConvention}
                  onChange={(e) => handleVesselChange('lcfConvention', e.target.value)}
                >
                  <option value="aft">LCF (+) về phía Lái / (-) về phía Mũi (từ Midship)</option>
                  <option value="fwd">LCF (+) về phía Mũi / (-) về phía Lái (từ Midship)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Droplets size={16} color={activeStage === 'initial' ? '#0284c7' : '#0d9488'} />
                Điều kiện đo đợt{' '}
                {activeStage === 'initial' ? 'Ban đầu (Initial)' : 'Cuối cùng (Final)'}
              </h2>
            </div>
            <div className="card-body stack-md" style={{ gap: 12 }}>
              <div className="grid-2">
                <div className="field">
                  <label>Thời điểm đo</label>
                  <input
                    className="input mono"
                    type="datetime-local"
                    value={stageData.timestamp}
                    onChange={(e) => updateStageField('timestamp', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Khấu trừ khác</label>
                  <div className="input-group">
                    <input
                      className="input mono"
                      type="number"
                      step="1"
                      value={stageData.otherDeductible}
                      onChange={(e) => updateStageField('otherDeductible', Number(e.target.value))}
                    />
                    <span className="input-unit">MT</span>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  background: '#f0f9ff',
                  border: '1px solid #bae6fd',
                  borderRadius: 9,
                  padding: '10px 12px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <FlaskConical size={18} color="#0284c7" />
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#0369a1' }}>
                      Tỷ trọng nước cảng đang áp dụng
                    </div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: '#0b1e36' }}>
                      {fmt(Number(stageData.dockDensity), 4)} t/m³
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('density')}
                >
                  Mô phỏng đo tỷ trọng <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Comparison Snapshot */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <CheckCircle2 size={16} color="#0d9488" />
            So sánh nhanh kết quả Ban đầu vs Cuối cùng
          </h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('calculations')}>
            Đi tới phần tự tính <ArrowRight size={14} />
          </button>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Chỉ tiêu</th>
                <th className="num">Ban đầu (Initial)</th>
                <th className="num">Cuối cùng (Final)</th>
                <th className="num">Chênh lệch</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((row) => {
                const show = row.signed ? fmtSigned : fmt
                const [hasInit, hasFin] = [known.initial[row.id], known.final[row.id]]
                const [init, fin] = [row.get(initialCalc), row.get(finalCalc)]
                return (
                  <tr key={row.id} className={row.total ? 'row-total' : ''}>
                    <td>{row.label}</td>
                    <td className="num">{reveal(hasInit, `${show(init, row.digits)} ${row.unit}`)}</td>
                    <td className="num">{reveal(hasFin, `${show(fin, row.digits)} ${row.unit}`)}</td>
                    <td className="num">
                      {reveal(
                        hasInit && hasFin && (!row.total || known.summary.cargoWeight),
                        `${fmtSigned(fin - init, row.digits)} ${row.unit}`
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
