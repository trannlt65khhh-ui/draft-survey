import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SHIP, hullHalfBreadth } from '../utils/hullForm'

/** Mép bến ở mạn trái, chừa khe đủ rộng để camera tới sát thước mớn FP / MP / AP */
export const QUAY_EDGE = -22
export const QUAY_TOP = 3.2
const YARD_COLORS = [0xb45309, 0x0369a1, 0xb91c1c, 0x15803d, 0x64748b, 0x1e3a8a]
const toX = (xFromAp) => xFromAp - SHIP.lbp / 2

const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra })

function boxAdder(group) {
  return (l, h, w, material, x, yBottom, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(l, h, w), material)
    mesh.position.set(x, yBottom + h / 2, z)
    group.add(mesh)
    return mesh
  }
}

/**
 * Gộp nhiều khối hộp khác màu thành một lưới duy nhất, để mỗi thiết bị chỉ tốn một lệnh vẽ.
 * box(dài theo X, cao, rộng theo Z, màu, x, y đáy, z, góc nghiêng quanh X)
 * push(hình có index, màu): thêm hình bất kỳ
 */
export function merged(material, draw) {
  const parts = []
  const color = new THREE.Color()
  const push = (geometry, hex) => {
    color.setHex(hex)
    const count = geometry.attributes.position.count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    parts.push(geometry)
  }
  const box = (l, h, w, hex, x, yBottom, z, tilt = 0) => {
    const g = new THREE.BoxGeometry(l, h, w)
    if (tilt) g.rotateX(tilt)
    push(g.translate(x, yBottom + h / 2, z), hex)
  }
  const wheel = (r, w, x, z) =>
    push(new THREE.CylinderGeometry(r, r, w, 14).rotateX(Math.PI / 2).translate(x, r, z), 0x111827)
  draw(box, wheel, push)
  const mesh = new THREE.Mesh(mergeGeometries(parts), material)
  parts.forEach((g) => g.dispose())
  return mesh
}

const STEEL = 0x1d4ed8
const DARK = 0x475569
const YELLOW = 0xfacc15
const LANE_QUAY = QUAY_EDGE - 11.5 // làn xe dưới chân cẩu bờ
const LANE_BACK = QUAY_EDGE - 34 // làn xe sau cẩu bờ
const LANE_AISLE = QUAY_EDGE - 57.8 // làn xe giữa hai dãy bãi
const LANE_REAR = QUAY_EDGE - 81 // làn xe trước nhà kho

/** Cẩu bờ STS: cần vươn ngang qua tàu, cao hơn cột buồm; xe con mang container chạy dọc cần */
function buildCrane(x, material, containerColor) {
  const front = QUAY_EDGE - 3
  const back = front - 18
  const boomY = 45
  const crane = merged(material, (box) => {
    for (const z of [front, back]) {
      for (const dx of [-8, 8]) box(1.4, boomY - QUAY_TOP, 1.4, STEEL, dx, QUAY_TOP, z)
      box(17, 1.4, 1.2, STEEL, 0, boomY - 1.5, z)
      box(20, 1.3, 2, DARK, 0, QUAY_TOP, z) // dầm chân chạy dọc ray, chừa lối cho xe
    }
    for (const dx of [-8, 8]) {
      box(1.1, 1.3, 18, STEEL, dx, 17, (front + back) / 2)
      box(1.2, 16, 1.2, STEEL, dx / 2, boomY, front)
    }
    box(9, 1, 1.2, STEEL, 0, boomY + 15.5, front)
    // Cần và dây chằng từ đỉnh tháp ra đầu cần
    const stay = Math.hypot(15.5, 40)
    for (const dx of [-2.6, 2.6]) {
      box(0.9, 1.6, 74, STEEL, dx, boomY, -19)
      box(0.3, 0.3, stay, STEEL, dx, boomY + 8.35, front + 20, Math.atan2(15.5, 40))
    }
    box(7, 4, 9, DARK, 0, boomY + 1.6, back - 2)
  })
  crane.position.x = x

  const trolley = merged(material, (box) => {
    box(5.6, 1, 3.4, DARK, 0, boomY - 1, 0)
    box(2.2, 2.2, 2.2, 0xe2e8f0, 3.6, boomY - 3.4, 2.4)
  })
  const load = merged(material, (box) => {
    box(12.4, 0.35, 2.5, YELLOW, 0, 2.6, 0)
    box(12.19, 2.59, 2.44, containerColor, 0, 0, 0)
  })
  // Bốn sợi cáp cao 1 m, kéo dài theo độ cao của container
  const ropes = merged(material, (box) => {
    for (const dx of [-1.8, 1.8]) for (const dz of [-0.8, 0.8]) box(0.14, 1, 0.14, 0x1f2937, dx, -0.5, dz)
  })
  crane.add(trolley, load, ropes)

  // Một chu kỳ: hạ trên làn xe, nâng, chạy ra tàu, hạ xuống trên hàng, rồi quay về
  const update = (t) => {
    const p = (t % 40) / 40
    const ease = (from, to) => {
      const k = Math.max(0, Math.min(1, (p - from) / (to - from)))
      return k * k * (3 - 2 * k)
    }
    const out = ease(0.2, 0.42) - ease(0.7, 0.92)
    const z = LANE_QUAY + (2 - LANE_QUAY) * out
    const low = 1 - ease(0.04, 0.2) + ease(0.92, 1)
    const overShip = ease(0.42, 0.52) - ease(0.6, 0.7)
    const y = 37 - (37 - QUAY_TOP - 7) * low - 5 * overShip
    trolley.position.z = z
    load.position.set(0, y, z)
    ropes.position.set(0, (y + 2.9 + boomY - 1) / 2, z)
    ropes.scale.y = boomY - 1 - y - 2.9
  }
  return { mesh: crane, update }
}

