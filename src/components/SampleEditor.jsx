import { useMemo, useState } from 'react'
import { AlertTriangle, Database, Droplets, Ruler, Save, Ship } from 'lucide-react'
import { TANK_CATEGORIES } from '../data/tankData'
import { calculateSummary, fmt, fmtSigned } from '../utils/draftCalc'
import {
  DRAFT_MARKS,
  EXAMPLE_HYDRO_TEXT,
  EXAMPLE_TANK_TEXT,
  READING_FIELDS,
  STAGE_LABELS,
  STAGE_NUMBERS,
  VESSEL_NUMBERS,
  VESSEL_TEXTS,
  buildSample,
  readingOf,
} from '../utils/samples'

const TABS = [
  { id: 'ship', label: '1. Tàu', icon: Ship },
  { id: 'hydro', label: '2. Bảng thủy tĩnh', icon: Database },
  { id: 'tanks', label: '3. Két', icon: Droplets },
  { id: 'initial', label: '4. Số đo Ban đầu', icon: Ruler },
  { id: 'final', label: '5. Số đo Cuối', icon: Ruler },
]

const MARK_LABELS = { fp: 'Mũi Trái (FP)', fs: 'Mũi Phải (FS)', mp: 'Giữa Trái (MP)', ms: 'Giữa Phải (MS)', ap: 'Lái Trái (AP)', as: 'Lái Phải (AS)' }

export function NumberField({ label, unit, hint, value, onChange }) {
  return (
    <div className="field">
      <label>
        {label}
        <span className="input-group" style={{ marginTop: 5 }}>
          <input className="input mono" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
          <span className="input-unit">{unit}</span>
        </span>
      </label>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  )
}

export function TextField({ label, type = 'text', value, onChange, ...rest }) {
  return (
    <div className="field">
      <label>
        {label}
        <input className="input" style={{ marginTop: 5 }} type={type} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      </label>
    </div>
  )
}

function ModeChoice({ name, mode, onChange, own, builtin }) {
  return (
    <div className="sample-modes" role="radiogroup">
      {[['own', own], ['builtin', builtin]].map(([id, text]) => (
        <label key={id}>
          <input type="radio" name={name} checked={mode === id} onChange={() => onChange(id)} /> {text}
        </label>
      ))}
    </div>
  )
}

/** Ô dán bảng từ Excel, có nút chèn bảng ví dụ để thấy đúng thứ tự cột */
function PasteBox({ label, columns, value, onChange, example, summary }) {
  return (
    <div className="stack-md" style={{ gap: 8 }}>
      <div className="field-hint">
        Chép các ô trong Excel rồi dán vào đây. Thứ tự cột: <strong>{columns}</strong>
      </div>
      <textarea className="input mono sample-paste" rows={10} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="sample-row">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            if (!value.trim() || confirm('Thay nội dung đang có bằng bảng ví dụ của tàu mẫu?')) onChange(example)
          }}
        >
          Chèn bảng ví dụ
        </button>
        <span className="field-hint" aria-live="polite">{summary}</span>
      </div>
    </div>
  )
}

