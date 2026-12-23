import { ContactShadows, Edges, Html, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { findCountertop, glassDoorPrims, handlePrim, hardwarePrims, moduleDecor, moduleFootprint, moduleLayout, partBoxes, seeThroughRects, columnFootprints, DEFAULT_SETTINGS, type BackBoard, type Board, type CabinetModule, type Part, type Prim, type Room } from '../engine';
import { marbleTexture, woodTexture } from '../lib/woodTexture';
import { useStore } from '../store';

export type LightMode = 'dia' | 'tarde' | 'noche';

export interface ViewerProps {
  modules: CabinetModule[];
  partsByModule: Record<string, Part[]>;
  boards: Board[];
  backs: BackBoard[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  open: boolean;
  /** puertas y cajones abiertos uno por uno (id del grupo) */
  openIds?: string[];
  /** tocar una puerta o cajón la abre o la cierra (en el editor, solo con el mueble seleccionado) */
  onToggleGroup?: (groupId: string, closeIds?: string[]) => void;
  toggleWithoutSelect?: boolean;
  showDims: boolean;
  /** medidas de cada columna y de cada parte de la columna */
  moreDims?: boolean;
  /** doble clic en una medida: se edita ahí mismo */
  onEditModule?: (moduleId: string, patch: Partial<CabinetModule>) => void;
  room?: Room;
  countertop?: string;
  light?: LightMode;
  xray?: boolean;
  explode?: boolean;
}

const MM = 0.001;

/** Caja que ocupa un módulo en el mundo (mm), aplicando el giro */
function worldBox(m: CabinetModule) {
  const r = (m.position.rotY * Math.PI) / 180;
  const pts = moduleFootprint(m).flatMap(([a, b, c, d]) => [[a, b], [c, b], [a, d], [c, d]]).map(([x, z]) => [
    m.position.x + x * Math.cos(r) + z * Math.sin(r),
    m.position.z - x * Math.sin(r) + z * Math.cos(r),
  ]);
  return {
    x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])),
    z0: Math.min(...pts.map((p) => p[1])), z1: Math.max(...pts.map((p) => p[1])),
    y0: m.position.y, y1: m.position.y + m.height,
  };
}

function bounds(modules: CabinetModule[], room?: Room) {
  const min = new THREE.Vector3(Infinity, 0, Infinity);
  const max = new THREE.Vector3(-Infinity, 1000, -Infinity);
  for (const m of modules) {
    const b = worldBox(m);
    min.x = Math.min(min.x, b.x0); max.x = Math.max(max.x, b.x1);
    min.z = Math.min(min.z, b.z0); max.z = Math.max(max.z, b.z1);
    max.y = Math.max(max.y, b.y1);
  }
  if (!modules.length) { min.set(-500, 0, 0); max.set(500, 1000, 600); }
  if (room) {
    const a = room.walls.find((w) => w.id === 'A')?.length ?? 0;
    min.x = Math.min(min.x, 0); max.x = Math.max(max.x, a);
    min.z = Math.min(min.z, 0);
  }
  return { min: min.multiplyScalar(MM), max: max.multiplyScalar(MM) };
}

const LIGHTS: Record<LightMode, { bg: string; hemi: [string, string, number]; sun: [string, number]; fill: number; led: number; lamp: number }> = {
  dia: { bg: '#ece8e1', hemi: ['#ffffff', '#b9a990', 0.95], sun: ['#ffffff', 1.6], fill: 0.5, led: 0, lamp: 0 },
  tarde: { bg: '#e6d3bd', hemi: ['#ffe2c2', '#8e7356', 0.65], sun: ['#ffb070', 1.5], fill: 0.25, led: 0.25, lamp: 0.2 },
  noche: { bg: '#15181c', hemi: ['#6f7da0', '#1b1b22', 0.18], sun: ['#8ea0d0', 0.12], fill: 0.05, led: 1.6, lamp: 1.1 },
};

