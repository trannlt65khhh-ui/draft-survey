import { memo, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Anchor, ClipboardCheck, Maximize2, UserRound } from 'lucide-react'
import { MARK_MAX, MARK_MIN, buildContainerShip, disposeObject, markWorldPosition, poseShip } from '../three/buildContainerShip'
import { SHIP } from '../utils/hullForm'
import { buildCaptain, buildQuay, buildSurveyor } from '../three/buildPort'
import { buildHarbour, buildLand } from '../three/buildScenery'

const KEYS = ['fp', 'mp', 'ap', 'fs', 'ms', 'as']
const EXAGGERATION = 8
const FOV = 38
const HOME_TARGET = new THREE.Vector3(3, 6, 0)
const HOME_DIRECTION = new THREE.Vector3(0.38, 0.3, 0.88).normalize()

/** Vị trí camera nhìn trọn tàu, lùi xa hơn khi khung hình hẹp */
function homePosition(aspect) {
  const halfWidth = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * aspect
  return HOME_TARGET.clone().addScaledVector(HOME_DIRECTION, 108 / halfWidth + 45)
}

function buildSea() {
  const geometry = new THREE.PlaneGeometry(1400, 1400, 100, 100)
  geometry.rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: 0x1b6d96,
      transparent: true,
      opacity: 0.86,
      roughness: 0.85,
      metalness: 0,
      side: THREE.DoubleSide,
    })
  )
  mesh.renderOrder = 2
  const pos = geometry.attributes.position
  const nor = geometry.attributes.normal
  // Sóng dài theo X, tính thẳng pháp tuyến thay vì computeVertexNormals mỗi khung hình
  const k1 = 0.095
  const k2 = 0.06
  const update = (t, amplitude) => {
    for (let i = 0; i < pos.count; i++) {
      const p1 = pos.getX(i) * k1 + t * 1.45
      const p2 = pos.getZ(i) * k2 + t * 1.1
      pos.setY(i, amplitude * (0.7 * Math.sin(p1) + 0.3 * Math.sin(p2)))
      nor.setXYZ(i, -amplitude * 0.7 * k1 * Math.cos(p1), 1, -amplitude * 0.3 * k2 * Math.cos(p2))
    }
    pos.needsUpdate = true
    nor.needsUpdate = true
  }
  const heightAt = (x, z, t, amplitude) =>
    amplitude * (0.7 * Math.sin(x * k1 + t * 1.45) + 0.3 * Math.sin(z * k2 + t * 1.1))
  return { mesh, update, heightAt }
}

/** Tàu neo ngoài khơi hoặc ở phao thì không vẽ bến cảng */
const isAnchored = (port) => /(^|[^\p{L}])(neo|phao)([^\p{L}]|$)/iu.test(port || '')

/** Số mét phải dời chữ số trên thước để mớn của tàu lạ nằm trong dải 2-12 m của thân tàu minh họa */
function markOffsetFor(drafts) {
  const values = KEYS.map((k) => Number(drafts[k]))
  const max = Math.max(...values)
  const min = Math.min(...values)
  if (max > MARK_MAX) return Math.ceil(max - MARK_MAX) + 1
  if (min < MARK_MIN) return Math.floor(min - MARK_MIN) - 1
  return 0
}

