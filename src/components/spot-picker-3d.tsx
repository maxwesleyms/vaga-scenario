"use client";
/* eslint-disable react-hooks/immutability -- three.js trabalha com objetos mutáveis; React Three Fiber os expõe por hooks. */
import { OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { PLAN_BOUNDS, PLAN_DECK, PLAN_PARALLEL, PLAN_PILLARS, PLAN_ROOMS, PLAN_TOWER, type Sheet } from "@/lib/plan";
import type { Bounds, Placed } from "./floor-plan";
import { carGeometry, PAINT, Ramp, useFloor } from "./garage-3d";

const ACCENT = "#38b9c6", LEVEL = 3.23, TOWER_H = 15, NONE: Placed[] = [];
type Rect = { x: number; y: number; w: number; h: number };
const ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** Entre quais instantes (s) cada parte da animação acontece. */
const TIME = { window: [0.3, 0.9], beam: [0.8, 1.9], car: [1.4, 3.3], sign: [2.9, 3.4], end: 3.5 } as const;
const phase = (t: number, [a, b]: readonly [number, number]) => ease((t - a) / (b - a));

function useLabel(text: string, background: string, color: string) {
  const label = useMemo(() => {
    const c = document.createElement("canvas"), g = c.getContext("2d")!, font = '600 64px "Saira Semi Condensed", sans-serif';
    g.font = font;
    c.width = Math.ceil(g.measureText(text).width) + 72; c.height = 104;
    g.font = font; g.fillStyle = background; g.beginPath(); g.roundRect(2, 2, c.width - 4, c.height - 4, 26); g.fill();
    g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, c.width / 2, c.height / 2 + 4);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, ratio: c.width / c.height };
  }, [text, background, color]);
  useEffect(() => () => label.map.dispose(), [label]);
  return label;
}

/** Trajeto do carro: vem pelo corredor livre diante da vaga, faz a curva e estaciona de frente. */
function carPath(spot: Placed, others: Placed[], bounds: Rect, blocked: Rect[], y: number) {
  const { x, y: z, w, h } = spot.plan, vertical = h >= w, cx = x + w / 2, cz = z + h / 2;
  const inside = (r: Rect, px: number, pz: number) => px > r.x && px < r.x + r.w && pz > r.y && pz < r.y + r.h;
  const free = (px: number, pz: number) => inside(bounds, px, pz) && !blocked.some((r) => inside(r, px, pz)) && !others.some((o) => o.id !== spot.id && inside(o.plan, px, pz));
  // Baliza: entra pela lateral, a partir do corredor à direita.
  if (PLAN_PARALLEL.includes(spot.identifier)) return new THREE.CatmullRomCurve3([[3.6, 12], [3.6, 7], [2.6, 4], [0.6, 1.6], [0, 0]].map(([dx, dz]) => new THREE.Vector3(cx + dx!, y, cz + dz!)), false, "centripetal");
  const half = Math.max(w, h) / 2, at = (side: number, d: number): [number, number] => (vertical ? [cx, cz + side * (half + d)] : [cx + side * (half + d), cz]);
  const side = free(...at(1, 2.8)) || !free(...at(-1, 2.8)) ? 1 : -1;
  const [ax, az] = at(side, 2.8), toward = (vertical ? cx < bounds.x + bounds.w / 2 : cz < bounds.y + bounds.h / 2) ? 1 : -1;
  const aisle = (d: number) => (vertical ? new THREE.Vector3(ax + toward * d, y, az) : new THREE.Vector3(ax, y, az + toward * d));
  const [ex, ez] = at(side, -0.4);
  return new THREE.CatmullRomCurve3([aisle(11), aisle(6.5), aisle(2.4), new THREE.Vector3(ex, y, ez), new THREE.Vector3(cx, y, cz)], false, "centripetal");
}