export default function Viewer3D(props: ViewerProps) {
  const theme = useStore((s) => s.theme);
  const mode = props.light ?? 'dia';
  const L = LIGHTS[mode];
  const b = bounds(props.modules, props.room);
  const center = b.min.clone().add(b.max).multiplyScalar(0.5);
  const size = b.max.clone().sub(b.min);
  const dist = Math.max(size.x, size.y, size.z, 1.2) * 1.45 + 0.9;
  const dark = theme === 'dark' && mode === 'dia';
  const floorColor = mode === 'noche' ? '#3a3631' : dark ? '#2a2e33' : '#e4dfd6';
  const wallColor = mode === 'noche' ? '#2a2a2c' : dark ? '#24282d' : '#f3f0ea';
  const bg = dark ? '#181b1f' : L.bg;
  // huecos de la pared detrás de los muebles sin fondo o de los espacios "sin fondo" (se ve de lado a lado)
  const holes = useMemo(() => props.modules.flatMap((m) => {
    const t = (props.boards.find((x) => x.id === m.boardId) ?? props.boards[0])?.thickness ?? 18;
    const r = (m.position.rotY * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    const w = (x: number, y: number) => new THREE.Vector3((m.position.x + x * c) * MM, (m.position.y + y) * MM, (m.position.z - x * s) * MM);
    return seeThroughRects(m, t).map((q) => [w(q.x, q.y), w(q.x + q.w, q.y + q.h)] as [THREE.Vector3, THREE.Vector3]);
  }), [props.modules, props.boards]);
  const ct = findCountertop(props.countertop);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [center.x + dist * 0.42, Math.max(1.4, center.y + dist * 0.38), center.z + dist], fov: 38, near: 0.01, far: 100 }}
      onPointerMissed={() => props.onSelect(null)}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
    >
      <color attach="background" args={[bg]} />
      {/* etiqueta vacía: la primera etiqueta HTML del visor queda mal ubicada al iniciar, así que la absorbe esta */}
      <Html>{null}</Html>
      <hemisphereLight args={[L.hemi[0], L.hemi[1], L.hemi[2]]} />
      <directionalLight position={[center.x + 2.5, mode === 'tarde' ? 1.6 : 4, 3]} color={L.sun[0]} intensity={L.sun[1]} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}>
        <orthographicCamera attach="shadow-camera" args={[-6, 6, 6, -6, 0.1, 20]} />
      </directionalLight>
      <directionalLight position={[center.x - 3, 2, 2]} intensity={L.fill} />
      {L.lamp > 0 && <pointLight position={[center.x, 2.35, center.z + 0.6]} intensity={L.lamp * 3} distance={6} decay={1.6} color="#ffd59a" />}

      <Room room={props.room} center={center} size={size} floorColor={floorColor} wallColor={wallColor} holes={holes} />
      {mode !== 'noche' && <ContactShadows position={[center.x, 0.001, center.z]} scale={Math.max(6, size.x + 2, size.z + 2)} blur={2.4} opacity={0.35} far={2.5} />}

      <group scale={MM}>
        {props.modules.map((m) => (
          <ModuleMesh
            key={m.id}
            m={m}
            parts={props.partsByModule[m.id] ?? []}
            board={props.boards.find((x) => x.id === m.boardId) ?? props.boards[0]}
            front={props.boards.find((x) => x.id === (m.frontBoardId ?? m.boardId)) ?? props.boards[0]}
            back={props.backs.find((x) => x.id === m.backId) ?? props.backs[0]}
            selected={m.id === props.selectedId}
            open={props.open}
            openIds={props.openIds}
            onToggleGroup={props.onToggleGroup}
            toggleWithoutSelect={!!props.toggleWithoutSelect}
            showDims={props.showDims}
            moreDims={!!props.moreDims}
            onEdit={props.onEditModule ? (patch) => props.onEditModule!(m.id, patch) : undefined}
            onSelect={props.onSelect}
            countertop={ct}
            ledIntensity={L.led}
            xray={!!props.xray}
            explode={!!props.explode}
          />
        ))}
      </group>

      <CameraRig target={center} />
    </Canvas>
  );
}

