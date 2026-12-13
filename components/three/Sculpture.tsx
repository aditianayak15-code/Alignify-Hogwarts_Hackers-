"use client";

import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Float, Lightformer, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { heroAlign, heroScroll } from "./align";

/* ============================================================
   Bright studio hero.

   A floating project brief, sealed and signed, with glass
   panels, a stylus and small cards around it. All motion is a
   periodic function of one clock, so the loop is seamless.
   Materials are kept light: one environment pass, no post FX.
   ============================================================ */

const ORANGE = "#FF6B35";
const DEEP_ORANGE = "#E95724";
const AMBER = "#FFC857";

type Quality = {
  quality: number;
  animate: boolean;
};

function Signature() {
  const geometry = useMemo(() => {
    const pts = [
      new THREE.Vector3(-0.62, -0.6, 0.3),
      new THREE.Vector3(-0.42, -0.44, 0.3),
      new THREE.Vector3(-0.3, -0.62, 0.3),
      new THREE.Vector3(-0.1, -0.42, 0.3),
      new THREE.Vector3(0.1, -0.6, 0.3),
      new THREE.Vector3(0.3, -0.5, 0.3),
      new THREE.Vector3(0.52, -0.6, 0.3),
      new THREE.Vector3(0.66, -0.48, 0.3),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.6);
    return new THREE.TubeGeometry(curve, 90, 0.012, 6, false);
  }, []);

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color={DEEP_ORANGE} emissive={DEEP_ORANGE} emissiveIntensity={0.5} roughness={0.4} />
    </mesh>
  );
}