/** O apartamento acende na torre, um feixe de luz vai dele até a vaga e o carro estaciona nela. */
function Link({ spot, apartment, path, door, y, animate, unit, dark, lead }: { /** Mostra o apartamento (uma vez só, mesmo com várias vagas). */ lead: boolean; spot: Placed; dark: boolean; apartment: THREE.Vector3; path: THREE.Curve<THREE.Vector3>; door: number; y: number; animate: boolean; unit: string }) {
  const time = useRef(animate ? 0 : TIME.end);
  const car = useRef<THREE.Group>(null), lit = useRef<THREE.Group>(null), dot = useRef<THREE.Mesh>(null), sign = useRef<THREE.Group>(null), frame = useRef<THREE.Mesh>(null);
  const top = useMemo(() => new THREE.Vector3(spot.plan.x + spot.plan.w / 2, y + 2.1, spot.plan.y + spot.plan.h / 2), [spot, y]);
  const arc = useMemo(() => {
    const mid = apartment.clone().lerp(top, 0.5); mid.y = Math.max(apartment.y, top.y) + apartment.distanceTo(top) * 0.18 + 1;
    return new THREE.QuadraticBezierCurve3(apartment, mid, top);
  }, [apartment, top]);
  const tube = useMemo(() => new THREE.TubeGeometry(arc, 60, 0.16, 8), [arc]);
  const body = useMemo(() => carGeometry(), []);
  useEffect(() => () => { tube.dispose(); body.dispose(); }, [tube, body]);
  const home = useLabel(unit, "#0b6f7a", "#ffffff"), plate = useLabel(`Vaga ${spot.identifier}`, "#ffffff", "#0b3c42");
  const invalidate = useThree((s) => s.invalidate);
  const last = tube.index!.count;

  useEffect(() => invalidate(), [invalidate]);
  useFrame((_, dt) => {
    const t = (time.current = Math.min(TIME.end, time.current + Math.min(dt, 0.05)));
    const beam = phase(t, TIME.beam), drive = phase(t, TIME.car);
    lit.current!.scale.setScalar(Math.max(0.001, phase(t, TIME.window)));
    tube.setDrawRange(0, Math.floor((last * beam) / 6) * 6);
    dot.current!.visible = beam > 0; arc.getPointAt(beam, dot.current!.position);
    car.current!.visible = drive > 0;
    path.getPointAt(drive, car.current!.position);
    const dir = path.getTangentAt(Math.min(drive, 0.999));
    car.current!.rotation.y = Math.atan2(dir.x, dir.z);
    sign.current!.scale.setScalar(Math.max(0.001, phase(t, TIME.sign)));
    (frame.current!.material as THREE.MeshBasicMaterial).opacity = t < TIME.end ? 0.45 + 0.35 * Math.sin(t * 7) : 0.55;
    if (t < TIME.end) invalidate();
  });
  return (
    <>
      <mesh ref={frame} rotation-x={-Math.PI / 2} position={[top.x, y + 0.04, top.z]}><planeGeometry args={[spot.plan.w, spot.plan.h]} /><meshBasicMaterial color={ACCENT} transparent depthWrite={false} /></mesh>
      <group ref={lit} position={apartment} visible={lead}>
        <mesh rotation-y={door}><boxGeometry args={[4, 2, 0.5]} /><meshBasicMaterial color="#ffd98a" toneMapped={false} /></mesh>
        <sprite position={[0, 2.6, 0]} scale={[2 * home.ratio, 2, 1]} renderOrder={3}><spriteMaterial map={home.map} depthTest={false} toneMapped={false} /></sprite>
      </group>
      <mesh geometry={tube} renderOrder={2}><meshBasicMaterial color={ACCENT} transparent opacity={0.9} depthTest={false} toneMapped={false} /></mesh>
      <mesh ref={dot} renderOrder={2}><sphereGeometry args={[0.42, 16, 12]} /><meshBasicMaterial color={ACCENT} depthTest={false} toneMapped={false} /></mesh>
      <group ref={car}><mesh geometry={body} scale={[1, 1, 0.84]}><meshStandardMaterial color={dark ? "#f2f4f4" : "#22343a"} roughness={0.4} metalness={0.15} /></mesh></group>
      <group ref={sign} position={[top.x, top.y + 1.2, top.z]}><sprite scale={[1.9 * plate.ratio, 1.9, 1]} renderOrder={4}><spriteMaterial map={plate.map} depthTest={false} toneMapped={false} /></sprite></group>
    </>
  );
}

/** A torre cresce quando há vaga selecionada, para mostrar o apartamento sem cobrir as vagas na visão geral. */
function Tower({ rect, tall, dark, animate }: { rect: Rect; tall: boolean; dark: boolean; animate: boolean }) {
  const p = dark ? PAINT.dark : PAINT.light, ref = useRef<THREE.Group>(null), invalidate = useThree((s) => s.invalidate);
  const box = useMemo(() => new THREE.BoxGeometry(rect.w, TOWER_H, rect.h).translate(0, TOWER_H / 2, 0), [rect]);
  const edges = useMemo(() => new THREE.EdgesGeometry(box), [box]);
  useEffect(() => () => { box.dispose(); edges.dispose(); }, [box, edges]);
  useEffect(() => invalidate(), [tall, invalidate]);
  useFrame((_, dt) => {
    const s = ref.current!.scale, to = tall ? 1 : 0.25;
    if (s.y === to) return;
    s.y = animate && Math.abs(s.y - to) > 0.004 ? THREE.MathUtils.damp(s.y, to, 5, Math.min(dt, 0.05)) : to; invalidate();
  });
  return (
    <group ref={ref} position={[rect.x + rect.w / 2, 0, rect.y + rect.h / 2]} scale={[1, 0.25, 1]}>
      <mesh geometry={box}><meshStandardMaterial color={p.tower} transparent opacity={0.5} depthWrite={false} /></mesh>
      <lineSegments geometry={edges}><lineBasicMaterial color={p.edge} /></lineSegments>
      {[3, 6, 9, 12].map((h) => <lineSegments key={h} geometry={edges} position={[0, h, 0]} scale={[1, 0.001, 1]}><lineBasicMaterial color={p.edge} transparent opacity={0.4} /></lineSegments>)}
    </group>
  );
}