/** pared plana con huecos (donde un mueble no tiene fondo): centro, giro en Y, ancho y alto en metros */
function Wall({ c, rotY, w, h, holes, color }: { c: [number, number, number]; rotY: number; w: number; h: number; holes: [THREE.Vector3, THREE.Vector3][]; color: string }) {
  const geo = useMemo(() => {
    const right = new THREE.Vector3(Math.cos(rotY), 0, -Math.sin(rotY));
    const normal = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
    const C = new THREE.Vector3(...c);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -h / 2); shape.lineTo(w / 2, -h / 2); shape.lineTo(w / 2, h / 2); shape.lineTo(-w / 2, h / 2); shape.lineTo(-w / 2, -h / 2);
    let n = 0;
    for (const [a, b] of holes) {
      const la = a.clone().sub(C), lb = b.clone().sub(C);
      if (Math.abs(la.dot(normal)) > 0.08 || Math.abs(lb.dot(normal)) > 0.08) continue; // ese mueble no está contra esta pared
      const x1 = Math.max(-w / 2 + 0.005, Math.min(la.dot(right), lb.dot(right))), x2 = Math.min(w / 2 - 0.005, Math.max(la.dot(right), lb.dot(right)));
      const y1 = Math.max(-h / 2 + 0.005, Math.min(la.y, lb.y)), y2 = Math.min(h / 2 - 0.005, Math.max(la.y, lb.y));
      if (x2 - x1 < 0.02 || y2 - y1 < 0.02) continue;
      const path = new THREE.Path();
      path.moveTo(x1, y1); path.lineTo(x1, y2); path.lineTo(x2, y2); path.lineTo(x2, y1); path.lineTo(x1, y1);
      shape.holes.push(path);
      n++;
    }
    return n ? new THREE.ShapeGeometry(shape) : new THREE.PlaneGeometry(w, h);
  }, [c[0], c[1], c[2], rotY, w, h, holes]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh position={c} rotation-y={rotY} geometry={geo} receiveShadow>
      <meshStandardMaterial color={color} roughness={1} side={THREE.FrontSide} />
    </mesh>
  );
}

function Room({ room, center, size, floorColor, wallColor, holes }: { room?: Room; center: THREE.Vector3; size: THREE.Vector3; floorColor: string; wallColor: string; holes: [THREE.Vector3, THREE.Vector3][] }) {
  const floorW = Math.max(8, size.x + 4);
  const floorD = Math.max(6, size.z + 4);
  const floor = (
    <mesh rotation-x={-Math.PI / 2} position={[center.x, 0, center.z + 0.5]} receiveShadow>
      <planeGeometry args={[floorW, floorD]} />
      <meshStandardMaterial color={floorColor} roughness={0.95} />
    </mesh>
  );
  if (!room) {
    return (
      <>
        {floor}
        <Wall c={[center.x, 1.5, -0.002]} rotY={0} w={floorW} h={3} holes={holes} color={wallColor} />
      </>
    );
  }
  const H = room.height * MM;
  const A = (room.walls.find((w) => w.id === 'A')?.length ?? 3000) * MM;
  const B = room.walls.find((w) => w.id === 'B')?.length;
  const C = room.walls.find((w) => w.id === 'C')?.length;
  const O = room.walls.find((w) => w.id === 'O')?.length;
  // las paredes solo se ven desde adentro: si la cámara está por fuera, no tapan los muebles
  return (
    <>
      {floor}
      <Wall c={[A / 2, H / 2, -0.002]} rotY={0} w={A} h={H} holes={holes} color={wallColor} />
      {columnFootprints(room).map((f) => (
        <mesh key={f.id} position={[((f.x0 + f.x1) / 2) * MM, (f.h * MM) / 2, ((f.z0 + f.z1) / 2) * MM]} castShadow receiveShadow>
          <boxGeometry args={[(f.x1 - f.x0) * MM, f.h * MM, (f.z1 - f.z0) * MM]} />
          <meshStandardMaterial color={wallColor} roughness={1} />
        </mesh>
      ))}
      {B && <Wall c={[A + 0.002, H / 2, (B * MM) / 2]} rotY={-Math.PI / 2} w={B * MM} h={H} holes={holes} color={wallColor} />}
      {C && <Wall c={[-0.002, H / 2, (C * MM) / 2]} rotY={Math.PI / 2} w={C * MM} h={H} holes={holes} color={wallColor} />}
      {O && room.depth && <Wall c={[(O * MM) / 2, H / 2, room.depth * MM + 0.002]} rotY={Math.PI} w={O * MM} h={H} holes={holes} color={wallColor} />}
    </>
  );
}

function CameraRig({ target }: { target: THREE.Vector3 }) {
  const controls = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const { camera } = useThree();
  const key = `${target.x.toFixed(2)}|${target.y.toFixed(2)}|${target.z.toFixed(2)}`;
  useEffect(() => {
    if (controls.current) {
      controls.current.target.copy(target);
      controls.current.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, camera]);
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.12} minDistance={0.4} maxDistance={18} minPolarAngle={0} maxPolarAngle={Math.PI} target={target} />;
}

