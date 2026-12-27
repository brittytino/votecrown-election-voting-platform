import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { reducedMotion } from "@/lib/utils";
import { ballotTexture, CROWN_TIPS, crownGeometry, pawnGeometry, studio } from "./shapes";
import { COUNTS, CREW, get, MOVES, stage } from "./store";

const COL_X = [-1.88, -0.94, 0, 0.94, 1.88], CROWD = CREW.length, FLOOR = -2.3, TALL = 2.35, TAU = Math.PI * 2, MAIN = 1.78, SMALL = 0.5;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (x: number) => x * x * (3 - 2 * x);
const near = (k: number) => smooth(clamp(1.25 - Math.abs(stage.p - k) * 1.7));
const wave = (i: number, s: number) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const height = (c: number) => 0.12 + COUNTS[get().method].heights[c] * TALL;

/** Hundreds of ballots that rearrange themselves for each scene. One draw call. */
function Ballots({ n }: { n: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null), hero = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => new RoundedBoxGeometry(0.3, 0.42, 0.028, 2, 0.013), []);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ map: ballotTexture(), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25 }), []);
  const S = useMemo(() => ({
    r: Array.from({ length: n }, (_, i) => [0, 1, 2, 3, 4].map((s) => wave(i + 1, s))),
    // x y z, rx ry rz, scale
    cur: new Float32Array(n * 7), a: new Float32Array(7), b: new Float32Array(7), burst: 0, flight: 2, seen: 0,
    o: new THREE.Object3D(), c: new THREE.Color(), white: new THREE.Color("#ffffff"), lilac: new THREE.Color("#b9c0ff"), gold: new THREE.Color("#ffbe3d"), tint: CREW.map((c) => new THREE.Color(c.color)), still: reducedMotion(), first: true,
  }), [n]);
  useMemo(() => { S.o.rotation.order = "YXZ"; }, [S]);

  const place = (k: number, i: number, t: number, out: Float32Array) => {
    const r = S.r[i], put = (...v: number[]) => out.set(v);
    if (k === 0) { // A tilted ring of ballots in orbit.
      const rad = 2.15 + Math.pow(r[0], 1.6) * 1.65, a = r[1] * TAU + (t * 0.42) / Math.sqrt(rad), x = Math.cos(a) * rad, z = Math.sin(a) * rad, y = (r[2] - 0.5) * 0.75;
      return put(x * 0.96 - y * 0.28, x * 0.28 + y - z * 0.3 + 0.1, z * 0.95, r[3] * TAU + t * (0.2 + r[4] * 0.5), a + r[0], r[2] * TAU + t * 0.2, 0.45 + r[4] * 0.6);
    }
    if (k === 1) { // Falling through the slot, then lying in the glass box.
      if (r[0] < 0.2) { const f = (r[1] + t * 0.17) % 1, y = 5.2 - f * 6.4, w = clamp((y - 0.8) / 3); return put((r[2] - 0.5) * 3.4 * w * w, y, (r[3] - 0.5) * 2.4 * w * w, w * (r[4] * 5 + t), w * (r[2] * 6 + t * 1.4), 0, 0.62); }
      const lift = Math.pow(r[1], 1.15);
      return put((r[2] - 0.5) * 2.3, -2.12 + lift * 1.55, (r[3] - 0.5) * 1.6, 1.4 + (r[4] - 0.5) * 1.1, r[2] * TAU, r[3] * 2, 0.78);
    }
    if (k === 2) { // Stacked in columns as tall as each candidate's result.
      const c = i % CROWD, j = Math.floor(i / CROWD), layer = Math.floor(j / 2), step = (TALL * 2.2) / (n / CROWD), y = layer * step;
      if (y <= height(c)) return put(COL_X[c], FLOOR + 0.03 + y, ((j % 2) - 0.5) * 0.52, Math.PI / 2, (r[0] - 0.5) * 0.1, Math.PI / 2, 1.68);
      return put((r[1] - 0.5) * 4.9, FLOOR + 0.02 + r[0] * 0.05, -1.1 - r[2] * 2.2, Math.PI / 2, r[4] * TAU, 0, 0.95); // The rest lie on the floor behind.
    }
    if (k === 3) { // A sealed shell. Forging one ballot blows it apart.
      const e = S.burst, y = 1 - (2 * (i + 0.5)) / n, ring = Math.sqrt(1 - y * y), a = i * 2.399963 + t * 0.16, rad = 2.05 * (1 + e * (0.12 + r[0] * r[0] * 1.5));
      const x = Math.sin(a) * ring * rad;
      return put(x > 2.3 ? 2.3 + (x - 2.3) * 0.25 : x, y * rad, Math.cos(a) * ring * rad, -Math.asin(y) + e * (r[1] - 0.5) * 5, a + e * (r[2] - 0.5) * 4, e * r[3] * 3, 0.56);
    }
    const f = (r[1] + t * (0.05 + r[4] * 0.05)) % 1; // Ticker tape.
    return put(r[0] * 6.4 - 2.7 + Math.sin(t + r[3] * 9) * 0.25, 2.9 - f * 5.6, (r[2] - 0.5) * 5 - 0.8, r[3] * TAU + t * (0.8 + r[4]), r[2] * TAU + t, r[1] * TAU, (0.5 + r[4] * 0.45) * clamp(Math.min(f, 1 - f) * 7));
  };
  const paint = (k: number, i: number, out: THREE.Color) => {
    const r = S.r[i][3];
    if (k === 2) return out.copy(S.tint[i % CROWD]);
    if (k === 3) return out.copy(S.lilac);
    return out.copy(k !== 1 && r > 0.8 ? S.gold : k !== 1 && r > 0.7 ? S.tint[0] : S.white);
  };

  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const t = S.still ? 4 : clock.elapsedTime, d = Math.min(dt, 0.05), k = clamp(Math.floor(stage.p), 0, 3), f = clamp(stage.p - k);
    S.burst += ((get().forged ? 1 : 0) - S.burst) * (1 - Math.exp(-d * 5));
    for (let i = 0; i < n; i++) {
      const at = i * 7, late = S.r[i][4], go = smooth(clamp(f * 1.6 - late * 0.6));
      place(k, i, t, S.a);
      if (go > 0) { place(k + 1, i, t, S.b); for (let q = 0; q < 7; q++) S.a[q] += (S.b[q] - S.a[q]) * go; S.a[2] += Math.sin(go * Math.PI) * (late - 0.3) * 2.5; }
      // Follow the target with a little lag, so changes read as a flock and not a cut.
      const ease = S.still ? 1 : 1 - Math.exp(-d * (4.5 + late * 6));
      for (let q = 0; q < 7; q++) { if (S.first) S.cur[at + q] = q < 3 && !S.still ? S.a[q] * 2.6 : S.a[q]; S.cur[at + q] += (S.a[q] - S.cur[at + q]) * ease; }
      S.o.position.set(S.cur[at], S.cur[at + 1], S.cur[at + 2]);
      S.o.rotation.set(S.cur[at + 3], S.cur[at + 4], S.cur[at + 5]);
      S.o.scale.setScalar(S.cur[at + 6]);
      S.o.updateMatrix();
      m.setMatrixAt(i, S.o.matrix);
      paint(go > 0.5 ? k + 1 : k, i, S.c);
      m.setColorAt(i, S.c);
    }
    S.first = false;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;

    // One big ballot: the visitor's vote on its way in, or the forged one.
    const h = hero.current!, look = h.material as THREE.MeshPhysicalMaterial;
    if (stage.casts !== S.seen) { S.seen = stage.casts; S.flight = 0; }
    S.flight += d / 1.15;
    if (S.flight < 1 && near(1) > 0.3) {
      const e = smooth(S.flight), into = clamp((S.flight - 0.62) / 0.38);
      h.visible = true;
      look.color.set(CREW.find((c) => c.id === get().pick)?.color ?? "#fff");
      h.position.set((1 - e) * 2.6, 1.5 + Math.sin(e * Math.PI) * 1.4 - into * 2.1, (1 - e) * 5);
      h.rotation.set(0, (1 - e) * 7, (1 - e) * 0.6);
      h.scale.setScalar(2.4);
    } else if (S.burst > 0.02 && near(3) > 0.1) {
      h.visible = true;
      look.color.set("#ff4a33");
      h.position.set(0, 0, S.burst * 3.4);
      h.rotation.set(Math.sin(t * 1.3) * 0.12, Math.sin(t * 0.9) * 0.45, -0.12);
      h.scale.setScalar(S.burst * near(3) * 3.4);
    } else h.visible = false;
  });
  return <><instancedMesh ref={mesh} args={[geo, mat, n]} frustumCulled={false} /><mesh ref={hero} geometry={geo} visible={false}><meshPhysicalMaterial map={mat.map} roughness={0.3} clearcoat={1} /></mesh></>;
}