/** Pilares do térreo até a laje do andar mostrado. */
function Columns({ height, color }: { height: number; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    PLAN_PILLARS.forEach((p, i) => ref.current!.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, height / 2, p.y)));
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [height]);
  return <instancedMesh ref={ref} args={[undefined, undefined, PLAN_PILLARS.length]} frustumCulled={false}><boxGeometry args={[0.35, height, 0.5]} /><meshStandardMaterial color={color} /></instancedMesh>;
}

function Rig({ points, dir, animate }: { points: THREE.Vector3[]; dir: THREE.Vector3; animate: boolean }) {
  const { camera, size, gl, invalidate } = useThree();
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const tween = useRef<{ t: number; p: THREE.Vector3; c: THREE.Vector3 } | null>(null), first = useRef(true);
  const goal = useMemo(() => {
    // Afasta a câmera até todos os pontos de interesse caberem no quadro, em qualquer proporção de tela.
    const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
    const probe = new THREE.PerspectiveCamera(38, size.width / size.height, 1, 1000);
    for (let d = 14; d < 400; d += 2) {
      probe.position.copy(center).addScaledVector(dir, d); probe.lookAt(center); probe.updateMatrixWorld();
      if (points.every((c) => { const p = c.clone().project(probe); return Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95; })) break;
    }
    return { position: probe.position.clone(), center };
  }, [points, dir, size.width, size.height]);
  useLayoutEffect(() => { gl.domElement.style.touchAction = "pan-y"; }, [gl]);
  useLayoutEffect(() => {
    if (first.current) { camera.position.copy(goal.position).multiplyScalar(1.35); controls.current!.target.copy(goal.center); first.current = false; }
    tween.current = { t: animate ? 0 : 1, p: camera.position.clone(), c: controls.current!.target.clone() };
    invalidate();
  }, [goal, animate, camera, invalidate]);
  useFrame((_, dt) => {
    const w = tween.current, c = controls.current;
    if (!w || !c) return;
    w.t = Math.min(1, w.t + Math.min(dt, 0.05) / 1.3);
    const e = ease(w.t);
    camera.position.lerpVectors(w.p, goal.position, e); c.target.lerpVectors(w.c, goal.center, e); c.update();
    if (w.t >= 1) tween.current = null; else invalidate();
  });
  return <OrbitControls ref={controls} enablePan={false} enableZoom={false} enableDamping={false} minPolarAngle={0.1} maxPolarAngle={1.25} onStart={() => { tween.current = null; }} />;
}