type Mat = { map: THREE.Texture | null; color: string };

function materialFor(b: Board | BackBoard, isBack: boolean): Mat {
  if (!isBack && (b as Board).pattern === 'madera') return { map: woodTexture(b.color), color: '#ffffff' };
  return { map: null, color: b.color };
}

interface ModuleMeshProps {
  m: CabinetModule; parts: Part[]; board: Board; front: Board; back: BackBoard; selected: boolean; open: boolean; showDims: boolean; moreDims: boolean; onEdit?: (patch: Partial<CabinetModule>) => void;
  openIds?: string[]; onToggleGroup?: (groupId: string, closeIds?: string[]) => void; toggleWithoutSelect: boolean;
  onSelect: (id: string) => void; countertop: ReturnType<typeof findCountertop>; ledIntensity: number; xray: boolean; explode: boolean;
}

function ModuleMesh({ m, parts, board, front, back, selected, open, openIds, onToggleGroup, toggleWithoutSelect, showDims, moreDims, onEdit, onSelect, countertop, ledIntensity, xray, explode }: ModuleMeshProps) {
  const groups = useMemo(() => {
    const fixed: Part[] = [];
    const moving = new Map<string, Part[]>();
    for (const p of parts) {
      if (p.group) moving.set(p.group.id, [...(moving.get(p.group.id) ?? []), p]);
      else fixed.push(p);
    }
    const all = [...moving.values()];
    // las hojas que se doblan (esquinero en L) se dibujan dentro de la hoja a la que van unidas
    const children = new Map<string, Part[][]>();
    for (const ps of all) {
      const parent = ps[0].group!.parent;
      if (parent) children.set(parent, [...(children.get(parent) ?? []), ps]);
    }
    return { fixed, moving: all.filter((ps) => !ps[0].group!.parent), children };
  }, [parts]);
  const canToggle = !!onToggleGroup && (selected || toggleWithoutSelect);
  // las etiquetas quedan montadas y solo se ocultan: montar y desmontar muchas etiquetas HTML a la vez falla en el visor
  const layout = useMemo(() => moduleLayout(m, board, DEFAULT_SETTINGS), [m, board]);
  // corredizas: al abrir todas, las hojas corren hasta la mitad (quedan a la vista los dos lados);
  // la del centro (si son impares) corre completa detrás de una de los lados.
  // Al abrir una sola, las demás hojas del mueble se cierran (con corredizas se abre un lado a la vez).
  // Con "abrir todas", los cajones internos detrás de corredizas quedan cerrados (chocarían con las hojas); se abren tocándolos.
  const slide = useMemo(() => {
    const leaves = groups.moving.filter((ps) => ps[0].group!.type === 'slide').map((ps) => ps[0]).sort((a, b) => a.pos[0] - b.pos[0]);
    const factor = new Map<string, number>();
    leaves.forEach((p, k) => factor.set(p.group!.id, leaves.length % 2 === 1 && k === (leaves.length - 1) / 2 ? 1 : 0.45));
    const sameTrack = (id: string) => (leaves.some((l) => l.group!.id === id) ? leaves.filter((l) => l.group!.id !== id).map((l) => l.group!.id) : []);
    return { factor, sameTrack };
  }, [groups]);
  // abierto: por "abrir todas" o tocándolo; lo que va detrás (cajón interno) solo si lo de adelante está abierto
  const baseOpen = (g: NonNullable<Part['group']>) => (open && !(slide.factor.size > 0 && g.id.includes('-idrawer-'))) || !!openIds?.includes(g.id);
  const byId = useMemo(() => new Map(groups.moving.map((ps) => [ps[0].group!.id, ps[0].group!])), [groups]);
  const isOpen = (g: NonNullable<Part['group']>): boolean => baseOpen(g) && (!g.after?.length || g.after.some((a) => { const o = byId.get(a); return !!o && baseOpen(o); }));
  // al cerrar algo se cierra lo que va detrás
  const dependents = (id: string) => groups.moving.filter((ps) => ps[0].group!.after?.includes(id)).map((ps) => ps[0].group!.id);
  const decor = useMemo(() => moduleDecor(m, countertop, board.thickness), [m, countertop, board.thickness]);
  const hardware = useMemo(() => {
    const fixed: Prim[] = [];
    const byGroup = new Map<string, Prim[]>();
    for (const h of hardwarePrims(m, parts)) {
      if (h.group) byGroup.set(h.group, [...(byGroup.get(h.group) ?? []), h.prim]);
      else fixed.push(h.prim);
    }
    return { fixed, byGroup };
  }, [m, parts]);
  const mats = useMemo<Record<Part['material'], Mat>>(() => ({ board: materialFor(board, false), front: materialFor(front, false), back: materialFor(back, true), metal: { map: null, color: '#9aa3a8' } }), [board, front, back]);
  const click = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(m.id); };
  const c: [number, number, number] = [m.width / 2, m.height / 2, m.depth / 2];
  const off = (p: { pos: [number, number, number]; size: [number, number, number] }): [number, number, number] => {
    if (!explode) return [0, 0, 0];
    const k = 0.55;
    return [(p.pos[0] + p.size[0] / 2 - c[0]) * k, (p.pos[1] + p.size[1] / 2 - c[1]) * k, (p.pos[2] + p.size[2] / 2 - c[2]) * k + (p.pos[2] >= m.depth - 1 ? 120 : 0)];
  };

  return (
    <group position={[m.position.x, m.position.y, m.position.z]} rotation-y={(m.position.rotY * Math.PI) / 180} onClick={click}>
      {groups.fixed.map((p) => (
        <group key={p.id} position={off(p)}>
          {p.material === 'metal' ? <PrimMesh prim={{ name: p.name, size: p.size, pos: p.pos, color: '#b8bec2', metal: true, hardware: true }} xray={xray} /> : <PartMesh p={p} mat={mats[p.material]} selected={selected} xray={xray} carcass={p.material !== 'front'} />}
        </group>
      ))}
      {groups.moving.map((ps) => (
        <MovingGroup key={ps[0].group!.id} parts={ps} mats={mats} open={isOpen(ps[0].group!)} slideFactor={open && !openIds?.includes(ps[0].group!.id) ? slide.factor.get(ps[0].group!.id) ?? 1 : 1} selected={selected} depth={m.depth} xray={xray} handles={m.handle !== 'sin'} upper={m.kind === 'alto'} explodeOffset={off(ps[0])} hardware={hardware.byGroup.get(ps[0].group!.id) ?? []}
          kids={(groups.children.get(ps[0].group!.id) ?? []).map((c) => ({ parts: c, hardware: hardware.byGroup.get(c[0].group!.id) ?? [] }))}
          onToggle={canToggle ? () => onToggleGroup!(ps[0].group!.id, [...slide.sameTrack(ps[0].group!.id), ...dependents(ps[0].group!.id)]) : undefined} />
      ))}
      {!explode && decor.map((d, i) => <PrimMesh key={i} prim={d} ledIntensity={ledIntensity} xray={xray} />)}
      {!explode && hardware.fixed.map((d, i) => <PrimMesh key={`hw${i}`} prim={d} xray={xray} />)}
      {(
        <>
          <DimTag hidden={!showDims} at={[m.width / 2, m.height + 40, m.depth]} value={m.width} selected={selected} title="Ancho" onSave={onEdit && ((v) => onEdit({ width: v }))} />
          <DimTag hidden={!showDims} at={[m.width + 40, Math.max(0, m.plinth) + (m.height - Math.max(0, m.plinth)) / 2, m.depth]} value={m.height - Math.max(0, m.plinth)} selected={selected} title="Alto (sin la base)" onSave={onEdit && ((v) => onEdit({ height: v + Math.max(0, m.plinth) }))} />
          <DimTag hidden={!showDims} at={[m.corner?.side === 'right' ? -40 : m.width + 40, m.height + 40, m.depth / 2]} value={m.depth} selected={selected} title="Fondo" onSave={onEdit && ((v) => onEdit({ depth: v }))} />
          {m.corner && (
            <DimTag hidden={!showDims} at={[m.corner.side === 'right' ? m.width - m.depth / 2 : m.depth / 2, m.height + 40, m.corner.length]} value={m.corner.length} selected={selected} title="Largo en la otra pared" onSave={onEdit && ((v) => onEdit({ corner: { ...m.corner!, length: v } }))} />
          )}
        </>
      )}
      {layout && (
        <>
          {layout.columns.length > 1 && layout.columns.map((c, i) => (
            <DimTag hidden={!moreDims} key={`c${i}`} at={[c.x0 + c.width / 2, Math.max(m.plinth, 0) + 30, m.depth + 25]} value={Math.round(c.width)} selected={selected} small title={`Ancho de la columna ${i + 1} (por dentro)`}
              onSave={onEdit && ((v) => onEdit({ columns: setFixed(m.columns, i, v, (col, w) => ({ ...col, width: w }), (col) => col.width === 'auto') }))} />
          ))}
          {layout.columns.map((c, i) => c.sections.length > 1 && c.sections.map((sct, j) => (
            <DimTag hidden={!moreDims} key={`s${i}-${j}`} at={[c.x0 + Math.min(70, c.width / 3), sct.y0 + sct.height / 2, m.depth + 25]} value={Math.round(sct.height)} selected={selected} small title={`Alto de la parte ${j + 1} de la columna ${i + 1} (por dentro)`}
              onSave={onEdit && ((v) => onEdit({ columns: m.columns.map((col, ci) => (ci === i ? { ...col, sections: setFixed(col.sections, j, v, (x, h) => ({ ...x, height: h }), (x) => x.height === 'auto') } : col)) }))} />
          )))}
        </>
      )}
    </group>
  );
}

