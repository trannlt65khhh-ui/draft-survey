import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { QUAY_EDGE, QUAY_TOP, merged } from './buildPort'

/** Cảnh vật quanh cảng, chỉ để trang trí: đất, đồi, cây, nhà điều hành, tàu lai và phao luồng */

const painted = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
const QUAY_BACK = QUAY_EDGE - 140 // mép sau của bến
export const OFFICE = { x: -207, z: QUAY_EDGE - 62, l: 22, w: 34 }

/** Dãy số giả ngẫu nhiên cố định, để cây luôn mọc đúng một chỗ */
function sequence(seed) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** Vị trí cây: [x, z]. Tránh làn xe, ray cẩu, nhà kho và nhà điều hành */
export function treeSpots() {
  const spots = []
  for (const side of [-1, 1]) {
    for (const x of [43, 54, 78, 89]) for (const z of [-112, -122]) spots.push([side * x, QUAY_EDGE + z])
    for (let z = -44; z >= -126; z -= 13) {
      for (const x of [201, 220]) {
        const spot = [side * x, QUAY_EDGE + z]
        if (Math.abs(spot[0] - OFFICE.x) > OFFICE.l / 2 + 5 || Math.abs(spot[1] - OFFICE.z) > OFFICE.w / 2 + 5) spots.push(spot)
      }
    }
  }
  for (let x = -221; x <= 221; x += 13) spots.push([x, QUAY_BACK + 6])
  const next = sequence(7)
  for (let i = 0; i < 260; i++) spots.push([(next() - 0.5) * 860, QUAY_BACK - 33 - next() * 130])
  return spots
}

const blob = (r, x, y, z) => new THREE.SphereGeometry(r, 9, 7).scale(1, 0.85, 1).translate(x, y, z)

function buildTrees(material) {
  const round = merged(material, (box, wheel, push) => {
    push(new THREE.CylinderGeometry(0.22, 0.38, 4, 7).translate(0, 2, 0), 0x6b4a2f)
    push(blob(2.7, 0, 5.6, 0), 0x4d8b3a)
    push(blob(1.9, 1.6, 4.7, 0.8), 0x3f7a30)
    push(blob(1.9, -1.4, 5, -0.9), 0x5a9a43)
    push(blob(1.6, 0.2, 7.3, 0.2), 0x66a84c)
  }).geometry
  const palm = merged(material, (box, wheel, push) => {
    push(new THREE.CylinderGeometry(0.2, 0.34, 8, 7).translate(0, 4, 0), 0x8a6a4a)
    for (let i = 0; i < 8; i++) {
      // Mỗi tàu lá gồm hai đoạn: vươn ngang rồi rũ xuống
      const turn = (i * Math.PI) / 4
      push(new THREE.BoxGeometry(2, 0.12, 0.7).rotateZ(0.25).translate(1, 8.2, 0).rotateY(turn), 0x5a9a43)
      push(new THREE.BoxGeometry(2, 0.12, 0.55).rotateZ(-0.6).translate(2.7, 7.9, 0).rotateY(turn), 0x4d8b3a)
    }
  }).geometry

  const spots = treeSpots()
  const next = sequence(23)
  const m = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const tint = new THREE.Color()
  return [[round, (i) => i % 4 !== 1], [palm, (i) => i % 4 === 1]].map(([geometry, pick]) => {
    const own = spots.filter((_, i) => pick(i))
    const mesh = new THREE.InstancedMesh(geometry, material, own.length)
    own.forEach(([x, z], i) => {
      const size = 0.95 + next() * 0.5
      turn.setFromAxisAngle(up, next() * Math.PI * 2)
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, QUAY_TOP - 0.1, z), turn, new THREE.Vector3(size, size * (0.9 + next() * 0.3), size)))
      mesh.setColorAt(i, tint.setRGB(0.85 + next() * 0.3, 0.9 + next() * 0.2, 0.8 + next() * 0.2))
    })
    return mesh
  })
}

function starShape(r) {
  const shape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const d = i % 2 ? r * 0.382 : r
    shape[i ? 'lineTo' : 'moveTo'](d * Math.cos(a), d * Math.sin(a))
  }
  return shape
}

