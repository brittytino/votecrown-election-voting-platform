import { Html, RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Pawn } from "@shared/types";
import { PAWN_PAINT, Pawn as Pawn2D } from "@/art/Pawn";
import { Tally } from "@/art/Tally";
import { reducedMotion } from "@/lib/utils";
import { Ballot3D, Confetti, Pawn3D, Table, Tally3D } from "./toys";
import { Stage } from "./Stage";

export interface Standing { id: string; name: string; pawn: Pawn; label: string; height: number; winner?: boolean }

function Column({ s, x }: { s: Standing; x: number }) {
  const col = useRef<THREE.Group>(null), top = useRef<THREE.Group>(null);
  const h = useRef(0.01), v = useRef(0);
  const wide = 1.45, still = useMemo(reducedMotion, []), phase = useMemo(() => Math.random() * 6, []);
  useFrame(({ clock }, dt) => {
    const d = Math.min(dt, 0.03);
    // A light spring, so a rising column carries its pawn up with a little bounce.
    if (still) h.current = s.height;
    else { v.current += ((s.height - h.current) * 60 - v.current * 9) * d; h.current = Math.max(0.01, h.current + v.current * d); }
    if (col.current) col.current.scale.y = h.current;
    if (top.current) {
      const hop = still ? 0 : s.winner ? Math.abs(Math.sin(clock.elapsedTime * 3.2 + phase)) * 0.22 : Math.max(0, Math.sin(clock.elapsedTime * 1.3 + phase)) * 0.03;
      top.current.position.y = h.current + hop;
      top.current.rotation.y = still ? 0 : Math.sin(clock.elapsedTime * 0.8 + phase) * 0.18;
    }
  });
  const paint = PAWN_PAINT[s.pawn.color];
  const label = (
    <Html position={[0, 0.02, wide / 2 + 0.35]} center distanceFactor={8} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
      <div className="w-max max-w-[124px] rounded-xl bg-[#17153b] px-2.5 py-1.5 text-center font-display text-[16px] font-bold leading-[1.05] text-white"><div>{s.name}</div><div className="tnum mt-0.5 text-[14px] text-[#ffd87a]">{s.label}</div></div>
    </Html>
  );
  return (
    <group position-x={x}>
      <group ref={col}><mesh position-y={0.5} castShadow receiveShadow><boxGeometry args={[wide, 1, wide]} /><meshStandardMaterial color={paint.light} roughness={0.6} /></mesh></group>
      <group ref={top}>
        <RoundedBox args={[wide + 0.12, 0.12, wide + 0.12]} radius={0.05} position-y={0} castShadow receiveShadow><meshStandardMaterial color={paint.dark} roughness={0.5} /></RoundedBox>
        <group position-y={0.06}><Pawn3D pawn={s.pawn} garland={s.winner} /></group>
      </group>
      {label}
    </group>
  );
}

/** Results night: columns rise to each candidate's share and winners get garlands. */
export function PodiumScene({ standings, celebrate, className }: { standings: Standing[]; celebrate?: boolean; className?: string }) {
  const top = standings.slice(0, 5), n = top.length;
  // Best in the middle, then alternating outwards, like a medal podium.
  const slots = top.map((s, i) => ({ s, x: (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 1.85 + (n % 2 ? 0 : 0.92) }));
  return (
    <Stage className={className} width={Math.max(6.5, n * 1.95 + 1.2)} height={7} y={1.95} tilt={0.17} label={`Podium: ${top.map((s) => `${s.name}, ${s.label}`).join("; ")}`}
      fallback={<div className="flex h-full items-end justify-center gap-4 pb-4">{top.map((s) => <div key={s.id} className="text-center"><Pawn2D pawn={s.pawn} className="mx-auto h-28" /><div className="font-display font-bold">{s.name}</div><div className="text-sm text-soft">{s.label}</div></div>)}</div>}>
      <Table r={Math.max(4, n * 1.15)} />
      {slots.map(({ s, x }) => <Column key={s.id} s={s} x={x} />)}
      {celebrate && <Confetti />}
    </Stage>
  );
}

const SLOT = new THREE.Vector3(0, 1.9, 2.1);
function Flying({ from, color, onLand }: { from: [number, number, number]; color: string; onLand: () => void }) {
  const ref = useRef<THREE.Group>(null), t = useRef(0), done = useRef(false);
  useFrame((_, dt) => {
    if (!ref.current || done.current) return;
    t.current = Math.min(1, t.current + Math.min(dt, 0.05) / 0.95);
    const k = t.current, e = Math.min(1, k / 0.75), m = e * e * (3 - 2 * e), drop = Math.max(0, (k - 0.75) / 0.25);
    ref.current.position.set(THREE.MathUtils.lerp(from[0], SLOT.x, m), THREE.MathUtils.lerp(from[1], SLOT.y + 0.6, m) + Math.sin(m * Math.PI) * 1.5 - drop * 1.2, THREE.MathUtils.lerp(from[2], SLOT.z, m));
    ref.current.rotation.y = (1 - m) * 6;
    ref.current.scale.setScalar(0.75);
    if (k >= 1) { done.current = true; onLand(); }
  });
  return <group ref={ref} position={from}><Ballot3D color={color} /></group>;
}

/** The moment after casting: your ballot drops in and Tally jumps for joy. */
export function CastScene({ className }: { className?: string }) {
  const [landed, setLanded] = useState(false);
  return (
    <Stage className={className} width={5.4} height={6} y={1.35} tilt={0.24} label="Your ballot drops into the box" fallback={<div className="flex h-full items-center justify-center"><Tally mood="cheer" className="h-52" /></div>}>
      <group position-z={1.6}><Table r={2.1} /></group>
      <Jumper landed={landed} />
      {!landed && <Flying from={[-1.6, 3.4, 2.4]} color="#2438c9" onLand={() => setLanded(true)} />}
      {landed && <Confetti count={90} from={3.4} spread={2.6} />}
    </Stage>
  );
}
function Jumper({ landed }: { landed: boolean }) {
  const ref = useRef<THREE.Group>(null), t = useRef(0);
  useFrame((_, dt) => {
    if (!ref.current || !landed || reducedMotion()) return;
    t.current += dt;
    const fade = Math.max(0, 1 - t.current / 3), y = Math.abs(Math.sin(t.current * 5)) * 0.55 * fade;
    ref.current.position.y = y;
    ref.current.scale.set(1 - y * 0.12, 1 + y * 0.2, 1 - y * 0.12);
  });
  return <group position={[0, 0, 2.1]}><Tally3D ref={ref} /></group>;
}

/** One pawn on a turntable, for the pawn builder. */
export function PawnScene({ pawn, className }: { pawn: Pawn; className?: string }) {
  return (
    <Stage className={className} width={2.5} height={3.5} y={0.98} tilt={0.14} label="Your pawn" fallback={<Pawn2D pawn={pawn} className="mx-auto h-full" />}>
      <Table r={1.05} /><Spin><Pawn3D pawn={pawn} /></Spin>
    </Stage>
  );
}
function Spin({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock, pointer }) => { if (ref.current && !reducedMotion()) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.9) * 0.45 + pointer.x * 0.5; });
  return <group ref={ref}>{children}</group>;
}