function PartMesh(props: { p: Part; mat: Mat; selected: boolean; offset?: [number, number, number]; xray?: boolean; carcass?: boolean }) {
  // pieza horizontal con forma (piso, techo o entrepaño en L con frente en diagonal o curvo)
  if (props.p.outline?.length) return <OutlineMesh {...props} />;
  // una pieza con destaje (divisor bajo el travesaño completo) se dibuja como dos cajas
  if (props.p.cutouts?.length) return <>{partBoxes(props.p).map((bx, i) => <BoxMesh key={i} {...props} size={bx.size} pos={bx.pos} />)}</>;
  return <BoxMesh {...props} size={props.p.size} pos={props.p.pos} />;
}

function OutlineMesh({ p, mat, selected, offset = [0, 0, 0], xray = false, carcass = false }: { p: Part; mat: Mat; selected: boolean; offset?: [number, number, number]; xray?: boolean; carcass?: boolean }) {
  const geo = useMemo(() => {
    const pts = p.outline!;
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: p.size[1], bevelEnabled: false, curveSegments: 1 });
    // textura: de 0 a 1 en el rectángulo de la pieza (como en las cajas)
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    const x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0 || 1, d = Math.max(...zs) - z0 || 1;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - x0) / w, (uv.getY(i) - z0) / d);
    uv.needsUpdate = true;
    return g;
  }, [p.outline, p.size]);
  useEffect(() => () => geo.dispose(), [geo]);
  const opacity = !xray ? 1 : carcass ? 0.22 : 0.08;
  // la forma está en (x, z); al girarla 90° en X queda acostada y se extruye hacia abajo
  return (
    <mesh geometry={geo} rotation-x={Math.PI / 2} position={[-offset[0], p.pos[1] + p.size[1] - offset[1], -offset[2]]} castShadow={!xray} receiveShadow={!xray}>
      <meshStandardMaterial key={`${xray ? 'x' : 'o'}-${mat.map ? 'tx' : 'liso'}`} color={mat.color} map={mat.map ?? undefined} roughness={0.55} metalness={0.02} transparent={xray} opacity={opacity} depthWrite={!xray} side={THREE.DoubleSide} />
      <Edges threshold={15} color={selected ? '#F26B1D' : xray ? '#4a90c2' : '#6b6560'} />
    </mesh>
  );
}

