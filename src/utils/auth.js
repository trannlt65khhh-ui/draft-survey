/**
 * Quản lý tài khoản cục bộ trên trình duyệt (localStorage / sessionStorage).
 * Dùng để phân biệt hồ sơ học viên / giám định viên trong bản mô phỏng tĩnh;
 * mật khẩu được băm SHA-256 kèm salt ngẫu nhiên (không lưu mật khẩu thuần).
 */

const USERS_KEY = 'draft_survey_pro_users_v1'
const SESSION_KEY = 'draft_survey_pro_session_v1'

export const ROLE_LABELS = {
  student: 'Học viên',
  surveyor: 'Giám định viên',
  instructor: 'Giảng viên',
}

function bytesToHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomSalt() {
  const arr = new Uint8Array(16)
  crypto.getRandomValues(arr)
  return bytesToHex(arr)
}

async function hashPassword(password, salt) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Trình duyệt không hỗ trợ mã hóa Web Crypto (hãy mở bằng HTTPS hoặc localhost).')
  }
  const data = new TextEncoder().encode(`${salt}:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return bytesToHex(new Uint8Array(digest))
}

function loadUsers() {
  try {
    const raw = localStorage.getItem(USERS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveUsers(users) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users))
  } catch {
    throw new Error('Không thể lưu tài khoản: bộ nhớ trình duyệt đã đầy hoặc bị chặn.')
  }
}

function sanitizeUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: ROLE_LABELS[u.role] ? u.role : 'student',
    createdAt: u.createdAt,
  }
}

function saveSession(user, remember) {
  const payload = JSON.stringify({ userId: user.id, user: sanitizeUser(user), loginAt: new Date().toISOString() })
  try {
    if (remember) {
      localStorage.setItem(SESSION_KEY, payload)
      sessionStorage.removeItem(SESSION_KEY)
    } else {
      sessionStorage.setItem(SESSION_KEY, payload)
      localStorage.removeItem(SESSION_KEY)
    }
  } catch {
    // Nếu storage bị chặn, phiên vẫn giữ trong state React hiện tại
  }
}

export function loadSession() {
  for (const store of [sessionStorage, localStorage]) {
    try {
      const raw = store.getItem(SESSION_KEY)
      if (!raw) continue
      const parsed = JSON.parse(raw)
      if (parsed?.user?.email && parsed?.user?.name) {
        return sanitizeUser(parsed.user)
      }
    } catch {
      // ignore corrupted storage
    }
  }
  return null
}

export function logoutUser() {
  try {
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // ignore storage errors
  }
}

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase()
}

export async function registerUser({ name, email, role = 'student', password, remember = true }) {
  const cleanName = String(name ?? '').trim()
  const cleanEmail = normalizeEmail(email)
  if (cleanName.length < 2) throw new Error('Vui lòng nhập họ tên (ít nhất 2 ký tự).')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error('Email không hợp lệ.')
  if (String(password ?? '').length < 6) throw new Error('Mật khẩu cần ít nhất 6 ký tự.')

  const users = loadUsers()
  if (users.some((u) => u.email === cleanEmail)) {
    throw new Error('Email này đã được đăng ký trên trình duyệt. Hãy chuyển sang tab Đăng nhập.')
  }

  const salt = randomSalt()
  const passwordHash = await hashPassword(password, salt)
  const user = {
    id: `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    email: cleanEmail,
    role: ROLE_LABELS[role] ? role : 'student',
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  }
  saveUsers([...users, user])
  saveSession(user, remember)
  return sanitizeUser(user)
}

export async function loginUser({ email, password, remember = true }) {
  const cleanEmail = normalizeEmail(email)
  if (!cleanEmail || !password) throw new Error('Vui lòng nhập đầy đủ email và mật khẩu.')

  const users = loadUsers()
  const found = users.find((u) => u.email === cleanEmail)
  if (!found) {
    throw new Error('Không tìm thấy tài khoản với email này trên trình duyệt. Hãy đăng ký trước.')
  }

  const hash = await hashPassword(password, found.salt)
  if (hash !== found.passwordHash) {
    throw new Error('Mật khẩu không đúng.')
  }

  saveSession(found, remember)
  return sanitizeUser(found)
}

export function initialsOf(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
