import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { gsap } from 'gsap'

const INDIA = { lon: 78.9, lat: 21.0 }

function loadEarthTexture(renderer) {
  const texture = new THREE.TextureLoader().load(
    `${import.meta.env.BASE_URL}data/blue-marble.jpg`,
    undefined,
    undefined,
    (error) => console.error('Could not load the local NASA Blue Marble texture.', error),
  )
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
  return texture
}

function pointOnSphere(lon, lat, radius = 1.012) {
  const phi = THREE.MathUtils.degToRad(90 - lat)
  const theta = THREE.MathUtils.degToRad(lon + 180)
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  )
}

export default function GlobeStage({ focusLocation = null, animateFocus = false, interactive = false, scrollRotate = false }) {
  const mountRef = useRef(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
    camera.position.set(0, 0, 4.35)
    const target = focusLocation && Number.isFinite(Number(focusLocation.latitude)) && Number.isFinite(Number(focusLocation.longitude))
      ? { lon: Number(focusLocation.longitude), lat: Number(focusLocation.latitude) }
      : INDIA

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.setClearColor(0x000000, 0)
    mount.appendChild(renderer.domElement)

    const group = new THREE.Group()
    scene.add(group)
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 96),
      new THREE.MeshStandardMaterial({ map: loadEarthTexture(renderer), roughness: 1, metalness: 0 }),
    )
    group.add(earth)

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.07, 64, 64),
      new THREE.MeshBasicMaterial({ color: 0x63b9e8, transparent: true, opacity: 0.16, side: THREE.BackSide }),
    )
    group.add(atmosphere)

    const marker = new THREE.Group()
    marker.position.copy(pointOnSphere(target.lon, target.lat, 1.008))
    marker.lookAt(marker.position.clone().multiplyScalar(3))
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.022, 18, 18), new THREE.MeshBasicMaterial({ color: 0xffc987 }))
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.044, 36), new THREE.MeshBasicMaterial({ color: 0xffc987, transparent: true, opacity: 0.9, side: THREE.DoubleSide }))
    marker.add(pin, halo)
    group.add(marker)

    scene.add(new THREE.AmbientLight(0xc0d7ce, 1.5))
    const keyLight = new THREE.DirectionalLight(0xffe0b6, 2.2)
    keyLight.position.set(-3, 2, 4)
    scene.add(keyLight)
    const rimLight = new THREE.PointLight(0x3c9fe0, 3.2, 10)
    rimLight.position.set(2, -1, -2)
    scene.add(rimLight)

    const indiaRotation = -Math.PI / 2 - THREE.MathUtils.degToRad(INDIA.lon)
    const indiaTilt = THREE.MathUtils.degToRad(-INDIA.lat * 0.22)
    group.rotation.y = indiaRotation
    group.rotation.x = indiaTilt
    const baseRotationY = group.rotation.y
    const baseRotationX = group.rotation.x
    let dragYaw = 0
    let dragPitch = 0
    let scrollRotation = 0
    let idleRotation = 0
    let pointer = null
    const heroSection = scrollRotate ? mount.closest('.hero-section') : null
    const heroStart = heroSection ? heroSection.getBoundingClientRect().top + window.scrollY : 0
    const updateScrollRotation = () => {
      if (!heroSection) return
      scrollRotation = THREE.MathUtils.clamp((window.scrollY - heroStart) / heroSection.offsetHeight, 0, 1) * Math.PI * 2
    }
    const canvas = renderer.domElement
    const onPointerDown = (event) => {
      if (event.button !== 0) return
      pointer = { x: event.clientX, y: event.clientY }
      canvas.setPointerCapture(event.pointerId)
      canvas.style.cursor = 'grabbing'
    }
    const onPointerMove = (event) => {
      if (!pointer) return
      dragYaw += (event.clientX - pointer.x) * 0.006
      dragPitch = THREE.MathUtils.clamp(dragPitch + (event.clientY - pointer.y) * 0.004, -0.75, 0.75)
      pointer = { x: event.clientX, y: event.clientY }
    }
    const onPointerUp = () => {
      pointer = null
      canvas.style.cursor = 'grab'
    }
    if (interactive) {
      canvas.style.touchAction = 'pan-y'
      canvas.style.cursor = 'grab'
      canvas.addEventListener('pointerdown', onPointerDown)
      canvas.addEventListener('pointermove', onPointerMove)
      canvas.addEventListener('pointerup', onPointerUp)
      canvas.addEventListener('pointercancel', onPointerUp)
    }
    if (scrollRotate) {
      updateScrollRotation()
      window.addEventListener('scroll', updateScrollRotation, { passive: true })
    }

    if (animateFocus && focusLocation && target !== INDIA) {
      gsap.to(group.rotation, {
        y: -Math.PI / 2 - THREE.MathUtils.degToRad(target.lon),
        x: THREE.MathUtils.degToRad(-target.lat * 0.22),
        duration: 1.25,
        ease: 'power3.inOut',
      })
      gsap.to(camera.position, { z: 3.65, duration: 1.25, ease: 'power3.inOut' })
    }
    gsap.fromTo(group.scale, { x: 0.83, y: 0.83, z: 0.83 }, { x: 1, y: 1, z: 1, duration: 1.5, ease: 'power3.out' })
    gsap.fromTo(mount, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 1.2, delay: 0.15, ease: 'power3.out' })

    const resize = () => {
      const width = Math.max(1, mount.clientWidth)
      const height = Math.max(1, mount.clientHeight)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(mount)
    resize()

    let frame = 0
    let running = true
    const animate = () => {
      if (!running) return
      if (interactive || scrollRotate) {
        idleRotation += 0.00018
        group.rotation.y = baseRotationY + idleRotation + scrollRotation + dragYaw
        group.rotation.x = THREE.MathUtils.clamp(baseRotationX + dragPitch, -1.15, 1.15)
      } else {
        group.rotation.y += 0.0008
      }
      marker.rotation.z += 0.0005
      renderer.render(scene, camera)
      frame = requestAnimationFrame(animate)
    }
    animate()

    return () => {
      running = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('scroll', updateScrollRotation)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      gsap.killTweensOf(group.scale)
      gsap.killTweensOf(mount)
      earth.geometry.dispose()
      earth.material.map?.dispose()
      earth.material.dispose()
      atmosphere.geometry.dispose()
      atmosphere.material.dispose()
      pin.geometry.dispose(); pin.material.dispose()
      halo.geometry.dispose(); halo.material.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
    }
  }, [focusLocation?.latitude, focusLocation?.longitude, animateFocus, interactive, scrollRotate])

  const label = focusLocation?.name
    ? `${focusLocation.name.toUpperCase()} · ${Number(focusLocation.latitude).toFixed(2)}° / ${Number(focusLocation.longitude).toFixed(2)}°`
    : 'INDIA · 20.59° N / 78.96° E'

  return <div className="globe-stage" ref={mountRef} aria-label={`A slowly rotating 3D globe focused on ${focusLocation?.name || 'India'}`} role="img"><div className="globe-orbit orbit-one" /><div className="globe-orbit orbit-two" /><div className="globe-label"><span /> {label}</div></div>
}