function BoxMesh({ mat, selected, offset = [0, 0, 0], xray = false, carcass = false, size, pos }: { p: Part; mat: Mat; selected: boolean; offset?: [number, number, number]; xray?: boolean; carcass?: boolean; size: [number, number, number]; pos: [number, number, number] }) {
  const [sx, sy, sz] = size;
  // en rayos X: frentes casi invisibles, estructura semitransparente, solo se ven los bordes
  const opacity = !xray ? 1 : carcass ? 0.22 : 0.08;
  return (
    <mesh position={[pos[0] + sx / 2 - offset[0], pos[1] + sy / 2 - offset[1], pos[2] + sz / 2 - offset[2]]} castShadow={!xray} receiveShadow={!xray}>
      <boxGeometry args={[sx, sy, sz]} />
      {/* la "key" obliga a recrear el material: three.js no cambia en caliente la transparencia ni si lleva textura
          (sin esto, al pasar de un color liso a uno con veta se veía blanco) */}
      <meshStandardMaterial key={`${xray ? 'x' : 'o'}-${mat.map ? 'tx' : 'liso'}`} color={mat.color} map={mat.map ?? undefined} roughness={0.55} metalness={0.02} transparent={xray} opacity={opacity} depthWrite={!xray} />
      <Edges threshold={15} color={selected ? '#F26B1D' : xray ? '#4a90c2' : '#6b6560'} />
    </mesh>
  );
}