function Crown({ goal }: { goal: (t: number, pos: THREE.Vector3, rot: THREE.Euler) => number }) {
  const ref = useRef<THREE.Group>(null), geo = useMemo(crownGeometry, []);
  const gold = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#ffbc2e", metalness: 1, roughness: 0.2, emissive: "#a85c00", emissiveIntensity: 0.38, clearcoat: 0.6, side: THREE.DoubleSide }), []);
  const s = useMemo(() => ({ v: new THREE.Vector3(), to: new THREE.Vector3(), rot: new THREE.Euler(), size: 0, first: true, still: reducedMotion() }), []);
  useFrame(({ clock }, dt) => {
    const g = ref.current!, d = Math.min(dt, 0.03), size = goal(s.still ? 4 : clock.elapsedTime, s.to, s.rot);
    if (s.first) { g.position.copy(s.to); if (!s.still) g.position.y += 7; s.size = size; s.first = false; }
    // A springy follow, so it lands with a bounce.
    if (s.still) g.position.copy(s.to);
    else { s.v.addScaledVector(s.to.clone().sub(g.position), 62 * d).multiplyScalar(Math.exp(-8.5 * d)); g.position.addScaledVector(s.v, d); }
    const e = 1 - Math.exp(-d * 6);
    s.size += (size - s.size) * e;
    g.scale.setScalar(Math.max(0.001, s.size));
    g.rotation.x += (s.rot.x - g.rotation.x) * e; g.rotation.y += (s.rot.y - g.rotation.y) * e; g.rotation.z += (s.rot.z + clamp(-s.v.x * 0.05, -0.5, 0.5) - g.rotation.z) * e;
  });
  return (
    <group ref={ref}>
      <mesh geometry={geo} material={gold} />
      {[0.015, 0.185].map((y) => <mesh key={y} material={gold} position-y={y} rotation-x={Math.PI / 2}><torusGeometry args={[0.377 + y * 0.3, y > 0.1 ? 0.022 : 0.046, 16, 96]} /></mesh>)}
      {CROWN_TIPS.map(({ tip, gem }, i) => <group key={i}><mesh material={gold} position={[...tip]}><sphereGeometry args={[0.05, 24, 18]} /></mesh><mesh position={[...gem]}><sphereGeometry args={[0.042, 24, 18]} /><meshPhysicalMaterial color={CREW[i % CROWD].color} roughness={0.08} clearcoat={1} /></mesh></group>)}
    </group>
  );
}

