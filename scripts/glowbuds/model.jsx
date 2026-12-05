import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { createRoot, extend, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GlowbudTraitAvatarAsset } from '../../docs/asset-generation/code-examples/RedShellIdleCritterAsset.example'
import { composeGlowbudDisplayTraits } from '../../docs/asset-generation/preview/red-shell/glowbudsDisplayMapping'

extend(THREE)

class FrameBoundary extends React.Component {
  state = { crashed: false }
  static getDerivedStateFromError() { return { crashed: true } }
  componentDidCatch() { this.props.failed() }
  render() { return this.state.crashed ? null : this.props.children }
}

// Measure each visible mesh after the avatar's animated pose has been applied.
// Measuring one box for the whole figure would include empty space around tall plants.
function measurePose(model) {
  const bounds = new THREE.Box3()
  const parts = []
  model.updateWorldMatrix(true, true)
  model.traverseVisible(part => {
    if (!part.geometry) return
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox()
    const box = part.geometry.boundingBox.clone().applyMatrix4(part.matrixWorld)
    if (!box.isEmpty()) {
      bounds.union(box)
      parts.push(box)
    }
  })
  const target = bounds.getCenter(new THREE.Vector3())
  const front = new THREE.Vector3(0, 0.057, 1).normalize()
  const up = new THREE.Vector3(0, front.z, -front.y)
  const point = new THREE.Vector3()
  const tan = Math.tan(THREE.MathUtils.degToRad(37 / 2))
  function fit(aspect) {
    let distance = 0
    for (const { min, max } of parts) {
      for (const x of [min.x, max.x]) {
        for (const y of [min.y, max.y]) {
          for (const z of [min.z, max.z]) {
            point.set(x, y, z).sub(target)
            const extent = Math.max(Math.abs(point.dot(up)), Math.abs(point.x) / aspect)
            distance = Math.max(distance, point.dot(front) + extent / (0.83 * tan))
          }
        }
      }
    }
    return distance
  }
  return { target, front, fit }
}

function Avatar({ token, traits, ready, reduced }) {
  const model = useRef()
  const controls = useRef()
  const pose = useRef()
  const { gl, camera, invalidate } = useThree()

  useEffect(() => {
    const canvas = gl.domElement
    const orbit = new OrbitControls(camera, canvas)
    controls.current = orbit
    orbit.enableDamping = !reduced
    orbit.dampingFactor = 0.075
    orbit.rotateSpeed = 0.72
    orbit.zoomSpeed = 0.7
    orbit.enablePan = false
    orbit.minPolarAngle = 0.18
    orbit.maxPolarAngle = Math.PI * 0.8
    const redraw = () => invalidate()
    const reset = () => {
      if (!pose.current) return
      const { target, distance, front } = pose.current
      orbit.target.copy(target)
      camera.position.copy(target).addScaledVector(front, distance)
      orbit.update()
      redraw()
    }
    const key = event => {
      if (!pose.current) return
      const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
      switch (event.key) {
        case 'ArrowLeft': spherical.theta -= 0.16; break
        case 'ArrowRight': spherical.theta += 0.16; break
        case 'ArrowUp': spherical.phi -= 0.12; break
        case 'ArrowDown': spherical.phi += 0.12; break
        case '+': case '=': spherical.radius *= 0.88; break
        case '-': spherical.radius /= 0.88; break
        case 'Home': event.preventDefault(); reset(); return
        default: return
      }
      event.preventDefault()
      camera.position.setFromSpherical(spherical).add(orbit.target)
      orbit.update()
      redraw()
    }
    orbit.addEventListener('change', redraw)
    canvas.addEventListener('dblclick', reset)
    canvas.addEventListener('keydown', key)
    invalidate()
    return () => {
      canvas.removeEventListener('dblclick', reset)
      canvas.removeEventListener('keydown', key)
      orbit.removeEventListener('change', redraw)
      orbit.dispose()
    }
  }, [gl, camera, invalidate, reduced])

  useFrame(({ size }) => {
    const orbit = controls.current
    if (!orbit || !size.height || !size.width) return
    const aspect = size.width / size.height
    const initial = !pose.current
    if (initial) pose.current = measurePose(model.current)
    const p = pose.current
    if (p.aspect !== aspect) {
      const distance = p.fit(aspect)
      orbit.target.copy(p.target)
      if (initial) {
        camera.position.copy(p.target).addScaledVector(p.front, distance)
      } else {
        camera.position.sub(p.target).multiplyScalar(distance / p.distance).add(p.target)
      }
      p.aspect = aspect
      p.distance = distance
      orbit.minDistance = distance * 0.5
      orbit.maxDistance = distance * 1.5
    }
    orbit.update()
    if (initial) requestAnimationFrame(ready)
  })

  return <>
    <color attach="background" args={[token.color]} />
    <ambientLight color="#fff5eb" intensity={0.88} />
    <hemisphereLight args={['#fff0bd', token.color, 0.62]} />
    <directionalLight position={[-4.2, 5.8, 4.6]} intensity={2.65} color="#fff1b1" />
    <directionalLight position={[4.8, 2.8, -3.8]} intensity={1.05} color="#8ff5ec" />
    <group ref={model} rotation-y={Math.PI}>
      <GlowbudTraitAvatarAsset traits={traits} animation="idle" activity={reduced ? 0 : 1} />
    </group>
  </>
}

window.mountGlowbud = async function mountGlowbud(frame, token, onLoss) {
  const { traits, unmatched } = composeGlowbudDisplayTraits(token.attributes)
  if (unmatched.length) throw new Error('Unknown Glowbud trait')

  const canvas = document.createElement('canvas')
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label',
    'Glowbud #' + token.id + '. Drag or use arrow keys to rotate. Pinch, scroll or use + and − to zoom. Double click or press Home to reset.')
  frame.append(canvas)
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true })
  if (!context) throw new Error('WebGL2 unavailable')

  const root = createRoot(canvas)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let observer, onError
  function close() {
    observer?.disconnect()
    canvas.removeEventListener('webglcontextlost', onError)
    root.unmount()
  }
  try {
    await root.configure({
      gl: { context, antialias: true, alpha: false },
      camera: { position: [0, 0.18, 6.75], fov: 37 },
      dpr: [1, 1.7],
      size: { top: 0, left: 0, width: frame.clientWidth, height: frame.clientHeight },
    })
    return await new Promise((resolve, reject) => {
      let live = false
      onError = () => live ? onLoss() : reject(new Error('WebGL interrupted'))
      canvas.addEventListener('webglcontextlost', onError)
      function setActive(active) {
        const state = store.getState()
        const mode = active && !reduced ? 'always' : 'demand'
        if (state.frameloop !== mode) state.setFrameloop(mode)
        if (active) state.invalidate()
      }
      const ready = () => {
        live = true
        resolve({ close, setActive })
      }
      const store = root.render(
        <FrameBoundary failed={onError}>
          <Avatar token={token} traits={traits} ready={ready} reduced={reduced} />
        </FrameBoundary>
      )
      observer = new ResizeObserver(() => {
        if (frame.clientWidth && frame.clientHeight) store.getState().setSize(frame.clientWidth, frame.clientHeight)
      })
      observer.observe(frame)
    })
  } catch (err) {
    close()
    throw err
  }
}