function DocumentBars() {
  const bars = [
    { y: 0.58, w: 0.9, o: 0.16 },
    { y: 0.42, w: 1.18, o: 0.12 },
    { y: 0.28, w: 1.02, o: 0.12 },
    { y: 0.14, w: 1.14, o: 0.1 },
  ];
  return (
    <group position={[0, 0, 0.27]}>
      <mesh position={[-0.24, 0.8, 0]}>
        <boxGeometry args={[0.72, 0.07, 0.012]} />
        <meshStandardMaterial color={ORANGE} roughness={0.4} />
      </mesh>
      {bars.map((bar, i) => (
        <mesh key={i} position={[-0.5 + bar.w / 2, bar.y, 0]}>
          <boxGeometry args={[bar.w, 0.05, 0.012]} />
          <meshStandardMaterial color="#202124" transparent opacity={bar.o} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0.56, -0.92, 0]}>
        <boxGeometry args={[0.34, 0.045, 0.012]} />
        <meshStandardMaterial color={ORANGE} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Seal() {
  return (
    <group position={[0.48, -0.64, 0.31]}>
      <mesh>
        <torusGeometry args={[0.14, 0.018, 10, 40]} />
        <meshStandardMaterial color={DEEP_ORANGE} emissive={DEEP_ORANGE} emissiveIntensity={0.45} roughness={0.35} />
      </mesh>
      <mesh>
        <circleGeometry args={[0.1, 32]} />
        <meshStandardMaterial color="#FFE2D2" roughness={0.7} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.01]}>
        <coneGeometry args={[0.035, 0.1, 3]} />
        <meshStandardMaterial color={ORANGE} roughness={0.5} />
      </mesh>
    </group>
  );
}

function GlassCard({
  position,
  rotation,
  scale = 1,
  accent = ORANGE,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  scale?: number;
  accent?: string;
}) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <RoundedBox args={[0.62, 0.8, 0.035]} radius={0.05} smoothness={3}>
        <meshPhysicalMaterial
          color="#FFFDF9"
          roughness={0.18}
          metalness={0}
          transparent
          opacity={0.72}
          transmission={0.4}
          thickness={0.3}
          clearcoat={1}
          clearcoatRoughness={0.1}
          envMapIntensity={1.1}
        />
      </RoundedBox>
      <mesh position={[-0.1, 0.24, 0.03]}>
        <boxGeometry args={[0.34, 0.045, 0.008]} />
        <meshStandardMaterial color={accent} roughness={0.45} />
      </mesh>
      {[0.1, 0.01, -0.08].map((y, i) => (
        <mesh key={y} position={[-0.19 + (i === 1 ? 0.03 : 0), y, 0.03]}>
          <boxGeometry args={[0.44 - i * 0.06, 0.028, 0.008]} />
          <meshStandardMaterial color="#202124" transparent opacity={0.16} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0.16, -0.26, 0.03]}>
        <sphereGeometry args={[0.045, 16, 16]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}

function Stylus({ position, rotation }: { position: [number, number, number]; rotation: [number, number, number] }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.08, 0]}>
        <capsuleGeometry args={[0.045, 0.62, 6, 14]} />
        <meshStandardMaterial color="#FFF7EE" roughness={0.3} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.33, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.045, 0.16, 24]} />
        <meshStandardMaterial color={ORANGE} emissive={ORANGE} emissiveIntensity={0.25} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.18, 0]}>
        <torusGeometry args={[0.047, 0.008, 8, 24]} />
        <meshStandardMaterial color={DEEP_ORANGE} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Brief({
  hovered,
  onHover,
  quality,
}: {
  hovered: boolean;
  onHover: (value: boolean) => void;
  quality: number;
}) {
  const group = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  const sealRing = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const el = group.current;
    if (!el) return;
    const targetScale = hovered ? 1.045 : 1;
    el.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.08);
    el.rotation.z = Math.sin(t * 0.35) * 0.02;
    if (glow.current) {
      glow.current.intensity = (hovered ? 9 : 5) + Math.sin(t * 1.4) * 1.2;
    }
    if (sealRing.current) sealRing.current.rotation.z = t * 0.25;
  });

  return (
    <group
      ref={group}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      {/* soft back plate */}
      <RoundedBox args={[1.92, 2.3, 0.14]} radius={0.16} smoothness={4} position={[0.06, 0, -0.12]}>
        <meshStandardMaterial color="#F1E9DF" roughness={0.7} />
      </RoundedBox>

      {/* ivory brief */}
      <RoundedBox args={[1.86, 2.24, 0.09]} radius={0.15} smoothness={4}>
        <meshStandardMaterial color="#FFFDF9" roughness={0.42} metalness={0.02} />
      </RoundedBox>

      {/* glass sheet */}
      <RoundedBox args={[1.78, 2.16, 0.03]} radius={0.12} smoothness={4} position={[0, 0, 0.16]}>
        <meshPhysicalMaterial
          color="#FFFFFF"
          transparent
          opacity={0.34}
          roughness={0.06}
          transmission={0.86}
          thickness={0.22}
          ior={1.42}
          clearcoat={1}
          clearcoatRoughness={0.04}
          envMapIntensity={1.4}
        />
      </RoundedBox>

      <DocumentBars />
      <Signature />
      <Seal />

      {/* thin orange seam down the edge */}
      <mesh position={[0.94, 0, 0.02]}>
        <boxGeometry args={[0.018, 1.92, 0.02]} />
        <meshStandardMaterial color={ORANGE} emissive={ORANGE} emissiveIntensity={0.9} roughness={0.3} />
      </mesh>

      <mesh ref={sealRing} position={[0.1, 0.02, -0.06]}>
        <torusGeometry args={[1.32, 0.007, 6, 120]} />
        <meshStandardMaterial color={AMBER} transparent opacity={0.55} roughness={0.4} />
      </mesh>

      <pointLight ref={glow} position={[0.6, -0.9, 0.9]} color={ORANGE} intensity={5} distance={3.4} decay={2} />
      {quality > 0.7 && (
        <pointLight position={[-0.8, 0.8, 0.8]} color="#FFD9C2" intensity={2.4} distance={3} decay={2} />
      )}
    </group>
  );
}

