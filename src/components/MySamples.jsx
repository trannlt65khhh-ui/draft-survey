import { useRef, useState } from 'react'
import { ArrowRight, Download, FilePlus2, FolderHeart, Pencil, Save, Trash2, Upload } from 'lucide-react'
import {
  downloadJSON,
  draftFrom,
  loadSamples,
  newDraft,
  sampleFileName,
  sampleFromFile,
  sampleToFile,
  updateSamples,
} from '../utils/samples'

/** Danh sách mẫu do người dùng tự thêm: nạp, sửa, xuất tệp, xóa, nhập tệp */
export default function MySamples({ notice, setNotice, onEdit, onLoad, onDeleted, current, currentTitle, openId }) {
  const [samples, setSamples] = useState(loadSamples)
  const fileRef = useRef(null)

  const importFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const sample = sampleFromFile(JSON.parse(await file.text()))
      setSamples(
        updateSamples((list) => {
          const taken = new Set(list.map((s) => s.title))
          const base = sample.title
          for (let n = 2; taken.has(sample.title); n++) sample.title = `${base} (${n})`
          return [...list, sample]
        })
      )
      setNotice({ type: 'success', text: `Đã nhập mẫu "${sample.title}". Bấm vào thẻ để nạp.` })
    } catch (err) {
      setNotice({ type: 'danger', text: err instanceof SyntaxError ? 'Tệp JSON không hợp lệ.' : err.message })
    }
  }

  const remove = (s) => {
    if (!confirm(`Xóa mẫu "${s.title}"? Không khôi phục được, trừ khi bạn đã xuất ra tệp.`)) return
    try {
      setSamples(updateSamples((list) => list.filter((x) => x.id !== s.id)))
      onDeleted(s)
    } catch (err) {
      setNotice({ type: 'danger', text: err.message })
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">
          <FolderHeart size={16} color="#0d9488" />
          Mẫu của tôi {samples.length > 0 && `(${samples.length})`}
        </h2>
        <div className="sample-row">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onEdit(newDraft())}>
            <FilePlus2 size={14} /> Thêm tàu mới
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onEdit(draftFrom(current, { title: currentTitle }))}>
            <Save size={14} /> Lưu số liệu đang mở
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> Nhập tệp mẫu
          </button>
          <input ref={fileRef} type="file" accept=".json" hidden onChange={importFile} />
        </div>
      </div>
      <div className="card-body">
        {notice && (
          <div className={`alert alert-${notice.type}`} role="status" style={{ marginBottom: 12, whiteSpace: 'pre-line' }}>
            {notice.text}
          </div>
        )}
        {samples.length > 0 && (
          <div className="grid-3" style={{ marginBottom: 12 }}>
            {samples.map((s) => (
              <div key={s.id} className="my-sample">
                <button type="button" className="scenario-card" onClick={() => onLoad(s)}>
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                    <span style={{ display: 'flex', gap: 6 }}>
                      <span className={`badge ${s.vessel.operation === 'loading' ? 'badge-blue' : 'badge-teal'}`}>
                        {s.vessel.operation === 'loading' ? 'Xếp hàng' : 'Dỡ hàng'}
                      </span>
                      {openId === s.id && <span className="badge badge-amber">Đang mở</span>}
                    </span>
                    <ArrowRight size={14} color="#64748b" />
                  </span>
                  <span className="my-sample-title">{s.title}</span>
                  <span className="my-sample-sub">
                    {s.vessel.name}{s.subtitle && ` · ${s.subtitle}`}
                  </span>
                </button>
                <div className="sample-row">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onEdit(draftFrom(s, { id: s.id }))}>
                    <Pencil size={13} /> Sửa
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadJSON(sampleToFile(s), sampleFileName(s.title))}>
                    <Download size={13} /> Xuất tệp
                  </button>
                  <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => remove(s)}>
                    <Trash2 size={13} /> Xóa
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="field-hint">
          {samples.length === 0 && 'Chưa có mẫu nào. Bạn có thể thêm tàu, bảng thủy tĩnh, két và số đo của mình để luyện tập. '}
          Mẫu chỉ lưu trong trình duyệt trên máy này. Để gửi cho người khác, xuất ra tệp rồi họ nhập tệp đó ở đây.
        </div>
      </div>
    </div>
  )
}
