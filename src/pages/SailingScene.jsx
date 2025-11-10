import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Sky, KeyboardControls, useKeyboardControls } from '@react-three/drei'
import * as THREE from 'three'
import ChogsBoat from '../components/ChogsBoat'
import Water from '../components/Water'
import WalletConnect from '../components/WalletConnect'
import { useQuestStore } from '../store/questStore'
import { dAppsData } from '../utils/dappsData'

const followOffset = new THREE.Vector3(0, 5.2, 11.5)
const lookAtOffset = new THREE.Vector3(0, 1.6, 0)
const tempDirection = new THREE.Vector3()
const tempPosition = new THREE.Vector3()
const tempQuat = new THREE.Quaternion()
const tempEuler = new THREE.Euler(0, 0, 0, 'YXZ')

const keyboardMap = [
  { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
  { name: 'backward', keys: ['KeyS', 'ArrowDown'] },
  { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
  { name: 'right', keys: ['KeyD', 'ArrowRight'] },
]

const mashSeed = (seedString) => {
  let seed = 0
  for (let i = 0; i < seedString.length; i += 1) {
    seed = (seed * 1664525 + seedString.charCodeAt(i) + 1013904223) >>> 0
  }
  return seed
}

const createSeededRng = (seedString) => {
  let state = mashSeed(seedString)
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

const DISTANT_ISLANDS = [
  {
    id: 'defi',
    label: 'Đảo DeFi',
    seed: 'island-defi',
    position: [220, 0, -160],
    radius: 46,
    height: 16,
    baseColor: '#2f855a',
    topColor: '#14532d',
    beachColor: '#d9872d',
    treeCount: 28,
    treePalette: {
      trunk: '#5b3a29',
      foliage: ['#3fb982', '#2f855a', '#4ade80'],
    },
    hills: [
      { radius: 12, height: 9, offset: [0, 0] },
      { radius: 9, height: 7, offset: [-10, -6] },
      { radius: 8, height: 6, offset: [12, 5] },
    ],
    pedestals: [
      { offset: [14, 6], color: '#38bdf8' },
      { offset: [-10, 8], color: '#fbbf24' },
      { offset: [2, -14], color: '#f97316' },
    ],
  },
  {
    id: 'gaming',
    label: 'Đảo Gaming',
    seed: 'island-gaming',
    position: [-260, 0, 120],
    radius: 38,
    height: 14,
    baseColor: '#9d6b53',
    topColor: '#7b341e',
    beachColor: '#c56a1c',
    treeCount: 18,
    treePalette: {
      trunk: '#4a2f1f',
      foliage: ['#ec4899', '#f97316', '#facc15'],
    },
    hills: [
      { radius: 11, height: 7.4, offset: [3, 2] },
      { radius: 8, height: 6, offset: [-10, -4] },
    ],
    pedestals: [
      { offset: [10, -8], color: '#22d3ee' },
      { offset: [-12, 6], color: '#fb7185' },
    ],
  },
  {
    id: 'infra',
    label: 'Đảo Infra',
    seed: 'island-infra',
    position: [140, 0, 260],
    radius: 34,
    height: 13,
    baseColor: '#1f3d7a',
    topColor: '#243b6b',
    beachColor: '#d9a066',
    treeCount: 20,
    treePalette: {
      trunk: '#374151',
      foliage: ['#67e8f9', '#38bdf8'],
    },
    hills: [
      { radius: 9, height: 6.5, offset: [5, -4] },
      { radius: 7, height: 5.5, offset: [-8, 5] },
    ],
    pedestals: [
      { offset: [9, 9], color: '#a855f7' },
      { offset: [-8, -10], color: '#22c55e' },
    ],
  },
  {
    id: 'wallet',
    label: 'Đảo Wallet',
    seed: 'island-wallet',
    position: [-200, 0, -240],
    radius: 40,
    height: 15,
    baseColor: '#6b21a8',
    topColor: '#4c1d95',
    beachColor: '#eab308',
    treeCount: 24,
    treePalette: {
      trunk: '#553c9a',
      foliage: ['#c084fc', '#a855f7', '#d8b4fe'],
    },
    hills: [
      { radius: 10, height: 7.5, offset: [8, -5] },
      { radius: 8, height: 6.2, offset: [-9, 4] },
    ],
    pedestals: [
      { offset: [0, 0], color: '#f0abfc' },
      { offset: [13, 10], color: '#34d399' },
      { offset: [-15, -9], color: '#fde68a' },
    ],
  },
  {
    id: 'art',
    label: 'Đảo Nghệ Thuật',
    seed: 'island-art',
    position: [0, 0, 340],
    radius: 50,
    height: 17,
    baseColor: '#b45309',
    topColor: '#92400e',
    beachColor: '#fbbf24',
    treeCount: 32,
    treePalette: {
      trunk: '#713f12',
      foliage: ['#fb7185', '#f472b6', '#facc15', '#34d399'],
    },
    hills: [
      { radius: 15, height: 9, offset: [0, 0] },
      { radius: 10, height: 7.5, offset: [-12, 6] },
      { radius: 9, height: 6.3, offset: [13, -8] },
    ],
    pedestals: [
      { offset: [16, 4], color: '#f472b6' },
      { offset: [-18, -6], color: '#fb7185' },
      { offset: [2, -18], color: '#facc15' },
      { offset: [0, 12], color: '#22d3ee' },
    ],
  },
]

function BoatCameraRig({ boatRef }) {
  const smoothedPosition = useRef(new THREE.Vector3())
  const smoothedLookAt = useRef(new THREE.Vector3())

  useFrame((state, delta) => {
    if (!boatRef.current) return

    const boat = boatRef.current
    const camera = state.camera

    tempDirection.set(0, 0, -1).applyQuaternion(boat.quaternion).normalize()
    tempPosition.copy(boat.position).addScaledVector(tempDirection, -followOffset.z)
    tempPosition.y = boat.position.y + followOffset.y
    tempPosition.x += followOffset.x

    smoothedPosition.current.lerp(tempPosition, 1 - Math.pow(0.0015, delta * 60))
    camera.position.copy(smoothedPosition.current)

    smoothedLookAt.current.lerp(tempPosition.copy(boat.position).add(lookAtOffset), 1 - Math.pow(0.0008, delta * 60))
    camera.lookAt(smoothedLookAt.current)
  })

  return null
}

function IslandPreview({ island }) {
  const features = useMemo(() => {
    const rng = createSeededRng(island.seed || island.id)
    const treeEntries = Array.from({ length: island.treeCount || 0 }, (_, index) => {
      const angle = rng() * Math.PI * 2
      const radius = (Math.sqrt(rng()) * (island.radius - 4)) || 0
      const x = Math.cos(angle) * radius
      const z = Math.sin(angle) * radius
      const trunkHeight = 1.6 + rng() * 0.8
      const foliageHeight = 1.8 + rng() * 1.1
      const foliageScale = 1.6 + rng() * 0.8
      const foliageColor = Array.isArray(island.treePalette?.foliage)
        ? island.treePalette.foliage[index % island.treePalette.foliage.length]
        : island.treePalette?.foliage || '#38bdf8'
      return {
        position: [x, 0, z],
        trunkHeight,
        foliageHeight,
        foliageScale,
        foliageColor,
        rotation: rng() * Math.PI * 2,
      }
    })

    const beachRim = Math.max(island.radius * 1.06, island.radius + 2)

    return {
      trees: treeEntries,
      beachRadius: beachRim,
    }
  }, [island])

  const surfaceHeight = island.height - 0.4

  return (
    <group position={island.position}>
      <mesh castShadow receiveShadow position={[0, island.height / 2 - 0.4, 0]} scale={[island.radius, island.height, island.radius]}>
        <cylinderGeometry args={[1.05, 1.18, 1, 10]} />
        <meshStandardMaterial color={island.baseColor} roughness={0.72} metalness={0.18} />
      </mesh>

      <mesh castShadow receiveShadow position={[0, island.height * 0.15, 0]} scale={[features.beachRadius, island.height * 0.3, features.beachRadius]}>
        <cylinderGeometry args={[1.1, 1.1, 1, 16]} />
        <meshStandardMaterial color={island.beachColor || '#cbd5f5'} roughness={0.8} metalness={0.1} />
      </mesh>

      {island.hills?.map((hill, idx) => (
        <mesh
          key={`hill-${island.id}-${idx}`}
          castShadow
          position={[hill.offset[0], surfaceHeight + hill.height / 2, hill.offset[1]]}
        >
          <coneGeometry args={[hill.radius, hill.height, 6]} />
          <meshStandardMaterial color={island.topColor} roughness={0.6} metalness={0.12} />
        </mesh>
      ))}

      {features.trees.map((tree, idx) => (
        <group key={`tree-${island.id}-${idx}`} position={[tree.position[0], surfaceHeight, tree.position[2]]} rotation={[0, tree.rotation, 0]}>
          <mesh position={[0, tree.trunkHeight / 2, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.3, tree.trunkHeight, 6]} />
            <meshStandardMaterial color={island.treePalette?.trunk || '#4a3f35'} roughness={0.7} metalness={0.1} />
          </mesh>
          <mesh position={[0, tree.trunkHeight + tree.foliageHeight / 2, 0]} castShadow>
            <coneGeometry args={[tree.foliageScale, tree.foliageHeight, 6]} />
            <meshStandardMaterial color={tree.foliageColor} roughness={0.55} metalness={0.08} />
          </mesh>
        </group>
      ))}

      {island.pedestals?.map((pedestal, idx) => (
        <group key={`pedestal-${island.id}-${idx}`} position={[pedestal.offset[0], surfaceHeight + 0.4, pedestal.offset[1]]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[1.4, 1.2, 0.6, 12]} />
            <meshStandardMaterial color="#1f2937" roughness={0.4} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.6, 0]} castShadow>
            <cylinderGeometry args={[1.1, 1.1, 0.2, 12]} />
            <meshStandardMaterial color={pedestal.color || '#38bdf8'} roughness={0.3} metalness={0.4} emissive={(pedestal.color || '#38bdf8')} emissiveIntensity={0.35} />
          </mesh>
          <mesh position={[0, 1.1, 0]} castShadow rotation={[Math.PI / 2, 0, 0]}>
            <octahedronGeometry args={[0.45, 0]} />
            <meshStandardMaterial color="#e0f2fe" emissive="#93c5fd" emissiveIntensity={0.45} roughness={0.25} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function SeaScenery({ size, islands }) {
  const rockPositions = useMemo(() => {
    const positions = []
    const radius = size * 0.22
    const rockCount = 18
    for (let i = 0; i < rockCount; i += 1) {
      const angle = (i / rockCount) * Math.PI * 2
      const distance = radius + Math.random() * (radius * 0.35)
      const x = Math.cos(angle) * distance
      const z = Math.sin(angle) * distance
      const scale = 1.1 + Math.random() * 1.9
      positions.push({ position: [x, -0.08, z], scale })
    }
    return positions
  }, [size])

  return (
    <group>
      <Water
        size={size}
        resolution={320}
        position={[0, 0, 0]}
        materialConfig={{
          uWaveHeight: 0.82,
          uWaveScale: 0.18,
          uWaveSpeed: 0.48,
          uColorDeep: new THREE.Color('#04366d'),
          uColorShallow: new THREE.Color('#1aa9ff'),
          uFoamThreshold: 0.32,
        }}
      />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.75, 0]} receiveShadow>
        <planeGeometry args={[size * 1.2, size * 1.2]} />
        <meshStandardMaterial color="#062a4f" roughness={0.95} metalness={0.05} />
      </mesh>

      {islands.map((island) => (
        <IslandPreview key={island.id} island={island} />
      ))}

      {rockPositions.map((rock, index) => (
        <mesh key={`rock-${index}`} position={rock.position} scale={rock.scale} castShadow receiveShadow>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#2e3a45" roughness={0.9} metalness={0.1} />
        </mesh>
      ))}
    </group>
  )
}

function BoatTracker({ boatRef, islands, onUpdate, onNearIsland }) {
  const lastUpdate = useRef(0)

  useFrame(({ clock }) => {
    const boat = boatRef.current
    if (!boat) return
    if (clock.elapsedTime - lastUpdate.current < 0.08) return
    boat.getWorldQuaternion(tempQuat)
    tempEuler.setFromQuaternion(tempQuat, 'YXZ')
    const updatePayload = {
      x: boat.position.x,
      z: boat.position.z,
      heading: tempEuler.y,
    }
    onUpdate(updatePayload)

    if (Array.isArray(islands) && onNearIsland) {
      let closest = null
      let closestDist = Infinity
      islands.forEach((island) => {
        const dx = boat.position.x - island.position[0]
        const dz = boat.position.z - island.position[2]
        const dist = Math.sqrt(dx * dx + dz * dz) - (island.radius || 40)
        if (dist < closestDist) {
          closestDist = dist
          closest = island
        }
      })
      onNearIsland({
        island: closest,
        distance: closestDist,
        boat: updatePayload,
      })
    }
    lastUpdate.current = clock.elapsedTime
  })

  return null
}

function ControlsHint({ visible }) {
  if (!visible) return null

  return (
    <div className="pointer-events-none absolute bottom-16 left-8">
      <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/15 bg-black/35 px-4 py-2 text-white/80 backdrop-blur">
        <div className="flex items-center gap-1 text-xs font-semibold tracking-widest">
          <span className="rounded-md border border-white/40 px-2 py-1">W</span>
          <span className="rounded-md border border-white/40 px-2 py-1">A</span>
          <span className="rounded-md border border-white/40 px-2 py-1">S</span>
          <span className="rounded-md border border-white/40 px-2 py-1">D</span>
        </div>
        <span className="text-[11px] uppercase tracking-wide text-white/60">Space: Brake</span>
      </div>
    </div>
  )
}

function QuestProgressBar({ discovered, total, levelInfo }) {
  const progress = total > 0 ? Math.min(1, discovered / total) : 0

  return (
    <div className="pointer-events-none absolute bottom-6 left-1/2 w-[min(520px,90%)] -translate-x-1/2">
      <div className="pointer-events-auto rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-white/80 backdrop-blur">
        <div className="flex items-center justify-between text-xs uppercase tracking-wide text-white/60">
          <span>Quest • Khám phá đảo</span>
          <span>
            Level {levelInfo.level} · {discovered}/{total}
          </span>
        </div>
        <div className="mt-2 h-2.5 rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-sky-300 to-emerald-300"
            style={{ width: `${Math.max(progress * 100, 4)}%` }}
          />
        </div>
      </div>
    </div>
  )
}

const walkFront = new THREE.Vector2()
const walkSide = new THREE.Vector2()

function IslandWalkRig({ island, onRequestExit }) {
  const [, getKeys] = useKeyboardControls()
  const positionRef = useRef(new THREE.Vector2(0, 0))
  const avatarRef = useRef(null)

  useEffect(() => {
    positionRef.current.set(0, 0)
  }, [island?.id])

  useEffect(() => {
    const handleKey = (event) => {
      if (event.repeat) return
      if (event.code === 'KeyB') {
        onRequestExit()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onRequestExit])

  useFrame(({ camera }, delta) => {
    if (!island) return
    const { forward, backward, left, right } = getKeys()
    walkFront.set(0, Number(backward) - Number(forward))
    walkSide.set(Number(right) - Number(left), 0)
    const move = walkSide.add(walkFront)
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(Math.max(island.radius * 0.4, 8) * delta)
      positionRef.current.add(move)
      const limit = Math.max(island.radius - 4, 6)
      const currentLen = positionRef.current.length()
      if (currentLen > limit) {
        positionRef.current.multiplyScalar(limit / currentLen)
      }
    }

    const worldTarget = new THREE.Vector3(
      island.position[0] + positionRef.current.x,
      island.height * 0.12,
      island.position[2] + positionRef.current.y
    )
    const cameraTarget = worldTarget.clone().add(new THREE.Vector3(0, island.height + 20, island.radius * 0.55))
    camera.position.lerp(cameraTarget, 1 - Math.pow(0.0025, delta * 60))
    camera.lookAt(worldTarget.x, worldTarget.y + 3, worldTarget.z)

    if (avatarRef.current) {
      avatarRef.current.position.set(worldTarget.x, worldTarget.y + 0.8, worldTarget.z)
    }
  })

  if (!island) return null

  return (
    <group>
      <mesh ref={avatarRef} castShadow>
        <sphereGeometry args={[0.7, 16, 16]} />
        <meshStandardMaterial color="#f97316" roughness={0.4} metalness={0.15} emissive="#fb923c" emissiveIntensity={0.2} />
      </mesh>
    </group>
  )
}

function MiniMapOverlay({ boat, islands, walletConnected, walletAddress, onConnect, onDisconnect }) {
  const size = 150
  const radius = size / 2 - 8
  const worldRadius = 360

  const project = (x, z) => {
    const len = Math.sqrt(x * x + z * z)
    const scale = len > worldRadius ? worldRadius / len : 1
    return {
      x: (x * scale / worldRadius) * radius,
      y: (z * scale / worldRadius) * radius,
    }
  }

  const pos = project(boat.x, boat.z)
  const headingDeg = ((boat.heading ?? 0) * 180) / Math.PI * -1

  return (
    <div className="pointer-events-none absolute top-8 right-8 flex flex-col items-end gap-3">
      <div className="pointer-events-auto rounded-full border border-white/20 bg-white/10 px-4 py-2 shadow-[0_12px_35px_rgba(10,40,80,0.55)] backdrop-blur-lg">
        <WalletConnect
          walletConnected={walletConnected}
          walletAddress={walletAddress}
          onConnect={onConnect}
          onDisconnect={onDisconnect}
          variant="overlay"
        />
      </div>

      <div className="relative flex h-[150px] w-[150px] items-center justify-center rounded-full border border-white/25 bg-white/10 shadow-[0_25px_60px_rgba(15,40,80,0.55)] backdrop-blur-xl">
        <svg width={size} height={size}>
          <defs>
            <radialGradient id="oceanGlow" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stopColor="rgba(40,148,255,0.65)" />
              <stop offset="70%" stopColor="rgba(8,53,120,0.85)" />
              <stop offset="100%" stopColor="rgba(3,24,65,0.95)" />
            </radialGradient>
          </defs>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="url(#oceanGlow)" stroke="rgba(165,215,255,0.45)" strokeWidth="2.5" />
          <circle cx={size / 2} cy={size / 2} r={radius * 0.66} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" strokeDasharray="6 6" />
          <circle cx={size / 2} cy={size / 2} r={radius * 0.33} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1.2" strokeDasharray="4 6" />

          {islands.map((island) => {
            const projected = project(island.position[0], island.position[2])
            return (
              <g key={`island-marker-${island.id}`} transform={`translate(${size / 2 + projected.x} ${size / 2 + projected.y})`}>
                <circle cx={0} cy={0} r={4.5} fill="rgba(255,255,255,0.75)" />
                <circle cx={0} cy={0} r={3} fill={island.accent} />
              </g>
            )
          })}

          <g transform={`translate(${size / 2 + pos.x} ${size / 2 + pos.y})`}>
            <circle cx={0} cy={0} r={6} fill="#38bdf8" stroke="#fff" strokeWidth={2} />
            <g transform={`rotate(${headingDeg})`}>
              <path d="M0 -14 L-5 -3 L5 -3 Z" fill="#38bdf8" stroke="#fff" strokeWidth={1.4} strokeLinejoin="round" />
            </g>
          </g>
        </svg>
        <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/40 px-3 py-0.5 text-[11px] font-medium text-white/80">
          Mini Map
        </div>
      </div>
    </div>
  )
}

function LandingPrompt({ candidate }) {
  if (!candidate?.island) return null
  const { island, distance } = candidate
  const safeDistance = Math.max(island.radius * 0.35, 18)
  const approach = 1 - THREE.MathUtils.clamp(distance / safeDistance, 0, 1)
  return (
    <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2">
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-white/85 backdrop-blur">
        <div className="flex flex-col">
          <span className="text-xs uppercase tracking-[0.3em] text-white/60">Đang tiếp cận</span>
          <span className="text-base font-semibold">{island.label || `Đảo ${island.id}`}</span>
        </div>
        <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.3em]">
          <span className="rounded-md border border-white/40 bg-white/10 px-2 py-1 text-white">E</span>
          <span className="text-white/70">Cập bến</span>
        </div>
        <div className="w-24 overflow-hidden rounded-full bg-white/15">
          <div className="h-2 bg-sky-400" style={{ width: `${Math.max(approach * 100, 5)}%` }} />
        </div>
      </div>
    </div>
  )
}

function computeIslandZones(islandId, baseDapps, questList) {
  const categoryMap = {
    defi: 'DeFi',
    gaming: 'Gaming',
    infra: 'Infrastructure',
    wallet: 'Wallet',
    art: 'Art',
  }
  const category = categoryMap[islandId]
  const relevant = baseDapps.filter((dapp) =>
    !category ? true : (Array.isArray(dapp.categories) && dapp.categories.some((cat) => cat?.toLowerCase().includes(category.toLowerCase())))
  )
  const fallback = baseDapps.length ? baseDapps : relevant
  const byPopularity = [...relevant].sort(
    (a, b) => (b.tvl || b.popularityScore || 0) - (a.tvl || a.popularityScore || 0)
  )
  const byNewest = [...relevant].sort(
    (a, b) =>
      new Date(b.launchDate || b.createdAt || b.updatedAt || 0).getTime() -
      new Date(a.launchDate || a.createdAt || a.updatedAt || 0).getTime()
  )

  const incompleteQuest = (questList || []).find((quest) => quest.unlocked && !quest.completed)
  const questCategory = Array.isArray(incompleteQuest?.categories)
    ? incompleteQuest.categories[0]
    : incompleteQuest?.category

  let questCandidates = []
  if (questCategory) {
    questCandidates = baseDapps.filter(
      (dapp) =>
        Array.isArray(dapp.categories) &&
        dapp.categories.some((cat) => cat?.toLowerCase().includes(String(questCategory).toLowerCase()))
    )
  }
  if (!questCandidates || questCandidates.length === 0) {
    questCandidates = relevant.length ? relevant : fallback
  }

  return {
    hot: byPopularity.slice(0, 4),
    newcomers: byNewest.slice(0, 4),
    quest: questCandidates.slice(0, 4),
  }
}

function IslandZonesPanel({ island, zones, onRequestExit }) {
  if (!island || !zones) return null

  const zoneSections = [
    { title: 'Khu vực A — Hot dApps', data: zones.hot, tone: 'from-amber-400/20 to-amber-400/5' },
    { title: 'Khu vực B — Newcomers', data: zones.newcomers, tone: 'from-sky-400/20 to-sky-400/5' },
    { title: 'Khu vực C — Quest Focus', data: zones.quest, tone: 'from-emerald-400/20 to-emerald-400/5' },
  ]

  return (
    <div className="pointer-events-none absolute top-24 right-8 w-[340px] space-y-4 text-white/85">
      <div className="pointer-events-auto rounded-3xl border border-white/15 bg-white/10 px-5 py-4 backdrop-blur">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-white/60">Khám phá</p>
            <h3 className="text-lg font-semibold text-white">{island.label || `Đảo ${island.id}`}</h3>
          </div>
          <button
            type="button"
            onClick={onRequestExit}
            className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white/70 hover:bg-white/20"
          >
            Trở lại biển (B)
          </button>
        </div>
      </div>

      {zoneSections.map((section, index) => (
        <div
          key={section.title}
          className={`pointer-events-auto rounded-3xl border border-white/10 bg-gradient-to-br ${section.tone} px-4 py-4 backdrop-blur`}
        >
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">{section.title}</p>
          <div className="mt-3 space-y-2">
            {section.data && section.data.length > 0 ? (
              section.data.map((dapp) => (
                <a
                  key={dapp.id}
                  href={dapp.url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/85 transition hover:bg-white/15"
                >
                  <div className="h-9 w-9 overflow-hidden rounded-xl border border-white/15 bg-white/10">
                    {dapp.logoImage ? (
                      <img src={dapp.logoImage} alt={dapp.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-white/70">
                        {dapp.name?.slice(0, 2)?.toUpperCase() || 'DApp'}
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-white">{dapp.name}</p>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-white/50">
                      {(dapp.categories || []).slice(0, 2).join(' • ') || 'Monad'}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
                    ↗
                  </span>
                </a>
              ))
            ) : (
              <p className="text-xs text-white/60">Đang cập nhật...</p>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function SailingScene({ walletConnected, walletAddress, onConnect, onDisconnect }) {
  const boatRef = useRef(null)
  const [boatState, setBoatState] = useState({ x: 0, z: 0, heading: 0 })
  const oceanSize = 520
  const [showControls, setShowControls] = useState(false)
  const [mode, setMode] = useState('sailing')
  const [landingCandidate, setLandingCandidate] = useState(null)
  const [activeIslandId, setActiveIslandId] = useState(null)
  const [boatEnabled, setBoatEnabled] = useState(true)
  const [boostActive, setBoostActive] = useState(false)
  const boatSavedStateRef = useRef({
    position: new THREE.Vector3(),
    rotationY: 0,
  })

  const activeIsland = useMemo(
    () => DISTANT_ISLANDS.find((island) => island.id === activeIslandId) || null,
    [activeIslandId]
  )

  const baseDapps = useMemo(() => dAppsData.filter((dapp) => !dapp.hidden), [])

  const discoveredIslands = useQuestStore((state) =>
    Math.min(DISTANT_ISLANDS.length, state.visitedDapps?.length || 0)
  )
  const levelInfo = useQuestStore((state) => state.getLevelInfo())
  const questList = useQuestStore((state) => state.getQuestList())

  const islandZones = useMemo(
    () => (activeIsland ? computeIslandZones(activeIsland.id, baseDapps, questList) : null),
    [activeIsland, baseDapps, questList]
  )

  useEffect(() => {
    if (mode === 'island') {
      setShowControls(true)
      const timeout = setTimeout(() => setShowControls(false), 5000)
      return () => clearTimeout(timeout)
    }
    setShowControls(false)
    return undefined
  }, [mode, activeIslandId])

  const handleExitIsland = useCallback(() => {
    if (mode !== 'island') return
    if (boatRef.current) {
      boatRef.current.visible = true
      boatRef.current.position.copy(boatSavedStateRef.current.position)
      boatRef.current.rotation.y = boatSavedStateRef.current.rotationY
    }
    setMode('sailing')
    setActiveIslandId(null)
    setBoatEnabled(true)
    setLandingCandidate(null)
    setBoostActive(false)
  }, [mode])

  const handleNearIsland = useCallback(
    ({ island, distance }) => {
      if (mode !== 'sailing') return
      if (island && distance < Math.max(island.radius * 0.35, 28)) {
        setLandingCandidate({ island, distance })
      } else {
        setLandingCandidate(null)
      }
    },
    [mode]
  )

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.repeat) return
      if (mode === 'sailing' && landingCandidate?.island && event.code === 'KeyE') {
        if (boatRef.current) {
          boatSavedStateRef.current.position = boatRef.current.position.clone()
          boatSavedStateRef.current.rotationY = boatRef.current.rotation.y
          boatRef.current.visible = false
        }
        setBoatEnabled(false)
        setActiveIslandId(landingCandidate.island.id)
        setMode('island')
        setLandingCandidate(null)
        setBoostActive(false)
      }
      if (mode === 'island' && event.code === 'KeyB') {
        handleExitIsland()
      }
      if (mode === 'sailing' && (event.code === 'ShiftLeft' || event.code === 'ShiftRight')) {
        setBoostActive((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mode, landingCandidate, handleExitIsland])

  return (
    <div className="relative mt-4 min-h-[calc(100vh-140px)] w-full px-4">
      <div className="absolute inset-0 rounded-[32px] border border-white/8 bg-gradient-to-br from-[#071126] via-[#030712] to-[#02030a] shadow-[0_45px_120px_rgba(6,15,35,0.65)] overflow-hidden">
        <KeyboardControls map={keyboardMap}>
          <Canvas
            shadows
            camera={{ position: [0, 4.5, 12], fov: 55, near: 0.1, far: 500 }}
            onCreated={({ scene }) => {
              scene.fog = new THREE.FogExp2('#093a70', 0.0075)
            }}
          >
            <color attach="background" args={['#0a2c59']} />
            <ambientLight intensity={0.32} color="#a8c8ff" />
            <directionalLight
              castShadow
              position={[15, 25, 12]}
              intensity={1.2}
              shadow-mapSize-width={2048}
              shadow-mapSize-height={2048}
              shadow-camera-near={1}
              shadow-camera-far={160}
              shadow-camera-left={-60}
              shadow-camera-right={60}
              shadow-camera-top={60}
              shadow-camera-bottom={-60}
            />
            <directionalLight position={[-30, 18, -24]} intensity={0.35} color="#90caf9" />

            <Sky
              distance={450000}
              sunPosition={[0.25, 1.35, -0.4]}
              mieCoefficient={0.0025}
              mieDirectionalG={0.92}
              rayleigh={2.4}
              turbidity={3.2}
              inclination={0.52}
            />

            <Environment preset="dawn" background={false} />

                <Suspense fallback={null}>
              <SeaScenery size={oceanSize} islands={DISTANT_ISLANDS} />
              <ChogsBoat
                ref={boatRef}
                position={[0, 0.9, 0]}
                enabled={boatEnabled && mode === 'sailing'}
                visible={mode === 'sailing'}
                maxSpeed={boostActive ? 12 : 6}
                acceleration={boostActive ? 6 : 3.5}
                driftDamping={boostActive ? 0.985 : 0.98}
              />
            </Suspense>

            {mode === 'sailing' ? (
              <>
                <BoatCameraRig boatRef={boatRef} />
                <BoatTracker
                  boatRef={boatRef}
                  islands={DISTANT_ISLANDS}
                  onUpdate={setBoatState}
                  onNearIsland={handleNearIsland}
                />
              </>
            ) : (
              <IslandWalkRig island={activeIsland} onRequestExit={handleExitIsland} />
            )}
          </Canvas>
        </KeyboardControls>
      </div>

      <div className="pointer-events-none absolute top-8 left-8 space-y-3 text-white/80">
        <div className="pointer-events-auto rounded-3xl border border-white/15 bg-white/10 px-5 py-3 backdrop-blur">
          <p className="text-xs uppercase tracking-[0.3em] text-white/60">Chog&apos;s Immersive Gallery</p>
          <h2 className="text-xl font-semibold text-white">Monad Expedition</h2>
          <p className="text-[11px] text-white/60">
            {mode === 'sailing'
              ? 'Nhìn xa – những đảo sáng là mục tiêu cho chuyến hải trình.'
              : 'Đã cập bến — khám phá các khu vực và dApp trên đảo.'}
          </p>
        </div>
      </div>

      {mode === 'sailing' ? (
        <>
          <MiniMapOverlay
            boat={boatState}
            islands={DISTANT_ISLANDS}
            walletConnected={walletConnected}
            walletAddress={walletAddress}
            onConnect={onConnect}
            onDisconnect={onDisconnect}
          />
          <LandingPrompt candidate={landingCandidate} />
          <div className="pointer-events-none absolute bottom-16 left-8">
            <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-white/85 backdrop-blur">
              <button
                type="button"
                onClick={() => setBoostActive((prev) => !prev)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] transition ${
                  boostActive
                    ? 'bg-emerald-400 text-emerald-900'
                    : 'bg-white/15 text-white/80 hover:bg-white/25'
                }`}
              >
                {boostActive ? 'Tăng tốc x2 (Đang bật)' : 'Tăng tốc x2'}
              </button>
              <span className="text-[11px] uppercase tracking-[0.25em] text-white/60">Shift để chuyển</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <IslandZonesPanel island={activeIsland} zones={islandZones} onRequestExit={handleExitIsland} />
          <ControlsHint visible={showControls} />
        </>
      )}

      <QuestProgressBar
        discovered={discoveredIslands}
        total={DISTANT_ISLANDS.length}
        levelInfo={levelInfo}
      />
    </div>
  )
}