function Dust({ quality }: { quality: number }) {
  const ref = useRef<THREE.Points>(null);
  const count = Math.round(90 * quality);

  const positions = useMemo(() => {
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      array[i * 3] = (Math.random() - 0.5) * 5.6;
      array[i * 3 + 1] = (Math.random() - 0.5) * 3.8;
      array[i * 3 + 2] = (Math.random() - 0.5) * 2.4 - 0.4;
    }
    return array;
  }, [count]);

  useFrame((state) => {
    const el = ref.current;
    if (!el) return;
    const t = state.clock.elapsedTime;
    el.rotation.y = t * 0.03;
    el.position.y = Math.sin(t * 0.18) * 0.08;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.022} color="#FF9B6A" transparent opacity={0.55} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function Rig({
  quality,
  animate,
  hovered,
  onHover,
}: {
  quality: number;
  animate: boolean;
  hovered: boolean;
  onHover: (value: boolean) => void;
}) {
  const rig = useRef<THREE.Group>(null);
  const camera = useThree((state) => state.camera);

  useFrame((state) => {
    const el = rig.current;
    if (!el) return;
    const t = state.clock.elapsedTime;
    const scroll = heroScroll.value;

    const targetY = 0.42 + state.pointer.x * 0.3 + Math.sin(t * 0.22) * 0.1 + scroll * 0.3;
    const targetX = 0.12 - state.pointer.y * 0.18 + Math.cos(t * 0.18) * 0.04 + scroll * 0.1;
    el.rotation.y += (targetY - el.rotation.y) * 0.045;
    el.rotation.x += (targetX - el.rotation.x) * 0.045;
    el.position.y = (animate ? Math.sin(t * 0.4) * 0.05 : 0) - scroll * 0.5;
    el.rotation.z = Math.sin(t * 0.14) * 0.03;

    /* gentle camera push when the brief is hovered */
    const cam = camera as THREE.PerspectiveCamera;
    const targetZ = hovered ? 5.15 : 5.45;
    cam.position.z += (targetZ - cam.position.z) * 0.06;
    cam.position.y += (0.12 + state.pointer.y * 0.1 - cam.position.y) * 0.06;
    cam.position.x += (state.pointer.x * 0.16 - cam.position.x) * 0.06;
    cam.lookAt(0, 0, 0);
  });

  return (
    <group ref={rig} scale={1.02}>
      <ScatterGroup
        from={[-0.5, 0.45, -0.45]}
        fromRot={[0.34, -0.22, 0.26]}
        to={[0, 0.02, 0]}
        toRot={[0, 0, 0]}
      >
        <Brief hovered={hovered} onHover={onHover} quality={quality} />
      </ScatterGroup>

      <Connectors />

      <ScatterGroup from={[-2.0, 1.55, -0.7]} fromRot={[0.8, 1.5, -0.9]} to={[-1.34, 0.8, 0.3]} toRot={[0.02, 0.34, -0.05]}>
        <Float speed={animate ? 1.15 : 0} rotationIntensity={0.26} floatIntensity={0.5}>
          <GlassCard position={[0, 0, 0]} rotation={[0, 0, 0]} scale={0.9} />
        </Float>
      </ScatterGroup>

      <ScatterGroup from={[1.65, -1.45, -0.4]} fromRot={[-0.7, -1.2, 0.8]} to={[1.32, -0.5, 0.32]} toRot={[0.02, -0.32, 0.06]}>
        <Float speed={animate ? 0.95 : 0} rotationIntensity={0.24} floatIntensity={0.45}>
          <GlassCard position={[0, 0, 0]} rotation={[0, 0, 0]} scale={0.8} accent={AMBER} />
        </Float>
      </ScatterGroup>

      <ScatterGroup from={[0.6, 1.7, 0.7]} fromRot={[0.9, 0.3, -1.4]} to={[1.04, 1.04, 0.16]} toRot={[0.12, 0.2, -0.62]}>
        <Float speed={animate ? 1.35 : 0} rotationIntensity={0.3} floatIntensity={0.4}>
          <Stylus position={[0, 0, 0]} rotation={[0, 0, 0]} />
        </Float>
      </ScatterGroup>

      <ScatterGroup from={[-1.75, -1.5, 0.45]} fromRot={[0.6, 1.2, 0.9]} to={[-1.2, -0.9, 0.2]} toRot={[1.2, 0.2, 0.2]}>
        <Float speed={animate ? 1.05 : 0} rotationIntensity={0.4} floatIntensity={0.45}>
          <mesh>
            <torusGeometry args={[0.18, 0.055, 12, 32]} />
            <meshStandardMaterial color={ORANGE} roughness={0.4} metalness={0.15} />
          </mesh>
        </Float>
      </ScatterGroup>

      <ScatterGroup from={[1.95, 0.95, 0.55]} fromRot={[1.2, 0.9, 0.4]} to={[1.62, 0.42, -0.55]} toRot={[0.3, 0.5, 0.2]}>
        <Float speed={animate ? 1.2 : 0} rotationIntensity={0.5} floatIntensity={0.6}>
          <mesh>
            <boxGeometry args={[0.2, 0.2, 0.2]} />
            <meshStandardMaterial color="#FFF3E7" roughness={0.45} />
          </mesh>
        </Float>
      </ScatterGroup>

      <ScatterGroup from={[-0.95, -1.55, -0.9]} fromRot={[0.9, 0.2, 0.7]} to={[-1.68, 0.06, -0.5]} toRot={[0.2, 0.4, 0.1]}>
        <Float speed={animate ? 1.05 : 0} rotationIntensity={0.4} floatIntensity={0.5}>
          <mesh>
            <octahedronGeometry args={[0.15, 0]} />
            <meshStandardMaterial color={AMBER} roughness={0.35} metalness={0.1} />
          </mesh>
        </Float>
      </ScatterGroup>

      <mesh position={[0, 0.02, -0.9]} rotation={[0.1, 0.12, 0]}>
        <torusGeometry args={[1.9, 0.012, 6, 140]} />
        <meshStandardMaterial color="#D9CDBE" roughness={0.6} />
      </mesh>

      <Dust quality={quality} />
    </group>
  );
}

/** Sliding between scattered and aligned: every object finds its home. */
function ScatterGroup({
  from,
  fromRot,
  to,
  toRot,
  children,
}: {
  from: [number, number, number];
  fromRot: [number, number, number];
  to: [number, number, number];
  toRot: [number, number, number];
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const el = ref.current;
    if (!el) return;
    const raw = heroAlign.value;
    const e = raw * raw * (3 - 2 * raw);
    const k = Math.min(1, delta * 5.5);
    el.position.x += (from[0] + (to[0] - from[0]) * e - el.position.x) * k;
    el.position.y += (from[1] + (to[1] - from[1]) * e - el.position.y) * k;
    el.position.z += (from[2] + (to[2] - from[2]) * e - el.position.z) * k;
    el.rotation.x += (fromRot[0] + (toRot[0] - fromRot[0]) * e - el.rotation.x) * k;
    el.rotation.y += (fromRot[1] + (toRot[1] - fromRot[1]) * e - el.rotation.y) * k;
    el.rotation.z += (fromRot[2] + (toRot[2] - fromRot[2]) * e - el.rotation.z) * k;
  });

  return <group ref={ref}>{children}</group>;
}