function Ship3DView({
  drafts: actualDrafts,
  marks,
  port,
  surveyor,
  master,
  selectedKey,
  onSelectStation,
  waveHeight,
  isWaving,
  deckTiers,
  onError,
}) {
  const mountRef = useRef(null)
  const tagRefs = useRef({})
  const sceneRef = useRef(null)
  const markOffset = markOffsetFor(actualDrafts)
  // Mớn so với thân tàu minh họa; chữ số trên thước đã cộng lại phần dời
  const drafts = useMemo(
    () => Object.fromEntries(KEYS.map((k) => [k, Number(actualDrafts[k]) - markOffset])),
    [actualDrafts, markOffset]
  )
  const live = useRef({ drafts, waveHeight, isWaving, onError })
  const [exaggerate, setExaggerate] = useState(false)
  const { dF, dM, dA, lbp } = marks
  const hasQuay = !isAnchored(port)

  // Dựng cảnh một lần cho mỗi bộ vị trí thước mớn
  useEffect(() => {
    const mount = mountRef.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true })
    } catch {
      live.current.onError?.()
      return undefined
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    mount.prepend(renderer.domElement)
    renderer.domElement.setAttribute('aria-label', 'Mô hình tàu container 3D. Dùng các nút bên dưới để tới từng thước mớn.')
    renderer.domElement.setAttribute('role', 'img')

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xcfe6f5)
    scene.fog = new THREE.Fog(0xcfe6f5, 500, 820)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb8c8, 2.4))
    for (const [x, y, z, power] of [[120, 160, 140, 2.2], [-90, 90, -160, 1.3]]) {
      const light = new THREE.DirectionalLight(0xffffff, power)
      light.position.set(x, y, z)
      scene.add(light)
    }

    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 1500)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(HOME_TARGET)
    controls.enableDamping = true
    controls.minDistance = 2
    controls.maxDistance = 480
    controls.maxPolarAngle = Math.PI * 0.495 // không lặn xuống dưới mặt nước

    // Đưa vị trí thước theo tỷ lệ chiều dài về thân tàu minh họa
    const k = SHIP.lbp / (Number(lbp) || SHIP.lbp)
    const stationX = { f: SHIP.lbp - dF * k, m: SHIP.lbp / 2 - dM * k, a: dA * k }
    const ship = buildContainerShip(
      KEYS.map((key) => ({ key, x: stationX[key[0]], side: key[1] === 'p' ? -1 : 1 })),
      markOffset
    )
    scene.add(ship.group)
    const sea = buildSea()
    scene.add(sea.mesh)
    const quay = buildQuay()
    quay.group.add(buildLand())
    scene.add(quay.group)
    const harbour = buildHarbour()
    scene.add(harbour.group)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let portTime = 0
    const inspector = buildSurveyor()
    scene.add(inspector.group)
    const captain = buildCaptain()
    ship.group.add(captain.group)
    let inspectorSpot = { side: 1, onQuay: false }
    let captainSide = 1

    let flight = null
    const flyTo = (pos, target) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        camera.position.copy(pos)
        controls.target.copy(target)
        return
      }
      flight = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), pos, target }
    }
    const flyToStation = (key) => {
      const target = markWorldPosition(ship, key, Number(live.current.drafts[key]))
      const side = ship.marks[key].side
      const pos = target.clone().add(new THREE.Vector3(key[0] === 'f' ? 0.8 : 0, 0.35, side * 2.7))
      flyTo(pos, target)
    }
    const headOf = (person) => person.localToWorld(new THREE.Vector3(0, 1.3, 0))
    const flyToView = {
      // Nhìn từ sau lưng giám định viên về phía mạn tàu
      surveyor: () => {
        const target = headOf(inspector.person)
        flyTo(target.clone().add(new THREE.Vector3(4, 1.8, inspectorSpot.side * 7)), target)
      },
      master: () => {
        const target = headOf(captain.person)
        flyTo(target.clone().add(new THREE.Vector3(6.5, 1.6, captainSide * 5.5)), target)
      },
      port: () => flyTo(new THREE.Vector3(150, 72, 78), new THREE.Vector3(18, 8, -48)),
    }
    const placeCrew = (key, reading, withQuay) => {
      quay.group.visible = withQuay
      inspectorSpot = inspector.place(ship.marks[key], reading, withQuay)
      captainSide = ship.marks[key].side
      captain.place(captainSide)
    }
    const cancelFlight = () => (flight = null)
    controls.addEventListener('start', cancelFlight)

    // Bấm vào thước mớn; bỏ qua nếu người dùng đang kéo để xoay
    const ray = new THREE.Raycaster()
    let down = null
    const onDown = (e) => (down = [e.clientX, e.clientY])
    const onUp = (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return
      const r = renderer.domElement.getBoundingClientRect()
      ray.setFromCamera(
        new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
        camera
      )
      const side = Math.sign(camera.position.z) || 1
      const targets = Object.values(ship.marks).filter((m) => m.side === side).map((m) => m.hit)
      const hit = ray.intersectObjects(targets)[0]
      if (hit) live.current.goTo(hit.object.userData.stationKey)
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)
    const onLost = (e) => {
      e.preventDefault()
      live.current.onError?.()
    }
    renderer.domElement.addEventListener('webglcontextlost', onLost)

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = mount
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(mount)
    resize()
    camera.position.copy(homePosition(camera.aspect))

    const v = new THREE.Vector3()
    const updateTags = () => {
      const { clientWidth: w, clientHeight: h } = mount
      const put = (el, facing, offset) => {
        v.project(camera)
        const show = facing && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1
        el.style.visibility = show ? 'visible' : 'hidden'
        if (show) el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, ${offset})`
      }
      for (const key of KEYS) {
        const el = tagRefs.current[key]
        if (!el) continue
        const m = ship.marks[key]
        v.set(m.hit.position.x, 14, m.hit.position.z).applyMatrix4(ship.group.matrixWorld)
        const facing = (camera.position.z - v.z) * m.side > 0
        put(el, facing, '-50%')
      }
      const { surveyor: inspectorTag, master: captainTag } = tagRefs.current
      if (inspectorTag) {
        inspector.person.localToWorld(v.set(0, 0, 0))
        const facing = inspectorSpot.onQuay || (camera.position.z - v.z) * inspectorSpot.side > 0
        put(inspectorTag, facing, '70%') // dưới chân, để không đè nhãn thước mớn
      }
      if (captainTag) {
        captain.person.localToWorld(v.set(0, 2.1, 0))
        put(captainTag, camera.position.z * captainSide > 0, '-110%')
      }
    }
    let raf = 0
    let last = performance.now()
    let time = 0
    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (live.current.isWaving) time += dt
      const amplitude = live.current.isWaving ? live.current.waveHeight : 0
      sea.update(time, amplitude)
      if (!calm) portTime += dt
      if (quay.group.visible && !calm) quay.update(portTime)
      harbour.update(portTime,(x, z) => sea.heightAt(x, z, time, amplitude))
      const { x: boatX, z: boatZ } = inspector.group.position
      inspector.group.position.y = inspectorSpot.onQuay ? 0 : sea.heightAt(boatX, boatZ, time, amplitude)
      if (flight) {
        flight.t = Math.min(1, flight.t + dt / 1.3)
        const e = flight.t * flight.t * (3 - 2 * flight.t)
        camera.position.lerpVectors(flight.p0, flight.pos, e)
        controls.target.lerpVectors(flight.t0, flight.target, e)
        // Vòng lên cao khi bay để không xuyên qua thân tàu
        camera.position.y += Math.sin(Math.PI * e) * Math.min(45, flight.p0.distanceTo(flight.pos) * 0.3)
        if (flight.t === 1) flight = null
      }
      controls.update()
      renderer.render(scene, camera)
      updateTags()
    }
    const start = () => {
      cancelAnimationFrame(raf)
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
    const onVisibility = () => (document.hidden ? cancelAnimationFrame(raf) : start())
    document.addEventListener('visibilitychange', onVisibility)
    start()

    sceneRef.current = { ship, flyToStation, flyToView, placeCrew, flyHome: () => flyTo(homePosition(camera.aspect), HOME_TARGET.clone()) }

    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVisibility)
      renderer.domElement.removeEventListener('webglcontextlost', onLost)
      observer.disconnect()
      controls.dispose()
      disposeObject(scene)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
      sceneRef.current = null
    }
  }, [dF, dM, dA, lbp, markOffset])

  useEffect(() => {
    if (sceneRef.current) poseShip(sceneRef.current.ship, drafts, exaggerate ? EXAGGERATION : 1)
  }, [drafts, exaggerate, dF, dM, dA, lbp, markOffset])

  useEffect(() => {
    sceneRef.current?.placeCrew(selectedKey, Number(drafts[selectedKey]), hasQuay)
  }, [selectedKey, drafts, hasQuay, dF, dM, dA, lbp, markOffset])

  useEffect(() => {
    sceneRef.current?.ship.setDeckTiers(deckTiers)
  }, [deckTiers, dF, dM, dA, lbp, markOffset])

  const goTo = (key) => {
    onSelectStation(key)
    // Khi phóng đại, mực nước không còn khớp thước, nên về tỷ lệ thật trước khi đọc
    setExaggerate(false)
    if (sceneRef.current) {
      poseShip(sceneRef.current.ship, drafts, 1)
      sceneRef.current.flyToStation(key)
    }
  }

  const people = [
    { id: 'port', role: hasQuay ? 'Cảng' : 'Vị trí neo', name: port, icon: Anchor },
    { id: 'surveyor', role: 'Giám định viên', name: surveyor, icon: ClipboardCheck },
    { id: 'master', role: 'Thuyền trưởng', name: master, icon: UserRound },
  ]

  // Vòng vẽ và bộ xử lý chuột sống lâu hơn một lần render, nên đọc props mới nhất qua ref
  useEffect(() => {
    live.current = { drafts, waveHeight, isWaving, onError, goTo }
  })

  return (
    <div className="stack-md" style={{ gap: 10 }}>
      <div className="ship3d" ref={mountRef}>
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            ref={(el) => {
              tagRefs.current[key] = el
            }}
            className={`ship3d-tag ${selectedKey === key ? 'active' : ''}`}
            onClick={() => goTo(key)}
          >
            {key.toUpperCase()}
          </button>
        ))}
        {people.slice(1).map((x) => (
          <button
            key={x.id}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            ref={(el) => {
              tagRefs.current[x.id] = el
            }}
            className="ship3d-tag person"
            onClick={() => sceneRef.current?.flyToView[x.id]()}
          >
            {x.role}
          </button>
        ))}
      </div>
      <div className="ship3d-people">
        {people.map((x) => (
          <button key={x.id} type="button" onClick={() => sceneRef.current?.flyToView[x.id]()}>
            <x.icon size={17} />
            <span>
              <small>{x.role}</small>
              <strong>{x.name || 'Chưa nhập'}</strong>
            </span>
          </button>
        ))}
      </div>
      <div className="ship3d-toolbar">
        <div className="seg-tabs">
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={`seg-tab mono ${selectedKey === key ? 'active' : ''}`}
              onClick={() => goTo(key)}
            >
              {key.toUpperCase()}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => sceneRef.current?.flyHome()}>
          <Maximize2 size={13} /> Toàn tàu
        </button>
        <button
          type="button"
          className={`btn btn-sm ${exaggerate ? 'btn-primary' : 'btn-secondary'}`}
          aria-pressed={exaggerate}
          onClick={() => setExaggerate((x) => !x)}
        >
          Phóng đại chúi / nghiêng ×{EXAGGERATION}
        </button>
        <span className="field-hint">
          {exaggerate ? 'Đang phóng đại: chỉ để nhìn tư thế tàu, không đọc mớn.' : 'Kéo để xoay, cuộn để phóng to.'}
        </span>
      </div>
    </div>
  )
}

export default memo(Ship3DView)