export default function SpotPicker3D({ placed, bounds, sheet, garage, floor, picks, anchor, active, onSelect, unit, dark, animate }: {
  placed: Placed[]; bounds: Bounds; /** Folha da planta deste andar. */ sheet: Sheet; /** O condomínio tem a planta do térreo. */ garage: boolean;
  floor: number; /** Todas as vagas escolhidas. */ picks: string[]; /** Posição da primeira escolhida: define onde o apartamento aparece. */ anchor: Rect | null; active: string | null; onSelect: (id: string) => void; unit: string; dark: boolean; animate: boolean;
}) {
  const p = dark ? PAINT.dark : PAINT.light, y = Math.max(0, floor) * LEVEL;
  const deck = useFloor(placed, bounds, dark, sheet), ground = useFloor(NONE, PLAN_BOUNDS, dark, 0);
  const tower = useMemo<Rect>(() => (garage ? PLAN_TOWER : { x: bounds.x + bounds.w / 2 - 9, y: bounds.y - 16, w: 18, h: 12 }), [garage, bounds]);

  const scenes = useMemo(() => placed.filter((s) => picks.includes(s.id)).map((spot) => {
    const cx = spot.plan.x + spot.plan.w / 2, cz = spot.plan.y + spot.plan.h / 2;
    // O apartamento aparece na face da torre voltada para a vaga, em altura ilustrativa.
    const facade = (x: number) => (x > tower.x + tower.w ? 1 : x < tower.x ? -1 : 0);
    const home = anchor ?? spot.plan, hx = home.x + home.w / 2, hz = home.y + home.h / 2;
    const ax = THREE.MathUtils.clamp(hx, tower.x + 2.4, tower.x + tower.w - 2.4), az = THREE.MathUtils.clamp(hz, tower.y + 2.4, tower.y + tower.h - 2.4);
    const wall = facade(hx), face = facade(cx), north = cz < tower.y + tower.h / 2, homeNorth = hz < tower.y + tower.h / 2;
    const apartment = wall ? new THREE.Vector3(wall < 0 ? tower.x : tower.x + tower.w, 10.5, az) : new THREE.Vector3(ax, 10.5, homeNorth ? tower.y : tower.y + tower.h);
    const out = face ? new THREE.Vector3(face, 0, 0) : new THREE.Vector3(0, 0, north ? -1 : 1);
    // A câmera fica do lado de fora, atrás da vaga, um pouco de lado, olhando para a torre.
    const dir = out.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), face ? -0.75 : 0.5).setY(0.85).normalize();
    const around = [-3.5, 3.5].flatMap((dx) => [-3.5, 3.5].map((dz) => new THREE.Vector3(cx + dx, y, cz + dz)));
    return { spot, apartment, dir, door: wall ? Math.PI / 2 : 0, points: [...around, new THREE.Vector3(cx, y + 4.5, cz), apartment.clone().add(new THREE.Vector3(3, 4, 3)), apartment.clone().add(new THREE.Vector3(-3, 4, -3))], path: carPath(spot, placed, bounds, sheet ? [tower, ...PLAN_ROOMS] : [tower], y) };
  }), [placed, picks, anchor, bounds, tower, sheet, y]);
  const scene = scenes.find((s) => s.spot.id === active), home = scenes[0]?.apartment;
  const overview = useMemo(() => ({
    dir: new THREE.Vector3(0.2, 0.95, 0.5).normalize(),
    points: [bounds.x, bounds.x + bounds.w].flatMap((x) => [bounds.y, bounds.y + bounds.h].map((z) => new THREE.Vector3(x, y, z))).concat(home ? [home.clone().setY(15)] : []),
  }), [bounds, y, home]);

  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta >= 6) return;
    e.stopPropagation();
    // Aceita toques próximos: na tela do celular a vaga é menor que o dedo.
    const near = (s: Placed) => Math.hypot(Math.max(s.plan.x - e.point.x, 0, e.point.x - s.plan.x - s.plan.w), Math.max(s.plan.y - e.point.z, 0, e.point.z - s.plan.y - s.plan.h));
    const best = placed.reduce<Placed | null>((b, s) => (!b || near(s) < near(b) ? s : b), null);
    if (best && near(best) < 1.2) onSelect(best.id);
  };
  const plane = (b: Rect, map: THREE.Texture, height: number, main: boolean) => (
    <mesh rotation-x={-Math.PI / 2} position={[b.x + b.w / 2, height, b.y + b.h / 2]} onClick={main ? pick : undefined}>
      <planeGeometry args={[b.w, b.h]} /><meshBasicMaterial map={map} toneMapped={false} transparent opacity={main ? 1 : 0.45} />
    </mesh>
  );
  return (
    <Canvas frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 38, near: 1, far: 500 }} gl={{ antialias: true, alpha: true, powerPreference: "low-power" }} aria-hidden>
      <ambientLight intensity={dark ? 1.1 : 1.7} /><directionalLight position={[30, 50, 20]} intensity={dark ? 1.6 : 2} />
      {garage && floor > 0 && <>{plane(PLAN_BOUNDS, ground, 0, false)}<Columns height={y} color={p.edge} /></>}
      {garage && (floor === 0 || floor === 1) && <Ramp color={p.lane} />}
      {plane(bounds, deck, y, true)}
      {y > 0 && (sheet === 1 ? PLAN_DECK : [bounds]).map((d) => <mesh key={d.x} position={[d.x + d.w / 2, y - 0.2, d.y + d.h / 2]}><boxGeometry args={[d.w, 0.36, d.h]} /><meshStandardMaterial color={p.edge} /></mesh>)}
      <Tower rect={tower} tall={picks.length > 0} dark={dark} animate={animate} />
      {scenes.map(({ spot, apartment, door, path }, i) => <Link key={spot.id} lead={i === 0} dark={dark} spot={spot} unit={unit} y={y} animate={animate} apartment={apartment} door={door} path={path} />)}
      <Rig points={(scene ?? overview).points} dir={(scene ?? overview).dir} animate={animate} />
    </Canvas>
  );
}
