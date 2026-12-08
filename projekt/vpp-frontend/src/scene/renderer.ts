import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { EstateConfig, StepResult } from '../types'
import { createAssetLayer } from './assetLayer'
import { assetLooks } from './assetLook'
import { fitView } from './camera'
import { createEnergyLayer } from './energyLayer'
import type { CableFlow } from './flows'
import { estateBounds } from './layout'
import { assetModel, disposeObjects } from './models'
import { buildNetwork } from './network'
import { DEFAULT_SUN, skyLook, sunDirection, sunPosition, type SunPosition } from './sky'

/** Styl „dyspozytorni”: ciemne tło, na którym świecące kable i punkty są dobrze widoczne. */
const NIGHT = { sky: 0x0b1220, ground: 0x152030, grid: 0x24344d, gridCenter: 0x2f4566 }

/** Kierunek od osiedla do kamery w widoku początkowym: z południa, więc długa oś osiedla leży wzdłuż szerokiej makiety. */
const VIEW_DIRECTION = new THREE.Vector3(0.5, 0.85, 1.25).normalize()

/** Wybrana chwila doby: wynik kroku i to, co z niego policzyła EstateScene. */
export interface SceneMoment {
  step: StepResult
  /** Przepływy prądu w kablach w tym kroku. */
  flows: Map<string, CableFlow>
  /** Największa moc na kablu w dobie – skala jasności kabli i przyłącza. */
  maxKw: number
  /** Największe zużycie każdego obiektu w dobie – skala zapalania okien. */
  peaks: Map<string, number>
  /** Id obiektów zepsutych w tym kroku. */
  failed: ReadonlySet<string>
}

export interface SceneControls {
  select(id: string | null): void
  /** Chwila doby: kable, obiekty, słońce i niebo; null = brak wyniku symulacji. */
  setMoment(moment: SceneMoment | null): void
  reset(): void
  zoom(factor: number): void
  dispose(): void
}