/** Đất liền sau bến; gắn vào nhóm bến để cùng ẩn hiện */
export function buildLand() {
  const group = new THREE.Group()
  const material = painted()
  group.add(
    merged(material, (box, wheel, push) => {
      box(1000, 16, 330, 0x7fa365, 0, QUAY_TOP - 16.15, QUAY_BACK - 165)
      box(1000, 0.1, 9, 0x6b7280, 0, QUAY_TOP - 0.15, QUAY_BACK - 24) // đường sau cảng
      box(1000, 0.14, 0.3, 0xf8fafc, 0, QUAY_TOP - 0.15, QUAY_BACK - 24)
      box(444, 2, 0.3, 0xcbd5e1, 0, QUAY_TOP, QUAY_BACK + 0.6) // tường rào
      for (const [x, z, rx, h, rz, hex] of [
        [-360, -260, 150, 48, 70, 0x6f9a62], [-190, -300, 170, 70, 80, 0x628f5b], [10, -270, 150, 42, 65, 0x76a268],
        [180, -310, 180, 82, 85, 0x5d8a58], [370, -265, 150, 52, 70, 0x6f9a62],
      ]) push(new THREE.SphereGeometry(1, 28, 14).scale(rx, h, rz).translate(x, 0, QUAY_BACK + z), hex)

      // Nhà điều hành: ba tầng, mặt kính, mái đua
      const { x, z, l, w } = OFFICE
      box(l, 11, w, 0xf1f5f9, x, QUAY_TOP, z)
      for (let i = 0; i < 3; i++) {
        const y = QUAY_TOP + 1.2 + i * 3.5
        box(l + 0.2, 1.7, w - 3, 0x0c4a6e, x, y, z)
        box(l - 3, 1.7, w + 0.2, 0x0c4a6e, x, y, z)
      }
      box(l + 2, 0.7, w + 2, 0x1d4ed8, x, QUAY_TOP + 11, z)
      box(8, 3.5, 9, 0xe2e8f0, x, QUAY_TOP + 11.7, z)

      // Cột cờ
      const fz = z + w / 2 + 7
      box(1.6, 0.6, 1.6, 0xcbd5e1, x, QUAY_TOP, fz)
      box(0.18, 16, 0.18, 0xe2e8f0, x, QUAY_TOP, fz)
      box(5.4, 3.6, 0.08, 0xda251d, x + 2.8, QUAY_TOP + 12.2, fz)
      for (const s of [-1, 1]) {
        push(new THREE.ShapeGeometry(starShape(1.1)).rotateY(s < 0 ? Math.PI : 0).translate(x + 2.8, QUAY_TOP + 14, fz + s * 0.07), 0xffde00)
      }
    }),
    ...buildTrees(material)
  )
  return group
}

// ---------- Trên mặt nước ----------

/** Khối thân tàu lai nhìn từ trên: đuôi bo tròn, mũi tù. Mũi hướng +X */
function tugSlab(length, width, yBottom, height) {
  const [a, b] = [length / 2, width / 2]
  const s = new THREE.Shape()
  s.moveTo(-a + 2.5, -b)
  s.lineTo(a * 0.35, -b)
  s.bezierCurveTo(a * 0.8, -b, a, -b * 0.45, a, 0)
  s.bezierCurveTo(a, b * 0.45, a * 0.8, b, a * 0.35, b)
  s.lineTo(-a + 2.5, b)
  s.quadraticCurveTo(-a, b, -a, b - 2.5)
  s.lineTo(-a, -b + 2.5)
  s.quadraticCurveTo(-a, -b, -a + 2.5, -b)
  const g = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: 10 })
  return mergeVertices(g.rotateX(-Math.PI / 2).translate(0, yBottom, 0))
}

function buildTug(material, accent) {
  return merged(material, (box, wheel, push) => {
    push(tugSlab(27, 9.4, -2, 2.5), 0x991b1b)
    push(tugSlab(27, 9.4, 0.5, 1.9), 0x111827)
    push(tugSlab(28.2, 10.6, 1.5, 0.65), 0x27272a) // đệm va quanh thân
    push(tugSlab(26, 8.4, 2.4, 0.08), 0x7c3a2d)
    // Mạn chắn sóng và đệm mũi
    for (const s of [-1, 1]) box(17, 0.8, 0.2, 0x111827, -4, 2.4, s * 4.5)
    push(new THREE.CylinderGeometry(1, 1, 5, 14).rotateX(Math.PI / 2).translate(12.7, 2.6, 0), 0x18181b)
    // Cabin, buồng lái nhìn được bốn phía
    box(10, 2.7, 6.6, 0xf8fafc, 0.5, 2.45, 0)
    for (const s of [-1, 1]) for (const x of [-2.6, 0.2, 3]) box(1, 0.8, 0.1, 0x0c4a6e, x, 3.6, s * 3.31)
    box(6.4, 2.6, 5.2, 0xf8fafc, 1.6, 5.15, 0)
    box(6.55, 1.25, 5.35, 0x0c4a6e, 1.6, 6.15, 0)
    box(7.4, 0.35, 6.2, accent, 1.6, 7.75, 0)
    // Cột đèn và ra đa
    box(0.3, 4.4, 0.3, 0xf8fafc, 0.6, 8.1, 0)
    box(0.25, 0.25, 2.6, 0xf8fafc, 0.6, 10.6, 0)
    box(0.4, 0.3, 1.9, 0x94a3b8, 1.2, 9.3, 0)
    // Hai ống khói
    for (const s of [-1, 1]) {
      box(1.7, 3.6, 1.4, accent, -3.4, 5.15, s * 2)
      box(1.75, 0.7, 1.45, 0x111827, -3.4, 8.1, s * 2)
    }
    // Tời kéo trước và sau
    for (const x of [8.4, -8]) {
      push(new THREE.CylinderGeometry(0.75, 0.75, 2.4, 12).rotateX(Math.PI / 2).translate(x, 3.4, 0), 0xd6b370)
      for (const s of [-1, 1]) box(1.8, 1.7, 0.25, 0xf59e0b, x, 2.45, s * 1.35)
    }
  })
}

