"use client";
 
import { Line } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { PLAN_BOUNDS, PLAN_RAMP, PLAN_SPOTS, PLAN_UPPER_BOUNDS, PLAN_UPPER_SPOTS, type PlanSpot, type Sheet } from "@/lib/plan";
import type { Route } from "@/lib/route";
import type { Bounds } from "./floor-plan";
import { carGeometry, PAINT, Pillars, Pin, Ramp, Tower, useFloor } from "./garage-3d";

const AXLE = 1.2, UP = new THREE.Vector3(0, 1, 0);

/** As demais vagas aparecem neutras: a animação não informa a ocupação da garagem. */
function Level({ list, target, bounds, sheet, dark, y = 0 }: { list: PlanSpot[]; target?: string; bounds: Bounds; sheet: Sheet; dark: boolean; y?: number }) {
  const spots = useMemo(() => list.map((s) => ({ id: s.identifier, identifier: s.identifier, plan: s.plan, status: s.identifier === target ? "available" as const : "inactive" as const })), [list, target]);
  const map = useFloor(spots, bounds, dark, sheet);
  return <mesh rotation-x={-Math.PI / 2} position={[bounds.x + bounds.w / 2, y, bounds.y + bounds.h / 2]}><planeGeometry args={[bounds.w, bounds.h]} /><meshBasicMaterial map={map} toneMapped={false} transparent side={THREE.DoubleSide} /></mesh>;
}

