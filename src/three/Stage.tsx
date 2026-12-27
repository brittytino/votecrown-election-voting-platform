import { Canvas, useThree } from "@react-three/fiber";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const hasWebGL = () => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") ?? c.getContext("webgl")); } catch { return false; } };

class Catch extends Component<{ fallback: ReactNode; children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? this.props.fallback : this.props.children; }
}

/** Pulls the camera back on narrow screens until `width` world units fit. */
function Fit({ width, height, y, tilt }: { width: number; height: number; y: number; tilt: number }) {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    const cam = camera as import("three").PerspectiveCamera;
    const v = Math.tan((cam.fov * Math.PI) / 360) * 2;
    const d = Math.max(height / v, width / (v * (size.width / size.height)));
    cam.position.set(0, y + Math.sin(tilt) * d, Math.cos(tilt) * d);
    cam.lookAt(0, y, 0);
    cam.updateProjectionMatrix();
    invalidate();
  }, [camera, size, width, height, y, tilt, invalidate]);
  return null;
}

/** Shared toy-table lighting. Stops drawing off screen, and shows `fallback` where 3D isn't available. */
export function Stage({ children, fallback, className, width = 9, height = 6, y = 1.6, tilt = 0.2, label }: { children: ReactNode; fallback: ReactNode; className?: string; width?: number; height?: number; y?: number; tilt?: number; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(true);
  const [ok] = useState(hasWebGL);
  useEffect(() => {
    if (!box.current) return;
    const o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  return (
    <div ref={box} className={cn("relative", className)} role="img" aria-label={label}>
      {!ok ? fallback : (
        <Catch fallback={fallback}>
          {/* Pinned to the box, because a percentage height collapses inside flex layouts. */}
          <div className="absolute inset-0"><Canvas shadows flat dpr={[1, 1.75]} frameloop={seen ? "always" : "never"} camera={{ fov: 32, near: 0.1, far: 80 }} gl={{ antialias: true, alpha: true }}>
            <Fit width={width} height={height} y={y} tilt={tilt} />
            <hemisphereLight args={["#ffffff", "#8fb4d6", 1.9]} />
            <directionalLight position={[4, 9, 6]} intensity={1.75} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-4} shadow-bias={-0.0004} shadow-normalBias={0.03} />
            <directionalLight position={[-6, 4, -3]} intensity={0.45} color="#ffd9a0" />
            {children}
          </Canvas></div>
        </Catch>
      )}
    </div>
  );
}
