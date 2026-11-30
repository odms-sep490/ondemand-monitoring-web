import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

import {
  prefersReducedMotion,
  resolveDrone3DStageParams,
  supportsWebGL,
  type Drone3DStageParams,
} from './missionDroneStageConfig'
import { MissionDroneStaticFallback } from './MissionDroneStaticFallback'

const MODEL_URL = '/models/uav-quadcopter.glb'
const MAX_DPR = 1.75
const MAX_DRAG_YAW = 0.68
const MAX_DRAG_PITCH = 0.24

/** Build a clean low-poly procedural fallback quadcopter if the GLB fails to load. */
function buildFallbackQuadcopter(): {
  root: THREE.Group
  propellers: THREE.Object3D[]
  navLeds: THREE.Mesh[]
} {
  const root = new THREE.Group()
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.35 })
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xe8eff8, roughness: 0.28, metalness: 0.15 })
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x1565e8, roughness: 0.3, metalness: 0.25 })
  const propMat = new THREE.MeshStandardMaterial({ color: 0x293548, roughness: 0.35, metalness: 0.25 })

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.76), bodyMat)
  chassis.position.y = 0.28
  chassis.castShadow = true
  root.add(chassis)

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.6), shellMat)
  canopy.position.set(0, 0.38, -0.02)
  canopy.castShadow = true
  root.add(canopy)

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.12), accentMat)
  stripe.position.set(0, 0.42, -0.16)
  root.add(stripe)

  const propellers: THREE.Object3D[] = []
  const navLeds: THREE.Mesh[] = []
  const coords: Array<[number, number, boolean]> = [
    [-0.66, -0.62, true],
    [0.66, -0.62, true],
    [-0.66, 0.62, false],
    [0.66, 0.62, false],
  ]

  coords.forEach(([x, z, isFront], idx) => {
    const armLen = Math.hypot(x, z) * 0.9
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.045, 0.06), bodyMat)
    arm.position.set(x * 0.5, 0.29, z * 0.5)
    arm.rotation.y = -Math.atan2(z, x)
    arm.castShadow = true
    root.add(arm)

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 14), bodyMat)
    motor.position.set(x, 0.33, z)
    root.add(motor)

    const ledMat = new THREE.MeshStandardMaterial({
      color: isFront ? 0x10b981 : 0xef4444,
      emissive: isFront ? 0x10b981 : 0xef4444,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    })
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), ledMat)
    led.position.set(x, 0.26, z)
    root.add(led)
    navLeds.push(led)

    const propGroup = new THREE.Group()
    propGroup.name = `Prop_${idx}`
    propGroup.position.set(x, 0.4, z)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.012, 0.068), propMat)
    propGroup.add(blade)
    root.add(propGroup)
    propellers.push(propGroup)
  })

  return { root, propellers, navLeds }
}

/** Build the 3D green completion checkmark + rotating confirmation ring (Stage 6: Nghiệm thu). */
function buildCompletionCheckmarkGroup(): THREE.Group {
  const group = new THREE.Group()
  group.position.set(0, 1.08, 0)
  group.visible = false

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.35,
  })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.032, 14, 48), ringMat)
  ring.name = 'CompletionRing'
  group.add(ring)

  const discMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
  })
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.35, 36), discMat)
  group.add(disc)

  // Smooth 3D tube checkmark
  const checkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.16, 0.0, 0),
    new THREE.Vector3(-0.04, -0.12, 0),
    new THREE.Vector3(0.18, 0.13, 0),
  ])
  const checkMat = new THREE.MeshStandardMaterial({
    color: 0xecfdf5,
    emissive: 0x34d399,
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.15,
  })
  const checkMesh = new THREE.Mesh(new THREE.TubeGeometry(checkCurve, 20, 0.036, 10, false), checkMat)
  checkMesh.position.z = 0.02
  group.add(checkMesh)

  return group
}