function Shade({ size, get: opacity }: { size: number; get: () => number }) {
  const ref = useRef<THREE.MeshBasicMaterial>(null);
  const map = useMemo(() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, "rgba(8,6,40,.8)"); g.addColorStop(0.5, "rgba(8,6,40,.3)"); g.addColorStop(1, "rgba(8,6,40,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }, []);
  useFrame(() => { if (ref.current) ref.current.opacity = opacity(); });
  return <mesh rotation-x={-Math.PI / 2} scale={size} renderOrder={-1}><planeGeometry /><meshBasicMaterial ref={ref} map={map} transparent depthWrite={false} toneMapped={false} /></mesh>;
}

function GlassBox() {
  const ref = useRef<THREE.Group>(null);
  const { shell, lid } = useMemo(() => ({ shell: new RoundedBoxGeometry(2.75, 2.5, 2.05, 5, 0.16), lid: new RoundedBoxGeometry(2.95, 0.3, 2.25, 5, 0.12) }), []);
  useFrame(({ clock }) => {
    const w = near(1), g = ref.current!;
    g.visible = w > 0.01;
    g.scale.setScalar(Math.max(0.001, w));
    g.position.y = -1.08 - (1 - w) * 3 - Math.max(0, Math.sin(stage.casts ? clock.elapsedTime * 2 : 0)) * 0.02;
  });
  return (
    <group ref={ref}>
      <mesh geometry={shell} renderOrder={3}><meshPhysicalMaterial color="#ffffff" transparent opacity={0.24} roughness={0.04} clearcoat={1} envMapIntensity={2.2} depthWrite={false} /></mesh>
      <mesh geometry={lid} position-y={1.32}><meshPhysicalMaterial color="#ffffff" roughness={0.25} clearcoat={1} /></mesh>
      <mesh geometry={lid} position-y={-1.26} scale={[0.985, 0.6, 0.985]}><meshPhysicalMaterial color="#ffffff" roughness={0.25} clearcoat={1} /></mesh>
      <mesh position={[0, 1.476, 0]}><boxGeometry args={[1.25, 0.012, 0.17]} /><meshBasicMaterial color="#17103a" /></mesh>
    </group>
  );
}

function Actors() {
  const main = useRef<THREE.Group>(null), small = useRef<(THREE.Group | null)[]>([]), geo = useMemo(pawnGeometry, []);
  const hs = useRef(CREW.map(() => 0.1)), vs = useRef(CREW.map(() => 0)), still = useMemo(reducedMotion, []);
  useFrame(({ clock }, dt) => {
    const d = Math.min(dt, 0.03), t = still ? 0 : clock.elapsedTime, w = Math.max(near(0), near(4)), rise = still ? 1 : 1 - Math.exp(-t * 3.2);
    const g = main.current!;
    g.visible = w > 0.01;
    g.position.y = FLOOR - (1 - w) * 5 - (1 - rise) * 4;
    g.rotation.y = t * 0.2;
    small.current.forEach((x, c) => {
      if (!x) return;
      const s = near(2), to = height(c);
      vs.current[c] += ((to - hs.current[c]) * 90 - vs.current[c] * 12) * d;
      hs.current[c] = still ? to : hs.current[c] + vs.current[c] * d;
      const won = CREW[c].id === COUNTS[get().method].winner;
      x.visible = s > 0.01;
      x.scale.setScalar(Math.max(0.001, s * SMALL));
      x.position.set(COL_X[c], FLOOR + hs.current[c] + 0.03 + (won && !still ? Math.abs(Math.sin(t * 2.6)) * 0.1 : 0) + (1 - s) * 2, 0);
    });
  });
  const goal = (t: number, pos: THREE.Vector3, rot: THREE.Euler) => {
    const k = Math.round(stage.p), hatY = 2.09;
    if (k === 0) { pos.set(0.04, FLOOR + hatY * MAIN, 0); rot.set(0.05, t * 0.2, -0.09); return MAIN * 1.02; }
    if (k === 1) { pos.set(-1.95, 1.75 + Math.sin(t * 1.2) * 0.12, 0.4); rot.set(0.4, t * 0.5, 0.28); return 1.15; }
    if (k === 2) { const c = CREW.findIndex((x) => x.id === COUNTS[get().method].winner); pos.set(COL_X[c], FLOOR + hs.current[c] + 0.03 + hatY * SMALL + (still ? 0 : Math.abs(Math.sin(t * 2.6)) * 0.1), 0); rot.set(0.08, t * 0.3, -0.06); return SMALL * 1.03; }
    if (k === 3) { pos.set(0, -0.35, 0); rot.set(0.35, t * 0.5, 0.1); return get().forged ? 1.2 : 2.1; }
    // The crown only comes down once the visitor has made all three moves.
    const won = get().done.length === MOVES.length;
    pos.set(won ? 0.04 : 0, FLOOR + hatY * MAIN + (won ? 0 : 0.72 + Math.sin(t * 1.4) * 0.1), 0); rot.set(won ? 0.05 : 0.22, t * (won ? 0.2 : 0.8), won ? -0.09 : 0.1); return MAIN * 1.02;
  };
  return (
    <>
      <group ref={main} scale={MAIN}><mesh geometry={geo}><meshPhysicalMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.08} roughness={0.2} clearcoat={1} clearcoatRoughness={0.08} /></mesh><group position-y={0.004}><Shade size={3} get={() => 0.75 * Math.max(near(0), near(4))} /></group></group>
      {CREW.map((c, i) => <group key={c.id} ref={(x) => { small.current[i] = x; }}><mesh geometry={geo}><meshPhysicalMaterial color={c.color} roughness={0.22} clearcoat={1} clearcoatRoughness={0.1} /></mesh></group>)}
      {COL_X.map((x) => <group key={x} position={[x, FLOOR - 0.02, 0]}><Shade size={1.9} get={() => 0.4 * near(2)} /></group>)}
      <Crown goal={goal} />
    </>
  );
}