const textureFor = (prim: Prim) => (prim.texture === 'marmol' ? marbleTexture(prim.color) : prim.texture === 'madera' ? woodTexture(prim.color) : null);

function PrimMesh({ prim, offset = [0, 0, 0], ledIntensity = 0, xray = false }: { prim: Prim; offset?: [number, number, number]; ledIntensity?: number; xray?: boolean }) {
  const [sx, sy, sz] = prim.size;
  const pos: [number, number, number] = [prim.pos[0] + sx / 2 - offset[0], prim.pos[1] + sy / 2 - offset[1], prim.pos[2] + sz / 2 - offset[2]];
  const map = textureFor(prim);
  const opacity = xray && !prim.hardware ? Math.min(prim.opacity ?? 1, 0.2) : prim.opacity ?? 1;
  const color = xray && prim.hardware ? '#F26B1D' : map ? '#ffffff' : prim.color;
  const rot = prim.rot ?? [0, 0, 0];
  const material = (
    <meshStandardMaterial
      key={`${xray}-${opacity < 1}-${map ? 'tx' : 'liso'}`}
      color={color}
      map={map ?? undefined}
      metalness={prim.metal ? 0.75 : 0.02}
      roughness={prim.metal ? 0.32 : prim.opacity ? 0.08 : 0.5}
      transparent={opacity < 1}
      opacity={opacity}
      depthWrite={opacity >= 1}
      emissive={xray && prim.hardware ? '#F26B1D' : prim.emissive ?? '#000000'}
      emissiveIntensity={xray && prim.hardware ? 0.35 : prim.emissive ? 0.4 + ledIntensity : 0}
    />
  );
  if (prim.shape === 'cyl') {
    const axisZ = sz < sy;
    const r = Math.min(sx, axisZ ? sy : sz) / 2;
    return (
      <mesh position={pos} rotation={[rot[0] + (axisZ ? Math.PI / 2 : 0), rot[1], rot[2]]} castShadow>
        <cylinderGeometry args={[r, r, axisZ ? sz : sy, 32]} />
        {material}
      </mesh>
    );
  }
  return (
    <>
      <mesh position={pos} rotation={rot} castShadow={!prim.emissive && opacity >= 1} receiveShadow>
        <boxGeometry args={[sx, sy, sz]} />
        {material}
      </mesh>
      {prim.light && ledIntensity > 0 && <pointLight position={[pos[0], pos[1] - 60, pos[2]]} intensity={ledIntensity * 0.9} distance={1400} decay={1.2} color="#ffd9a0" />}
    </>
  );
}

