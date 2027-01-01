"use client";
/* eslint-disable react-hooks/immutability -- three.js trabalha com objetos mutáveis; React Three Fiber os expõe por hooks. */
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PLAN_DECK, PLAN_PILLARS, PLAN_RAMP, PLAN_ROOMS, PLAN_TOWER, type Sheet } from "@/lib/plan";
import type { SpotStatus } from "@/lib/status";
import type { Bounds, Placed } from "./floor-plan";

export const PAINT = {
  light: { ground: "#dfe7e7", lane: "#d3dddd", line: "#ffffff", text: "#33464b", tower: "#f7fafa", edge: "#7d9296", available: "#2fae66", busy: "#d9575d", upcoming: "#e0a52c", reserved: "#4c7fe6", inactive: "#a7b2b5" },
  dark: { ground: "#152124", lane: "#1a282c", line: "#5d7378", text: "#cfe0e2", tower: "#22343a", edge: "#5fd0db", available: "#2f9e60", busy: "#b1454b", upcoming: "#c48d20", reserved: "#3f6ccb", inactive: "#4d5b5f" },
};
const CARS = ["#f2f4f4", "#33464b", "#9aa9ac", "#0b6f7a", "#6d7b7f"];

/** O piso inteiro é uma única textura desenhada em canvas: faixas, cores de estado e números. */
export function useFloor(spots: Placed[], b: Bounds, dark: boolean, sheet: Sheet) {
  const texture = useMemo(() => {
    const k = Math.min(40, 2048 / Math.max(b.w, b.h));
    const c = document.createElement("canvas");
    c.width = Math.round(b.w * k); c.height = Math.round(b.h * k);
    const g = c.getContext("2d")!, p = dark ? PAINT.dark : PAINT.light;
    const rect = (r: Bounds) => g.fillRect((r.x - b.x) * k, (r.y - b.y) * k, r.w * k, r.h * k);
    const write = (text: string, x: number, y: number) => { g.fillStyle = p.text; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `500 ${Math.round(1.3 * k)}px "Saira Semi Condensed", sans-serif`; g.fillText(text, (x - b.x) * k, (y - b.y) * k); };
    g.fillStyle = p.ground;
    if (sheet === 1) {
      PLAN_DECK.forEach(rect);
      for (const r of PLAN_ROOMS) { g.fillStyle = p.lane; rect(r); write(r.name, r.x + r.w / 2, r.y + r.h / 2); }
      write("Rampa", 18.8, 42.4);
    } else g.fillRect(0, 0, c.width, c.height);
    if (sheet === 0) { g.fillStyle = p.lane; g.fillRect((0 - b.x) * k, (4.8 - b.y) * k, 31 * k, 6 * k); g.fillRect((0 - b.x) * k, (34.8 - b.y) * k, 31 * k, 5 * k); g.fillRect((26.3 - b.x) * k, (4.8 - b.y) * k, 4.8 * k, 24 * k); }
    for (const s of spots) {
      const x = (s.plan.x - b.x) * k, y = (s.plan.y - b.y) * k, w = s.plan.w * k, h = s.plan.h * k;
      g.fillStyle = p[s.status]; g.globalAlpha = s.status === "inactive" ? 0.35 : 0.8; g.fillRect(x, y, w, h); g.globalAlpha = 1;
      g.strokeStyle = p.line; g.lineWidth = Math.max(1.5, 0.1 * k); g.strokeRect(x, y, w, h);
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = `600 ${Math.round(0.95 * k)}px "Saira Semi Condensed", sans-serif`;
      g.fillText(s.identifier.replace(/^G-0*/, ""), x + w / 2, y + (h > w ? h * 0.88 : h / 2), w * 0.9);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }, [spots, b, dark, sheet]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function carGeometry() {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, taper = 1) => {
    const g = new THREE.BoxGeometry(w, h, d), pos = g.attributes.position!;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) { pos.setX(i, pos.getX(i) * taper); pos.setZ(i, pos.getZ(i) * taper); }
    g.translate(x, y, z); g.computeVertexNormals();
    return g;
  };
  return mergeGeometries([box(1.7, 0.55, 4, 0, 0.55, 0, 0.94), box(1.5, 0.5, 2.1, 0, 1.05, 0.15, 0.78), ...[-0.72, 0.72].flatMap((x) => [-1.2, 1.2].map((z) => box(0.25, 0.55, 0.62, x, 0.28, z)))]);
}

function Cars({ spots }: { spots: Placed[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => carGeometry(), []);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 0.84);
    spots.forEach((s, i) => {
      q.setFromAxisAngle(up, s.plan.w > s.plan.h ? Math.PI / 2 : 0);
      m.compose(new THREE.Vector3(s.plan.x + s.plan.w / 2, 0, s.plan.y + s.plan.h / 2 - (s.plan.h > s.plan.w ? 0.4 : 0)), q, one);
      ref.current!.setMatrixAt(i, m);
      ref.current!.setColorAt(i, new THREE.Color(CARS[(s.identifier.charCodeAt(s.identifier.length - 1) + i) % CARS.length]));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
    invalidate();
  }, [spots, invalidate]);
  return <instancedMesh key={spots.length} ref={ref} args={[geometry, undefined, spots.length]} frustumCulled={false}><meshStandardMaterial roughness={0.45} metalness={0.15} /></instancedMesh>;
}

/** Marcador flutuante das vagas que interessam: livres, futuras e reservadas. */
export function Pin({ spot, color, selected, animate }: { spot: Placed; color: string; selected: boolean; animate: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock, invalidate }) => {
    if (!ref.current || !selected || !animate) return;
    ref.current.position.y = 2 + Math.sin(clock.elapsedTime * 3) * 0.25; invalidate();
  });
  return (
    <mesh ref={ref} position={[spot.plan.x + spot.plan.w / 2, selected ? 2 : 1.1, spot.plan.y + spot.plan.h / 2]} scale={selected ? 1.5 : 1}>
      <octahedronGeometry args={[0.55]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} flatShading />
    </mesh>
  );
}

