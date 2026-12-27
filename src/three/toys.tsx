import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { forwardRef, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Pawn } from "@shared/types";
import { PAWN_PAINT } from "@/art/Pawn";
import { reducedMotion } from "@/lib/utils";

const INK = "#17153b";
const Plastic = ({ color }: { color: string }) => <meshStandardMaterial color={color} roughness={0.38} metalness={0.02} />;
const BODY = [[0, 0], [0.62, 0], [0.66, 0.08], [0.62, 0.2], [0.5, 0.27], [0.36, 0.42], [0.26, 0.7], [0.22, 1.0], [0.24, 1.08], [0.36, 1.12], [0.38, 1.18], [0.34, 1.24], [0, 1.26]].map(([x, y]) => new THREE.Vector2(x, y));

function Hat3D({ hat }: { hat: Pawn["hat"] }) {
  switch (hat) {
    case "cap": return <group position={[0, 0.14, 0]}><mesh castShadow><sphereGeometry args={[0.44, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><Plastic color="#f0563c" /></mesh><mesh position={[0, 0.02, 0.42]} scale={[1, 0.12, 1]} castShadow><sphereGeometry args={[0.3, 24, 12]} /><Plastic color="#b83721" /></mesh></group>;
    case "party": return <group position={[0, 0.66, 0]}><mesh castShadow><coneGeometry args={[0.3, 0.66, 32]} /><Plastic color="#ef7fae" /></mesh><mesh position={[0, 0.36, 0]}><sphereGeometry args={[0.09, 16, 12]} /><Plastic color="#ffb31a" /></mesh></group>;
    case "beanie": return <group position={[0, 0.14, 0]}><mesh castShadow><sphereGeometry args={[0.445, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><Plastic color="#1fb0aa" /></mesh><mesh rotation-x={Math.PI / 2} position-y={0.03}><torusGeometry args={[0.41, 0.07, 12, 40]} /><Plastic color="#82e0db" /></mesh><mesh position-y={0.47}><sphereGeometry args={[0.1, 16, 12]} /><Plastic color="#ffffff" /></mesh></group>;
    case "grad": return <group position={[0, 0.36, 0]}><mesh castShadow><cylinderGeometry args={[0.32, 0.35, 0.2, 32]} /><Plastic color="#24225a" /></mesh><mesh position-y={0.12} rotation-y={Math.PI / 4} castShadow><boxGeometry args={[0.8, 0.05, 0.8]} /><Plastic color="#3d3a86" /></mesh><mesh position={[0.46, -0.03, 0.1]}><cylinderGeometry args={[0.02, 0.04, 0.3, 8]} /><Plastic color="#ffb31a" /></mesh></group>;
    case "headband": return <mesh rotation-x={Math.PI / 2 - 0.15} position-y={0.17}><torusGeometry args={[0.385, 0.055, 12, 40]} /><Plastic color="#ffffff" /></mesh>;
    case "hardhat": return <group position={[0, 0.13, 0]}><mesh castShadow><sphereGeometry args={[0.46, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><Plastic color="#ffc53d" /></mesh><mesh castShadow><cylinderGeometry args={[0.56, 0.56, 0.05, 40]} /><Plastic color="#ffc53d" /></mesh><mesh position-y={0.24} scale={[0.16, 0.5, 0.95]}><sphereGeometry args={[0.5, 24, 12]} /><Plastic color="#ffd87a" /></mesh></group>;
    case "tophat": return <group position={[0, 0.3, 0]}><mesh castShadow><cylinderGeometry args={[0.5, 0.5, 0.05, 40]} /><Plastic color="#24225a" /></mesh><mesh position-y={0.28} castShadow><cylinderGeometry args={[0.33, 0.29, 0.54, 40]} /><Plastic color="#24225a" /></mesh><mesh position-y={0.09}><cylinderGeometry args={[0.305, 0.3, 0.12, 40]} /><Plastic color="#f0563c" /></mesh></group>;
    case "crown": return <group position={[0, 0.36, 0]}><mesh castShadow><cylinderGeometry args={[0.36, 0.32, 0.2, 40, 1, true]} /><meshStandardMaterial color="#ffb31a" roughness={0.25} metalness={0.35} side={THREE.DoubleSide} /></mesh>{[0, 1, 2, 3, 4, 5].map((i) => { const a = (i * Math.PI) / 3 + Math.PI / 6; return <group key={i} position={[Math.sin(a) * 0.35, 0.17, Math.cos(a) * 0.35]}><mesh><coneGeometry args={[0.11, 0.22, 4]} /><meshStandardMaterial color="#ffb31a" roughness={0.25} metalness={0.35} /></mesh><mesh position-y={0.13}><sphereGeometry args={[0.045, 12, 8]} /><Plastic color="#f0563c" /></mesh></group>; })}</group>;
    default: return null;
  }
}
function Face3D({ face }: { face: Pawn["face"] }) {
  const mat = <meshStandardMaterial color={INK} roughness={0.3} />;
  const eye = (x: number) => <mesh position={[x, 0.03, 0.37]} scale={[1, 1.25, 0.5]}><sphereGeometry args={[0.052, 16, 12]} />{mat}</mesh>;
  const line = (x: number, y: number, r: number, down: boolean) => <mesh position={[x, y, 0.385]} rotation-z={down ? Math.PI : 0}><torusGeometry args={[r, 0.018, 8, 20, Math.PI]} />{mat}</mesh>;
  return <>
    {face === "calm" ? <>{line(-0.14, 0.05, 0.055, true)}{line(0.14, 0.05, 0.055, true)}</> : <>{eye(-0.14)}{face === "wink" ? line(0.14, 0.02, 0.055, false) : eye(0.14)}</>}
    {face === "wow" ? <mesh position={[0, -0.13, 0.375]} scale={[0.8, 1, 0.4]}><sphereGeometry args={[0.065, 16, 12]} />{mat}</mesh> : face === "calm" ? <mesh position={[0, -0.13, 0.385]} rotation-z={Math.PI / 2}><capsuleGeometry args={[0.016, 0.12, 4, 8]} />{mat}</mesh> : line(0, -0.09, face === "grin" ? 0.12 : 0.085, true)}
  </>;
}
/** A marigold garland, for winners. */
const Garland = () => (
  <group position={[0, 1.1, 0.05]} rotation-x={0.32}>
    {Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; return <mesh key={i} position={[Math.sin(a) * 0.44, Math.cos(a) > 0 ? -0.24 * Math.cos(a) : 0, Math.cos(a) * 0.42]} castShadow><icosahedronGeometry args={[0.085, 0]} /><meshStandardMaterial color={i % 3 ? "#ff9d14" : "#ffd23d"} roughness={0.8} flatShading /></mesh>; })}
  </group>
);

export function Pawn3D({ pawn, garland }: { pawn: Pawn; garland?: boolean }) {
  const c = PAWN_PAINT[pawn.color];
  return (
    <group>
      <mesh castShadow receiveShadow><latheGeometry args={[BODY, 48]} /><Plastic color={c.base} /></mesh>
      <group position={[0, 1.56, 0]}>
        <mesh castShadow><sphereGeometry args={[0.4, 40, 28]} /><Plastic color={c.base} /></mesh>
        <Face3D face={pawn.face} />
        <Hat3D hat={pawn.hat} />
      </group>
      {garland && <Garland />}
    </group>
  );
}

/** Tally the ballot box in 3D. The group origin is at the feet; the slot is at y = 1.92. */
export const Tally3D = forwardRef<THREE.Group>(function Tally3D(_, ref) {
  return (
    <group ref={ref}>
      {[-0.35, 0.35].map((x) => <group key={x} position={[x, 0, 0.05]}><mesh position-y={0.2}><cylinderGeometry args={[0.07, 0.07, 0.4, 12]} /><Plastic color={INK} /></mesh><mesh position={[0, 0.06, 0.09]} scale={[1, 0.6, 1.5]} castShadow><sphereGeometry args={[0.14, 16, 12]} /><Plastic color={INK} /></mesh></group>)}
      <RoundedBox args={[1.7, 1.35, 1.25]} radius={0.17} smoothness={4} position={[0, 1.02, 0]} castShadow receiveShadow><Plastic color="#ffb31a" /></RoundedBox>
      <RoundedBox args={[1.82, 0.22, 1.37]} radius={0.09} smoothness={3} position={[0, 1.76, 0]} castShadow><Plastic color="#ffd061" /></RoundedBox>
      <mesh position={[0, 1.875, 0]}><boxGeometry args={[1.05, 0.012, 0.16]} /><Plastic color={INK} /></mesh>
      {[-0.32, 0.32].map((x) => <group key={x} position={[x, 1.16, 0.625]}><mesh scale={[1, 1.2, 0.35]}><sphereGeometry args={[0.105, 20, 16]} /><Plastic color={INK} /></mesh><mesh position={[0.035, 0.05, 0.036]}><sphereGeometry args={[0.028, 10, 8]} /><meshBasicMaterial color="#fff" /></mesh></group>)}
      <mesh position={[0, 0.94, 0.63]} rotation-z={Math.PI}><torusGeometry args={[0.17, 0.032, 10, 28, Math.PI]} /><Plastic color={INK} /></mesh>
      {[-0.55, 0.55].map((x) => <mesh key={x} position={[x, 0.93, 0.622]} scale={[1, 0.8, 0.1]}><sphereGeometry args={[0.09, 16, 12]} /><Plastic color="#f0836c" /></mesh>)}
      {[-1, 1].map((s) => <group key={s} position={[s * 0.88, 1.05, 0]} rotation-z={s * 0.5}><mesh position={[0, -0.22, 0]} castShadow><capsuleGeometry args={[0.07, 0.36, 6, 12]} /><Plastic color={INK} /></mesh><mesh position={[0, -0.48, 0]} castShadow><sphereGeometry args={[0.12, 16, 12]} /><Plastic color="#ffd061" /></mesh></group>)}
    </group>
  );
});

export const Ballot3D = forwardRef<THREE.Group, { color?: string }>(function Ballot3D({ color = "#2438c9" }, ref) {
  return (
    <group ref={ref}>
      <mesh castShadow><boxGeometry args={[0.72, 0.95, 0.025]} /><meshStandardMaterial color="#ffffff" roughness={0.7} /></mesh>
      {[1, -1].map((f) => <group key={f} position-z={0.016 * f} rotation-y={f === 1 ? 0 : Math.PI}>
        <mesh position={[-0.05, 0.08, 0]} rotation-z={0.75}><boxGeometry args={[0.07, 0.2, 0.01]} /><meshStandardMaterial color={color} /></mesh>
        <mesh position={[0.1, 0.14, 0]} rotation-z={-0.6}><boxGeometry args={[0.07, 0.38, 0.01]} /><meshStandardMaterial color={color} /></mesh>
        {[-0.2, -0.3].map((y) => <mesh key={y} position={[0, y, 0]}><boxGeometry args={[0.42, 0.035, 0.008]} /><meshStandardMaterial color="#c8dbeb" /></mesh>)}
      </group>)}
    </group>
  );
});

const COLORS = ["#ffb31a", "#f0563c", "#2fb36c", "#4ea9ee", "#ef7fae", "#ffffff"].map((c) => new THREE.Color(c));
export function Confetti({ count = 130, from = 5.5, spread = 5 }: { count?: number; from?: number; spread?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const still = useMemo(reducedMotion, []);
  const bits = useMemo(() => Array.from({ length: count }, () => ({ x: (Math.random() - 0.5) * spread * 2, y: from + Math.random() * 5, z: (Math.random() - 0.5) * 4, v: 1.1 + Math.random() * 1.2, r: Math.random() * 6, s: 1 + Math.random() * 4 })), [count, from, spread]);
  const o = useMemo(() => new THREE.Object3D(), []);
  const t = useRef(0);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    t.current += Math.min(dt, 0.05);
    bits.forEach((b, i) => {
      const y = b.y - b.v * t.current;
      o.position.set(b.x + Math.sin(t.current * b.s * 0.6 + b.r) * 0.35, y, b.z);
      o.rotation.set(t.current * b.s, b.r + t.current * 2, b.r);
      o.scale.setScalar(y < 0 || still ? 0 : 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (t.current < 0.2) m.setColorAt(i, COLORS[i % COLORS.length]);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}><planeGeometry args={[0.13, 0.19]} /><meshStandardMaterial side={THREE.DoubleSide} roughness={0.6} /></instancedMesh>;
}
export const Table = ({ r = 5.4, color = "#ffffff", edge = "#a9cbe4" }: { r?: number; color?: string; edge?: string }) => (
  <group position-y={-0.18}><mesh receiveShadow position-y={0.09}><cylinderGeometry args={[r, r, 0.18, 96]} /><meshStandardMaterial color={color} roughness={0.85} /></mesh><mesh position-y={-0.13}><cylinderGeometry args={[r, r - 0.12, 0.26, 96]} /><meshStandardMaterial color={edge} roughness={0.8} /></mesh></group>
);
