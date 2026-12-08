import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { T, clamp01, easeInOutCubic, easeOutCubic, phaseAt, type Phase } from './timeline'

const MODEL_URL = '/models/kraz-250-dump-truck.glb'

// Model space (after Blender → glTF Y-up export): front of truck faces +Z, ground at y≈0.9.
const GROUND_Y = 0.9
const START_Z = 19 // truck starts off-screen on the left and reverses to z = 0
const BED_MAX = THREE.MathUtils.degToRad(40)
const WHEEL_RADIUS = 1.09
const LIP_LOCAL = new THREE.Vector3(0, 0.35, -1.7) // rear lip, relative to the bed hinge
const PILE_Z = -9.6
const PILE_RADIUS = 3.4
const PILE_HEIGHT = 2.1
const MAX_GRAINS = 2600

export interface TruckScene {
  play(): void
  /** Jump to the final frame without animating (used for screenshots and reduced motion). */
  showFinal(): void
  dispose(): void
}

export interface SceneOptions {
  onReady?: () => void
  onPhase?: (phase: Phase, elapsed: number) => void
  onError?: (error: unknown) => void
  /** Called when the device rendered too few frames and the scene jumped to its final state. */
  onSlow?: () => void
}

export function createTruckScene(container: HTMLElement, options: SceneOptions = {}): TruckScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setClearColor(0x000000, 0)
  renderer.domElement.setAttribute('aria-hidden', 'true')
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTexture
  scene.environmentIntensity = 0.55

  const camera = new THREE.PerspectiveCamera(26, 2, 1, 200)
  const target = new THREE.Vector3(0, 5.6, -2.2)

  scene.add(new THREE.HemisphereLight(0xf4f7fa, 0x9a8f80, 1.1))
  const sun = new THREE.DirectionalLight(0xffffff, 2.4)
  sun.position.set(14, 26, 16)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 16, bottom: -16, near: 1, far: 80 })
  sun.shadow.bias = -0.0004
  sun.shadow.radius = 6
  scene.add(sun)

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 80), new THREE.ShadowMaterial({ opacity: 0.16 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = GROUND_Y
  ground.receiveShadow = true
  scene.add(ground)

  // ── Sand pile: lathe profile with gentle noise, grown by scaling.
  const pileGeo = (() => {
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 24; i++) {
      const r = (i / 24) * PILE_RADIUS
      const h = PILE_HEIGHT * Math.pow(Math.cos((Math.PI / 2) * (r / PILE_RADIUS)), 1.6)
      pts.push(new THREE.Vector2(r, h))
    }
    pts.reverse()
    const g = new THREE.LatheGeometry(pts, 72)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      const n = Math.sin(x * 3.1 + z * 1.7) * 0.05 + Math.sin(x * 7.3 - z * 5.1) * 0.025
      pos.setY(i, Math.max(0, y + n * (y > 0.02 ? 1 : 0)))
    }
    g.computeVertexNormals()
    return g
  })()
  const sandMaterial = new THREE.MeshStandardMaterial({ color: 0xc98f48, roughness: 1, metalness: 0 })
  const pile = new THREE.Mesh(pileGeo, sandMaterial)
  pile.position.set(0, GROUND_Y, PILE_Z)
  pile.scale.setScalar(0.0001)
  pile.castShadow = true
  pile.receiveShadow = true
  scene.add(pile)

  // ── Falling grains: a fixed pool of points recycled by the emitter.
  const grainPos = new Float32Array(MAX_GRAINS * 3)
  const grainVel = new Float32Array(MAX_GRAINS * 3)
  const grainLife = new Float32Array(MAX_GRAINS)
  const grainColor = new Float32Array(MAX_GRAINS * 3)
  const sandA = new THREE.Color(0xd9a45c), sandB = new THREE.Color(0xa8732f)
  for (let i = 0; i < MAX_GRAINS; i++) {
    grainPos[i * 3 + 1] = -100
    const c = sandA.clone().lerp(sandB, Math.random())
    grainColor.set([c.r, c.g, c.b], i * 3)
  }
  const grainGeo = new THREE.BufferGeometry()
  grainGeo.setAttribute('position', new THREE.BufferAttribute(grainPos, 3).setUsage(THREE.DynamicDrawUsage))
  grainGeo.setAttribute('color', new THREE.BufferAttribute(grainColor, 3))
  const grains = new THREE.Points(grainGeo, new THREE.PointsMaterial({
    size: 0.14, vertexColors: true, map: roundSprite(), alphaTest: 0.4, transparent: true, depthWrite: false,
  }))
  grains.frustumCulled = false
  scene.add(grains)
  let nextGrain = 0

  // ── Dust puffs at the base of the pile.
  const dust = new THREE.Group()
  const dustMat = new THREE.SpriteMaterial({ map: softSprite(), color: 0xe9d3ad, transparent: true, opacity: 0, depthWrite: false })
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Sprite(dustMat.clone())
    const a = (i / 9) * Math.PI * 2
    s.position.set(Math.cos(a) * 2.2, GROUND_Y + 0.6, PILE_Z + Math.sin(a) * 1.6)
    s.userData.phase = Math.random()
    dust.add(s)
  }
  scene.add(dust)

  // ── Truck parts (filled once the model loads).
  const truck = new THREE.Group()
  scene.add(truck)
  let bed: THREE.Object3D | null = null
  let piston: THREE.Object3D | null = null
  let wheels: THREE.Object3D[] = []
  const pistonRest = { dir: new THREE.Vector3(), len: 1, attachLocal: new THREE.Vector3() }

  let disposed = false
  let raf = 0
  let startTime = -1
  let lastPhase: Phase = 'idle'
  let lastFrame = 0
  let visible = true
  let frames = 0

  // three.js bundles its Draco decoder (gltf build) through import.meta.url; Vite emits it as an asset.
  const draco = new DRACOLoader()
  new GLTFLoader().setDRACOLoader(draco).load(MODEL_URL, (gltf) => {
    if (disposed) return
    const root = gltf.scene
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats as THREE.MeshStandardMaterial[]) {
        // Cab (Material.007) and bed (Material.011) textures are a faded orange: pull them towards the brand orange #F77316.
        if (m.name === 'Material.011') m.color.setRGB(1, 0.8, 0.66)
        if (m.name === 'Material.007') m.color.setRGB(1, 0.6, 0.4)
        if (/glass/i.test(m.name)) {
          m.transparent = true; m.opacity = 0.82; m.color.set(0x24344a); m.roughness = 0.08; m.metalness = 0.2
        }
      }
    })
    truck.add(root)
    bed = root.getObjectByName('bed') ?? null
    piston = root.getObjectByName('piston') ?? null
    wheels = ['front', 'middle', 'rear'].flatMap((p) => ['L', 'R'].map((s) => root.getObjectByName(`wheel_${p}_${s}`))).filter(Boolean) as THREE.Object3D[]
    if (bed && piston) {
      root.updateMatrixWorld(true)
      // Attach point: where the cylinder's far end meets the bed, kept in bed space.
      const tip = new THREE.Vector3(0, 0.38, -2.3)
      pistonRest.dir.copy(tip).normalize()
      pistonRest.len = tip.length()
      const tipWorld = piston.localToWorld(tip.clone())
      pistonRest.attachLocal.copy(bed.worldToLocal(tipWorld))
    }
    draco.dispose()
    resize()
    applyTime(-1)
    renderer.render(scene, camera)
    options.onReady?.()
  }, undefined, (error) => { if (!disposed) options.onError?.(error) })

  function resize() {
    const w = container.clientWidth, h = container.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Keep the ~24-unit wide final composition (truck + pile) inside the frame at any aspect.
    const span = 29
    const hFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect)
    const dist = Math.max(span / 2 / Math.tan(hFov / 2), 16 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / 2)
    const dir = new THREE.Vector3(1, 0.22, 0.34).normalize()
    camera.position.copy(target).addScaledVector(dir, dist)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    if (startTime < 0 || !raf) renderer.render(scene, camera)
  }
  const ro = new ResizeObserver(resize)
  ro.observe(container)
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    if (visible && startTime >= 0 && !raf) raf = requestAnimationFrame(frame)
  })
  io.observe(container)

  // ── Animation
  function applyTime(t: number, dt = 0) {
    const reverse = easeOutCubic(t / T.reverseEnd)
    const z = START_Z * (1 - reverse)
    const prevZ = truck.position.z
    truck.position.z = t < 0 ? START_Z : z
    for (const w of wheels) w.rotation.x += (truck.position.z - prevZ) / WHEEL_RADIUS
    // Small settle bob when the truck stops.
    const sinceStop = t - T.reverseEnd
    truck.position.y = sinceStop > 0 && sinceStop < 0.6 ? Math.sin(sinceStop * 16) * 0.04 * (1 - sinceStop / 0.6) : 0

    const lift = easeInOutCubic((t - T.liftStart) / (T.liftEnd - T.liftStart))
    if (bed) bed.rotation.x = -BED_MAX * lift
    if (bed && piston) {
      bed.updateMatrixWorld(true)
      const attachWorld = bed.localToWorld(pistonRest.attachLocal.clone())
      const local = piston.parent!.worldToLocal(attachWorld).sub(piston.position)
      piston.quaternion.setFromUnitVectors(pistonRest.dir, local.clone().normalize())
      piston.scale.set(1, 1, local.length() / pistonRest.len)
    }

    const pour = clamp01((t - T.pourStart) / (T.pourEnd - T.pourStart))
    pile.scale.set(0.35 + 0.65 * easeOutCubic(pour), Math.max(0.0001, easeOutCubic(pour)), 0.35 + 0.65 * easeOutCubic(pour))
    if (pour <= 0) pile.scale.setScalar(0.0001)

    // Dust swells during the pour and fades while the scene settles.
    const dustLevel = clamp01((t - T.pourStart - 0.3) / 0.8) * (1 - clamp01((t - T.pourEnd) / (T.end - T.pourEnd + 0.4)))
    dust.children.forEach((s, i) => {
      const sp = s as THREE.Sprite
      const k = (t * 0.25 + (s.userData.phase as number)) % 1
      sp.material.opacity = dustLevel * 0.35 * (1 - k)
      sp.scale.setScalar(1.6 + k * 2.4)
      sp.position.y = GROUND_Y + 0.5 + k * 0.9 + (i % 3) * 0.1
    })

    if (dt > 0) stepGrains(t, dt, pour)
  }

  const lipWorld = new THREE.Vector3()
  function stepGrains(t: number, dt: number, pour: number) {
    if (bed && t > T.pourStart && t < T.pourEnd) {
      lipWorld.copy(LIP_LOCAL)
      bed.localToWorld(lipWorld)
      const rate = Math.sin(Math.PI * Math.min(1, pour * 1.15)) * 1500 + 150
      const count = Math.min(200, Math.floor(rate * dt))
      for (let n = 0; n < count; n++) {
        const i = nextGrain; nextGrain = (nextGrain + 1) % MAX_GRAINS
        grainPos[i * 3] = lipWorld.x + (Math.random() - 0.5) * 4.4
        grainPos[i * 3 + 1] = lipWorld.y + (Math.random() - 0.5) * 0.3
        grainPos[i * 3 + 2] = lipWorld.z - Math.random() * 0.3
        grainVel[i * 3] = (Math.random() - 0.5) * 0.6
        grainVel[i * 3 + 1] = -Math.random() * 0.8
        grainVel[i * 3 + 2] = -1.2 - Math.random() * 1.6
        grainLife[i] = 1
      }
    }
    for (let i = 0; i < MAX_GRAINS; i++) {
      if (grainLife[i] <= 0) continue
      grainVel[i * 3 + 1] -= 19.6 * dt
      grainPos[i * 3] += grainVel[i * 3] * dt
      grainPos[i * 3 + 1] += grainVel[i * 3 + 1] * dt
      grainPos[i * 3 + 2] += grainVel[i * 3 + 2] * dt
      const dx = grainPos[i * 3], dz = grainPos[i * 3 + 2] - PILE_Z
      const r = Math.min(1, Math.hypot(dx / PILE_RADIUS, dz / PILE_RADIUS))
      const surface = GROUND_Y + pile.scale.y * PILE_HEIGHT * Math.pow(Math.cos((Math.PI / 2) * r), 1.6)
      if (grainPos[i * 3 + 1] <= surface) { grainLife[i] = 0; grainPos[i * 3 + 1] = -100 }
    }
    ;(grainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true
  }

  function frame(now: number) {
    raf = 0
    if (disposed || !visible) return
    const t = (now - startTime) / 1000
    const dt = Math.min(0.05, lastFrame ? (now - lastFrame) / 1000 : 0.016)
    lastFrame = now
    frames++
    // Weak GPU (or software rendering): skip to the settled scene rather than stutter.
    if (t > 1.5 && frames < 12) {
      api.showFinal()
      options.onPhase?.('done', t)
      options.onSlow?.()
      return
    }
    applyTime(Math.min(t, T.end + 1), dt)
    const phase = phaseAt(t)
    if (phase !== lastPhase) { lastPhase = phase; options.onPhase?.(phase, t) }
    renderer.render(scene, camera)
    // One-shot: stop rendering once everything has settled.
    if (t < T.end + 1) raf = requestAnimationFrame(frame)
  }

  const api: TruckScene = {
    play() {
      if (disposed) return
      cancelAnimationFrame(raf)
      for (let i = 0; i < MAX_GRAINS; i++) { grainLife[i] = 0; grainPos[i * 3 + 1] = -100 }
      truck.position.z = START_Z
      for (const w of wheels) w.rotation.x = 0
      startTime = performance.now()
      lastFrame = 0
      frames = 0
      lastPhase = 'idle'
      options.onPhase?.('reverse', 0)
      raf = requestAnimationFrame(frame)
    },
    showFinal() {
      cancelAnimationFrame(raf); raf = 0
      startTime = 0
      truck.position.z = 0
      for (let i = 0; i < MAX_GRAINS; i++) { grainLife[i] = 0; grainPos[i * 3 + 1] = -100 }
      ;(grainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true
      applyTime(T.end + 1)
      renderer.render(scene, camera)
      lastPhase = 'done'
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect(); io.disconnect()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []
        for (const mat of mats) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose()
          mat.dispose()
        }
      })
      envTexture.dispose(); pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
  return api
}

function roundSprite(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 32
  const g = c.getContext('2d')!
  g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
function softSprite(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