// Where the action sits, as a share of the screen's width: beside the text on wide screens, above or below it on tall ones.
const SIDE = [0.245, -0.235, 0.235, -0.235, 0.24], TALL_Y = [-1.75, 1.75, 1.6, 1.75, 1.75];
function Rig({ n, onReady }: { n: number; onReady: () => void }) {
  const root = useRef<THREE.Group>(null), { gl, scene, viewport } = useThree(), frames = useRef(0), still = useMemo(reducedMotion, []);
  useEffect(() => { const env = studio(gl); scene.environment = env; return () => { scene.environment = null; env.dispose(); }; }, [gl, scene]);
  useFrame((_, dt) => {
    if (++frames.current === 3) onReady();
    const g = root.current!, wide = viewport.aspect > 1, k = clamp(Math.floor(stage.p), 0, 3), f = smooth(clamp(stage.p - k)), mix = (a: number[]) => a[k] + (a[k + 1] - a[k]) * f;
    g.position.set(wide ? mix(SIDE) * viewport.width : 0, wide ? 0 : mix(TALL_Y), 0);
    g.scale.setScalar(wide ? clamp(viewport.aspect / 1.55, 0.72, 1) : clamp(viewport.width / 6.7, 0.46, 0.66));
    if (still) return;
    const e = 1 - Math.exp(-Math.min(dt, 0.05) * 4);
    g.rotation.y += (stage.mx * 0.22 - g.rotation.y) * e;
    g.rotation.x += (0.1 + stage.my * 0.09 - g.rotation.x) * e;
  });
  return <group ref={root} rotation-x={0.1}><Ballots n={n} /><GlassBox /><Actors /></group>;
}

export default function World({ active, onReady }: { active: boolean; onReady: () => void }) {
  const small = window.innerWidth < 760;
  return (
    <Canvas dpr={[1, small ? 1.6 : 1.75]} frameloop={active ? "always" : "never"} camera={{ fov: 30, position: [0, 0, 14], near: 1, far: 40 }} gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.05, powerPreference: "high-performance" }}>
      <directionalLight position={[-3, 7, 6]} intensity={1.5} />
      <Rig n={small ? 420 : 720} onReady={onReady} />
    </Canvas>
  );
}