export default function MissionDrone3DStage({
  status,
  accent,
  label,
}: {
  status: string
  accent: string
  label: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [webglReady] = useState(() => supportsWebGL())
  const targetParamsRef = useRef<Drone3DStageParams>(resolveDrone3DStageParams(status))
  targetParamsRef.current = resolveDrone3DStageParams(status)

  useEffect(() => {
    if (!webglReady) return
    const container = containerRef.current
    if (!container) return

    const reducedMotion = prefersReducedMotion()
    const width = Math.max(container.clientWidth, 128)
    const height = Math.max(container.clientHeight, 96)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 40)
    const baseCamPos = new THREE.Vector3(3.15, 2.35, 3.15)
    camera.position.copy(baseCamPos)
    camera.lookAt(0, 0.42, 0)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      })
    } catch {
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR))
    renderer.setSize(width, height, false)
    renderer.setClearColor(0x000000, 0)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    renderer.domElement.className = 'mgr-drone3d-canvas'
    container.appendChild(renderer.domElement)

    // Soft studio lighting
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 1.25)
    scene.add(hemiLight)

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55)
    keyLight.position.set(3.5, 6.2, 3.0)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(512, 512)
    keyLight.shadow.camera.near = 1
    keyLight.shadow.camera.far = 14
    keyLight.shadow.camera.left = -2.2
    keyLight.shadow.camera.right = 2.2
    keyLight.shadow.camera.top = 2.2
    keyLight.shadow.camera.bottom = -2.2
    keyLight.shadow.bias = -0.0005
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75)
    rimLight.position.set(-3.2, 2.4, -2.8)
    scene.add(rimLight)

    // Interactive root rig (handles mouse parallax & limited drag rotation)
    const rig = new THREE.Group()
    scene.add(rig)

    // Holographic landing platform
    const padGroup = new THREE.Group()
    rig.add(padGroup)

    const padBaseMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.42,
      roughness: 0.35,
      metalness: 0.2,
    })
    const padDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 0.045, 6), padBaseMat)
    padDisc.position.y = -0.025
    padDisc.receiveShadow = true
    padGroup.add(padDisc)

    const padRimMat = new THREE.MeshBasicMaterial({
      color: targetParamsRef.current.accentHex,
      transparent: true,
      opacity: 0.65,
    })
    const padRim = new THREE.Mesh(new THREE.RingGeometry(1.06, 1.13, 48), padRimMat)
    padRim.rotation.x = -Math.PI / 2
    padRim.position.y = 0.004
    padGroup.add(padRim)

    const innerRingMat = new THREE.MeshBasicMaterial({
      color: targetParamsRef.current.accentHex,
      transparent: true,
      opacity: 0.3,
    })
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.62, 36), innerRingMat)
    innerRing.rotation.x = -Math.PI / 2
    innerRing.position.y = 0.005
    padGroup.add(innerRing)

    // 2 animated radar pulse rings
    const radarRings = [0, 0.5].map((phase) => {
      const mat = new THREE.MeshBasicMaterial({
        color: targetParamsRef.current.accentHex,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 48), mat)
      mesh.rotation.x = -Math.PI / 2
      mesh.position.y = 0.008
      mesh.userData.phase = phase
      padGroup.add(mesh)
      return mesh
    })

    // Soft ambient contact shadow under drone
    const shadowDiscMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    })
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.68, 32), shadowDiscMat)
    shadowDisc.rotation.x = -Math.PI / 2
    shadowDisc.position.y = 0.006
    padGroup.add(shadowDisc)

    // Pre-flight vertical holographic scan ring (Stage 2)
    const scanGroup = new THREE.Group()
    scanGroup.visible = false
    const scanRingMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    })
    const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.018, 12, 48), scanRingMat)
    scanRing.rotation.x = Math.PI / 2
    scanGroup.add(scanRing)
    const scanWallMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const scanWall = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 0.94, 0.22, 36, 1, true), scanWallMat)
    scanGroup.add(scanWall)
    rig.add(scanGroup)

    // Downward flight scan cone (Stage 4: Bay)
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const flightCone = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.9, 28, 1, true), coneMat)
    flightCone.visible = false
    rig.add(flightCone)

    // 3D completion checkmark badge (Stage 6: Nghiệm thu)
    const completionGroup = buildCompletionCheckmarkGroup()
    rig.add(completionGroup)

    // Drone holder
    const dronePivot = new THREE.Group()
    rig.add(dronePivot)

    let propellers: THREE.Object3D[] = []
    let navLeds: THREE.Mesh[] = []
    let disposed = false

    const attachDrone = (modelRoot: THREE.Object3D, props: THREE.Object3D[], leds: THREE.Mesh[]) => {
      if (disposed) return
      dronePivot.clear()
      dronePivot.add(modelRoot)
      propellers = props
      navLeds = leds
      if (reducedMotion) {
        applyStateInstant(targetParamsRef.current)
        renderer.render(scene, camera)
      }
    }

    // Load optimized GLB quadcopter with automatic procedural fallback
    const loader = new GLTFLoader()
    loader.load(
      MODEL_URL,
      (gltf) => {
        if (disposed) return
        const model = gltf.scene
        const foundProps: THREE.Object3D[] = []
        const foundLeds: THREE.Mesh[] = []
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh
            mesh.castShadow = true
            mesh.receiveShadow = true
          }
          if (obj.name.startsWith('Prop_')) foundProps.push(obj)
          if (obj.name.startsWith('NavLED_') && (obj as THREE.Mesh).isMesh) {
            foundLeds.push(obj as THREE.Mesh)
          }
        })
        attachDrone(model, foundProps, foundLeds)
      },
      undefined,
      () => {
        const fb = buildFallbackQuadcopter()
        attachDrone(fb.root, fb.propellers, fb.navLeds)
      },
    )

    // Smooth damped animation state
    let currentAltitude = targetParamsRef.current.targetAltitude
    let currentPropSpeed = targetParamsRef.current.targetPropSpeed
    let currentLedIntensity = targetParamsRef.current.ledIntensity
    const currentAccent = new THREE.Color(targetParamsRef.current.accentHex)
    const targetAccent = new THREE.Color(targetParamsRef.current.accentHex)

    // Mouse parallax & limited drag rotation
    let pointerNormX = 0
    let pointerNormY = 0
    let isDragging = false
    let dragStartX = 0
    let dragStartY = 0
    let dragYaw = 0
    let dragPitch = 0
    let targetDragYaw = 0
    let targetDragPitch = 0

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true
      dragStartX = e.clientX
      dragStartY = e.clientY
      container.setPointerCapture?.(e.pointerId)
    }
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        pointerNormX = ((e.clientX - rect.left) / rect.width) * 2 - 1
        pointerNormY = ((e.clientY - rect.top) / rect.height) * 2 - 1
      }
      if (isDragging) {
        const dx = (e.clientX - dragStartX) / Math.max(rect.width, 100)
        const dy = (e.clientY - dragStartY) / Math.max(rect.height, 80)
        targetDragYaw = THREE.MathUtils.clamp(dx * 1.4, -MAX_DRAG_YAW, MAX_DRAG_YAW)
        targetDragPitch = THREE.MathUtils.clamp(dy * 0.6, -MAX_DRAG_PITCH, MAX_DRAG_PITCH)
      }
    }
    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return
      isDragging = false
      targetDragYaw = 0
      targetDragPitch = 0
      container.releasePointerCapture?.(e.pointerId)
    }
    const onPointerLeave = () => {
      pointerNormX = 0
      pointerNormY = 0
      if (isDragging) {
        isDragging = false
        targetDragYaw = 0
        targetDragPitch = 0
      }
    }

    container.addEventListener('pointerdown', onPointerDown)
    container.addEventListener('pointermove', onPointerMove)
    container.addEventListener('pointerup', onPointerUp)
    container.addEventListener('pointerleave', onPointerLeave)

    function applyStateInstant(p: Drone3DStageParams) {
      dronePivot.position.y = p.targetAltitude
      dronePivot.rotation.set(0, 0, 0)
      scanGroup.visible = p.scanActive
      scanGroup.position.y = 0.35
      flightCone.visible = p.flightConeActive
      flightCone.position.y = Math.max(0.2, p.targetAltitude * 0.5)
      completionGroup.visible = p.showCompletionBadge
      padRimMat.color.setHex(p.accentHex)
      innerRingMat.color.setHex(p.accentHex)
      shadowDisc.scale.setScalar(1 - Math.min(0.4, p.targetAltitude * 0.45))
      shadowDiscMat.opacity = Math.max(0.05, 0.16 - p.targetAltitude * 0.11)
    }

    // ResizeObserver for crisp responsive canvas
    const resizeObserver = new ResizeObserver(() => {
      if (disposed) return
      const w = Math.max(container.clientWidth, 128)
      const h = Math.max(container.clientHeight, 96)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
      if (reducedMotion) renderer.render(scene, camera)
    })
    resizeObserver.observe(container)

    // Pause rendering when outside viewport or tab hidden
    let inViewport = true
    let tabVisible = document.visibilityState !== 'hidden'
    let rafId = 0
    let lastTime = performance.now()
    let elapsed = 0

    const tick = (now: number) => {
      if (disposed || reducedMotion || !inViewport || !tabVisible) {
        rafId = 0
        return
      }
      const dt = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now
      elapsed += dt

      const p = targetParamsRef.current
      const damp = 1 - Math.exp(-dt * 4.5)

      currentAltitude = THREE.MathUtils.lerp(currentAltitude, p.targetAltitude, damp)
      currentPropSpeed = THREE.MathUtils.lerp(currentPropSpeed, p.targetPropSpeed, damp)
      currentLedIntensity = THREE.MathUtils.lerp(currentLedIntensity, p.ledIntensity, damp)
      targetAccent.setHex(p.accentHex)
      currentAccent.lerp(targetAccent, damp)

      padRimMat.color.copy(currentAccent)
      innerRingMat.color.copy(currentAccent)

      // Drone altitude, hover bobbing & subtle banking during flight
      const hoverOffset = p.hoverAmplitude > 0 ? Math.sin(elapsed * 2.6) * p.hoverAmplitude : 0
      const finalY = Math.max(0, currentAltitude + hoverOffset)
      dronePivot.position.y = finalY

      if (p.stageIndex === 4) {
        dronePivot.rotation.y = Math.sin(elapsed * 0.75) * 0.22
        dronePivot.rotation.z = Math.sin(elapsed * 1.4) * 0.055
        dronePivot.rotation.x = Math.cos(elapsed * 1.1) * 0.04
      } else if (p.stageIndex === 3) {
        // Subtle motor spool-up micro-vibration
        dronePivot.rotation.z = Math.sin(elapsed * 22) * 0.008
        dronePivot.rotation.x = Math.cos(elapsed * 19) * 0.008
        dronePivot.rotation.y = THREE.MathUtils.lerp(dronePivot.rotation.y, 0, damp)
      } else {
        dronePivot.rotation.x = THREE.MathUtils.lerp(dronePivot.rotation.x, 0, damp)
        dronePivot.rotation.y = THREE.MathUtils.lerp(dronePivot.rotation.y, 0, damp)
        dronePivot.rotation.z = THREE.MathUtils.lerp(dronePivot.rotation.z, 0, damp)
      }

      // Independent propeller spin (alternating CW / CCW)
      for (let i = 0; i < propellers.length; i++) {
        const dir = i === 0 || i === 3 ? 1 : -1
        propellers[i].rotation.y += currentPropSpeed * dt * dir
      }

      // Navigation LEDs
      const ledPulseFactor = p.ledPulse ? 0.55 + 0.45 * Math.sin(elapsed * 4.2) : 1.0
      for (const led of navLeds) {
        const mat = led.material as THREE.MeshStandardMaterial
        if (mat && 'emissiveIntensity' in mat) {
          mat.emissiveIntensity = currentLedIntensity * ledPulseFactor
        }
      }

      // Contact shadow scales with altitude
      const shadowScale = 1 - Math.min(0.42, finalY * 0.45)
      shadowDisc.scale.setScalar(shadowScale)
      shadowDiscMat.opacity = Math.max(0.05, 0.16 - finalY * 0.11)

      // Expanding holographic radar rings
      for (const ring of radarRings) {
        const phase = ((ring.userData.phase as number) + elapsed * p.radarSpeed * 0.35) % 1
        const s = 0.55 + phase * 0.85
        ring.scale.setScalar(s)
        const rMat = ring.material as THREE.MeshBasicMaterial
        rMat.color.copy(currentAccent)
        rMat.opacity = (1 - phase) * 0.42
      }

      // Pre-flight scanning ring sweep (Stage 2)
      scanGroup.visible = p.scanActive
      if (p.scanActive) {
        scanGroup.position.y = 0.32 + Math.sin(elapsed * 2.8) * 0.24
        scanRingMat.color.copy(currentAccent)
        scanWallMat.color.copy(currentAccent)
      }

      // Downward flight scan cone (Stage 4)
      flightCone.visible = p.flightConeActive
      if (p.flightConeActive) {
        const coneHeight = Math.max(0.25, finalY + 0.18)
        flightCone.scale.set(1, coneHeight / 0.9, 1)
        flightCone.position.y = coneHeight * 0.5
        coneMat.opacity = 0.11 + 0.04 * Math.sin(elapsed * 3.5)
      }

      // 3D completion checkmark badge (Stage 6)
      completionGroup.visible = p.showCompletionBadge
      if (p.showCompletionBadge) {
        completionGroup.position.y = 1.04 + Math.sin(elapsed * 2.1) * 0.045
        completionGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.28
      }

      // Subtle mouse parallax + damped drag rotation
      dragYaw = THREE.MathUtils.lerp(dragYaw, targetDragYaw, damp)
      dragPitch = THREE.MathUtils.lerp(dragPitch, targetDragPitch, damp)
      rig.rotation.y = dragYaw + pointerNormX * 0.14
      rig.rotation.x = dragPitch + pointerNormY * 0.06

      renderer.render(scene, camera)
      rafId = window.requestAnimationFrame(tick)
    }

    const startLoop = () => {
      if (disposed || reducedMotion || rafId || !inViewport || !tabVisible) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inViewport = entries[0]?.isIntersecting ?? true
              if (inViewport) startLoop()
            },
            { threshold: 0.05 },
          )
        : null
    intersectionObserver?.observe(container)

    const onVisibilityChange = () => {
      tabVisible = document.visibilityState !== 'hidden'
      if (tabVisible) startLoop()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    if (reducedMotion) {
      applyStateInstant(targetParamsRef.current)
      renderer.render(scene, camera)
    } else {
      startLoop()
    }

    return () => {
      disposed = true
      if (rafId) window.cancelAnimationFrame(rafId)
      intersectionObserver?.disconnect()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      container.removeEventListener('pointerdown', onPointerDown)
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerup', onPointerUp)
      container.removeEventListener('pointerleave', onPointerLeave)

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh
          mesh.geometry?.dispose()
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          mats.forEach((m) => m?.dispose())
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [webglReady])

  if (!webglReady) {
    return <MissionDroneStaticFallback status={status} accent={accent} />
  }

  return (
    <div
      ref={containerRef}
      className="mgr-drone3d-stage"
      role="img"
      aria-label={label}
      title={label}
    />
  )
}