function buildBuoy(material, hex) {
  return merged(material, (box, wheel, push) => {
    push(new THREE.CylinderGeometry(1.5, 1.5, 1.4, 14).translate(0, 0.3, 0), hex)
    push(new THREE.CylinderGeometry(0.35, 1.1, 3.4, 8).translate(0, 2.7, 0), hex)
    box(0.7, 0.8, 0.7, 0xf8fafc, 0, 4.4, 0)
  })
}

// Vòng chạy gồm hai đoạn thẳng dọc luồng nối bằng hai nửa vòng tròn. start: chỗ tàu lai đứng lúc mở trang
const PATH = { z: 90, straight: 250, r: 20, speed: 4.5, start: 120 }

/** Vị trí và hướng mũi sau khi đi quãng đường d trên vòng chạy: [x, z, hướng] */
export function tugPath(d) {
  const { z, straight, r } = PATH
  const half = straight + Math.PI * r
  const run = ((d % (2 * half)) + 2 * half) % (2 * half)
  const back = run >= half // nửa sau đối xứng với nửa đầu qua tâm
  const s = back ? run - half : run
  const turn = Math.max(0, s - straight) / r
  const x = Math.min(s, straight) - straight / 2 + r * Math.sin(turn)
  const dz = r * Math.cos(turn)
  return back ? [-x, z - dz, Math.PI + turn] : [x, z + dz, turn]
}
export const WAITING_TUG = { x: -84, z: 40, heading: 0.2 }
const CHANNEL = [-170, -40, 60, 170].flatMap((x) => [[x, 52, 0xdc2626], [x, 130, 0x15803d]])

const WAKE = 26 // số đoạn của vệt sóng

function buildWake() {
  const g = new THREE.BufferGeometry()
  const colors = []
  const index = []
  for (let i = 0; i <= WAKE; i++) {
    const alpha = 0.6 * (1 - i / WAKE) ** 1.5
    // Mép vệt sóng tan dần, giữa đậm
    colors.push(1, 1, 1, 0, 1, 1, 1, alpha, 1, 1, 1, 0)
    if (i < WAKE) for (const k of [i * 3, i * 3 + 1]) index.push(k, k + 1, k + 3, k + 1, k + 4, k + 3)
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((WAKE + 1) * 9), 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  g.setIndex(index)
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  )
  mesh.renderOrder = 3 // vẽ sau mặt nước
  mesh.frustumCulled = false // các đỉnh đổi chỗ mỗi khung hình
  return mesh
}

/** Tàu lai và phao luồng. update(t, heightAt(x, z)): t là thời gian chạy, heightAt là độ cao mặt nước */
export function buildHarbour() {
  const group = new THREE.Group()
  const material = painted()
  const moving = buildTug(material, 0xf97316)
  const waiting = buildTug(material, 0x0ea5e9)
  const wake = buildWake()
  group.add(moving, waiting, wake)
  const buoys = CHANNEL.map(([x, z, hex]) => {
    const mesh = buildBuoy(material, hex)
    mesh.position.set(x, 0, z)
    group.add(mesh)
    return mesh
  })

  const float = (mesh, x, z, heading, heightAt) => {
    const [dx, dz] = [Math.cos(heading) * 10, -Math.sin(heading) * 10]
    const [bow, stern] = [heightAt(x + dx, z + dz), heightAt(x - dx, z - dz)]
    mesh.position.set(x, (bow + stern) / 2, z)
    mesh.rotation.set(0, heading, Math.atan2(bow - stern, 20))
  }

  const update = (t, heightAt) => {
    const run = PATH.start + t * PATH.speed
    float(moving, ...tugPath(run), heightAt)
    float(waiting, WAITING_TUG.x, WAITING_TUG.z, WAITING_TUG.heading, heightAt)
    for (const b of buoys) b.position.y = heightAt(b.position.x, b.position.z)

    const pos = wake.geometry.attributes.position
    for (let i = 0; i <= WAKE; i++) {
      const [wx, wz, h] = tugPath(run - 10 - i * 2)
      const half = 2.5 + i * 0.22
      for (const s of [-1, 0, 1]) {
        const [px, pz] = [wx + Math.sin(h) * half * s, wz + Math.cos(h) * half * s]
        pos.setXYZ(i * 3 + s + 1, px, heightAt(px, pz) + 0.12, pz)
      }
    }
    pos.needsUpdate = true
  }
  return { group, update }
}
