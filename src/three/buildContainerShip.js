import * as THREE from 'three'
import { BULB, SHIP, hullAftEnd, hullFwdEnd, hullHalfBreadth, outerHalfBreadth } from '../utils/hullForm'

/**
 * Hệ tọa độ của nhóm tàu: X về mũi (gốc ở giữa tàu), Y lên trên (gốc ở ky), Z về mạn phải.
 */
export const MARK_MIN = 2
export const MARK_MAX = 12
const toX = (xFromAp) => xFromAp - SHIP.lbp / 2
const BOOT_TOP = 9.8 // ranh giới sơn chống hà
const CONTAINER_COLORS = [0xb45309, 0x0369a1, 0xb91c1c, 0x15803d, 0x64748b, 0xd97706, 0x1e3a8a]

function buildHullGeometry() {
  const nx = 240
  const zs = []
  for (let i = 0; i <= 60; i++) zs.push((SHIP.depth * i) / 60)
  // Nhân đôi mức sơn để ranh giới đỏ / xanh sắc nét
  zs.push(BOOT_TOP - 0.001, BOOT_TOP + 0.001)
  zs.sort((a, b) => a - b)

  const positions = []
  const colors = []
  const indices = []
  const red = new THREE.Color(0x8f1d1d)
  const navy = new THREE.Color(0x16304f)
  const cols = nx + 1

  for (const side of [-1, 1]) {
    for (const z of zs) {
      const a = hullAftEnd(z)
      const f = hullFwdEnd(z)
      const c = z < BOOT_TOP ? red : navy
      for (let i = 0; i <= nx; i++) {
        const x = a + ((f - a) * i) / nx
        positions.push(toX(x), z, side * hullHalfBreadth(x, z))
        colors.push(c.r, c.g, c.b)
      }
    }
  }
  const sideCount = cols * zs.length
  const quad = (a, b, c, d, flip) => (flip ? indices.push(a, c, b, b, c, d) : indices.push(a, b, c, b, d, c))
  for (let s = 0; s < 2; s++) {
    for (let j = 0; j < zs.length - 1; j++) {
      for (let i = 0; i < nx; i++) {
        const a = s * sideCount + j * cols + i
        quad(a, a + 1, a + cols, a + cols + 1, s === 0)
      }
    }
  }
  // Đáy và boong nối hai mạn; vách đuôi (transom) nối ở đầu lái
  const top = (zs.length - 1) * cols
  for (let i = 0; i < nx; i++) {
    quad(i, i + 1, sideCount + i, sideCount + i + 1, false)
    quad(top + i, top + i + 1, sideCount + top + i, sideCount + top + i + 1, true)
  }
  for (let j = 0; j < zs.length - 1; j++) {
    quad(j * cols, (j + 1) * cols, sideCount + j * cols, sideCount + (j + 1) * cols, false)
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

/** Dải thước mớn hệ mét: chữ số cao 10 cm, chân chữ số là giá trị đọc, cách nhau 20 cm */
function drawMarkTexture(offset) {
  const pxPerM = 400
  const canvas = document.createElement('canvas')
  canvas.width = 256 // 0.64 m
  canvas.height = (MARK_MAX - MARK_MIN + 0.2) * pxPerM
  const ctx = canvas.getContext('2d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ffffff'
  const yOf = (d) => canvas.height - (d - MARK_MIN) * pxPerM
  // cap-height của Arial khoảng 0.716 em nên cỡ chữ 56px cho chữ số cao 40px = 10 cm
  ctx.font = 'bold 56px Arial, sans-serif'
  for (let s = Math.round(MARK_MIN * 5); s <= Math.round(MARK_MAX * 5); s++) {
    const dm = s * 2 + offset * 10
    if (dm < 0) continue
    const isMeter = dm % 10 === 0
    ctx.fillText(isMeter ? `${dm / 10}M` : String(dm % 10), 128, yOf(s / 5))
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function buildMarkGeometry(xFromAp, side) {
  const halfW = 0.32
  const top = MARK_MAX + 0.2
  const n = 120
  const positions = []
  const uvs = []
  const indices = []
  for (let i = 0; i <= n; i++) {
    const z = MARK_MIN + ((top - MARK_MIN) * i) / n
    // u chạy từ trái sang phải khi nhìn từ ngoài mạn vào, để chữ số không bị ngược
    for (const u of [0, 1]) {
      const x = xFromAp + (u - 0.5) * 2 * halfW * side
      positions.push(toX(x), z, side * (outerHalfBreadth(x, z) + 0.05))
      uvs.push(u, (z - MARK_MIN) / (top - MARK_MIN))
    }
    if (i < n) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  return g
}

function buildContainers() {
  const boxes = []
  for (let tier = 0; tier < 5; tier++) {
    for (let bay = 0; bay < 9; bay++) {
      const x = 50.5 + bay * 13.9 + 6.1
      if (bay > 6 && tier > 3) continue // giữ tầm nhìn từ buồng lái
      const reach = Math.min(hullHalfBreadth(x - 6.1, SHIP.depth), hullHalfBreadth(x + 6.1, SHIP.depth))
      const rows = Math.floor((reach * 2) / 2.5)
      for (let r = 0; r < rows; r++) {
        boxes.push({ tier, x: toX(x), y: SHIP.depth + 1.4 + tier * 2.62 + 1.3, z: (r - (rows - 1) / 2) * 2.5, k: tier * 7 + bay * 3 + r * 5 })
      }
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(12.19, 2.59, 2.44),
    new THREE.MeshStandardMaterial({ roughness: 0.75 }),
    boxes.length
  )
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  boxes.forEach((b, i) => {
    mesh.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z))
    mesh.setColorAt(i, c.setHex(CONTAINER_COLORS[(b.k * 11) % CONTAINER_COLORS.length]))
  })
  // boxes xếp theo tầng, nên đổi mesh.count là đổi số tầng nhìn thấy
  const countForTiers = (tiers) => boxes.filter((b) => b.tier < tiers).length
  return { mesh, countForTiers }
}

/**
 * stations: [{ key, x (m từ AP), side: -1 trái | +1 phải }]
 * markOffset: số mét cộng thêm vào chữ số trên thước, để tàu có mớn ngoài 2-12 m vẫn đọc đúng trên thân tàu minh họa
 */
export function buildContainerShip(stations, markOffset = 0) {
  const group = new THREE.Group()
  const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra })
  const add = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }
  const box = (l, h, w, material, xFromAp, yBottom, z = 0) =>
    add(new THREE.BoxGeometry(l, h, w), material, toX(xFromAp), yBottom + h / 2, z)

  group.add(
    new THREE.Mesh(
      buildHullGeometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })
    )
  )

  const redPaint = std(0x8f1d1d)
  const white = std(0xf1f5f9)
  const dark = std(0x1e293b)
  const deck = std(0x7c3a2d)
  const glass = std(0x0c4a6e, { roughness: 0.2 })
  const orange = std(0xf97316)
  const bronze = std(0xb7791f, { metalness: 0.6, roughness: 0.35 })
  const D = SHIP.depth

  const bulb = add(new THREE.SphereGeometry(1, 32, 24), redPaint, toX(BULB.x), BULB.z, 0)
  bulb.scale.set(BULB.rx, BULB.rz, BULB.ry)

  // Miệng hầm và nắp hầm
  for (let bay = 0; bay < 9; bay++) {
    const x = 50.5 + bay * 13.9 + 6.1
    const w = 2 * Math.min(hullHalfBreadth(x + 6.1, D), hullHalfBreadth(x - 6.1, D)) - 1.2
    box(12.6, 1.4, w, deck, x, D)
  }
  // Mạn chắn sóng mũi
  box(14, 0.5, 11, deck, 187, D)
  box(0.5, 3, 15, white, 179.5, D)
  box(0.5, 9, 0.5, white, 192, D)

  // Cabin, buồng lái, ống khói
  box(14, 18.6, 25, white, 27, D)
  for (let i = 0; i < 6; i++) {
    box(0.12, 1, 21, glass, 34.06, D + 1.6 + i * 2.9)
    for (const s of [-1, 1]) box(11, 1, 0.12, glass, 27, D + 1.6 + i * 2.9, s * 12.55)
  }
  box(11, 3, SHIP.breadth, white, 27.5, D + 18.6)
  box(0.15, 1.5, SHIP.breadth - 1.5, glass, 33.06, D + 19.7)
  box(0.7, 7, 0.7, white, 26, D + 21.6)
  box(0.5, 0.4, 5, white, 26, D + 26.5)
  box(7, 14, 8, dark, 13.5, D)
  box(7.1, 2.4, 8.1, std(0x0ea5e9), 13.5, D + 10.5)
  for (const s of [-1, 1]) box(8, 2.4, 2.6, orange, 26, D + 5, s * 13.9)

  // Bánh lái và chân vịt
  box(3.4, 6.2, 0.6, redPaint, -0.6, 0.6)
  const hub = add(new THREE.SphereGeometry(0.7, 16, 12), bronze, toX(3.6), 3.7, 0)
  hub.scale.set(1.4, 1, 1)
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.5, 1.1), bronze)
    const pivot = new THREE.Group()
    blade.position.y = 1.6
    blade.rotation.y = 0.6
    pivot.add(blade)
    pivot.position.set(toX(3.6), 3.7, 0)
    pivot.rotation.x = (i * Math.PI * 2) / 5
    group.add(pivot)
  }

  const containers = buildContainers()
  group.add(containers.mesh)

  const markMaterial = new THREE.MeshBasicMaterial({
    map: drawMarkTexture(markOffset),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false })
  const marks = {}
  for (const st of stations) {
    const strip = new THREE.Mesh(buildMarkGeometry(st.x, st.side), markMaterial)
    strip.renderOrder = 1
    group.add(strip)
    // Vùng bấm rộng hơn thước thật để dễ chọn khi nhìn từ xa
    const hit = new THREE.Mesh(new THREE.BoxGeometry(7, SHIP.depth, 1.5), hitMaterial)
    hit.position.set(toX(st.x), SHIP.depth / 2, st.side * (hullHalfBreadth(st.x, 9) + 0.4))
    hit.userData.stationKey = st.key
    group.add(hit)
    marks[st.key] = { ...st, strip, hit }
  }

  return { group, marks, setDeckTiers: (tiers) => (containers.mesh.count = containers.countForTiers(tiers)) }
}

