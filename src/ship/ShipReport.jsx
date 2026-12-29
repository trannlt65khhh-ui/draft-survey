import { Anchor, FileSpreadsheet, Printer } from 'lucide-react'
import { fmt, fmtSigned } from '../utils/draftCalc'
import { parseNumber } from '../utils/samples'
import { INFO_TEXTS, STAGES, resultRows, showNumber } from './survey'
import { MARKS } from './schema'

const KEYS = Object.keys(STAGES)
const NONE = 'Chưa nhập'
const DRAFT_ROWS = 8 // các dòng đầu của resultRows là mớn nước, phần sau là lượng giãn nước

const typed = (v) => (v ?? '') !== ''
/** Số người dùng gõ; chữ không đọc được thành số thì giữ nguyên */
const reading = (v, digits) => {
  if (!typed(v)) return '—'
  const n = parseNumber(v)
  return n === null ? String(v) : fmt(n, digits)
}
const showDate = (d) => (d ? d.split('-').reverse().join('/') : NONE)
const showTime = (t) => (t ? `${showDate(t.slice(0, 10))} ${t.slice(11, 16)}` : NONE)
const short = (list) => (list.length > 12 ? [...list.slice(0, 12), `… và ${list.length - 12} mục khác`] : list)

function RowsTable({ rows, stages }) {
  return (
    <table className="data-table">
      <thead><tr><th>Chỉ tiêu</th>{KEYS.map((k) => <th key={k} className="num">{STAGES[k]}</th>)}<th>Đơn vị</th></tr></thead>
      <tbody>
        {rows.map(([label, unit, get, digits, signed]) => (
          <tr key={label} className={/^(Lượng giãn nước ròng|Tổng khấu trừ|Lượng giãn nước đã|Mớn trung bình của)/.test(label) ? 'row-total' : ''}>
            <td>{label}</td>
            {KEYS.map((k) => <td key={k} className="num">{stages[k].calc ? showNumber(get(stages[k].calc), digits, signed) : '—'}</td>)}
            <td>{unit}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * Biên bản khổ A4 của tàu người dùng. Số chưa có thì ghi là chưa có,
 * và biên bản mang nhãn bản nháp cho tới khi tính được khối lượng hàng.
 */
export default function ShipReport({ check, survey, result, onExcel, onGo }) {
  const f = check.lookup.fields
  const { info } = survey
  const summary = result?.summary
  const loading = info.operation === 'loading'
  const rows = result ? resultRows(result.vessel) : []
  const notes = [...check.warnings, ...(result?.notes ?? [])]
  const num = (v, digits, unit) => (v === null ? NONE : `${fmt(v, digits)} ${unit}`)

  const gaps = result
    ? KEYS.filter((k) => !result.stages[k].calc).map((k) => [k, `Đợt ${STAGES[k]}`, [...result.stages[k].errors, ...result.stages[k].missing]])
    : [['ship', 'Hồ sơ tàu', [...check.errors, ...check.missing]]]

  const lbm = f.lbp !== null && f.dF !== null && f.dA !== null ? f.lbp - f.dF - f.dA : null
  const particulars = [
    ['Tên tàu', f.name || NONE], ['Loại tàu', f.vesselType || NONE],
    ['Số IMO', f.imo || NONE], ['Hô hiệu (Call Sign)', f.callSign || NONE],
    ['Quốc tịch', f.flag || NONE], ['Cảng đăng ký', f.portOfRegistry || NONE],
    ['Năm đóng', f.yearBuilt !== null && f.yearBuilt !== undefined ? String(f.yearBuilt) : NONE],
    ['LOA', num(f.loa, 2, 'm')], ['LBP', num(f.lbp, 2, 'm')], ['LBM', num(lbm, 2, 'm')],
    ['Chiều rộng tàu (Breadth)', num(f.breadth, 2, 'm')], ['Chiều cao mạn (Depth)', num(f.depth, 2, 'm')],
    ['Mớn nước mùa hè', num(f.summerDraft, 2, 'm')],
    ['Tổng dung tích (GT)', num(f.grossTonnage, 0, 'GT')], ['Dung tích ròng (NT)', num(f.netTonnage, 0, 'NT')],
    ['Trọng tải (DWT)', num(f.dwt, 1, 'MT')], ['Trọng lượng tàu không', num(f.lightship, 1, 'MT')],
    ['Hằng số khai báo', num(f.constant, 1, 'MT')], ['lF / lM / lA', [f.dF, f.dM, f.dA].map((v) => (v === null ? '—' : fmt(v, 2))).join(' / ') + ' m'],
    ...INFO_TEXTS.filter((x) => x.key !== 'surveyor' && x.key !== 'master').map((x) => [x.label, info[x.key] || NONE]),
    ...KEYS.map((k) => [`Thời điểm đo ${STAGES[k].toLowerCase()}`, showTime(survey.stages[k].timestamp)]),
  ]

  // Tên trang là tên tệp PDF mà trình duyệt gợi ý
  const print = () => {
    const title = document.title
    document.title = `BaoCao_${f.name || 'ChuaDatTen'}_${info.date}`.replace(/[\\/:*?"<>|\s]+/g, '_')
    window.addEventListener('afterprint', () => { document.title = title }, { once: true })
    window.print()
  }

  return (
    <>
      <div className="sample-row no-print">
        <button type="button" className="btn btn-navy" onClick={print}><Printer size={14} /> In / Xuất PDF</button>
        <button type="button" className="btn btn-teal" disabled={!result?.stages.initial.calc && !result?.stages.final.calc} onClick={onExcel}><FileSpreadsheet size={14} /> Xuất Excel</button>
        <span className="field-hint">Để lưu PDF, bấm In / Xuất PDF rồi chọn máy in &quot;Lưu dưới dạng PDF&quot;.</span>
      </div>

      <article className="report-paper ship-paper">
        <div className="report-header">
          <div>
            <div className="ship-paper-title"><Anchor size={22} color="#0284c7" /> BIÊN BẢN GIÁM ĐỊNH MỚN NƯỚC</div>
            <div className="ship-paper-sub">DRAFT SURVEY REPORT</div>
          </div>
          <div className="ship-paper-meta">
            <div><strong>Ngày khảo sát:</strong> {showDate(info.date)}</div>
            <div><strong>Nghiệp vụ:</strong> {loading ? 'Xếp hàng' : 'Dỡ hàng'}</div>
          </div>
        </div>

        {!summary && (
          <div className="ship-draft">
            <strong>BẢN NHÁP, CHƯA ĐỦ SỐ LIỆU</strong>
            {gaps.map(([id, label, list]) => (
              <div key={id}>
                {label} cần bổ sung hoặc sửa: {short(list).join('; ').replace(/\.;/g, ';').replace(/\.$/, '')}.{' '}
                <button type="button" className="cm-link no-print" onClick={() => onGo(id)}>Nhập tiếp</button>
              </div>
            ))}
          </div>
        )}

        <div className="report-section-title">I. Thông tin tàu và chuyến hàng</div>
        <dl className="ship-facts">{particulars.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>

        <div className="report-section-title">II. Mớn nước</div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Số đọc (m)</th>{MARKS.map((m) => <th key={m.key} className="num">{m.code}</th>)}<th className="num">Tỷ trọng nước (t/m³)</th></tr></thead>
            <tbody>
              {KEYS.map((k) => (
                <tr key={k}>
                  <td>{STAGES[k]}</td>
                  {MARKS.map((m) => <td key={m.key} className="num">{reading(survey.stages[k].drafts[m.key], 3)}</td>)}
                  <td className="num">{reading(survey.stages[k].dockDensity, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result && <div className="table-wrap ship-gap"><RowsTable rows={rows.slice(0, DRAFT_ROWS)} stages={result.stages} /></div>}

        <div className="report-section-title">III. Lượng giãn nước và khấu trừ</div>
        {result ? <div className="table-wrap"><RowsTable rows={rows.slice(DRAFT_ROWS)} stages={result.stages} /></div> : <p className="ship-none">Chưa tính được vì hồ sơ tàu chưa đủ.</p>}

        <div className="ship-keep">
          <div className="report-section-title">IV. Khối lượng hàng</div>
          {summary ? (
            <dl className="ship-cargo">
              <div className="main"><dt>Hàng {loading ? 'xếp' : 'dỡ'}</dt><dd>{fmt(summary.cargoWeight, 1)} MT</dd></div>
              <div><dt>Hằng số tính được</dt><dd>{fmt(summary.calculatedConstant, 1)} MT</dd></div>
              <div><dt>Khối lượng B/L</dt><dd>{summary.blWeight > 0 ? `${fmt(summary.blWeight, 1)} MT` : NONE}</dd></div>
              <div><dt>Chênh lệch so với B/L</dt><dd>{summary.blWeight > 0 ? `${fmtSigned(summary.blDiff, 1)} MT (${fmtSigned(summary.blDiffPct, 2)}%)` : '—'}</dd></div>
            </dl>
          ) : <p className="ship-none">Chưa tính được. Cần đủ số liệu của cả hai đợt đo.</p>}
        </div>

        {notes.length > 0 && (
          <div className="ship-keep">
            <div className="report-section-title">Lưu ý</div>
            <ul className="ship-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
        )}

        <div className="report-sigs">
          {[['THUYỀN TRƯỞNG', info.master], ['ĐẠI PHÓ', ''], ['GIÁM ĐỊNH VIÊN', info.surveyor]].map(([role, name]) => (
            <div key={role}><strong>{role}</strong><div className="sig-box">{name || 'Ký, ghi rõ họ tên'}</div></div>
          ))}
        </div>

        {result && KEYS.some((k) => result.stages[k].calc) && (
          <div className="ship-annex">
            <div className="report-section-title">Phụ lục. Số đo két</div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th rowSpan={2}>Két</th><th rowSpan={2}>Loại</th>{KEYS.map((k) => <th key={k} colSpan={3} className="num">{STAGES[k]}</th>)}</tr>
                  <tr>{KEYS.flatMap((k) => ['Số đo (m)', 'm³', 'MT'].map((h) => <th key={k + h} className="num">{h}</th>))}</tr>
                </thead>
                <tbody>
                  {result.tanks.map((t, i) => (
                    <tr key={t.id}>
                      <td>{t.name && t.name !== t.code ? `${t.code}, ${t.name}` : t.code}</td><td>{t.category}</td>
                      {KEYS.flatMap((k) => {
                        const r = survey.stages[k].tanks[t.id]
                        const done = result.stages[k].calc?.tankResults[i]
                        return [
                          <td key={`${k}r`} className="num">{reading(r?.value, 3)}{typed(r?.value) && r.mode === 'ullage' && ' (U)'}</td>,
                          <td key={`${k}v`} className="num">{done ? fmt(done.volume, 2) : '—'}</td>,
                          <td key={`${k}w`} className="num">{done ? fmt(done.weight, 2) : '—'}</td>,
                        ]
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ship-none">(U): số đo là ullage. Các két còn lại đo sounding.</p>
          </div>
        )}
      </article>
    </>
  )
}
