import { useState } from 'react'
import { AlertTriangle, Copy, Eye } from 'lucide-react'
import { NumberField, TextField } from '../components/SampleEditor'
import { TANK_CATEGORIES } from '../data/tankData'
import { fmt, fmtSigned } from '../utils/draftCalc'
import { STAGES, isOil, resultRows, showNumber } from './survey'
import { MARKS } from './schema'
import TankPlan from './TankSketch'
import { fillOf } from './tankLayout'

/** Nhập số đo của một đợt: mớn nước, tỷ trọng và két */
export function Stage({ stage, onChange, result, tanks, layout, otherLabel, onCopyTanks, tanksOnly }) {
  const [activeId, setActiveId] = useState(null)
  const fills = Object.fromEntries(tanks.map((t, i) => [t.id, fillOf(t, stage.tanks[t.id], result.calc?.tankResults[i])]))
  const goToTank = (id) => {
    const row = document.getElementById(`tank-row-${id}`)
    row.scrollIntoView({ block: 'center' })
    row.querySelector('input').focus({ preventScroll: true })
  }
  const setTank = (id, patch) => onChange({ tanks: { ...stage.tanks, [id]: { ...stage.tanks[id], ...patch } } })
  const setGroup = (c, patch) => onChange({ groups: { ...stage.groups, [c]: { ...stage.groups[c], ...patch } } })
  const categories = Object.keys(TANK_CATEGORIES).filter((c) => tanks.some((t) => t.category === c))
  const unread = tanks.filter((t) => (stage.tanks[t.id]?.value ?? '') === '')
  return (
    <>
      {!tanksOnly && <section>
        <h3 className="ship-sub">Mớn nước và tỷ trọng</h3>
        <div className="grid-3">
          {MARKS.map((m) => (
            <NumberField key={m.key} label={`${m.code}, ${m.label.toLowerCase()}`} unit="m" value={stage.drafts[m.key]} onChange={(v) => onChange({ drafts: { ...stage.drafts, [m.key]: v } })} />
          ))}
          <NumberField label="Tỷ trọng nước cảng" unit="t/m³" value={stage.dockDensity} onChange={(v) => onChange({ dockDensity: v })} />
          <NumberField label="Khấu trừ khác (nếu có)" unit="MT" value={stage.other} onChange={(v) => onChange({ other: v })} />
          <TextField label="Thời điểm đo" type="datetime-local" value={stage.timestamp} onChange={(v) => onChange({ timestamp: v })} />
        </div>
      </section>}

      {!tanks.length && <div className="alert alert-info">Chưa có két để nhập số đo. Hãy nhập bảng két ở bước Hồ sơ tàu.</div>}
      {tanks.length > 0 && <section>
        <h3 className="ship-sub">Tỷ trọng và nhiệt độ theo loại két</h3>
        <div className="field-hint" style={{ marginBottom: 10 }}>Áp dụng cho mọi két cùng loại. Két nào khác thì nhập riêng ở bảng bên dưới. Dầu nhập tỷ trọng ở 15°C và VCF đã tra. Chưa có VCF thì nhập nhiệt độ, hệ thống hiệu chỉnh gần đúng.</div>
        <div className="grid-4">
          {categories.flatMap((c) => [
            <NumberField key={c} label={`${TANK_CATEGORIES[c].label}, tỷ trọng`} unit="t/m³" value={stage.groups[c]?.density ?? ''} onChange={(v) => setGroup(c, { density: v })} />,
            isOil(c) && <NumberField key={`${c}v`} label={`${TANK_CATEGORIES[c].label}, VCF`} unit="hệ số" value={stage.groups[c]?.vcf ?? ''} onChange={(v) => setGroup(c, { vcf: v })} />,
            isOil(c) && <NumberField key={`${c}t`} label={`${TANK_CATEGORIES[c].label}, nhiệt độ`} unit="°C" value={stage.groups[c]?.temp ?? ''} onChange={(v) => setGroup(c, { temp: v })} />,
          ])}
        </div>
      </section>}

      {tanks.length > 0 && <section>
        <h3 className="ship-sub">Số đo két</h3>
        <TankPlan
          tanks={tanks} layout={layout} fills={fills} activeId={activeId} onPick={goToTank}
          hint={`Bấm vào két để tới ô nhập số đo.${result.calc ? '' : ' Mức đầy đang tính tạm với độ chúi 0, vì chưa đủ số liệu của đợt đo.'}`}
        />
        <div className="sample-row" style={{ marginBottom: 10 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCopyTanks}><Copy size={13} /> Chép số đo két từ đợt {otherLabel}</button>
          {unread.length > 0 && (
            <button
              type="button" className="btn btn-secondary btn-sm"
              onClick={() => confirm(`Ghi ${unread.length} két chưa nhập là két rỗng (sounding 0)?`) && onChange({ tanks: { ...stage.tanks, ...Object.fromEntries(unread.map((t) => [t.id, { ...stage.tanks[t.id], mode: 'sounding', value: '0' }])) } })}
            >
              Các két chưa nhập là két rỗng
            </button>
          )}
        </div>
        <div className="table-wrap">
          <table className="data-table sample-readings">
            <thead><tr><th>Két</th><th>Kiểu đo</th><th>Số đo (m)</th><th>Tỷ trọng riêng</th><th>VCF riêng</th><th>Nhiệt độ riêng (°C)</th><th className="num">Thể tích (m³)</th><th className="num">Khối lượng (MT)</th></tr></thead>
            <tbody>
              {tanks.map((t, i) => {
                const r = stage.tanks[t.id] || {}
                const group = stage.groups[t.category] || {}
                const done = result.calc?.tankResults[i]
                const cell = (k, label, placeholder) => (
                  <input className="input mono" inputMode="decimal" aria-label={`${t.code}, ${label}`} placeholder={placeholder} value={r[k] ?? ''} onChange={(e) => setTank(t.id, { [k]: e.target.value })} />
                )
                return (
                  <tr key={t.id} id={`tank-row-${t.id}`} onFocus={() => setActiveId(t.id)}>
                    <td><strong>{t.code}</strong> <span className="field-hint">{t.name !== t.code && `${t.name}, `}{t.category}, tối đa {fmt(t.maxSounding, 2)} m</span></td>
                    <td>
                      <select className="select" aria-label={`${t.code}, kiểu đo`} value={r.mode || 'sounding'} onChange={(e) => setTank(t.id, { mode: e.target.value })}>
                        <option value="sounding">Sounding</option><option value="ullage">Ullage</option>
                      </select>
                    </td>
                    <td>{cell('value', 'số đo')}</td>
                    <td>{cell('density', 'tỷ trọng riêng', group.density)}</td>
                    <td>{isOil(t.category) && cell('vcf', 'VCF riêng', group.vcf)}</td>
                    <td>{isOil(t.category) && cell('temp', 'nhiệt độ riêng', group.temp)}</td>
                    <td className="num">{done ? fmt(done.volume, 2) : ''}</td>
                    <td className="num">{done ? fmt(done.weight, 2) : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>}
    </>
  )
}

/** Kết quả tính, hoặc phần còn thiếu của từng đợt */
export function Results({ result, onGo }) {
  const { stages, summary, notes, vessel } = result
  return (
    <>
      {Object.keys(STAGES).map((key) => {
        const { missing, errors } = stages[key]
        return (missing.length > 0 || errors.length > 0) && (
          <div key={key} className={`alert alert-${errors.length ? 'danger' : 'warning'}`}>
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Đợt {STAGES[key]} chưa tính được.</strong> {errors.join(' ')}{missing.length > 0 && ` Còn thiếu: ${missing.join('; ')}.`}{' '}
              <button type="button" className="cm-link" onClick={() => onGo(key)}>Nhập tiếp</button>
            </div>
          </div>
        )
      })}
      {summary && (
        <dl className="cm-result">
          <div className="main"><dt>Khối lượng hàng</dt><dd>{fmt(summary.cargoWeight, 1)} MT</dd></div>
          <div><dt>Hằng số tính được</dt><dd>{fmt(summary.calculatedConstant, 1)} MT</dd></div>
          <div><dt>Hằng số khai báo</dt><dd>{result.hasConstant ? `${fmt(summary.declaredConstant, 1)} MT` : 'Chưa khai báo'}</dd></div>
          <div><dt>So với B/L</dt><dd>{summary.blWeight > 0 ? `${fmtSigned(summary.blDiff, 1)} MT (${fmtSigned(summary.blDiffPct, 2)}%)` : 'Chưa nhập B/L'}</dd></div>
        </dl>
      )}
      {notes.length > 0 && (
        <div className="alert alert-info"><Eye size={16} style={{ flexShrink: 0, marginTop: 1 }} /><ul className="sample-issues" style={{ margin: 0 }}>{notes.map((n) => <li key={n}>{n}</li>)}</ul></div>
      )}
      {(stages.initial.calc || stages.final.calc) && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Chỉ tiêu</th><th className="num">Ban đầu</th><th className="num">Cuối</th><th>Đơn vị</th></tr></thead>
            <tbody>
              {resultRows(vessel).map(([label, unit, get, digits, signed]) => (
                <tr key={label} className={label === 'Lượng giãn nước ròng' ? 'row-total' : ''}>
                  <td>{label}</td>
                  {Object.keys(STAGES).map((k) => <td key={k} className="num">{stages[k].calc ? showNumber(get(stages[k].calc), digits, signed) : '—'}</td>)}
                  <td>{unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
