import { Anchor, Bell, Bike, Clock, Compass, Drum, Feather, Glasses, Guitar, Key, Lamp, Mountain, Pencil, Plane, Rocket, Sailboat, Sprout, TreePine, Umbrella, type LucideProps } from "lucide-react";
import type { ComponentType } from "react";

const Kite = ({ size = 24, className, strokeWidth = 2 }: LucideProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M20 3 8 5l-3 12 12-3zM20 3 5 17M8 5l9 9M5 17c-3 1-2 3 0 3s2 2 1 2" /></svg>
);
const ICONS: Record<string, ComponentType<LucideProps>> = { kite: Kite, umbrella: Umbrella, bike: Bike, lamp: Lamp, tree: TreePine, rocket: Rocket, key: Key, anchor: Anchor, bell: Bell, feather: Feather, sailboat: Sailboat, mountain: Mountain, sprout: Sprout, guitar: Guitar, compass: Compass, drum: Drum, clock: Clock, glasses: Glasses, pencil: Pencil, plane: Plane };

/** Ballot symbol: a picture people can look for, so names aren't the only cue. */
export function Symbol({ id, size = 22, className }: { id: string; size?: number; className?: string }) {
  const I = ICONS[id] ?? Kite;
  return <I size={size} className={className} aria-label={`Symbol: ${id}`} />;
}
