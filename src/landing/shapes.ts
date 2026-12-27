import * as THREE from "three";

export function pawnGeometry() {
  const v = (x: number, y: number) => new THREE.Vector2(x, y);
  const spline = (pts: [number, number][], n: number) => new THREE.SplineCurve(pts.map(([x, y]) => v(x, y))).getPoints(n);
  const head = Array.from({ length: 30 }, (_, i) => { const a = -0.98 + (i / 29) * (Math.PI / 2 + 0.98); return v(Math.max(0.0001, Math.cos(a) * 0.43), 1.9 + Math.sin(a) * 0.43); });
  const g = new THREE.LatheGeometry([
    v(0.0001, 0), v(0.78, 0),
    ...spline([[0.8, 0.01], [0.86, 0.07], [0.86, 0.17], [0.8, 0.23]], 12),
    ...spline([[0.7, 0.25], [0.68, 0.3], [0.7, 0.36], [0.62, 0.44]], 10),
    ...spline([[0.56, 0.47], [0.4, 0.66], [0.29, 0.95], [0.245, 1.28]], 26),
    ...spline([[0.3, 1.32], [0.47, 1.37], [0.51, 1.43], [0.47, 1.49], [0.3, 1.54]], 18), ...head,
  ], 96);
  g.computeVertexNormals();
  return g;
}

const POINTS = 6;
const crest = (a: number) => { const f = ((a * POINTS) / (Math.PI * 2)) % 1; return 0.17 + 0.25 * Math.pow(1 - Math.abs(f * 2 - 1), 1.35); };
/** A band whose top edge rises into points, flaring outwards. Origin at the bottom centre. */
export function crownGeometry() {
  const N = 240, R = 0.375, T = 0.032, pos: number[] = [], idx: number[] = [];
  const at = (a: number, y: number, off: number) => { const r = R + off + y * 0.3; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const sheets: ((a: number, k: number) => number[])[] = [(a, k) => at(a, crest(a) * k, T), (a, k) => at(a, crest(a) * (1 - k), -T), (a, k) => at(a, crest(a), T - 2 * T * k), (a, k) => at(a, 0, -T + 2 * T * k)];
  for (const f of sheets) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) for (const k of [0, 1]) pos.push(...f((i / N) * Math.PI * 2, k));
    for (let i = 0; i < N; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export const CROWN_TIPS = Array.from({ length: POINTS }, (_, i) => { const a = ((i + 0.5) / POINTS) * Math.PI * 2, r = 0.375 + 0.42 * 0.3; return { tip: [Math.sin(a) * r, 0.45, Math.cos(a) * r] as const, gem: [Math.sin(a) * 0.435, 0.1, Math.cos(a) * 0.435] as const }; });

/** The face of a ballot: a few lines and a tick, drawn once. */
export function ballotTexture() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 180;
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, 128, 180);
  x.lineCap = "round"; x.strokeStyle = "rgba(16,14,50,.2)"; x.lineWidth = 7;
  for (const y of [112, 132, 152]) { x.beginPath(); x.moveTo(26, y); x.lineTo(y === 152 ? 76 : 102, y); x.stroke(); }
  x.strokeStyle = "rgba(16,14,50,.75)"; x.lineWidth = 13; x.lineJoin = "round";
  x.beginPath(); x.moveTo(38, 58); x.lineTo(57, 78); x.lineTo(92, 32); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A small photo studio made of glowing panels, so glossy things have something to reflect. No image files needed. */
export function studio(gl: THREE.WebGLRenderer) {
  const room = new THREE.Scene(), pm = new THREE.PMREMGenerator(gl);
  room.background = new THREE.Color("#8f97d8");
  const panel = (color: string, power: number, w: number, h: number, p: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...p); m.lookAt(0, 0, 0); room.add(m);
  };
  panel("#ffffff", 7, 9, 5, [0, 9, 3]); panel("#ffffff", 9, 2.2, 9, [-8, 2, 4]); panel("#dfe6ff", 6, 1.6, 9, [8, 1, 2]);
  panel("#ffd9b0", 5, 6, 3, [4, 3, -8]); panel("#fff1dc", 3.6, 9, 4, [1, 2.5, 10]); panel("#1a1850", 1, 14, 14, [0, -8, 0]);
  const t = pm.fromScene(room, 0.03).texture;
  pm.dispose();
  return t;
}