export function createEstateScene(host: HTMLDivElement, estate: EstateConfig,
  onSelect: (id: string | null) => void, onContextLost: () => void): SceneControls {
  const bounds = estateBounds(estate.assets)
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', 'Makieta osiedla. Obrót przeciągnięciem, przybliżenie przyciskami albo kółkiem myszy z klawiszem Ctrl.')
  canvas.setAttribute('role', 'img')
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(NIGHT.sky)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000)
  const controls = new OrbitControls(camera, canvas)
  // Makieta leży na przewijanej stronie: palec w pionie i samo kółko przewijają stronę, a makietę obraca palec
  // w poziomie i przybliżają dwa palce albo kółko z Ctrl (przeglądarka zgłasza tak też gest na gładziku) lub ⌘.
  canvas.style.touchAction = 'pan-y'
  const pageScroll = (event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) event.stopPropagation()
  }
  host.addEventListener('wheel', pageScroll, { capture: true, passive: true })
  // Zanim przeglądarka przejmie palec do przewijania, kamera dostaje pierwsze ruchy w pionie – nie mogą jej przechylić.
  const lockTilt = (locked: boolean) => {
    controls.minPolarAngle = locked ? controls.getPolarAngle() : 0
    controls.maxPolarAngle = locked ? controls.getPolarAngle() : Math.PI / 2 - 0.08
  }
  const tiltByPointer = (event: PointerEvent) => lockTilt(event.pointerType === 'touch')
  host.addEventListener('pointerdown', tiltByPointer, { capture: true })
  lockTilt(false)
  controls.screenSpacePanning = false
  const span = Math.max(bounds.width, bounds.depth, 60) + 40
  controls.minDistance = 10
  controls.maxDistance = span * 8
  scene.fog = new THREE.Fog(NIGHT.sky, span * 1.5, span * 5)
  const hemisphere = new THREE.HemisphereLight(0xb8c7ff, 0x1b2433, 1.6)
  scene.add(hemisphere)
  // Słońce wędruje z kwadransem doby (sky.ts); nocą makietę oświetla słaby, chłodny „księżyc”.
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.2)
  sun.target.position.set(bounds.x, 0, bounds.z)
  const moon = new THREE.DirectionalLight(0x9fb4ff, 0)
  moon.position.set(bounds.x - span * 0.4, span, bounds.z - span * 0.5)
  moon.target.position.copy(sun.target.position)
  scene.add(moon, moon.target)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: span * 4 })
  sun.shadow.bias = -0.0005
  scene.add(sun, sun.target)
  const ground = new THREE.Mesh(new THREE.BoxGeometry(bounds.width + 40, 1, bounds.depth + 40),
    new THREE.MeshStandardMaterial({ color: NIGHT.ground, roughness: 1 }))
  ground.position.set(bounds.x, -0.6, bounds.z)
  ground.receiveShadow = true
  scene.add(ground)
  const grid = new THREE.GridHelper(span, 20, NIGHT.gridCenter, NIGHT.grid)
  grid.position.set(bounds.x, -0.08, bounds.z)
  scene.add(grid)
  const models = estate.assets.map(assetModel)
  scene.add(...models)
  const energy = createEnergyLayer(buildNetwork(estate.assets))
  scene.add(energy.group)
  const assets = createAssetLayer(models)

  const background = scene.background as THREE.Color
  const applySky = (position: SunPosition) => {
    const look = skyLook(position)
    background.set(look.sky)
    scene.fog?.color.set(look.sky)
    sun.position.copy(sun.target.position).addScaledVector(sunDirection(position), span * 1.2)
    sun.color.set(look.sunColor)
    sun.intensity = look.sunIntensity
    moon.intensity = look.moonIntensity
    hemisphere.intensity = look.hemiIntensity
    return look
  }
  applySky(DEFAULT_SUN)
  const selection = new THREE.BoxHelper(new THREE.Object3D(), 0xfbbf24)
  selection.visible = false
  scene.add(selection)

  // Poświata: świecą tylko elementy jaśniejsze niż próg (kable i punkty z jasnością HDR > 1).
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 1.15, 0.55, 0.92)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  const draw = () => composer.render()
  const reset = () => {
    lockTilt(false)
    const { position, target } = fitView(estate.assets, VIEW_DIRECTION, bounds.height / 4, camera.fov, camera.aspect)
    controls.maxDistance = Math.max(span * 8, position.distanceTo(target) * 2)
    camera.far = controls.maxDistance * 3
    camera.updateProjectionMatrix()
    controls.target.copy(target)
    camera.position.copy(position)
    controls.update()
    draw()
  }
  const resize = () => {
    const width = Math.max(host.clientWidth, 1)
    const height = Math.max(host.clientHeight, 1)
    renderer.setSize(width, height)
    composer.setPixelRatio(renderer.getPixelRatio())
    composer.setSize(width, height)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    draw()
  }
  controls.addEventListener('change', draw)
  resize()
  reset()
  const observer = new ResizeObserver(resize)
  observer.observe(host)

  // Ciągła animacja płynących punktów; wstrzymana, gdy karta przeglądarki albo sama makieta jest niewidoczna.
  let frame = 0
  let last = 0
  let onScreen = true
  const tick = (time: number) => {
    const dt = last === 0 ? 0 : Math.min(0.1, (time - last) / 1000)
    last = time
    energy.animate(dt)
    assets.animate(dt)
    draw()
    frame = requestAnimationFrame(tick)
  }
  const startLoop = () => {
    if (frame === 0) {
      last = 0
      frame = requestAnimationFrame(tick)
    }
  }
  const stopLoop = () => {
    cancelAnimationFrame(frame)
    frame = 0
  }
  const visibility = () => (document.hidden || !onScreen ? stopLoop() : startLoop())
  document.addEventListener('visibilitychange', visibility)
  const intersection = new IntersectionObserver(entries => {
    onScreen = entries[entries.length - 1].isIntersecting
    visibility()
  })
  intersection.observe(host)
  visibility()

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const down = new THREE.Vector2()
  let pressed = false
  const pointerDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) {
      pressed = false
      return
    }
    pressed = true
    down.set(event.clientX, event.clientY)
  }
  const pointerUp = (event: PointerEvent) => {
    if (!pressed) return
    pressed = false
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return
    const rect = canvas.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1,
      -(event.clientY - rect.top) / rect.height * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    let object: THREE.Object3D | null = raycaster.intersectObjects(models, true)[0]?.object ?? null
    while (object && !object.userData.assetId) object = object.parent
    onSelect(object?.userData.assetId ?? null)
  }
  const pointerCancel = () => { pressed = false }
  const contextLost = (event: Event) => {
    event.preventDefault()
    onContextLost()
  }
  canvas.addEventListener('pointerdown', pointerDown)
  canvas.addEventListener('pointerup', pointerUp)
  canvas.addEventListener('pointercancel', pointerCancel)
  canvas.addEventListener('webglcontextlost', contextLost)

  return {
    setMoment(moment) {
      if (!moment) {
        energy.setFlows(null, 0)
        assets.apply(null)
        applySky(DEFAULT_SUN)
      } else {
        const { latitude, longitude } = estate.location
        const sky = applySky(sunPosition(moment.step.time, latitude, longitude))
        energy.setFlows(moment.flows, moment.maxKw)
        assets.apply(assetLooks(estate.assets, moment.step, sky.daylight, moment.peaks, moment.maxKw, moment.failed))
      }
      draw()
    },
    select(id) {
      const model = models.find(object => object.userData.assetId === id)
      selection.visible = Boolean(model)
      if (model) selection.setFromObject(model)
      draw()
    },
    reset,
    zoom(factor) {
      const offset = camera.position.clone().sub(controls.target)
      offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance))
      camera.position.copy(controls.target).add(offset)
      controls.update()
      draw()
    },
    dispose() {
      stopLoop()
      document.removeEventListener('visibilitychange', visibility)
      observer.disconnect()
      intersection.disconnect()
      host.removeEventListener('wheel', pageScroll, { capture: true })
      host.removeEventListener('pointerdown', tiltByPointer, { capture: true })
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('pointerup', pointerUp)
      canvas.removeEventListener('pointercancel', pointerCancel)
      canvas.removeEventListener('webglcontextlost', contextLost)
      controls.removeEventListener('change', draw)
      controls.dispose()
      energy.dispose()
      disposeObjects(scene)
      bloom.dispose()
      composer.dispose()
      sun.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
