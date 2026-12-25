import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, FilePlus2, FileText, Keyboard, Upload } from 'lucide-react'
import './ship.css'
import { NumberField, TextField } from '../components/SampleEditor'
import DataGrid from './DataGrid'
import ShipLookup from './ShipLookup'
import ShipReport from './ShipReport'
import TrimColumns from './TrimColumns'
import { TankPlaces } from './TankSketch'
import { Results, Stage } from './SurveyParts'
import { downloadSheets, readShipFiles, shipSheets } from './excel'
import { ALL_FIELDS, TABLES, columnsOf, emptyShip, trimsOf } from './schema'
import { INFO_TEXTS, STAGES, newSurvey, surveySheets } from './survey'
import { useShip } from './useShip'
import { newWork } from './work'

const STEPS = [
  ['ship', '1. Hồ sơ tàu'],
  ['initial', '2. Số đo ban đầu'],
  ['final', '3. Số đo cuối'],
  ['result', '4. Kết quả'],
  ['lookup', 'Tra bảng'],
  ['report', 'Xem & Xuất báo cáo'],
]
const ACCEPT = '.xlsx,.xlsm,.xls,.csv'

function UploadButton({ children, onFiles, multiple, primary }) {
  const ref = useRef(null)
  return (
    <>
      <button type="button" className={`btn btn-sm ${primary ? 'btn-primary' : 'btn-secondary'}`} onClick={() => ref.current.click()}><Upload size={14} /> {children}</button>
      <input
        ref={ref} type="file" accept={ACCEPT} multiple={multiple} hidden
        onChange={(e) => {
          const files = [...e.target.files]
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </>
  )
}

export default function ShipSurveyView({ work, setWork, saveError }) {
  const { mode, step, ship, survey } = work
  const [report, setReport] = useState([])
  const [tankId, setTankId] = useState(null) // két đang chọn trên sơ đồ
  const { check, result, tanks: stageTanks, layout } = useShip(work)
  const filled = ALL_FIELDS.some((f) => ship.fields[f.key] !== '') || ship.tables.hydro.length > 0 || ship.tables.tanks.length > 0

  const patch = (p) => setWork((w) => ({ ...w, ...p }))
  const setField = (key, value) => setWork((w) => ({ ...w, ship: { ...w.ship, fields: { ...w.ship.fields, [key]: value } } }))
  const setTable = (key, rows) => setWork((w) => ({ ...w, ship: { ...w.ship, tables: { ...w.ship.tables, [key]: rows } } }))
  const setSurvey = (p) => setWork((w) => ({ ...w, survey: { ...w.survey, ...p } }))
  const setStage = (key, p) => setWork((w) => ({ ...w, survey: { ...w.survey, stages: { ...w.survey.stages, [key]: { ...w.survey.stages[key], ...p } } } }))
  const fail = (err) => setReport([{ type: 'error', text: err.message }])

  const uploadTable = async (key, files) => {
    try {
      const r = await readShipFiles(files, key)
      setReport(r.report)
      if (!r.tables[key]) return
      if (ship.tables[key].length && !confirm(`Thay ${ship.tables[key].length} dòng đang có của ${TABLES[key].label.toLowerCase()} bằng ${r.tables[key].length} dòng trong tệp?`)) {
        setReport([])
        return
      }
      setTable(key, r.tables[key])
    } catch (err) {
      fail(err)
    }
  }
  const uploadShip = async (files) => {
    try {
      const r = await readShipFiles(files)
      setReport(r.report)
      if (!Object.keys(r.fields).length && !Object.keys(r.tables).length) return
      const other = r.fields.name && ship.fields.name && r.fields.name.trim() !== ship.fields.name.trim()
      if (other && !confirm(`Tệp này là của tàu ${r.fields.name}. Thay tàu ${ship.fields.name} đang nhập, cả số đo khảo sát?`)) {
        setReport([])
        return
      }
      setWork((w) => {
        const base = other ? emptyShip() : w.ship
        return { ...w, ship: { ...base, fields: { ...base.fields, ...r.fields }, tables: { ...base.tables, ...r.tables } }, survey: other ? newSurvey() : w.survey }
      })
    } catch (err) {
      fail(err)
    }
  }
  const restart = () => {
    if (!confirm('Bỏ tàu và số đo đang nhập để nhập tàu mới? Hãy tải hồ sơ tàu hoặc kết quả ra Excel trước nếu cần giữ.')) return
    setWork(newWork())
    setReport([])
  }

  const fieldInput = (f) => {
    const label = `${f.label}${f.en !== 'lF' && f.en !== 'lM' && f.en !== 'lA' && !f.table && f.key !== 'dwt' ? ` (${f.en === 'Length Between Perpendiculars' ? 'chiều dài giữa hai đường vuông góc' : f.en})` : ''}${f.req ? ' *' : ''}`
    if (f.options) {
      return (
        <div className="field" key={f.key}>
          <label>{label}
            <select className="select" style={{ marginTop: 5 }} value={ship.fields[f.key]} onChange={(e) => setField(f.key, e.target.value)}>
              <option value="">Chọn theo bảng của tàu</option>
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        </div>
      )
    }
    if (f.unit) return <NumberField key={f.key} label={label} unit={f.unit} hint={f.hint} value={ship.fields[f.key]} onChange={(v) => setField(f.key, v)} />
    return <TextField key={f.key} label={label} value={ship.fields[f.key]} onChange={(v) => setField(f.key, v)} />
  }

  const tableBlock = (key, hint) => {
    const def = TABLES[key]
    const rows = ship.tables[key]
    return (
      <div className="ship-table">
        <div className="sample-row">
          <strong>{def.label}{def.optional ? ' (không bắt buộc)' : ' *'}</strong>
          <span className="field-hint">{rows.length ? `${rows.length} dòng` : 'Chưa có'}</span>
          <UploadButton onFiles={(files) => uploadTable(key, files)} multiple>{`Tải ${def.label.toLowerCase()}`}</UploadButton>
        </div>
        <div className="field-hint">{hint}</div>
        <details>
          <summary>{rows.length ? 'Xem và sửa bảng' : 'Hoặc nhập, dán trực tiếp từ Excel'}</summary>
          <DataGrid
            label={def.label} columns={columnsOf(def, rows)} rows={rows} onChange={(next) => setTable(key, next)} pageSize={15}
            empty="Bấm Thêm dòng, rồi dán khối ô chép từ Excel vào ô đầu tiên."
            toolbar={key === 'tanks' && <TrimColumns rows={rows} onChange={(next) => setTable(key, next)} />}
          />
        </details>
      </div>
    )
  }

  // Mọi bước đều mở được. Hồ sơ chưa đủ thì vẫn nhập được số đo, chỉ chưa tính
  const reporting = step === 'report'
  const stageResult = result ? result.stages[step] : { calc: null, missing: [], errors: [] }
  const gaps = [...check.errors, ...check.missing].map((t) => t.replace(/\.$/, ''))
  const exportSurvey = () => downloadSheets(surveySheets(check.engine.fields, survey, result), `KhaoSat_${ship.fields.name}_${survey.info.date}`).catch(fail)
  const goTo = (id) => { patch({ step: id }); window.scrollTo({ top: 0 }) }
  const next = { ship: 'initial', initial: 'final', final: 'result' }[step]
  const other = step === 'initial' ? 'final' : 'initial'

  return (
    <div className={`card ${reporting ? 'ship-printing' : ''}`}>
      <div className="card-header ship-head">
        <h2 className="card-title"><FilePlus2 size={16} color="#0284c7" /> Hồ sơ tàu và khảo sát mớn nước{ship.fields.name && `: ${ship.fields.name}`}</h2>
        <div className="sample-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadSheets(shipSheets(emptyShip()), 'TepMau_HoSoTau').catch(fail)}><FileSpreadsheet size={14} /> Tệp Excel mẫu</button>
          {filled && <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadSheets(shipSheets(ship), `HoSoTau_${ship.fields.name || 'ChuaDatTen'}`).catch(fail)}><Download size={14} /> Tải hồ sơ tàu</button>}
          {(filled || mode) && <button type="button" className="btn btn-danger-ghost btn-sm" onClick={restart}>Nhập tàu mới</button>}
        </div>
      </div>
      <div className="card-body stack-md">
        {saveError && <div className="alert alert-danger no-print" role="alert">{saveError}</div>}
        <div className="seg-tabs ship-tabs no-print">
          {STEPS.map(([id, label]) => (
            <button key={id} type="button" className={`seg-tab ${step === id ? 'active' : ''}`} aria-pressed={step === id} onClick={() => patch({ step: id })}>{label}</button>
          ))}
        </div>

        {step === 'lookup' && <ShipLookup lookup={check.lookup} stages={result?.stages} />}

        {reporting && report.some((r) => r.type === 'error') && <div className="alert alert-danger no-print" role="alert">{report.map((r) => r.text).join(' ')}</div>}
        {reporting && <ShipReport check={check} survey={survey} result={result} onExcel={exportSurvey} onGo={goTo} />}

        {step === 'ship' && (
          <>
            <div className="grid-2">
              {[
                ['manual', Keyboard, 'Cách 1: Nhập tay thông số', 'Gõ thông số cơ bản, rồi tải lên bảng thủy tĩnh và bảng két.'],
                ['file', FileSpreadsheet, 'Cách 2: Tải tệp hồ sơ tàu', 'Tải tệp có sẵn thông số, bảng thủy tĩnh và bảng két, một hoặc nhiều tệp.'],
              ].map(([id, Icon, title, text]) => (
                <button key={id} type="button" className={`ship-mode ${mode === id ? 'active' : ''}`} aria-pressed={mode === id} onClick={() => patch({ mode: id })}>
                  <Icon size={20} /><span><strong>{title}</strong><small>{text}</small></span>
                </button>
              ))}
            </div>

            {mode === 'file' && (
              <div className="ship-table">
                <div className="sample-row"><UploadButton primary multiple onFiles={uploadShip}>Chọn tệp Excel</UploadButton><span className="field-hint">Chọn được nhiều tệp cùng lúc. Hệ thống tự nhận từng sheet.</span></div>
                <div className="field-hint">Nếu chưa có tệp, bấm Tệp Excel mẫu ở trên để lấy tệp trống có đúng các cột.</div>
              </div>
            )}
            {report.length > 0 && (
              <ul className="ship-report" role="status">
                {report.map((r) => <li key={r.text} className={r.type}>{r.text}</li>)}
              </ul>
            )}

            {(mode === 'manual' || (mode === 'file' && filled)) && (
              <>
                <section>
                  <h3 className="ship-sub">Thông số cơ bản <span className="field-hint">Ô có dấu * là bắt buộc</span></h3>
                  <div className="grid-3">{ALL_FIELDS.filter((f) => !f.table).map(fieldInput)}</div>
                </section>
                <section className="stack-md">
                  <h3 className="ship-sub">Bảng của tàu</h3>
                  {tableBlock('hydro', 'Các cột: Draft, Displacement, TPC, LCF, MTC. KB và KMT không bắt buộc.')}
                  <div className="grid-2">{ALL_FIELDS.filter((f) => f.table && !f.tank).map(fieldInput)}</div>
                  {tableBlock('tanks', 'Các cột: Mã két, Tên két, Loại (BW, FW, FO, DO, LO, OT), Sounding, Volume, Vị trí ống đo (từ giữa két, dương về lái, có thể trống). Két có thể tích theo độ chúi thì thay cột Volume bằng các cột trim, ví dụ -1, 0, 1 (m).')}
                  {trimsOf(ship.tables.tanks).length > 0 && <div className="grid-2">{ALL_FIELDS.filter((f) => f.tank).map(fieldInput)}</div>}
                </section>
                {tableBlock('layout', 'Để hình bố trí chung vẽ đúng như tàu. Bấm Tải hồ sơ tàu để lấy tệp có sẵn mã các két ở sheet Vi tri ket, điền số từ bản vẽ GA rồi tải lên lại. Chưa có bảng này thì vị trí được đoán theo tên két.')}
                {stageTanks.length > 0 && (
                  <TankPlaces
                    tanks={stageTanks} waiting={new Set(ship.tables.tanks.map((r) => String(r.code ?? '').trim()).filter(Boolean)).size - stageTanks.length} layout={layout} activeId={tankId} onPick={setTankId}
                    onChange={(places) => setWork((w) => ({ ...w, ship: { ...w.ship, places } }))}
                  />
                )}
                {check.errors.length > 0 && (
                  <div className="alert alert-danger" role="alert"><AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} /><ul className="sample-issues" style={{ margin: 0 }}>{check.errors.map((t) => <li key={t}>{t}</li>)}</ul></div>
                )}
                {check.missing.length > 0 && (
                  <div className="alert alert-warning"><AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} /><span><strong>Còn thiếu:</strong> {check.missing.slice(0, 15).join('; ')}{check.missing.length > 15 && ` … và ${check.missing.length - 15} mục khác`}.</span></div>
                )}
                {check.warnings.map((t) => <div key={t} className="alert alert-info">{t}</div>)}
                {result && <div className="alert alert-success"><CheckCircle2 size={16} style={{ flexShrink: 0 }} /> Hồ sơ đủ để tính: {check.engine.rows.length} dòng thủy tĩnh, {check.engine.tanks.length} két.</div>}
                <button type="button" className="btn btn-primary ship-next" onClick={() => goTo('initial')}>Tiếp: nhập số đo tại tàu</button>
              </>
            )}
          </>
        )}

        {!result && (STAGES[step] || step === 'result') && (
          <div className="alert alert-warning">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              <strong>{step === 'result' ? 'Chưa có kết quả vì hồ sơ tàu chưa đủ.' : 'Số đo nhập ở đây vẫn được lưu, nhưng chưa tính được vì hồ sơ tàu chưa đủ.'}</strong> Cần bổ sung hoặc sửa: {gaps.slice(0, 12).join('; ')}{gaps.length > 12 && ` … và ${gaps.length - 12} mục khác`}.{' '}
              <button type="button" className="cm-link" onClick={() => goTo('ship')}>Tới hồ sơ tàu</button>
            </span>
          </div>
        )}

        {STAGES[step] && (
          <>
            {step === 'initial' && (
              <div className="grid-4">
                <TextField label="Ngày khảo sát" type="date" value={survey.info.date} onChange={(v) => setSurvey({ info: { ...survey.info, date: v } })} />
                <div className="field">
                  <label>Nghiệp vụ
                    <select className="select" style={{ marginTop: 5 }} value={survey.info.operation} onChange={(e) => setSurvey({ info: { ...survey.info, operation: e.target.value } })}>
                      <option value="loading">Xếp hàng</option><option value="discharging">Dỡ hàng</option>
                    </select>
                  </label>
                </div>
                <NumberField label="Khối lượng theo B/L (nếu có)" unit="MT" value={survey.info.blWeight} onChange={(v) => setSurvey({ info: { ...survey.info, blWeight: v } })} />
                {INFO_TEXTS.map((x) => <TextField key={x.key} label={x.label} value={survey.info[x.key]} onChange={(v) => setSurvey({ info: { ...survey.info, [x.key]: v } })} />)}
              </div>
            )}
            <Stage
              stage={survey.stages[step]} result={stageResult} tanks={stageTanks} layout={layout} otherLabel={STAGES[other].toLowerCase()}
              onChange={(p) => setStage(step, p)}
              onCopyTanks={() => confirm(`Thay số đo két đợt này bằng số đo đợt ${STAGES[other].toLowerCase()}?`) && setStage(step, { tanks: survey.stages[other].tanks, groups: survey.stages[other].groups })}
            />
            {stageResult.errors.length > 0 && <div className="alert alert-danger" role="alert">{stageResult.errors.join(' ')}</div>}
            <button type="button" className="btn btn-primary ship-next" onClick={() => { patch({ step: next }); window.scrollTo({ top: 0 }) }}>{next === 'final' ? 'Tiếp: số đo cuối' : 'Tính kết quả'}</button>
          </>
        )}

        {result && step === 'result' && (
          <>
            <Results result={result} onGo={(id) => patch({ step: id })} />
            <div className="sample-row">
              <button type="button" className="btn btn-primary" onClick={() => goTo('report')}><FileText size={15} /> Xem báo cáo</button>
              <button type="button" className="btn btn-secondary" disabled={!result.stages.initial.calc && !result.stages.final.calc} onClick={exportSurvey}><Download size={15} /> Xuất kết quả Excel</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
