import { useRef } from 'react'
import { Printer, Download, Upload, FileSpreadsheet, Anchor, Lock } from 'lucide-react'
import { fmt, fmtSigned, buildReportCSV } from '../utils/draftCalc'
import { exportDraftSurveyExcel } from '../utils/exportExcel'

export default function ReportView({
  isCustomShip,
  hydroEstimated,
  vessel,
  tanks,
  hydroTable,
  initialStage,
  finalStage,
  initialCalc,
  finalCalc,
  summary,
  progress,
  onNavigate,
  onExportJSON,
  onImportJSON,
}) {
  const fileInputRef = useRef(null)
  const ready = progress.initial.complete && progress.final.complete && progress.summary.complete

  const handleDownloadCSV = () => {
    const csv = buildReportCSV(vessel, initialCalc, finalCalc, summary, hydroEstimated, initialStage, finalStage)
    // Add UTF-8 BOM so Excel renders Vietnamese diacritics properly
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `DraftSurvey_${vessel.name.replace(/[^a-zA-Z0-9]/g, '_')}_${vessel.surveyDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadExcel = async (referenceOnly = false) => {
    try {
      await exportDraftSurveyExcel({
        vessel,
        initialStage,
        finalStage,
        initialCalc,
        finalCalc,
        summary,
        tanks,
        hydroTable,
        isCustomShip,
        hydroEstimated,
        referenceOnly,
      })
    } catch (err) {
      alert(`Không thể xuất file Excel: ${err?.message || err}`)
    }
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result))
        onImportJSON(parsed)
      } catch (err) {
        alert(err instanceof SyntaxError ? 'Tệp JSON không hợp lệ!' : err.message)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="stack-md">
      {/* Action Toolbar (hidden when printing) */}
      <div className="card no-print">
        <div className="card-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Xuất & Lưu trữ kết quả Khảo sát Mớn nước</div>
            <div className="field-hint">
              {ready
                ? <>Báo cáo A4 sẵn sàng in/PDF. File Excel (<strong>.xlsx</strong>) gồm 5 sheet có công thức <code>INDEX/MATCH</code> sống nối sang <strong>Bảng thủy tĩnh</strong> và <strong>Bảng két</strong>.</>
                : <>Chưa làm xong mục 05: bạn vẫn tải được <strong>Excel bảng tra (3 sheet)</strong> ngay (chưa lộ đáp án). Hoàn thành mục 05 để mở đủ <strong>5 sheet</strong>.</>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-navy" disabled={!ready} onClick={() => window.print()}>
              <Printer size={14} /> In / Xuất PDF
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleDownloadExcel(!ready)}
              title={ready ? 'Xuất đủ 5 sheet kèm công thức sống' : 'Xuất 3 sheet: Đầu vào, Bảng thủy tĩnh và Bảng két'}
            >
              <FileSpreadsheet size={14} /> {ready ? 'Xuất Excel (5 sheet)' : 'Xuất bảng tra Excel (3 sheet)'}
            </button>
            <button type="button" className="btn btn-teal" disabled={!ready} onClick={handleDownloadCSV}>
              <FileSpreadsheet size={14} /> Xuất CSV
            </button>
            <button type="button" className="btn btn-secondary" onClick={onExportJSON}>
              <Download size={14} /> Lưu JSON
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} /> Mở JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
        </div>
      </div>

      {!ready && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Lock size={16} color="#0284c7" /> Báo cáo mở khi bạn tính xong
            </h2>
          </div>
          <div className="card-body stack-md" style={{ gap: 12 }}>
            {[
              ['Đợt Ban đầu', progress.initial],
              ['Đợt Cuối', progress.final],
              ['Kết luận', progress.summary],
            ].map(([label, part]) => (
              <div key={label} className="calc-progress">
                <span style={{ minWidth: 96 }}>{label}</span>
                <progress max={part.total} value={part.solvedCount} aria-label={label} />
                <span className="mono">{part.solvedCount}/{part.total}</span>
              </div>
            ))}
            <button type="button" className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => onNavigate('calculations')}>
              Tiếp tục tính
            </button>
          </div>
        </div>
      )}

      {/* Printable A4 Certificate */}
      {ready && <div className="report-paper">
        <div className="report-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0b1e36', fontWeight: 800, fontSize: 20, letterSpacing: '-0.02em' }}>
              <Anchor size={22} color="#0284c7" />
              BIÊN BẢN GIÁM ĐỊNH MỚN NƯỚC
            </div>
            <div style={{ fontSize: 12, color: '#475569', letterSpacing: '0.08em', fontWeight: 700, marginTop: 2 }}>
              DRAFT SURVEY REPORT — BÀI LUYỆN TẬP, {isCustomShip ? 'SỐ LIỆU NGƯỜI DÙNG NHẬP' : 'SỐ LIỆU TÀU GIẢ ĐỊNH'}
              {hydroEstimated && ', BẢNG THỦY TĨNH ƯỚC TÍNH'}
            </div>
          </div>
          <div style={{ textAlign: 'right', fontSize: 12 }}>
            <div>
              <strong>Số tham chiếu:</strong>{' '}
              <span className="mono nowrap">DS-{vessel.imo}-{vessel.surveyDate}</span>
            </div>
            <div>
              <strong>Ngày lập:</strong> {vessel.surveyDate}
            </div>
            <div>
              <strong>Nghiệp vụ:</strong> {summary.operation === 'loading' ? 'Xếp hàng (Loading)' : 'Dỡ hàng (Discharging)'}
            </div>
          </div>
        </div>

        {/* Vessel Info Grid */}
        <div className="report-section-title">I. Thông tin tàu &amp; chuyến hàng (Ship&apos;s Particulars)</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 28px', fontSize: 12.5, padding: '4px 6px' }}>
          <div><strong>Tên tàu:</strong> {vessel.name} {vessel.vesselType ? `(${vessel.vesselType})` : ''}</div>
          <div><strong>Cảng khảo sát:</strong> {vessel.port}</div>
          <div><strong>Số IMO:</strong> <span className="mono">{vessel.imo}</span> · <strong>Hô hiệu:</strong> <span className="mono">{vessel.callSign || '—'}</span></div>
          <div><strong>Loại hàng:</strong> {vessel.cargoType}</div>
          <div><strong>Quốc tịch / Cảng ĐK:</strong> {vessel.flag || '—'} / {vessel.portOfRegistry || '—'} · <strong>Năm đóng:</strong> <span className="mono">{vessel.yearBuilt || '—'}</span></div>
          <div><strong>Thời điểm Ban đầu:</strong> {(initialStage?.timestamp || '—').replace('T', ' ')}</div>
          <div><strong>LOA / LBP / LBM:</strong> <span className="mono">{vessel.loa ? fmt(vessel.loa, 2) : '—'} / {fmt(vessel.lbp, 2)} / {fmt(initialCalc.lbm, 2)} m</span></div>
          <div><strong>Thời điểm Cuối cùng:</strong> {(finalStage?.timestamp || '—').replace('T', ' ')}</div>
          <div><strong>Breadth / Depth / Mớn hè:</strong> <span className="mono">{vessel.breadth ? fmt(vessel.breadth, 2) : '—'} / {vessel.depth ? fmt(vessel.depth, 2) : '—'} / {vessel.summerDraft ? fmt(vessel.summerDraft, 2) : '—'} m</span></div>
          <div><strong>lF / lM / lA:</strong> <span className="mono">{fmt(vessel.dF, 2)} / {fmt(vessel.dM, 2)} / {fmt(vessel.dA, 2)} m</span></div>
          <div><strong>GT / NT:</strong> <span className="mono">{vessel.grossTonnage ? fmt(vessel.grossTonnage, 0) : '—'} GT / {vessel.netTonnage ? fmt(vessel.netTonnage, 0) : '—'} NT</span></div>
          <div><strong>DWT / Lightship:</strong> <span className="mono">{vessel.dwt ? fmt(vessel.dwt, 0) : '—'} MT / {fmt(vessel.lightship, 1)} MT</span></div>
        </div>

        {/* Draft Readings Matrix */}
        <div className="report-section-title">II. Kết quả đọc 6 mớn nước &amp; Hiệu chỉnh (Drafts &amp; Corrections)</div>
        <table className="data-table" style={{ border: '1px solid #cbd5e1' }}>
          <thead>
            <tr>
              <th>Hạng mục</th>
              <th className="num">Ban đầu (Initial)</th>
              <th className="num">Cuối cùng (Final)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Mũi Trái (FP) / Mũi Phải (FS) → <strong>Trung bình</strong></td>
              <td className="num">
                {fmt(Number(initialStage.drafts.fp), 2)} / {fmt(Number(initialStage.drafts.fs), 2)} → <strong>{fmt(initialCalc.fwdMean, 3)} m</strong>
              </td>
              <td className="num">
                {fmt(Number(finalStage.drafts.fp), 2)} / {fmt(Number(finalStage.drafts.fs), 2)} → <strong>{fmt(finalCalc.fwdMean, 3)} m</strong>
              </td>
            </tr>
            <tr>
              <td>Giữa Trái (MP) / Giữa Phải (MS) → <strong>Trung bình</strong></td>
              <td className="num">
                {fmt(Number(initialStage.drafts.mp), 2)} / {fmt(Number(initialStage.drafts.ms), 2)} → <strong>{fmt(initialCalc.midMean, 3)} m</strong>
              </td>
              <td className="num">
                {fmt(Number(finalStage.drafts.mp), 2)} / {fmt(Number(finalStage.drafts.ms), 2)} → <strong>{fmt(finalCalc.midMean, 3)} m</strong>
              </td>
            </tr>
            <tr>
              <td>Lái Trái (AP) / Lái Phải (AS) → <strong>Trung bình</strong></td>
              <td className="num">
                {fmt(Number(initialStage.drafts.ap), 2)} / {fmt(Number(initialStage.drafts.as), 2)} → <strong>{fmt(initialCalc.aftMean, 3)} m</strong>
              </td>
              <td className="num">
                {fmt(Number(finalStage.drafts.ap), 2)} / {fmt(Number(finalStage.drafts.as), 2)} → <strong>{fmt(finalCalc.aftMean, 3)} m</strong>
              </td>
            </tr>
            <tr>
              <td>Mớn thực sau HC đường vuông góc (F / M / A)</td>
              <td className="num nowrap">
                {fmt(initialCalc.fwdCorr, 3)} / {fmt(initialCalc.midCorr, 3)} / {fmt(initialCalc.aftCorr, 3)} m
              </td>
              <td className="num nowrap">
                {fmt(finalCalc.fwdCorr, 3)} / {fmt(finalCalc.midCorr, 3)} / {fmt(finalCalc.aftCorr, 3)} m
              </td>
            </tr>
            <tr>
              <td>Độ chúi thực (True Trim) / Độ võng-vồng</td>
              <td className="num">
                {fmtSigned(initialCalc.trueTrim, 3)} m / {fmtSigned(initialCalc.deflection, 3)} m
              </td>
              <td className="num">
                {fmtSigned(finalCalc.trueTrim, 3)} m / {fmtSigned(finalCalc.deflection, 3)} m
              </td>
            </tr>
            <tr className="row-highlight">
              <td><strong>Mớn nước Quarter Mean (QM)</strong></td>
              <td className="num"><strong>{fmt(initialCalc.quarterMean, 4)} m</strong></td>
              <td className="num"><strong>{fmt(finalCalc.quarterMean, 4)} m</strong></td>
            </tr>
          </tbody>
        </table>

        {/* Hydrostatic & Displacement */}
        <div className="report-section-title">III. Tính toán lượng giãn nước &amp; Khấu trừ (Displacement &amp; Deductibles)</div>
        <table className="data-table" style={{ border: '1px solid #cbd5e1' }}>
          <thead>
            <tr>
              <th>Khoản mục</th>
              <th className="num">Ban đầu (MT)</th>
              <th className="num">Cuối cùng (MT)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Lượng giãn nước tra bảng (SW 1.025 t/m³)</td>
              <td className="num">{fmt(initialCalc.hydro.displacement, 2)}</td>
              <td className="num">{fmt(finalCalc.hydro.displacement, 2)}</td>
            </tr>
            <tr>
              <td>Hiệu chỉnh chúi lần 1 (First Trim Correction)</td>
              <td className="num">{fmtSigned(initialCalc.trimCorr1, 2)}</td>
              <td className="num">{fmtSigned(finalCalc.trimCorr1, 2)}</td>
            </tr>
            <tr>
              <td>Hiệu chỉnh chúi lần 2 (Nemoto Correction)</td>
              <td className="num">{fmtSigned(initialCalc.trimCorr2, 2)}</td>
              <td className="num">{fmtSigned(finalCalc.trimCorr2, 2)}</td>
            </tr>
            <tr>
              <td>Hiệu chỉnh tỷ trọng nước cảng ({fmt(initialCalc.dockDensity, 4)} / {fmt(finalCalc.dockDensity, 4)})</td>
              <td className="num">{fmtSigned(initialCalc.densityCorr, 2)}</td>
              <td className="num">{fmtSigned(finalCalc.densityCorr, 2)}</td>
            </tr>
            <tr className="row-total">
              <td>Lượng giãn nước hiệu chỉnh hoàn chỉnh</td>
              <td className="num">{fmt(initialCalc.dispCorrected, 2)}</td>
              <td className="num">{fmt(finalCalc.dispCorrected, 2)}</td>
            </tr>
            <tr>
              <td>(-) Nước dằn (Ballast Water)</td>
              <td className="num">{fmt(initialCalc.deductiblesByGroup.ballast, 2)}</td>
              <td className="num">{fmt(finalCalc.deductiblesByGroup.ballast, 2)}</td>
            </tr>
            <tr>
              <td>(-) Nước ngọt (Fresh Water)</td>
              <td className="num">{fmt(initialCalc.deductiblesByGroup.freshWater, 2)}</td>
              <td className="num">{fmt(finalCalc.deductiblesByGroup.freshWater, 2)}</td>
            </tr>
            <tr>
              <td>(-) Dầu nặng (HFO)</td>
              <td className="num">{fmt(initialCalc.deductiblesByGroup.fuelOil, 2)}</td>
              <td className="num">{fmt(finalCalc.deductiblesByGroup.fuelOil, 2)}</td>
            </tr>
            <tr>
              <td>(-) Dầu DO (MDO)</td>
              <td className="num">{fmt(initialCalc.deductiblesByGroup.dieselOil, 2)}</td>
              <td className="num">{fmt(finalCalc.deductiblesByGroup.dieselOil, 2)}</td>
            </tr>
            <tr>
              <td>(-) Dầu nhờn (LO)</td>
              <td className="num">{fmt(initialCalc.deductiblesByGroup.lubOil, 2)}</td>
              <td className="num">{fmt(finalCalc.deductiblesByGroup.lubOil, 2)}</td>
            </tr>
            <tr>
              <td>(-) Khấu trừ khác (Others / Slops)</td>
              <td className="num">{fmt(initialCalc.deductiblesByGroup.others, 2)}</td>
              <td className="num">{fmt(finalCalc.deductiblesByGroup.others, 2)}</td>
            </tr>
            <tr className="row-total">
              <td>Tổng khấu trừ (Total Deductibles)</td>
              <td className="num">{fmt(initialCalc.totalDeductibles, 2)}</td>
              <td className="num">{fmt(finalCalc.totalDeductibles, 2)}</td>
            </tr>
            <tr className="row-highlight">
              <td><strong>LƯỢNG GIÃN NƯỚC RÒNG (NET DISPLACEMENT)</strong></td>
              <td className="num"><strong>{fmt(initialCalc.netDisplacement, 2)}</strong></td>
              <td className="num"><strong>{fmt(finalCalc.netDisplacement, 2)}</strong></td>
            </tr>
          </tbody>
        </table>

        {/* Final Cargo Result Box */}
        <div className="report-section-title">IV. Kết luận khối lượng hàng hóa (Final Cargo Result)</div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 10,
            padding: 12,
            border: '2px solid #0b1e36',
            borderRadius: 6,
            background: '#f8fafc',
          }}
        >
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#475569' }}>HẰNG SỐ TÀU (CONSTANT)</div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 800 }}>
              {fmt(summary.calculatedConstant, 1)} MT
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0f766e' }}>
              HÀNG {summary.operation === 'loading' ? 'XẾP (LOADED)' : 'DỠ (DISCHARGED)'}
            </div>
            <div className="mono" style={{ fontSize: 19, fontWeight: 800, color: '#0f766e' }}>
              {fmt(summary.cargoWeight, 1)} MT
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#475569' }}>SỐ LƯỢNG VẬN ĐƠN (B/L)</div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 800 }}>
              {fmt(summary.blWeight, 1)} MT
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#475569' }}>CHÊNH LỆCH (DIFF)</div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 800 }}>
              {fmtSigned(summary.blDiff, 1)} MT ({fmtSigned(summary.blDiffPct, 2)}%)
            </div>
          </div>
        </div>

        {/* Signatures */}
        <div className="report-sigs">
          <div>
            <div style={{ fontWeight: 700, fontSize: 12 }}>THUYỀN TRƯỞNG (MASTER)</div>
            <div className="sig-box">{vessel.master}</div>
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12 }}>ĐẠI PHÓ (CHIEF OFFICER)</div>
            <div className="sig-box">Ký &amp; ghi rõ họ tên</div>
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12 }}>GIÁM ĐỊNH VIÊN (SURVEYOR)</div>
            <div className="sig-box">{vessel.surveyor}</div>
          </div>
        </div>
      </div>}
    </div>
  )
}