/** Thin orange links that appear once the workspace is aligned. */
const LINKS: Array<[[number, number, number], [number, number, number]]> = [
  [[0.9, 0.45, 0.05], [-1.34, 0.8, 0.3]],
  [[0.9, -0.4, 0.05], [1.32, -0.5, 0.32]],
  [[-0.9, 0.75, 0.05], [1.04, 1.04, 0.16]],
];

function Connectors() {
  const mats = useRef<Array<THREE.LineBasicMaterial | null>>([]);
  const nodes = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(() => {
    const a = heroAlign.value;
    const o = Math.max(0, (a - 0.25) / 0.75) * 0.5;
    mats.current.forEach((m) => {
      if (m) m.opacity = o;
    });
    nodes.current.forEach((n) => {
      if (n) n.scale.setScalar(0.55 + o * 0.9);
    });
  });

  return (
    <group>
      {LINKS.map(([a, b], i) => (
        <group key={i}>
          <line>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[new Float32Array([...a, ...b]), 3]} />
            </bufferGeometry>
            <lineBasicMaterial
              ref={(m: THREE.LineBasicMaterial | null) => {
                mats.current[i] = m;
              }}
              color={i === 1 ? AMBER : ORANGE}
              transparent
              opacity={0}
              depthWrite={false}
            />
          </line>
          <mesh
            position={b}
            ref={(n: THREE.Mesh | null) => {
              nodes.current[i] = n;
            }}
          >
            <sphereGeometry args={[0.04, 14, 14]} />
            <meshStandardMaterial color={ORANGE} emissive={ORANGE} emissiveIntensity={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export default function Sculpture({
  animate = true,
  quality = 1,
  frameloop = "always",
}: {
  animate?: boolean;
  quality?: number;
  frameloop?: "always" | "never" | "demand";
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <Canvas
      dpr={[1, quality > 0.8 ? 1.8 : 1.35]}
      frameloop={frameloop}
      camera={{ position: [0, 0.12, 5.45], fov: 40 }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      onPointerMissed={() => setHovered(false)}
      style={{ width: "100%", height: "100%", display: "block", touchAction: "pan-y" }}
    >
      <ambientLight intensity={0.85} />
      <directionalLight position={[4, 6, 5]} intensity={2.1} color="#FFF6EC" />
      <directionalLight position={[-4, 2, 3]} intensity={0.9} color="#FFD9C2" />

      <Environment resolution={192} frames={1}>
        <Lightformer form="rect" intensity={2.4} position={[0, 4.5, 2]} scale={[8, 4, 1]} color="#FFFFFF" />
        <Lightformer form="rect" intensity={1.3} position={[-4, 1, 1.5]} scale={[4, 5, 1]} color="#FFB088" rotation={[0, Math.PI / 2, 0]} />
        <Lightformer form="rect" intensity={0.7} position={[4, 0.5, 1]} scale={[4, 5, 1]} color="#CFE0FF" rotation={[0, -Math.PI / 2, 0]} />
        <Lightformer form="ring" intensity={1.1} position={[1.5, 2.5, 4]} scale={2.4} color="#FFE3CC" />
      </Environment>

      <Rig quality={quality} animate={animate} hovered={hovered} onHover={setHovered} />

      <ContactShadows position={[0, -1.72, 0]} opacity={0.32} scale={7.5} blur={2.6} far={3.2} resolution={256} color="#7A4A2A" />
    </Canvas>
  );
}