export function Tower({ dark }: { dark: boolean }) {
  const p = dark ? PAINT.dark : PAINT.light, h = 7;
  const box = useMemo(() => new THREE.BoxGeometry(PLAN_TOWER.w, h, PLAN_TOWER.h), []);
  const edges = useMemo(() => new THREE.EdgesGeometry(box), [box]);
  return (
    <group position={[PLAN_TOWER.x + PLAN_TOWER.w / 2, h / 2, PLAN_TOWER.y + PLAN_TOWER.h / 2]}>
      <mesh geometry={box}><meshStandardMaterial color={p.tower} transparent opacity={0.55} depthWrite={false} /></mesh>
      <lineSegments geometry={edges}><lineBasicMaterial color={p.edge} /></lineSegments>
      {[-1.2, 1.1].map((y) => <lineSegments key={y} geometry={edges} position={[0, y, 0]} scale={[1, 0.001, 1]}><lineBasicMaterial color={p.edge} transparent opacity={0.45} /></lineSegments>)}
    </group>
  );
}

export function Pillars({ color }: { color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    PLAN_PILLARS.forEach((p, i) => ref.current!.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, 1.4, p.y)));
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return <instancedMesh ref={ref} args={[undefined, undefined, PLAN_PILLARS.length]} frustumCulled={false}><boxGeometry args={[0.35, 2.8, 0.5]} /><meshStandardMaterial color={color} /></instancedMesh>;
}

/** Rampa da rua até o segundo piso. `base` desce a rampa quando o piso mostrado é o de cima. */
export function Ramp({ color, base = 0 }: { color: string; base?: number }) {
  const { x, y, w, h, rise } = PLAN_RAMP;
  return <mesh position={[x + w / 2, base + rise / 2 - 0.12, y + h / 2]} rotation-z={Math.atan2(rise, w)}><boxGeometry args={[Math.hypot(w, rise), 0.2, h]} /><meshStandardMaterial color={color} /></mesh>;
}