export default function SampleEditor({ draft, onChange, onSave, onCancel }) {
  const [tab, setTab] = useState('ship')
  const [tried, setTried] = useState(false)
  const [saveError, setSaveError] = useState('')
  const result = useMemo(() => buildSample(draft), [draft])
  const { errors, warnings, tanks, hydroRows, calcs, sample } = result

  const set = (patch) => {
    setSaveError('')
    onChange({ ...draft, ...patch })
  }
  const setVessel = (key, value) => set({ vessel: { ...draft.vessel, [key]: value } })
  const setStage = (key, patch) => set({ stages: { ...draft.stages, [key]: { ...draft.stages[key], ...patch } } })
  const setReading = (stageKey, tank, patch) => {
    const stage = draft.stages[stageKey]
    setStage(stageKey, { tanks: { ...stage.tanks, [tank.id]: { ...readingOf(stage, tank), ...patch } } })
  }

  const save = () => {
    setTried(true)
    if (!sample) {
      setTab(errors[0].tab)
      return
    }
    try {
      onSave(sample)
    } catch (err) {
      setSaveError(err.message)
    }
  }

  const stageKey = tab === 'initial' || tab === 'final' ? tab : null
  const stage = stageKey && draft.stages[stageKey]
  const otherKey = stageKey === 'initial' ? 'final' : 'initial'
  const summary = calcs && sample ? calculateSummary(calcs.initial, calcs.final, sample.vessel) : null

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Ship size={16} color="#0d9488" />
          {draft.id ? 'Sửa mẫu' : 'Thêm mẫu của bạn'}
        </h2>
        <div className="sample-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>Hủy</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={save}>
            <Save size={14} /> Lưu mẫu
          </button>
        </div>
      </div>

      <div className="card-body stack-md">
        <div className="seg-tabs" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
          {TABS.map(({ id, label, icon: Icon }) => {
            const count = tried ? errors.filter((e) => e.tab === id).length : 0
            return (
              <button key={id} type="button" className={`seg-tab ${tab === id ? 'active' : ''}`} aria-pressed={tab === id} onClick={() => setTab(id)}>
                <Icon size={13} style={{ verticalAlign: '-2px' }} /> {label}
                {count > 0 && <span className="badge badge-red" style={{ marginLeft: 6 }}>{count} lỗi</span>}
              </button>
            )
          })}
        </div>

        {saveError && <div className="alert alert-danger" role="alert">{saveError}</div>}
        {tried && errors.length > 0 && (
          <div className="alert alert-danger" role="alert">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Chưa lưu được, còn {errors.length} chỗ cần sửa:</strong>
              <ul className="sample-issues">
                {errors.slice(0, 8).map((e) => (
                  <li key={e.text}>
                    <button type="button" onClick={() => setTab(e.tab)}>{e.text}</button>
                  </li>
                ))}
                {errors.length > 8 && <li>… và {errors.length - 8} chỗ khác</li>}
              </ul>
            </div>
          </div>
        )}
        {warnings.map((w) => (
          <div key={w.text} className="alert alert-warning">{w.text}</div>
        ))}

        {tab === 'ship' && (
          <>
            <div className="grid-2">
              <TextField label="Tên mẫu (hiện trên thẻ)" value={draft.title} onChange={(v) => set({ title: v })} />
              <TextField label="Mô tả ngắn (không bắt buộc)" value={draft.subtitle} onChange={(v) => set({ subtitle: v })} />
            </div>
            <div className="grid-3">
              {VESSEL_TEXTS.map((f) => (
                <TextField key={f.key} label={f.label} value={draft.vessel[f.key]} onChange={(v) => setVessel(f.key, v)} />
              ))}
              <div className="field">
                <label>
                  Nghiệp vụ
                  <select className="select" style={{ marginTop: 5 }} value={draft.vessel.operation} onChange={(e) => setVessel('operation', e.target.value)}>
                    <option value="loading">Xếp hàng (Loading)</option>
                    <option value="discharging">Dỡ hàng (Discharging)</option>
                  </select>
                </label>
              </div>
              <TextField label="Ngày khảo sát" type="date" value={draft.vessel.surveyDate} onChange={(v) => setVessel('surveyDate', v)} />
              {VESSEL_NUMBERS.map((f) => (
                <NumberField key={f.key} label={f.label} unit={f.unit} hint={f.hint} value={draft.vessel[f.key]} onChange={(v) => setVessel(f.key, v)} />
              ))}
            </div>
          </>
        )}

        {tab === 'hydro' && (
          <>
            <ModeChoice
              name="hydroMode"
              mode={draft.hydroMode}
              onChange={(m) => set({ hydroMode: m })}
              own="Bảng thủy tĩnh của tàu này"
              builtin="Dùng lại bảng của tàu mẫu có sẵn (giả định)"
            />
            <div className="field" style={{ maxWidth: 460 }}>
              <label>
                Quy ước dấu LCF trong bảng
                <select className="select" style={{ marginTop: 5 }} value={draft.vessel.lcfConvention} onChange={(e) => setVessel('lcfConvention', e.target.value)}>
                  <option value="aft">LCF (+) về phía Lái / (-) về phía Mũi (từ Midship)</option>
                  <option value="fwd">LCF (+) về phía Mũi / (-) về phía Lái (từ Midship)</option>
                </select>
              </label>
              <span className="field-hint">LCF phải tính từ giữa tàu. Nếu bảng của bạn tính từ AP, hãy đổi trước khi dán.</span>
            </div>
            {draft.hydroMode === 'own' && (
              <PasteBox
                label="Bảng thủy tĩnh"
                columns="Draft (m), Displacement (MT, ở 1.025), TPC, LCF (m), MTC, KB, KMT. KB và KMT có thể bỏ."
                value={draft.hydroText}
                onChange={(v) => set({ hydroText: v })}
                example={EXAMPLE_HYDRO_TEXT}
                summary={
                  hydroRows.length
                    ? `Đọc được ${hydroRows.length} dòng: mớn ${fmt(hydroRows[0].draft, 2)} đến ${fmt(hydroRows.at(-1).draft, 2)} m, lượng giãn nước ${fmt(hydroRows[0].displacement, 0)} đến ${fmt(hydroRows.at(-1).displacement, 0)} MT.`
                    : 'Chưa có dòng nào đọc được.'
                }
              />
            )}
          </>
        )}

        {tab === 'tanks' && (
          <>
            <ModeChoice
              name="tankMode"
              mode={draft.tankMode}
              onChange={(m) => set({ tankMode: m })}
              own="Bộ két của tàu này"
              builtin="Dùng lại bộ két của tàu mẫu có sẵn (giả định, có sơ đồ bố trí)"
            />
            {draft.tankMode === 'own' && (
              <>
                <PasteBox
                  label="Bảng dung tích két"
                  columns="Mã két, Tên két, Loại, Sounding (m), Volume (m³), Vị trí ống đo (m)."
                  value={draft.tankText}
                  onChange={(v) => set({ tankText: v })}
                  example={EXAMPLE_TANK_TEXT}
                  summary={tanks.length ? `Đọc được ${tanks.length} két.` : 'Chưa có két nào đọc được.'}
                />
                <div className="field-hint">
                  Mỗi mốc sounding là một dòng, bắt đầu từ 0. Các dòng sau của cùng một két có thể để trống ba cột đầu.
                  Loại: BW nước dằn, FW nước ngọt, FO dầu nặng, DO dầu DO, LO dầu nhờn, OT khác.
                  Vị trí ống đo là khoảng cách từ giữa két đến ống, dương về phía lái; bỏ trống nếu không hiệu chỉnh chúi.
                </div>
              </>
            )}
            {tanks.length > 0 && (
              <div className="table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Mã</th>
                      <th>Tên két</th>
                      <th>Loại</th>
                      <th className="num">Số mốc</th>
                      <th className="num">Sounding lớn nhất (m)</th>
                      <th className="num">Dung tích (m³)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tanks.map((t) => (
                      <tr key={t.id}>
                        <td><strong>{t.code}</strong></td>
                        <td>{t.name}</td>
                        <td>{TANK_CATEGORIES[t.category].label}</td>
                        <td className="num">{t.calibration.length}</td>
                        <td className="num">{fmt(t.maxSounding, 2)}</td>
                        <td className="num">{fmt(t.maxVolume, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {stageKey && (
          <>
            <div className="grid-4">
              <TextField label="Thời điểm đo" type="datetime-local" value={stage.timestamp} onChange={(v) => setStage(stageKey, { timestamp: v })} />
              {STAGE_NUMBERS.map((f) => (
                <NumberField key={f.key} label={f.label} unit={f.unit} value={stage[f.key]} onChange={(v) => setStage(stageKey, { [f.key]: v })} />
              ))}
            </div>
            <div className="grid-3">
              {DRAFT_MARKS.map((m) => (
                <NumberField
                  key={m}
                  label={MARK_LABELS[m]}
                  unit="m"
                  value={stage.drafts[m]}
                  onChange={(v) => setStage(stageKey, { drafts: { ...stage.drafts, [m]: v } })}
                />
              ))}
            </div>
            {tanks.length === 0 ? (
              <div className="alert alert-info">Nhập bộ két ở mục 3 trước, rồi quay lại đây để nhập số đo từng két.</div>
            ) : (
              <>
                <div className="sample-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      if (confirm(`Thay số đo két đợt ${STAGE_LABELS[stageKey]} bằng số đo đợt ${STAGE_LABELS[otherKey]}?`)) {
                        setStage(stageKey, { tanks: { ...draft.stages[otherKey].tanks } })
                      }
                    }}
                  >
                    Chép số đo két từ đợt {STAGE_LABELS[otherKey]}
                  </button>
                  <span className="field-hint">Két chưa nhập được tính là 0 m.</span>
                </div>
                <div className="table-wrap">
                  <table className="data-table sample-readings">
                    <thead>
                      <tr>
                        <th>Két</th>
                        <th>Kiểu đo</th>
                        <th>Số đo (m)</th>
                        <th>Tỷ trọng ở 15°C</th>
                        <th>Nhiệt độ (°C)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tanks.map((t) => {
                        const r = readingOf(stage, t)
                        return (
                          <tr key={t.id}>
                            <td>
                              <strong>{t.code}</strong> <span className="field-hint">{t.name}, tối đa {fmt(t.maxSounding, 2)} m</span>
                            </td>
                            <td>
                              <select
                                className="select"
                                aria-label={`${t.code}, kiểu đo`}
                                value={r.mode}
                                onChange={(e) => setReading(stageKey, t, { mode: e.target.value })}
                              >
                                <option value="sounding">Sounding</option>
                                <option value="ullage">Ullage</option>
                              </select>
                            </td>
                            {READING_FIELDS.map((f) => (
                              <td key={f.key}>
                                <input
                                  className="input mono"
                                  inputMode="decimal"
                                  aria-label={`${t.code}, ${f.label}`}
                                  value={r[f.key]}
                                  onChange={(e) => setReading(stageKey, t, { [f.key]: e.target.value })}
                                />
                              </td>
                            ))}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        {summary && (
          <details className="sample-check">
            <summary>Xem thử kết quả tính từ số liệu này (đây là đáp án của bài)</summary>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Kết quả</th><th className="num">Ban đầu</th><th className="num">Cuối</th></tr>
                </thead>
                <tbody>
                  {[
                    ['Mớn trung bình QM (m)', (c) => fmt(c.quarterMean, 3)],
                    ['Độ chúi thực (m)', (c) => fmtSigned(c.trueTrim, 3)],
                    ['Lượng giãn nước hiệu chỉnh (MT)', (c) => fmt(c.dispCorrected, 1)],
                    ['Tổng khấu trừ (MT)', (c) => fmt(c.totalDeductibles, 1)],
                    ['Lượng giãn nước ròng (MT)', (c) => fmt(c.netDisplacement, 1)],
                  ].map(([label, get]) => (
                    <tr key={label}><td>{label}</td><td className="num">{get(calcs.initial)}</td><td className="num">{get(calcs.final)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Hằng số tàu: <strong className="mono">{fmt(summary.calculatedConstant, 1)} MT</strong> · Trọng lượng hàng:{' '}
              <strong className="mono">{fmt(summary.cargoWeight, 1)} MT</strong> · So với B/L:{' '}
              <strong className="mono">{fmtSigned(summary.blDiffPct, 2)}%</strong>
            </p>
            {summary.warnings.map((w) => (
              <div key={w.text} className={`alert ${w.level === 'danger' ? 'alert-danger' : 'alert-warning'}`} style={{ marginTop: 6 }}>{w.text}</div>
            ))}
          </details>
        )}
      </div>
    </div>
  )
}
