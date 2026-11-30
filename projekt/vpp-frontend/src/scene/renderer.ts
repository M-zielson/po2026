import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { EstateConfig } from '../types'
import { estateBounds } from './layout'
import { assetModel, disposeObjects } from './models'

export interface SceneControls {
  select(id: string | null): void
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
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', 'Makieta osiedla. Obrót przeciągnięciem, przybliżenie kółkiem myszy.')
  canvas.setAttribute('role', 'img')
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xe8eeea)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000)
  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = Math.PI / 2 - 0.08
  controls.screenSpacePanning = false
  const target = new THREE.Vector3(bounds.x, bounds.height / 4, bounds.z)
  const span = Math.max(bounds.width, bounds.depth, 60) + 40
  controls.minDistance = 10
  controls.maxDistance = span * 8
  scene.add(new THREE.HemisphereLight(0xffffff, 0x62745a, 2.5))
  const sun = new THREE.DirectionalLight(0xfff5dd, 3)
  sun.position.set(bounds.x + span / 2, span, bounds.z + span / 3)
  sun.target.position.set(bounds.x, 0, bounds.z)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: span * 4 })
  sun.shadow.bias = -0.0005
  scene.add(sun, sun.target)
  const ground = new THREE.Mesh(new THREE.BoxGeometry(bounds.width + 40, 1, bounds.depth + 40),
    new THREE.MeshStandardMaterial({ color: 0xb9cdb6, roughness: 1 }))
  ground.position.set(bounds.x, -0.6, bounds.z)
  ground.receiveShadow = true
  scene.add(ground)
  const grid = new THREE.GridHelper(span, 20, 0xa6b8a5, 0xaebfad)
  grid.position.set(bounds.x, -0.08, bounds.z)
  scene.add(grid)
  const models = estate.assets.map(assetModel)
  scene.add(...models)
  const selection = new THREE.BoxHelper(new THREE.Object3D(), 0xb87719)
  selection.visible = false
  scene.add(selection)

  const draw = () => renderer.render(scene, camera)
  const reset = () => {
    const vertical = THREE.MathUtils.degToRad(camera.fov)
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect)
    const radius = Math.hypot(bounds.width + 40, bounds.depth + 40, bounds.height) / 2
    const distance = radius / Math.sin(Math.min(vertical, horizontal) / 2) * 1.08
    controls.maxDistance = Math.max(span * 8, distance * 2)
    camera.far = controls.maxDistance * 3
    camera.updateProjectionMatrix()
    controls.target.copy(target)
    camera.position.copy(target).add(new THREE.Vector3(1, 1.1, 1.25).normalize().multiplyScalar(distance))
    controls.update()
    draw()
  }
  const resize = () => {
    const width = Math.max(host.clientWidth, 1)
    const height = Math.max(host.clientHeight, 1)
    renderer.setSize(width, height)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    draw()
  }
  controls.addEventListener('change', draw)
  resize()
  reset()
  const observer = new ResizeObserver(resize)
  observer.observe(host)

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
      observer.disconnect()
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('pointerup', pointerUp)
      canvas.removeEventListener('pointercancel', pointerCancel)
      canvas.removeEventListener('webglcontextlost', contextLost)
      controls.removeEventListener('change', draw)
      controls.dispose()
      disposeObjects(scene)
      sun.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