function MovingGroup({ parts, mats, open, slideFactor = 1, selected, depth, xray, handles, upper, explodeOffset, hardware, kids = [], onToggle, base }: {
  parts: Part[]; mats: Record<Part['material'], Mat>; open: boolean; selected: boolean; depth: number; xray: boolean; handles: boolean; upper: boolean; explodeOffset: [number, number, number]; hardware: Prim[];
  kids?: { parts: Part[]; hardware: Prim[] }[]; onToggle?: () => void; base?: [number, number, number]; slideFactor?: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const g = parts[0].group!;
  const pivot: [number, number, number] = (g.type === 'door' || g.type === 'lift' || g.type === 'fold') && g.pivot ? g.pivot : [0, 0, 0];
  const target = open ? 1 : 0;
  const state = useRef(0);
  useFrame((_, dt) => {
    if (!ref.current) return;
    state.current += (target - state.current) * Math.min(1, dt * 6);
    const k = state.current;
    if (g.type === 'door' || g.type === 'fold') {
      // 90°: con el eje en la cara de afuera, las puertas vecinas quedan paralelas y no se cruzan
      const ang = (Math.PI / 180) * 90 * k;
      ref.current.rotation.y = g.hinge === 'left' ? -ang : ang;
    } else if (g.type === 'lift') {
      ref.current.rotation.x = -((Math.PI / 180) * 95 * k); // abre hacia arriba
    } else if (g.type === 'slide') {
      ref.current.position.x = (g.shift ?? 0) * slideFactor * k; // la hoja corre sobre la otra
    } else {
      // el cajón interno (dentro del cajón) sale menos que el de afuera: queda escalonado y a la vista
      ref.current.position.z = depth * (g.id.endsWith('-in') ? 0.38 : 0.6) * k;
    }
  });
  const isFront = (p: Part) => p.role === 'puerta' || p.role === 'frente_cajon' || p.role === 'corrediza';
  const fronts = parts.filter(isFront);
  const rest = parts.filter((p) => !isFront(p));
  const at: [number, number, number] = base ? [pivot[0] - base[0], pivot[1] - base[1], pivot[2] - base[2]] : [pivot[0] + explodeOffset[0], pivot[1] + explodeOffset[1], pivot[2] + explodeOffset[2]];
  const click = onToggle ? (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onToggle(); } : undefined;
  return (
    <group position={at} onClick={click}>
      <group ref={ref}>
        {fronts.map((p) => (p.glass
          ? glassDoorPrims(p).map((pr, i) => <PrimMesh key={`${p.id}-${i}`} prim={pr} offset={pivot} xray={xray} />)
          : <PartMesh key={p.id} p={p} mat={mats[p.material]} selected={selected} offset={pivot} xray={xray} />))}
        {rest.map((p) => <PartMesh key={p.id} p={p} mat={mats[p.material]} selected={selected} offset={pivot} xray={xray} carcass />)}
        {handles && fronts.filter((p) => !p.noHandle).map((p) => <PrimMesh key={`h${p.id}`} prim={{ ...handlePrim(p, upper), hardware: true }} offset={pivot} xray={xray} />)}
        {hardware.map((h, i) => <PrimMesh key={`hw${i}`} prim={h} offset={pivot} xray={xray} />)}
        {kids.map((c) => (
          <MovingGroup key={c.parts[0].group!.id} parts={c.parts} mats={mats} open={open} selected={selected} depth={depth} xray={xray} handles={handles} upper={upper} explodeOffset={[0, 0, 0]} hardware={c.hardware} base={pivot} />
        ))}
      </group>
    </group>
  );
}

/** Fija la medida de un elemento y deja al menos otro en automático, para que el total no cambie */
function setFixed<T>(list: T[], i: number, v: number, setV: (x: T, v: number | 'auto') => T, isAuto: (x: T) => boolean): T[] {
  const out = list.map((x, k) => (k === i ? setV(x, v) : x));
  if (!out.some((x, k) => k !== i && isAuto(x))) {
    const other = i === out.length - 1 ? out.length - 2 : out.length - 1;
    if (other >= 0) out[other] = setV(out[other], 'auto');
  }
  return out;
}

/** Etiqueta de medida; con doble clic se convierte en un campo para escribir la medida nueva */
function DimTag({ at, value, selected, small, title, onSave, hidden }: { at: [number, number, number]; value: number; selected: boolean; small?: boolean; title?: string; onSave?: (v: number) => void; hidden?: boolean }) {
  const [edit, setEdit] = useState(false);
  const [txt, setTxt] = useState(String(value));
  const busy = useRef(false);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const commit = () => {
    if (busy.current) return;
    busy.current = true;
    const v = Math.round(Number(txt.replace(',', '.')));
    setEdit(false);
    if (onSave && Number.isFinite(v) && v > 0 && v !== value) onSave(v);
  };
  return (
    <Html position={at} center zIndexRange={[20, 0]}>
      {hidden ? null : edit ? (
        <input className="dimedit" autoFocus inputMode="numeric" value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { busy.current = true; setEdit(false); } e.stopPropagation(); }} onPointerDown={stop} onPointerUp={stop} onClick={stop} />
      ) : (
        <div className={`dimtag ${selected ? 'sel' : ''} ${small ? 'small-dim' : ''} ${onSave ? 'editable' : ''}`} title={onSave ? `${title ?? 'Medida'}: doble clic para cambiarla` : title}
          onPointerDown={onSave ? stop : undefined} onPointerUp={onSave ? stop : undefined} onClick={onSave ? stop : undefined}
          onDoubleClick={onSave ? (e) => { e.stopPropagation(); busy.current = false; setTxt(String(value)); setEdit(true); } : undefined}>{value}</div>
      )}
    </Html>
  );
}