function Camera({ b, animate }: { b: Bounds; animate: boolean }) {
  const { camera, size, gl, invalidate } = useThree();
  const t = useRef(animate ? 0 : 1);
  const center = useMemo(() => new THREE.Vector3(b.x + b.w / 2, 0, b.y + b.h / 2), [b]);
  const end = useMemo(() => {
    // Afasta a câmera até os quatro cantos do piso caberem no quadro, em qualquer proporção de tela.
    const probe = new THREE.PerspectiveCamera(38, size.width / size.height, 1, 1000), dir = new THREE.Vector3(0.28, 0.92, 0.66).normalize();
    const corners = [b.x, b.x + b.w].flatMap((x) => [b.y, b.y + b.h].map((z) => new THREE.Vector3(x, 0, z)));
    for (let d = 20; d < 400; d += 2) {
      probe.position.copy(center).addScaledVector(dir, d); probe.lookAt(center); probe.updateMatrixWorld();
      if (corners.every((c) => { const p = c.clone().project(probe); return Math.abs(p.x) < 0.99 && Math.abs(p.y) < 0.99; })) break;
    }
    return probe.position.clone();
  }, [b, center, size.width, size.height]);
  useLayoutEffect(() => {
    // Gesto vertical rola a página; o horizontal gira a garagem.
    gl.domElement.style.touchAction = "pan-y";
    if (t.current >= 1) camera.position.copy(end);
    camera.lookAt(center); invalidate();
  }, [camera, end, center, gl, invalidate]);
  useFrame((_, dt) => {
    if (t.current >= 1) return;
    t.current = Math.min(1, t.current + Math.min(dt, 0.05) / 1.4);
    const e = 1 - (1 - t.current) ** 3;
    camera.position.set(center.x + (end.x - center.x) * e, end.y * (1.5 - 0.5 * e), center.z + (end.z - center.z) * e + 0.01);
    camera.lookAt(center); invalidate();
  });
  return <OrbitControls target={center} enablePan={false} enableZoom={false} minPolarAngle={0.15} maxPolarAngle={1.2} />;
}

export default function Garage3D({ spots, bounds, selected, onSelect, dark, animate, sheet }: {
  spots: Placed[]; bounds: Bounds; selected: string | null; onSelect: (id: string) => void; dark: boolean; animate: boolean; sheet: Sheet;
}) {
  const p = dark ? PAINT.dark : PAINT.light;
  const floor = useFloor(spots, bounds, dark, sheet);
  const cars = useMemo(() => spots.filter((s) => s.status === "busy"), [spots]);
  const pins = spots.filter((s) => s.id === selected || (s.status !== "busy" && s.status !== "inactive"));
  const pick = (x: number, z: number) => spots.find((s) => x >= s.plan.x && x <= s.plan.x + s.plan.w && z >= s.plan.y && z <= s.plan.y + s.plan.h);
  return (
    <Canvas frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 38, near: 1, far: 400 }} gl={{ antialias: true, alpha: true, powerPreference: "low-power" }} aria-hidden>
      <ambientLight intensity={dark ? 1.1 : 1.7} /><directionalLight position={[30, 50, 20]} intensity={dark ? 1.6 : 2} />
      <mesh rotation-x={-Math.PI / 2} position={[bounds.x + bounds.w / 2, 0, bounds.y + bounds.h / 2]} onClick={(e) => { const s = e.delta < 6 && pick(e.point.x, e.point.z); if (s) onSelect(s.id); }}>
        <planeGeometry args={[bounds.w, bounds.h]} /><meshBasicMaterial map={floor} toneMapped={false} transparent />
      </mesh>
      {cars.length > 0 && <Cars spots={cars} />}
      {pins.map((s) => <Pin key={s.id} spot={s} color={p[s.status as SpotStatus]} selected={s.id === selected} animate={animate} />)}
      {sheet !== null && <><Tower dark={dark} /><Ramp color={p.lane} base={sheet ? -PLAN_RAMP.rise : 0} /></>}
      {sheet === 0 && <Pillars color={p.edge} />}
      <Camera b={bounds} animate={animate} />
    </Canvas>
  );
}
