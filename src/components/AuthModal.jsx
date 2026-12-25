import { useEffect, useState } from 'react'
import { Anchor, CheckCircle2, Eye, EyeOff, Info, LogIn, LogOut, UserCheck, UserPlus, X } from 'lucide-react'
import { ROLE_LABELS, initialsOf, loginUser, registerUser } from '../utils/auth'

export default function AuthModal({ open, user, onClose, onAuthSuccess, onLogout, onApplySurveyor }) {
  const [tab, setTab] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('student')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [applied, setApplied] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const resetForm = () => {
    setError('')
    setApplied(false)
    setPassword('')
    setConfirmPassword('')
  }

  const switchTab = (next) => {
    setTab(next)
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (tab === 'register' && password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.')
      return
    }
    setBusy(true)
    try {
      const account =
        tab === 'login'
          ? await loginUser({ email, password, remember })
          : await registerUser({ name, email, role, password, remember })
      resetForm()
      onAuthSuccess(account)
    } catch (err) {
      setError(err?.message || 'Đã xảy ra lỗi. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="auth-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
        <div className="auth-head">
          <div className="auth-brand">
            <div className="auth-brand-icon">
              <Anchor size={18} />
            </div>
            <div>
              <h2 id="auth-modal-title" className="auth-title">
                {user ? 'Tài khoản của bạn' : tab === 'login' ? 'Đăng nhập DraftSurvey Pro' : 'Tạo tài khoản mới'}
              </h2>
              <div className="auth-sub">Mô phỏng Khảo sát Mớn nước</div>
            </div>
          </div>
          <button type="button" className="auth-close" onClick={onClose} aria-label="Đóng cửa sổ đăng nhập">
            <X size={18} />
          </button>
        </div>

        {user ? (
          <div className="auth-body">
            <div className="auth-profile">
              <div className="auth-avatar lg">{initialsOf(user.name)}</div>
              <div style={{ minWidth: 0 }}>
                <div className="auth-profile-name">{user.name}</div>
                <div className="auth-profile-email">{user.email}</div>
                <span className="badge badge-teal" style={{ marginTop: 6 }}>
                  {ROLE_LABELS[user.role] || 'Học viên'}
                </span>
              </div>
            </div>

            {applied && (
              <div className="alert alert-success" role="status">
                <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                <span>Đã điền “{user.name}” vào mục Giám định viên.</span>
              </div>
            )}

            <div className="auth-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onApplySurveyor(user.name)
                  setApplied(true)
                }}
              >
                <UserCheck size={15} /> Điền tên vào Giám định viên
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  resetForm()
                  onLogout()
                }}
              >
                <LogOut size={15} /> Đăng xuất
              </button>
            </div>

            <div className="auth-note">
              <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>Tài khoản được lưu cục bộ trên trình duyệt này (chưa đồng bộ máy chủ).</span>
            </div>
          </div>
        ) : (
          <div className="auth-body">
            <div className="seg-tabs" style={{ width: '100%' }}>
              <button
                type="button"
                className={`seg-tab ${tab === 'login' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => switchTab('login')}
              >
                <LogIn size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} /> Đăng nhập
              </button>
              <button
                type="button"
                className={`seg-tab ${tab === 'register' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => switchTab('register')}
              >
                <UserPlus size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} /> Đăng ký
              </button>
            </div>

            {error && (
              <div className="alert alert-danger" role="alert">
                <span>{error}</span>
              </div>
            )}

            <form className="stack-md" style={{ gap: 12 }} onSubmit={handleSubmit}>
              {tab === 'register' && (
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="auth-name">Họ và tên</label>
                    <input
                      id="auth-name"
                      className="input"
                      type="text"
                      autoComplete="name"
                      placeholder="VD: Nguyễn Minh Quân"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="auth-role">Vai trò</label>
                    <select id="auth-role" className="select" value={role} onChange={(e) => setRole(e.target.value)}>
                      {Object.entries(ROLE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder="ten@congty.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="auth-password">Mật khẩu</label>
                <div className="auth-pass-wrap">
                  <input
                    id="auth-password"
                    className="input"
                    type={showPass ? 'text' : 'password'}
                    autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    placeholder={tab === 'register' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{ paddingRight: 38 }}
                    required
                  />
                  <button
                    type="button"
                    className="auth-pass-toggle"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label={showPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {tab === 'register' && (
                <div className="field">
                  <label htmlFor="auth-confirm">Xác nhận mật khẩu</label>
                  <input
                    id="auth-confirm"
                    className="input"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Nhập lại mật khẩu"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
              )}

              <label className="auth-remember">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                <span>Ghi nhớ đăng nhập trên trình duyệt này</span>
              </label>

              <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '10px 14px' }} disabled={busy}>
                {busy ? 'Đang xử lý…' : tab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </button>
            </form>

            <button type="button" className="btn btn-secondary btn-sm" style={{ width: '100%' }} onClick={onClose}>
              Tiếp tục không đăng nhập
            </button>

            <div className="auth-note">
              <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Tài khoản lưu cục bộ trên trình duyệt (mật khẩu băm SHA-256) để luyện tập và phân biệt hồ sơ; chưa đồng bộ máy chủ.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