/** Cẩu bãi RTG bánh lốp, chạy dọc theo dãy container */
function buildYardCrane(material, z, span) {
  const mesh = merged(material, (box, wheel) => {
    for (const s of [-1, 1]) {
      for (const dx of [-5, 5]) {
        box(0.8, 17, 0.8, 0xf59e0b, dx, 1.2, (s * span) / 2)
        wheel(0.8, 0.9, dx - 1.1, (s * span) / 2)
        wheel(0.8, 0.9, dx + 1.1, (s * span) / 2)
      }
      box(12.5, 0.9, 1, 0xf59e0b, 0, 1.2, (s * span) / 2)
    }
    for (const dx of [-5, 5]) box(0.9, 1.4, span + 1.4, 0xf59e0b, dx, 18, 0)
    box(10, 1.2, 3, DARK, 0, 19.4, 1.5)
    box(2, 2.1, 2, 0xe2e8f0, 3.5, 15.6, 2.5)
    for (const dx of [-3, 3]) box(0.12, 4, 0.12, 0x1f2937, dx, 14, 0)
    box(12.3, 0.35, 2.5, YELLOW, 0, 13.7, 0)
  })
  mesh.position.set(0, QUAY_TOP, z)
  return mesh
}

/** Xe đầu kéo và rơ-moóc, đầu xe hướng +X, tâm ở giữa xe */
function drawTruck(box, wheel, cab, cargo) {
  box(2.3, 2.5, 2.45, cab, 6.7, 0.7, 0)
  box(0.08, 0.95, 2.1, 0x0c4a6e, 7.88, 1.9, 0)
  for (const s of [-1, 1]) box(1, 0.8, 0.05, 0x0c4a6e, 7, 2, s * 1.24)
  box(3.4, 0.45, 1.1, 0x1f2937, 4.4, 0.65, 0)
  box(12.6, 0.3, 2.3, 0x334155, -1.6, 1.15, 0)
  for (const s of [-1, 1]) for (const x of [6.9, 4.1, 2.9, -4.4, -5.6, -6.8]) wheel(0.5, 0.35, x, s * 1.02)
  if (cargo) box(12.19, 2.59, 2.44, cargo, -1.6, 1.45, 0)
}

/** Quãng đường s trên vòng chạy hình chữ nhật bo góc: trả về [x, z, hướng quay] */
function onCircuit(s, halfX, zNear, zFar, r = 8) {
  const straightX = 2 * (halfX - r)
  const straightZ = zNear - zFar - 2 * r
  const arc = (Math.PI * r) / 2
  const sides = [straightX, straightZ, straightX, straightZ]
  const total = 2 * (straightX + straightZ) + 4 * arc
  let left = ((s % total) + total) % total
  let x = -halfX + r
  let z = zNear
  let heading = 0 // 0: chạy về +X; quay dần về phía bãi (-Z)
  for (const side of sides) {
    const run = Math.min(left, side)
    x += Math.cos(heading) * run
    z -= Math.sin(heading) * run
    left -= run
    if (left <= 0) break
    const turn = Math.min(left, arc) / r
    x += r * (Math.sin(heading + turn) - Math.sin(heading))
    z += r * (Math.cos(heading + turn) - Math.cos(heading))
    heading += turn
    left -= turn * r
    if (left <= 0) break
  }
  return [x, z, heading, total]
}