function Drive({ route, playing, onStep, onDone, color, gate }: { route: Route; playing: boolean; onStep: (i: number) => void; onDone: () => void; color: string; gate: THREE.Vector3 }) {
  const car = useRef<THREE.Group>(null), bar = useRef<THREE.Mesh>(null), time = useRef(0), step = useRef(-1), done = useRef(false);
  const camera = useThree((s) => s.camera), invalidate = useThree((s) => s.invalidate);
  const geometry = useMemo(() => carGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const track = useMemo(() => {
    const pts = route.points.map((p) => new THREE.Vector3(p.x, p.z, p.y)), at = [0];
    pts.forEach((p, i) => { if (i) at.push(at[i - 1]! + p.distanceTo(pts[i - 1]!)); });
    const length = at.at(-1)!;
    /** Ponto a `s` metros do início; fora do trajeto, continua em linha reta. */
    const get = (s: number, out: THREE.Vector3) => {
      let i = at.findIndex((d) => d >= s); if (i < 0) i = pts.length - 1; if (i === 0) i = 1;
      return out.lerpVectors(pts[i - 1]!, pts[i]!, (s - at[i - 1]!) / (at[i]! - at[i - 1]!));
    };
    return { get, length, seconds: Math.min(13, Math.max(7, length / 8)) };
  }, [route]);
  const v = useMemo(() => ({ rear: new THREE.Vector3(), front: new THREE.Vector3(), pos: new THREE.Vector3(), dir: new THREE.Vector3(), eye: new THREE.Vector3(), look: new THREE.Vector3(), aim: new THREE.Vector3() }), []);

  const place = (dt: number) => {
    const u = Math.min(1, time.current / track.seconds), s = track.length * (u * 0.5 + (3 * u * u - 2 * u ** 3) * 0.5);
    track.get(s - AXLE, v.rear); track.get(s + AXLE, v.front);
    v.pos.addVectors(v.rear, v.front).multiplyScalar(0.5); v.dir.subVectors(v.front, v.rear).normalize();
    car.current!.position.copy(v.pos); car.current!.lookAt(v.front);
    // O portão corre para o lado quando o carro chega perto.
    bar.current!.position.z = gate.z + Math.min(1, Math.max(0, 1 - (v.pos.distanceTo(gate) - 5) / 4)) * (v.pos.x > gate.x + 5 ? 0 : 1) * 5;
    const end = u >= 1;
    v.eye.copy(v.pos).addScaledVector(v.dir, end ? -11 : -9.5).addScaledVector(UP, end ? 9 : 6); v.look.copy(v.pos).addScaledVector(v.dir, end ? 0 : 4);
    const k = dt ? 1 - Math.exp(-dt * 2.6) : 1;
    camera.position.lerp(v.eye, k); v.aim.lerp(v.look, k); camera.lookAt(v.aim);
    const now = route.steps.reduce((a, x, i) => (s >= x.at ? i : a), 0);
    if (now !== step.current) { step.current = now; onStep(now); }
  };
  useEffect(() => { place(0); invalidate(); }, [track]); // eslint-disable-line react-hooks/exhaustive-deps -- só o enquadramento inicial
  useFrame((_, delta) => {
    if (!playing || done.current) return;
    const dt = Math.min(delta, 0.1);
    time.current += dt; place(dt);
    if (time.current > track.seconds + 2) { done.current = true; onDone(); }
  });
  return (
    <>
      <group ref={car}><group rotation-y={Math.PI}>
        <mesh geometry={geometry}><meshStandardMaterial color={color} roughness={0.35} metalness={0.2} /></mesh>
        {[-0.55, 0.55].map((x) => <mesh key={x} position={[x, 0.6, -1.94]}><boxGeometry args={[0.35, 0.16, 0.06]} /><meshBasicMaterial color="#fff6d5" /></mesh>)}
        {[-0.55, 0.55].map((x) => <mesh key={x} position={[x, 0.62, 1.94]}><boxGeometry args={[0.35, 0.14, 0.06]} /><meshBasicMaterial color="#e5484d" /></mesh>)}
      </group></group>
      <mesh ref={bar} position={gate}><boxGeometry args={[0.12, 1.5, 5]} /><meshStandardMaterial color="#5d7378" transparent opacity={0.8} /></mesh>
    </>
  );
}

export default function RouteScene({ route, identifier, dark, playing, onStep, onDone }: { route: Route; identifier: string; dark: boolean; playing: boolean; onStep: (i: number) => void; onDone: () => void }) {
  const p = dark ? PAINT.dark : PAINT.light, end = route.points.at(-1)!;
  const gate = useMemo(() => new THREE.Vector3(PLAN_RAMP.x, 0.75, route.points[0]!.y), [route]);
  const line = useMemo(() => route.points.map((q) => [q.x, q.z + 0.07, q.y] as [number, number, number]), [route]);
  return (
    <Canvas frameloop={playing ? "always" : "demand"} dpr={[1, 1.75]} camera={{ fov: 52, near: 0.5, far: 300 }} gl={{ antialias: true, alpha: true, powerPreference: "low-power" }} aria-hidden>
      <ambientLight intensity={dark ? 1.1 : 1.7} /><directionalLight position={[30, 50, 20]} intensity={dark ? 1.6 : 2} />
      <mesh rotation-x={-Math.PI / 2} position={[18, -0.05, 22]}><planeGeometry args={[220, 220]} /><meshBasicMaterial color={p.ground} toneMapped={false} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-12, -0.02, 22]}><planeGeometry args={[8, 200]} /><meshBasicMaterial color={dark ? "#0e1719" : "#b9c6c8"} toneMapped={false} /></mesh>
      <Level list={PLAN_SPOTS} target={route.upper ? undefined : identifier} bounds={PLAN_BOUNDS} sheet={0} dark={dark} />
      {route.upper && <Level list={PLAN_UPPER_SPOTS} target={identifier} bounds={PLAN_UPPER_BOUNDS} sheet={1} dark={dark} y={PLAN_RAMP.rise} />}
      <Tower dark={dark} /><Ramp color={p.lane} /><Pillars color={p.edge} />
      <Line points={line} color={dark ? p.edge : "#0b6f7a"} lineWidth={4} />
      <group position-y={end.z + 1.1}><Pin spot={{ id: identifier, identifier, status: "available", plan: { x: end.x - 1, y: end.y - 1, w: 2, h: 2 } }} color={p.available} selected animate={playing} /></group>
      <Drive route={route} playing={playing} onStep={onStep} onDone={onDone} color="#38b9c6" gate={gate} />
    </Canvas>
  );
}
