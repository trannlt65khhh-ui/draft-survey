import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Plus, Search, Trash2 } from 'lucide-react'
import { columnTitle, numberReader } from './schema'

const collator = new Intl.Collator('vi', { numeric: true })
const blank = (v) => v === '' || v === null || v === undefined

function sortBy(rows, get, dir) {
  return [...rows].sort((a, b) => {
    const [x, y] = [get(a), get(b)]
    if (blank(x) || blank(y)) return blank(x) - blank(y) // ô trống luôn ở cuối
    return dir * (typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y)))
  })
}

/**
 * Bảng có tìm kiếm, sắp xếp, phân trang. Có onChange thì sửa trực tiếp được từng ô và dán được khối ô từ Excel.
 * columns: { key, label, unit?, num?, value?(row), render?(row), noSort? }
 */
export default function DataGrid({ columns, rows, onChange, pageSize = 20, label, empty = 'Chưa có dữ liệu.', toolbar, numbered }) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState(null)
  const editable = Boolean(onChange)
  const get = (c) => (item) => (c.value ? c.value(item.row) : item.row[c.key])

  const q = query.trim().toLowerCase()
  let view = rows.map((row, index) => ({ row, index }))
  if (q) view = view.filter((item) => columns.some((c) => String(get(c)(item) ?? '').toLowerCase().includes(q)))
  const sortColumn = !editable && sort && columns.find((c) => c.key === sort.key)
  if (sortColumn) view = sortBy(view, get(sortColumn), sort.dir)
  const pages = Math.max(1, Math.ceil(view.length / pageSize))
  const current = Math.min(page, pages - 1)
  const shown = view.slice(current * pageSize, (current + 1) * pageSize)

  // Khi đang sửa, sắp xếp đổi luôn thứ tự dòng, để dòng không nhảy chỗ lúc đang gõ
  const toggleSort = (c) => {
    const dir = sort?.key === c.key ? -sort.dir : 1
    setSort({ key: c.key, dir })
    if (editable) {
      const read = c.num ? numberReader(rows.map((r) => r[c.key])) : (v) => v
      onChange(sortBy(rows, (r) => read(r[c.key]), dir))
    }
  }
  const setCell = (index, key, value) => onChange(rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)))
  const newRow = () => Object.fromEntries(columns.map((c) => [c.key, '']))
  const addRow = () => {
    setQuery('')
    onChange([...rows, newRow()])
    setPage(Math.floor(rows.length / pageSize))
  }
  const paste = (e, index, colIndex) => {
    const raw = e.clipboardData.getData('text')
    if (!/[\t\n]/.test(raw.trim())) return
    e.preventDefault()
    const block = raw.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((l) => l.split('\t').map((c) => c.trim()))
    const read = numberReader(block.flatMap((line) => line.filter((_, j) => columns[colIndex + j]?.num)))
    const next = [...rows]
    block.forEach((line, i) => {
      const at = index + i
      next[at] = { ...(next[at] || newRow()) }
      line.forEach((cell, j) => {
        const c = columns[colIndex + j]
        if (c) next[at][c.key] = c.num ? read(cell) : cell
      })
    })
    onChange(next)
  }

  return (
    <div className="cm-grid">
      <div className="cm-grid-bar">
        <label className="cm-search">
          <Search size={14} />
          <input className="input" type="search" placeholder="Tìm kiếm" aria-label={`Tìm trong ${label}`} value={query} onChange={(e) => { setQuery(e.target.value); setPage(0) }} />
        </label>
        {toolbar}
        {editable && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={addRow}><Plus size={13} /> Thêm dòng</button>
        )}
      </div>
      <div className="table-wrap">
        <table className="data-table" aria-label={label}>
          <thead>
            <tr>
              {(numbered || editable) && <th className="num">STT</th>}
              {columns.map((c) => {
                const active = sort?.key === c.key
                const Icon = !active ? ArrowUpDown : sort.dir > 0 ? ArrowUp : ArrowDown
                return (
                  <th key={c.key} className={c.num ? 'num' : ''} aria-sort={active ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
                    {c.noSort ? columnTitle(c) : (
                      <button type="button" className="cm-sort" onClick={() => toggleSort(c)}>{columnTitle(c)} <Icon size={11} /></button>
                    )}
                  </th>
                )
              })}
              {editable && <th aria-label="Xóa dòng" />}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ row, index }, i) => (
              <tr key={row.id ?? index}>
                {(numbered || editable) && <td className="num">{editable ? index + 1 : current * pageSize + i + 1}</td>}
                {columns.map((c, colIndex) => (
                  <td key={c.key} className={c.num ? 'num' : ''}>
                    {editable ? (
                      <input
                        className={`input ${c.num ? 'mono' : ''}`}
                        inputMode={c.num ? 'decimal' : undefined}
                        aria-label={`Dòng ${index + 1}, ${c.label}`}
                        value={row[c.key] ?? ''}
                        onChange={(e) => setCell(index, c.key, e.target.value)}
                        onPaste={(e) => paste(e, index, colIndex)}
                      />
                    ) : c.render ? c.render(row) : row[c.key] ?? ''}
                  </td>
                ))}
                {editable && (
                  <td>
                    <button type="button" className="btn btn-danger-ghost btn-sm" aria-label={`Xóa dòng ${index + 1}`} onClick={() => onChange(rows.filter((_, k) => k !== index))}>
                      <Trash2 size={13} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {!shown.length && (
              <tr><td className="cm-empty" colSpan={columns.length + 2}>{q ? 'Không tìm thấy dòng nào khớp.' : empty}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {view.length > 0 && (
        <div className="cm-pager">
          <span className="field-hint">{current * pageSize + 1} đến {current * pageSize + shown.length} trong {view.length} dòng</span>
          {pages > 1 && (
            <span className="sample-row">
              <button type="button" className="btn btn-secondary btn-sm" aria-label="Trang trước" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft size={14} /></button>
              <span className="field-hint">Trang {current + 1}/{pages}</span>
              <button type="button" className="btn btn-secondary btn-sm" aria-label="Trang sau" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}><ChevronRight size={14} /></button>
            </span>
          )}
        </div>
      )}
    </div>
  )
}