export function buildQuay() {
  const group = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })

  // Phần đứng yên
  group.add(
    merged(material, (box) => {
      box(460, 16, 140, 0xa8adb3, 0, QUAY_TOP - 16, QUAY_EDGE - 70)
      box(460, 0.3, 0.5, YELLOW, 0, QUAY_TOP, QUAY_EDGE - 0.4)
      for (let x = -140; x <= 140; x += 14) {
        box(1.6, 2.6, 0.7, 0x1f2937, x, 0.2, QUAY_EDGE + 0.35)
        box(0.7, 0.8, 0.7, 0x1f2937, x + 5, QUAY_TOP, QUAY_EDGE - 1.4)
      }
      // Ray cẩu, mặt đường và vạch kẻ
      for (const z of [QUAY_EDGE - 3, QUAY_EDGE - 21]) box(400, 0.08, 0.25, 0x334155, 0, QUAY_TOP, z)
      for (const z of [LANE_QUAY, LANE_BACK, LANE_AISLE, LANE_REAR]) {
        box(370, 0.12, 4.6, 0x6b7280, 0, QUAY_TOP, z)
        for (let x = -176; x <= 176; x += 16) for (const s of [-1, 1]) box(6, 0.18, 0.25, 0xf8fafc, x, QUAY_TOP + 0.12, z + s * 2.1)
      }
      // Nhà kho có cửa cuốn, xe đỗ ở cửa kho
      for (const x of [-130, 0, 130]) {
        box(70, 11, 26, 0xe2e8f0, x, QUAY_TOP, QUAY_EDGE - 112)
        box(72, 1.4, 28, DARK, x, QUAY_TOP + 11, QUAY_EDGE - 112)
        for (let d = -24; d <= 24; d += 12) box(6, 6, 0.2, 0x64748b, x + d, QUAY_TOP, QUAY_EDGE - 98.9)
      }
      // Cột đèn pha
      for (const [x, z] of [[-120, -27.5], [-62, -27.5], [104, -27.5], [150, -27.5], [-66, -94], [66, -94]]) {
        box(0.7, 27, 0.7, 0x94a3b8, x, QUAY_TOP, QUAY_EDGE + z)
        box(5, 0.9, 1.4, 0xf8fafc, x, QUAY_TOP + 27, QUAY_EDGE + z)
      }
      // Xe nâng container (reach stacker) và xe nâng hàng, đỗ trước kho
      for (const [x, cargo] of [[38, 0x15803d], [-88, 0xb91c1c]]) {
        const z = QUAY_EDGE - 95
        box(7, 1.6, 3.2, 0xdc2626, x, QUAY_TOP + 0.7, z)
        box(2, 1.9, 1.8, 0x0c4a6e, x - 1, QUAY_TOP + 2.3, z)
        box(1, 1, 9.5, 0xdc2626, x, QUAY_TOP + 4.6, z + 3, -0.3)
        box(12.3, 0.4, 2.5, YELLOW, x, QUAY_TOP + 6.9, z + 7.2)
        box(12.19, 2.59, 2.44, cargo, x, QUAY_TOP + 4.3, z + 7.2)
        for (const s of [-1, 1]) for (const dx of [-2.2, 2.2]) box(1.5, 1.5, 0.7, 0x111827, x + dx, QUAY_TOP, z + s * 1.5)
      }
      for (const x of [-16, -8, 84]) {
        const z = QUAY_EDGE - 91
        box(2.4, 1, 1.3, 0xf59e0b, x, QUAY_TOP + 0.35, z)
        box(1.2, 0.12, 1.2, 0x1f2937, x - 0.3, QUAY_TOP + 2.3, z)
        for (const s of [-1, 1]) box(0.1, 1.1, 0.1, 0x1f2937, x + 0.2, QUAY_TOP + 1.3, z + s * 0.5)
        box(0.15, 2.8, 1, 0x1f2937, x + 1.3, QUAY_TOP + 0.1, z)
        box(1.1, 0.9, 1.1, 0xb08968, x + 2, QUAY_TOP + 0.3, z)
      }
      // Công nhân áo phản quang
      for (const [x, z, vest] of [[-36, -6, 0xf97316], [-34.5, -6.6, 0xeab308], [14, -5.5, 0xf97316], [47, -6, 0xeab308], [49, -5.4, 0xf97316], [80, -7, 0xeab308], [-12, -88, 0xf97316], [32, -86, 0xeab308]]) {
        box(0.4, 0.85, 0.24, 0x1e3a5f, x, QUAY_TOP, QUAY_EDGE + z)
        box(0.5, 0.65, 0.3, vest, x, QUAY_TOP + 0.85, QUAY_EDGE + z)
        box(0.25, 0.28, 0.25, 0xd9a06f, x, QUAY_TOP + 1.5, QUAY_EDGE + z)
        box(0.32, 0.14, 0.32, 0xf8fafc, x, QUAY_TOP + 1.76, QUAY_EDGE + z)
      }
    })
  )

  // Bãi container phía sau cẩu
  const stacks = []
  for (let bx = -10; bx <= 10; bx++) {
    if (bx % 5 === 0) continue
    for (let row = 0; row < 8; row++) {
      const height = 2 + ((bx * 7 + row * 5 + 100) % 3)
      for (let tier = 0; tier < height; tier++) {
        stacks.push([bx * 13.2, QUAY_TOP + 1.3 + tier * 2.62, QUAY_EDGE - 42 - row * 2.7 - (row > 3 ? 12 : 0), Math.abs(bx * 3 + row * 5 + tier * 7)])
      }
    }
  }
  const yard = new THREE.InstancedMesh(new THREE.BoxGeometry(12.19, 2.59, 2.44), std(0xffffff), stacks.length)
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  stacks.forEach(([x, y, z, k], i) => {
    yard.setMatrixAt(i, m.makeTranslation(x, y, z))
    yard.setColorAt(i, c.setHex(YARD_COLORS[k % YARD_COLORS.length]))
  })
  group.add(yard)

  // Phần chuyển động
  const cranes = [-22, 28, 66].map((x, i) => buildCrane(x, material, YARD_COLORS[(i * 2 + 1) % YARD_COLORS.length]))
  cranes.forEach((x) => group.add(x.mesh))

  const yardCranes = [
    [QUAY_EDGE - 46, 14.4, -90],
    [QUAY_EDGE - 46, 14.4, 40],
    [QUAY_EDGE - 69, 14.4, -35],
    [QUAY_EDGE - 69, 14.4, 95],
  ].map(([z, span, x0]) => {
    const mesh = buildYardCrane(material, z, span)
    group.add(mesh)
    return { mesh, x0 }
  })

  const looks = [
    [0xf8fafc, 0xb91c1c],
    [0xdc2626, 0x0369a1],
    [0xfacc15, 0x15803d],
    [0x0ea5e9, 0xb45309],
    [0xf8fafc, null],
  ].map(([cab, cargo]) => merged(material, (box, wheel) => drawTruck(box, wheel, cab, cargo)).geometry)
  const trucks = []
  for (const [count, halfX, zNear, zFar, speed] of [
    [7, 178, LANE_QUAY, LANE_BACK, 6],
    [5, 150, LANE_AISLE, LANE_REAR, 5],
  ]) {
    const total = onCircuit(0, halfX, zNear, zFar)[3]
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(looks[trucks.length % looks.length], material)
      mesh.position.y = QUAY_TOP + 0.12
      group.add(mesh)
      trucks.push({ mesh, start: ((i + 0.35) * total) / count, halfX, zNear, zFar, speed })
    }
  }

  const update = (t) => {
    cranes.forEach((x, i) => x.update(t + i * 13))
    yardCranes.forEach(({ mesh, x0 }, i) => (mesh.position.x = x0 + 16 * Math.sin(t * 0.07 + i * 1.7)))
    for (const k of trucks) {
      const [x, z, heading] = onCircuit(k.start + t * k.speed, k.halfX, k.zNear, k.zFar)
      k.mesh.position.x = x
      k.mesh.position.z = z
      k.mesh.rotation.y = heading
    }
  }
  update(0)
  return { group, update }
}
/** Người cao khoảng 1.8 m, chân ở gốc tọa độ, mặt hướng +Z */
function buildPerson({ shirt, trousers, hat, hatIsCap, vest }) {
  const g = new THREE.Group()
  const box = boxAdder(g)
  const skin = std(0xd9a06f)
  const top = std(shirt)
  const legs = std(trousers)
  for (const s of [-1, 1]) {
    box(0.17, 0.85, 0.2, legs, s * 0.11, 0, 0)
    const arm = box(0.12, 0.58, 0.14, top, s * 0.31, 0.85, 0.12)
    arm.rotation.x = -0.75
  }
  box(0.46, 0.62, 0.26, top, 0, 0.85, 0)
  if (vest) {
    box(0.48, 0.07, 0.28, std(0xf8fafc), 0, 1.0, 0)
    box(0.48, 0.07, 0.28, std(0xf8fafc), 0, 1.22, 0)
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), skin)
  head.position.y = 1.62
  g.add(head)
  const hatMaterial = std(hat)
  const crown = new THREE.Mesh(
    hatIsCap ? new THREE.CylinderGeometry(0.18, 0.14, 0.1, 20) : new THREE.SphereGeometry(0.165, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    hatMaterial
  )
  crown.position.y = hatIsCap ? 1.76 : 1.65
  g.add(crown)
  box(0.24, 0.02, 0.14, hatIsCap ? std(0x0f172a) : hatMaterial, 0, hatIsCap ? 1.69 : 1.65, 0.16)
  return g
}