/**
 * Đặt tư thế tàu theo 6 số đọc rồi dịch từng dải thước vài cm, để mặt nước (y = 0) cắt đúng số đọc ở cả 6 vị trí.
 * Tàu là vật rắn nên không thể vừa chúi, nghiêng vừa võng; phần dư đó nằm ở độ dịch của dải thước.
 */
export function poseShip(ship, drafts, trimScale = 1) {
  const d = (k) => Number(drafts[k]) || 0
  const F = (d('fp') + d('fs')) / 2
  const M = (d('mp') + d('ms')) / 2
  const A = (d('ap') + d('as')) / 2
  const { group, marks } = ship
  const xF = toX(marks.fp.x)
  const xA = toX(marks.ap.x)
  const slope = (A - F) / (xF - xA) // > 0: chúi lái
  const midFromEnds = A + slope * xA
  const heel = ((d('fp') - d('fs')) / (2 * hullHalfBreadth(marks.fp.x, F) || 1) + 2 * ((d('mp') - d('ms')) / SHIP.breadth)) / 3

  const place = (scale) => {
    group.rotation.set(-Math.atan(heel) * scale, 0, Math.atan(slope) * scale)
    group.position.set(0, -(midFromEnds + M) / 2, 0)
    group.updateMatrixWorld(true)
  }
  place(1)
  const v = new THREE.Vector3()
  for (const m of Object.values(marks)) {
    const reading = d(m.key)
    v.set(toX(m.x), reading, m.side * outerHalfBreadth(m.x, reading)).applyMatrix4(group.matrixWorld)
    m.strip.position.y = -v.y / Math.cos(slope)
  }
  if (trimScale !== 1) place(trimScale)
}

/** Vị trí trong không gian của mực nước tại một thước mớn */
export function markWorldPosition(ship, key, reading, target = new THREE.Vector3()) {
  const m = ship.marks[key]
  return target
    .set(toX(m.x), reading + m.strip.position.y, m.side * (outerHalfBreadth(m.x, reading) + 0.05))
    .applyMatrix4(ship.group.matrixWorld)
}

export function disposeObject(root) {
  const seen = new Set()
  root.traverse((o) => {
    o.geometry?.dispose()
    for (const mat of [].concat(o.material || [])) {
      if (seen.has(mat)) continue
      seen.add(mat)
      mat.map?.dispose()
      mat.dispose()
    }
    if (o.isInstancedMesh) o.dispose()
  })
}