/** Giám định viên: áo phản quang, mũ bảo hộ, cầm bảng ghi; đứng trên xuồng hoặc trên bến */
export function buildSurveyor() {
  const group = new THREE.Group()
  const person = buildPerson({ shirt: 0xf97316, trousers: 0x1e3a5f, hat: 0xf8fafc, vest: true })
  boxAdder(person)(0.3, 0.4, 0.03, std(0xffffff), 0, 1.02, 0.42).rotation.x = -0.6

  const boat = new THREE.Group()
  const hull = std(0xdc2626)
  const inside = std(0xe5e7eb)
  const box = boxAdder(boat)
  box(5, 0.25, 1.9, inside, 0, 0.05, 0)
  for (const s of [-1, 1]) box(5.2, 0.8, 0.16, hull, 0, -0.2, s * 0.95)
  box(0.16, 0.8, 1.9, hull, -2.6, -0.2, 0)
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(1.03, 1.03, 0.8, 24, 1, false, 0, Math.PI), hull)
  bow.position.set(2.6, 0.2, 0)
  boat.add(bow)
  box(0.4, 0.9, 0.4, std(0x111827), -2.85, 0, 0)
  group.add(person, boat)

  /** Đưa giám định viên tới gần một thước mớn. Trả về { side, onQuay } */
  const place = ({ key, x, side }, draft, hasQuay) => {
    const onQuay = side < 0 && hasQuay
    boat.visible = !onQuay
    // Đứng lệch về phía giữa tàu để không che thước khi camera tới sát
    const at = onQuay ? x : x + (key[0] === 'f' ? -8 : 8)
    const reach = Math.max(...[-3, 0, 3].map((d) => hullHalfBreadth(at + d, draft)))
    group.position.set(toX(at), 0, onQuay ? QUAY_EDGE - 1.2 : side * (reach + 2.6))
    person.position.y = onQuay ? QUAY_TOP : 0.3
    person.rotation.y = side > 0 ? Math.PI : 0
    return { side, onQuay }
  }
  return { group, person, place }
}

/** Thuyền trưởng: sơ mi trắng, mũ kê-pi, đứng ở cánh gà trước buồng lái (gắn vào nhóm tàu) */
export function buildCaptain() {
  const group = new THREE.Group()
  const deckY = SHIP.depth + 18.6
  const platform = std(0xf1f5f9)
  const rail = std(0xcbd5e1)
  const box = boxAdder(group)
  for (const s of [-1, 1]) {
    box(3.6, 0.2, 5, platform, toX(35.6), deckY - 0.2, s * 12.4)
    box(0.07, 0.07, 5, rail, toX(37.3), deckY + 1, s * 12.4)
    box(3.4, 0.07, 0.07, rail, toX(35.6), deckY + 1, s * 14.85)
    for (const z of [10, 12.4, 14.85]) box(0.07, 1, 0.07, rail, toX(37.3), deckY, s * z)
  }
  const person = buildPerson({ shirt: 0xffffff, trousers: 0x0f172a, hat: 0xffffff, hatIsCap: true })
  group.add(person)
  const place = (side) => {
    person.position.set(toX(36), deckY, side * 13)
    person.rotation.y = side > 0 ? 0.7 : Math.PI - 0.7
  }
  place(1)
  return { group, person, place }
}
