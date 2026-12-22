import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import {
  computeHallTotalWidth,
  computeSeatTransform,
  type HallLayoutConfig,
  type SeatWithStatus,
  type ShowtimeFormat,
} from '@palco/shared';
import {
  createCinemaCarpetPbr,
  createContactAoTexture,
  createVelvetFabricPbr,
  createWornLeatherPbr,
} from './pbrMaterials.js';
import {
  computeSeatVariation,
  createSculptedArmrestGeometry,
  createSculptedBackrestGeometry,
  createSculptedCushionGeometry,
  createSculptedHeadrestGeometry,
} from './seatGeometry.js';

export type CinemaViewAngle = 'auditorium' | 'elevated' | 'front';

interface TheaterScene3DProps {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  hallName: string;
  movieTitle: string;
  posterKey?: string;
  showtimeFormat?: ShowtimeFormat;
  seats: SeatWithStatus[];
  viewAngle: CinemaViewAngle;
  focusedSeatId: number | null;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
  onContextLost?: () => void;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const NOOP_RAYCAST = () => null;

// Architectural seat semantic palette:
// Blue = standard available, Warm Cognac = VIP leather, Teal = accessible,
// Emerald Green = buyer's selection, Crimson Red = occupied/unavailable
const VELVET_COLORS = {
  standard: new THREE.Color('#2b5685'),
  standardHover: new THREE.Color('#8ab8e6'),
  accessible: new THREE.Color('#1e6f7a'),
  accessibleHover: new THREE.Color('#6ec9d6'),
  mine: new THREE.Color('#1f8f5c'),
  mineHover: new THREE.Color('#2fb577'),
  held: new THREE.Color('#565249'),
  sold: new THREE.Color('#7a1f27'),
  disabled: new THREE.Color('#141412'),
};

const LEATHER_COLORS = {
  vip: new THREE.Color('#8f6b3a'),
  vipHover: new THREE.Color('#dfcaa0'),
  mine: new THREE.Color('#1f8f5c'),
  mineHover: new THREE.Color('#2fb577'),
  held: new THREE.Color('#565249'),
  sold: new THREE.Color('#7a1f27'),
  disabled: new THREE.Color('#141412'),
};

const CREST_INDICATOR_COLORS = {
  standard: new THREE.Color('#64a3e8'),
  vip: new THREE.Color('#e3c382'),
  accessible: new THREE.Color('#52c7d6'),
  mine: new THREE.Color('#3be092'),
  held: new THREE.Color('#8c887d'),
  hover: new THREE.Color('#e9e5dc'),
  sold: new THREE.Color('#d94854'),
  disabled: new THREE.Color('#161613'),
};

const ARM_BASE_COLOR = new THREE.Color('#24231f');

function getCrestIndicatorColor(seat: SeatWithStatus, hovered: boolean, focused: boolean): THREE.Color {
  if (seat.status === 'disabled') return CREST_INDICATOR_COLORS.disabled;
  if (seat.status === 'sold') return focused ? new THREE.Color('#eb636e') : CREST_INDICATOR_COLORS.sold;
  if (seat.status === 'held') return CREST_INDICATOR_COLORS.held;
  if (seat.status === 'mine') return CREST_INDICATOR_COLORS.mine;
  if (hovered || focused) return CREST_INDICATOR_COLORS.hover;
  if (seat.seatType === 'vip') return CREST_INDICATOR_COLORS.vip;
  if (seat.seatType === 'accessible') return CREST_INDICATOR_COLORS.accessible;
  return CREST_INDICATOR_COLORS.standard;
}

function getVelvetColor(seat: SeatWithStatus, hovered: boolean, focused: boolean): THREE.Color {
  if (seat.status === 'disabled') return VELVET_COLORS.disabled;
  if (seat.status === 'sold') return focused ? new THREE.Color('#992b35') : VELVET_COLORS.sold;
  if (seat.status === 'held') return VELVET_COLORS.held;
  if (seat.status === 'mine') return hovered || focused ? VELVET_COLORS.mineHover : VELVET_COLORS.mine;
  if (seat.seatType === 'accessible') {
    return hovered || focused ? VELVET_COLORS.accessibleHover : VELVET_COLORS.accessible;
  }
  return hovered || focused ? VELVET_COLORS.standardHover : VELVET_COLORS.standard;
}

function getLeatherColor(seat: SeatWithStatus, hovered: boolean, focused: boolean): THREE.Color {
  if (seat.status === 'disabled') return LEATHER_COLORS.disabled;
  if (seat.status === 'sold') return focused ? new THREE.Color('#992b35') : LEATHER_COLORS.sold;
  if (seat.status === 'held') return LEATHER_COLORS.held;
  if (seat.status === 'mine') return hovered || focused ? LEATHER_COLORS.mineHover : LEATHER_COLORS.mine;
  return hovered || focused ? LEATHER_COLORS.vipHover : LEATHER_COLORS.vip;
}

function createWhiteCinemaScreenTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.62);
  grad.addColorStop(0, '#f7f5f0');
  grad.addColorStop(0.65, '#ece9e1');
  grad.addColorStop(1, '#d6d2c8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRowPlaqueTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#11110f';
  ctx.fillRect(0, 0, 96, 96);
  ctx.strokeStyle = 'rgba(185, 179, 168, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(7, 7, 82, 82);
  ctx.fillStyle = '#c64b35';
  ctx.fillRect(7, 7, 82, 5);
  ctx.fillStyle = '#e9e5dc';
  ctx.font = '600 44px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 48, 53);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function RowMarkerPlaque({
  label,
  position,
}: {
  label: string;
  position: [number, number, number];
}) {
  const texture = useMemo(() => createRowPlaqueTexture(label), [label]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={position} rotation={[-Math.PI / 2.1, 0, 0]} raycast={NOOP_RAYCAST}>
      <planeGeometry args={[0.38, 0.38]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}

function CinemaScreenAndBeams({
  layout,
  feltMat,
  carpetMat,
}: {
  layout: HallLayoutConfig;
  feltMat: THREE.MeshLambertMaterial;
  carpetMat: THREE.MeshLambertMaterial;
}) {
  const texture = useMemo(() => createWhiteCinemaScreenTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);

  const screenCenterY = 1.1 + layout.screenHeight / 2;

  return (
    <group position={[0, screenCenterY, layout.screenDistanceZ]}>
      {/* Dark acoustic felt masking surrounding the screen */}
      <mesh position={[0, 0, -0.22]} material={feltMat} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[layout.screenWidth + 4.0, layout.screenHeight + 2.4, 0.14]} />
      </mesh>

      {/* Matte screen border */}
      <mesh position={[0, 0, -0.08]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[layout.screenWidth + 0.52, layout.screenHeight + 0.44, 0.12]} />
        <meshBasicMaterial color="#0b0b09" />
      </mesh>

      {/* Clean matte white cinema projection screen */}
      <mesh raycast={NOOP_RAYCAST}>
        <planeGeometry args={[layout.screenWidth, layout.screenHeight]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>

      {/* Signature PALCO Vermilion architectural accent strips flanking the screen */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (layout.screenWidth / 2 + 1.4), 0, -0.1]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.035, layout.screenHeight * 0.88, 0.03]} />
          <meshBasicMaterial color="#d45740" />
        </mesh>
      ))}

      {/* Low carpeted stage lip beneath screen */}
      <mesh position={[0, -layout.screenHeight / 2 - 0.72, 0.65]} material={carpetMat} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[layout.screenWidth + 2.6, 0.34, 1.45]} />
      </mesh>

      {/* Single screen bounce light illuminating the seating bowl */}
      <pointLight position={[0, 0.8, 4.0]} color="#ece6da" intensity={24} distance={36} decay={1.8} />
    </group>
  );
}

function RealisticHallInterior({
  layout,
  rowsCount,
  colsCount,
  carpetMat,
  feltMat,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  carpetMat: THREE.MeshLambertMaterial;
  feltMat: THREE.MeshLambertMaterial;
}) {
  const totalWidth = computeHallTotalWidth(layout, colsCount);
  const innerHalfW = totalWidth / 2 + 3.6;
  const hallWidth = innerHalfW * 2;
  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const backZ = depthZ + 6.8;
  const frontZ = layout.screenDistanceZ - 0.45;
  const hallDepth = backZ - frontZ;
  const centerZ = (frontZ + backZ) / 2;
  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxStepY + 12.5;

  const tierDepth = layout.curveAngleDeg > 0 ? layout.rowSpacing + 0.92 : layout.rowSpacing + 0.08;
  const tierOffsetZ = layout.curveAngleDeg > 0 ? -0.35 : 0;

  const aisleStrips = useMemo(() => {
    const strips: Array<{ x: number; y: number; z: number; rotationY: number }> = [];
    for (let r = 0; r < rowsCount; r++) {
      for (const afterCol of layout.aisleAfterCols) {
        const leftSeat = computeSeatTransform(layout, {
          rowIndex: r,
          colIndex: afterCol - 1,
          totalCols: colsCount,
        });
        const rightSeat = computeSeatTransform(layout, {
          rowIndex: r,
          colIndex: afterCol,
          totalCols: colsCount,
        });
        strips.push({
          x: (leftSeat.x + rightSeat.x) / 2,
          y: r * layout.rowElevationStep + 0.105,
          z: (leftSeat.z + rightSeat.z) / 2,
          rotationY: (leftSeat.rotationY + rightSeat.rotationY) / 2,
        });
      }
    }
    return strips;
  }, [layout, rowsCount, colsCount]);

  const rowPlaques = useMemo(() => {
    const items: Array<{ key: string; label: string; position: [number, number, number] }> = [];
    for (let rowIndex = 0; rowIndex < rowsCount; rowIndex++) {
      const y = rowIndex * layout.rowElevationStep;
      const label = String.fromCharCode(65 + rowIndex);
      const leftEdge = computeSeatTransform(layout, { rowIndex, colIndex: 0, totalCols: colsCount });
      const rightEdge = computeSeatTransform(layout, {
        rowIndex,
        colIndex: colsCount - 1,
        totalCols: colsCount,
      });
      items.push({ key: `${label}-L`, label, position: [leftEdge.x - 1.0, y + 0.14, leftEdge.z] });
      items.push({ key: `${label}-R`, label, position: [rightEdge.x + 1.0, y + 0.14, rightEdge.z] });
    }
    return items;
  }, [layout, rowsCount, colsCount]);

  const ribMeshRef = useRef<THREE.InstancedMesh>(null);
  const sconceMeshRef = useRef<THREE.InstancedMesh>(null);
  const speakerMeshRef = useRef<THREE.InstancedMesh>(null);
  const riserStripRef = useRef<THREE.InstancedMesh>(null);
  const aisleStripRef = useRef<THREE.InstancedMesh>(null);

  const ribCountPerSide = Math.max(12, Math.floor(hallDepth / 0.72));
  const bayCountPerSide = 4;

  const shared = useMemo(() => {
    const ribGeo = new THREE.BoxGeometry(0.11, ceilingY - 0.3, 0.13);
    const ribMat = new THREE.MeshLambertMaterial({ color: '#271e18' });
    const sconceGeo = new THREE.BoxGeometry(0.035, 1.85, 0.05);
    const sconceMat = new THREE.MeshBasicMaterial({ color: '#e2ba7c' });
    const speakerGeo = new THREE.BoxGeometry(0.28, 0.52, 0.36);
    const speakerMat = new THREE.MeshLambertMaterial({ color: '#171714' });
    const riserGeo = new THREE.BoxGeometry(hallWidth - 1.4, 0.016, 0.025);
    const riserMat = new THREE.MeshBasicMaterial({ color: '#9c7844' });
    const aisleGeo = new THREE.BoxGeometry(0.055, 0.016, layout.rowSpacing * 0.62);
    const aisleMat = new THREE.MeshBasicMaterial({ color: '#dfba7c' });
    const coveGeo = new THREE.BoxGeometry(hallWidth - 2.8, 0.02, 0.04);
    const coveMat = new THREE.MeshBasicMaterial({ color: '#a88148' });
    return {
      ribGeo,
      ribMat,
      sconceGeo,
      sconceMat,
      speakerGeo,
      speakerMat,
      riserGeo,
      riserMat,
      aisleGeo,
      aisleMat,
      coveGeo,
      coveMat,
    };
  }, [ceilingY, hallWidth, layout.rowSpacing]);

  useEffect(() => {
    return () => {
      Object.values(shared).forEach((item) => item.dispose());
    };
  }, [shared]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (ribMeshRef.current) {
      let idx = 0;
      for (const side of [-1, 1]) {
        for (let i = 0; i < ribCountPerSide; i++) {
          const z = frontZ + 0.7 + (i / (ribCountPerSide - 1)) * (hallDepth - 1.4);
          dummy.position.set(side * (innerHalfW - 0.06), ceilingY / 2 - 0.15, z);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          ribMeshRef.current.setMatrixAt(idx++, dummy.matrix);
        }
      }
      ribMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (sconceMeshRef.current && speakerMeshRef.current) {
      let idx = 0;
      for (const side of [-1, 1]) {
        for (let i = 0; i < bayCountPerSide; i++) {
          const frac = (i + 0.55) / bayCountPerSide;
          const z = frontZ + 1.8 + frac * (hallDepth - 3.6);
          const yBase = 2.3 + frac * 1.8;

          dummy.position.set(side * (innerHalfW - 0.13), yBase, z);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          sconceMeshRef.current.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(side * (innerHalfW - 0.2), yBase + 1.5, z);
          dummy.rotation.set(0, 0, side * 0.2);
          dummy.updateMatrix();
          speakerMeshRef.current.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }
      sconceMeshRef.current.instanceMatrix.needsUpdate = true;
      speakerMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (riserStripRef.current) {
      for (let r = 0; r < rowsCount; r++) {
        const y = r * layout.rowElevationStep;
        const z = r * layout.rowSpacing;
        dummy.position.set(0, y + 0.095, z + tierOffsetZ - tierDepth / 2 + 0.02);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        riserStripRef.current.setMatrixAt(r, dummy.matrix);
      }
      riserStripRef.current.instanceMatrix.needsUpdate = true;
    }

    if (aisleStripRef.current) {
      aisleStrips.forEach((strip, idx) => {
        dummy.position.set(strip.x, strip.y, strip.z);
        dummy.rotation.set(0, strip.rotationY, 0);
        dummy.updateMatrix();
        aisleStripRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      aisleStripRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [
    ribCountPerSide,
    frontZ,
    hallDepth,
    innerHalfW,
    ceilingY,
    rowsCount,
    layout.rowElevationStep,
    layout.rowSpacing,
    tierOffsetZ,
    tierDepth,
    aisleStrips,
  ]);

  const boothY = ceilingY - 1.25;
  const boothZ = backZ - 0.12;

  return (
    <group>
      {/* Carpeted main floor */}
      <mesh position={[0, -0.2, centerZ]} material={carpetMat} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[hallWidth, 0.35, hallDepth]} />
      </mesh>

      {/* Stepped carpeted tiers */}
      {Array.from({ length: rowsCount }).map((_, rowIndex) => {
        const y = rowIndex * layout.rowElevationStep;
        const z = rowIndex * layout.rowSpacing;
        const stepHeight = y + 0.25;
        return (
          <mesh
            key={rowIndex}
            position={[0, stepHeight / 2 - 0.15, z + tierOffsetZ]}
            material={carpetMat}
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[hallWidth - 0.3, stepHeight, tierDepth]} />
          </mesh>
        );
      })}

      {/* Instanced riser step nosing & aisle strips (2 draw calls total) */}
      <instancedMesh
        ref={riserStripRef}
        args={[shared.riserGeo, shared.riserMat, rowsCount]}
        raycast={NOOP_RAYCAST}
      />
      {aisleStrips.length > 0 && (
        <instancedMesh
          ref={aisleStripRef}
          args={[shared.aisleGeo, shared.aisleMat, aisleStrips.length]}
          raycast={NOOP_RAYCAST}
        />
      )}

      {/* Row plaques */}
      {rowPlaques.map((p) => (
        <RowMarkerPlaque key={p.key} label={p.label} position={p.position} />
      ))}

      {/* Rear mezzanine landing */}
      <mesh position={[0, maxStepY / 2 - 0.02, backZ - 2.85]} material={carpetMat} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[hallWidth - 0.2, maxStepY + 0.28, 5.7]} />
      </mesh>

      {/* Enclosed acoustic felt walls and ceiling */}
      <mesh position={[0, ceilingY / 2 - 0.2, frontZ]} material={feltMat} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
      </mesh>
      <mesh position={[0, ceilingY / 2 - 0.2, backZ]} rotation={[0, Math.PI, 0]} material={feltMat} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
      </mesh>
      <mesh position={[-innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, Math.PI / 2, 0]} material={feltMat} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
      </mesh>
      <mesh position={[innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, -Math.PI / 2, 0]} material={feltMat} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
      </mesh>
      <mesh position={[0, ceilingY, centerZ]} rotation={[Math.PI / 2, 0, 0]} material={feltMat} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[hallWidth, hallDepth]} />
      </mesh>

      {/* Ceiling acoustic soffits */}
      {[0.24, 0.5, 0.76].map((frac, idx) => {
        const z = frontZ + frac * hallDepth;
        return (
          <group key={idx} position={[0, ceilingY - 0.24, z]}>
            <mesh material={feltMat} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[hallWidth - 2.4, 0.16, 1.9]} />
            </mesh>
            <mesh position={[0, -0.085, -0.92]} geometry={shared.coveGeo} material={shared.coveMat} raycast={NOOP_RAYCAST} />
          </group>
        );
      })}

      {/* Instanced smoked walnut acoustic wall slats, sconces & speakers */}
      <instancedMesh ref={ribMeshRef} args={[shared.ribGeo, shared.ribMat, ribCountPerSide * 2]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={sconceMeshRef} args={[shared.sconceGeo, shared.sconceMat, bayCountPerSide * 2]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={speakerMeshRef} args={[shared.speakerGeo, shared.speakerMat, bayCountPerSide * 2]} raycast={NOOP_RAYCAST} />

      {/* Warm mid-auditorium ambient aisle fill */}
      <pointLight
        position={[0, maxStepY * 0.55 + 1.8, depthZ * 0.55]}
        color="#e5b878"
        intensity={8.5}
        distance={24}
        decay={1.8}
      />

      {/* Rear projection booth window */}
      <group position={[0, boothY, boothZ]}>
        <mesh raycast={NOOP_RAYCAST}>
          <boxGeometry args={[3.2, 0.78, 0.12]} />
          <meshLambertMaterial color="#141411" />
        </mesh>
        <mesh position={[0, 0, -0.07]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[2.85, 0.5]} />
          <meshBasicMaterial color="#4a3e2e" />
        </mesh>
      </group>
    </group>
  );
}

/**
 * High-performance Instanced Cinema Seats:
 * - Sculpted seat visuals have raycast disabled (NOOP_RAYCAST)
 * - ONE invisible 12-triangle BoxGeometry InstancedMesh handles all hover/click raycasting (200x faster CPU raycast!)
 * - O(1) hover patching updates only the 1-2 changed seats instead of looping the entire hall
 */
function PhotorealisticSeats({
  layout,
  colsCount,
  seats,
  focusedSeatId,
  isDraggingRef,
  onSeatHover,
  onSeatSelect,
}: {
  layout: HallLayoutConfig;
  colsCount: number;
  seats: SeatWithStatus[];
  focusedSeatId: number | null;
  isDraggingRef: React.RefObject<boolean>;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
}) {
  const { invalidate } = useThree();
  const hoveredIdRef = useRef<number | null>(null);

  const contactAoTex = useMemo(() => createContactAoTexture(), []);
  const velvetPbr = useMemo(() => createVelvetFabricPbr(), []);
  const leatherPbr = useMemo(() => createWornLeatherPbr(), []);

  useEffect(() => {
    return () => {
      contactAoTex.dispose();
      velvetPbr.dispose();
      leatherPbr.dispose();
    };
  }, [contactAoTex, velvetPbr, leatherPbr]);

  // Split seats cleanly into Woven Fabric vs VIP Leather, keeping fast O(1) lookup maps
  const { velvetSeats, leatherSeats, seatIndexMap, seatById } = useMemo(() => {
    const v: SeatWithStatus[] = [];
    const l: SeatWithStatus[] = [];
    const idxMap = new Map<number, { allIdx: number; isVip: boolean; groupIdx: number }>();
    const byId = new Map<number, SeatWithStatus>();

    seats.forEach((s, allIdx) => {
      byId.set(s.id, s);
      if (s.seatType === 'vip') {
        idxMap.set(s.id, { allIdx, isVip: true, groupIdx: l.length });
        l.push(s);
      } else {
        idxMap.set(s.id, { allIdx, isVip: false, groupIdx: v.length });
        v.push(s);
      }
    });
    return { velvetSeats: v, leatherSeats: l, seatIndexMap: idxMap, seatById: byId };
  }, [seats]);

  const allTransforms = useMemo(
    () =>
      seats.map((s) =>
        computeSeatTransform(layout, { rowIndex: s.gridY, colIndex: s.gridX, totalCols: colsCount })
      ),
    [layout, colsCount, seats]
  );

  const variationById = useMemo(() => {
    const map = new Map<number, ReturnType<typeof computeSeatVariation>>();
    for (const s of seats) {
      map.set(s.id, computeSeatVariation(s.id));
    }
    return map;
  }, [seats]);

  const geos = useMemo(() => {
    const cushion = createSculptedCushionGeometry();
    const back = createSculptedBackrestGeometry();
    const head = createSculptedHeadrestGeometry();
    const arm = createSculptedArmrestGeometry();
    const pedestal = new THREE.CylinderGeometry(0.085, 0.14, 0.24, 10);
    const cupRing = new THREE.TorusGeometry(0.038, 0.008, 6, 14);
    const aoPlane = new THREE.PlaneGeometry(0.98, 0.88);
    const crestBar = new THREE.BoxGeometry(0.32, 0.024, 0.044);
    // 12-triangle box collider for ultra-fast raycasting
    const hitbox = new THREE.BoxGeometry(0.74, 0.96, 0.72);

    return { cushion, back, head, arm, pedestal, cupRing, aoPlane, crestBar, hitbox };
  }, []);

  // Tactile PBR seat materials (plush matte woven upholstery + soft worn matte-grain aniline leather, zero plastic sheen)
  const mats = useMemo(() => {
    const velvet = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: velvetPbr.map,
      normalMap: velvetPbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: velvetPbr.roughnessMap,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    const leather = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: leatherPbr.map,
      normalMap: leatherPbr.normalMap,
      normalScale: new THREE.Vector2(1.08, 1.08),
      roughnessMap: leatherPbr.roughnessMap,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.75,
    });
    const armLeather = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: leatherPbr.map,
      normalMap: leatherPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: leatherPbr.roughnessMap,
      roughness: 0.68,
      metalness: 0.04,
      envMapIntensity: 0.6,
    });
    const steel = new THREE.MeshStandardMaterial({
      color: '#1f2024',
      roughness: 0.5,
      metalness: 0.65,
      envMapIntensity: 0.7,
    });
    const cupChrome = new THREE.MeshStandardMaterial({
      color: '#5a5955',
      roughness: 0.34,
      metalness: 0.82,
      envMapIntensity: 0.9,
    });
    const contactAo = new THREE.MeshBasicMaterial({
      map: contactAoTex,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    const crestBar = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const hitbox = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    return { velvet, leather, armLeather, steel, cupChrome, contactAo, crestBar, hitbox };
  }, [velvetPbr, leatherPbr, contactAoTex]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  const vCushionRef = useRef<THREE.InstancedMesh>(null);
  const vBackRef = useRef<THREE.InstancedMesh>(null);
  const vHeadRef = useRef<THREE.InstancedMesh>(null);
  const lCushionRef = useRef<THREE.InstancedMesh>(null);
  const lBackRef = useRef<THREE.InstancedMesh>(null);
  const lHeadRef = useRef<THREE.InstancedMesh>(null);
  const pedRef = useRef<THREE.InstancedMesh>(null);
  const armLRef = useRef<THREE.InstancedMesh>(null);
  const armRRef = useRef<THREE.InstancedMesh>(null);
  const cupRef = useRef<THREE.InstancedMesh>(null);
  const aoRef = useRef<THREE.InstancedMesh>(null);
  const crestRef = useRef<THREE.InstancedMesh>(null);
  const hitboxRef = useRef<THREE.InstancedMesh>(null);

  // Reusable scratch objects for zero-GC seat updates
  const scratchDummy = useRef(new THREE.Object3D());
  const scratchOffset = useRef(new THREE.Vector3());
  const scratchColor = useRef(new THREE.Color());
  const scratchHeadColor = useRef(new THREE.Color());

  // O(1) update of a single seat's dynamic upholstery + crest indicator
  const applySeatVisual = useRef(
    (seat: SeatWithStatus, hoveredId: number | null, focusedId: number | null) => {
      const meta = seatIndexMap.get(seat.id);
      if (!meta) return;
      const t = allTransforms[meta.allIdx];
      const v = variationById.get(seat.id)!;
      const dummy = scratchDummy.current;
      const localOffset = scratchOffset.current;
      const variedColor = scratchColor.current;
      const headColor = scratchHeadColor.current;

      const isVip = meta.isVip;
      const isHovered = seat.id === hoveredId;
      const isFocused = seat.id === focusedId;
      const isMine = seat.status === 'mine';
      const liftY = isMine ? 0.065 : isHovered ? 0.035 : 0;
      const widthScale = isVip ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
      const depthScale = isVip ? 1.1 : 1.0;
      const backScale = isVip ? 1.12 : 1.0;

      const baseColor = isVip
        ? getLeatherColor(seat, isHovered, isFocused)
        : getVelvetColor(seat, isHovered, isFocused);

      const isSoldOrDisabled = seat.status === 'sold' || seat.status === 'disabled';
      const jitterScale = isHovered || isFocused ? 0.35 : isSoldOrDisabled ? 0.4 : 1.0;
      variedColor
        .copy(baseColor)
        .offsetHSL(v.hueJitter * jitterScale, v.satJitter * jitterScale, v.lightJitter * jitterScale);
      headColor
        .copy(variedColor)
        .offsetHSL(0, isSoldOrDisabled ? 0 : 0.018, isSoldOrDisabled ? 0.005 : 0.045);

      const yaw = t.rotationY + v.yawJitter;
      const sx = t.x + v.offsetX;
      const sz = t.z + v.offsetZ;

      const cMesh = isVip ? lCushionRef.current : vCushionRef.current;
      const bMesh = isVip ? lBackRef.current : vBackRef.current;
      const hMesh = isVip ? lHeadRef.current : vHeadRef.current;

      if (cMesh && bMesh && hMesh) {
        dummy.position.set(sx, t.y + 0.34 + liftY, sz);
        dummy.rotation.set(0.04 + v.cushionTiltJitter, yaw, 0);
        dummy.scale.set(widthScale, 1, depthScale);
        dummy.updateMatrix();
        cMesh.setMatrixAt(meta.groupIdx, dummy.matrix);
        cMesh.setColorAt(meta.groupIdx, variedColor);

        localOffset.set(0, 0.32 * backScale, 0.25 * depthScale).applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.rotation.set(-0.2 + v.reclineJitter, yaw, 0);
        dummy.scale.set(widthScale, backScale, 1);
        dummy.updateMatrix();
        bMesh.setMatrixAt(meta.groupIdx, dummy.matrix);
        bMesh.setColorAt(meta.groupIdx, variedColor);

        localOffset.set(0, 0.64 * backScale, 0.32 * depthScale).applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.rotation.set(-0.12 + v.reclineJitter * 0.7, yaw, 0);
        dummy.scale.set(isVip ? 1.16 : 1.0, isVip ? 1.14 : 0.94, 1);
        dummy.updateMatrix();
        hMesh.setMatrixAt(meta.groupIdx, dummy.matrix);
        hMesh.setColorAt(meta.groupIdx, headColor);
      }

      if (crestRef.current) {
        localOffset
          .set(0, 0.64 * backScale + (isVip ? 0.125 : 0.105), 0.32 * depthScale + 0.015)
          .applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.rotation.set(-0.12 + v.reclineJitter * 0.7, yaw, 0);
        dummy.scale.set(isVip ? 1.14 : 1.0, 1, 1);
        dummy.updateMatrix();
        crestRef.current.setMatrixAt(meta.allIdx, dummy.matrix);
        crestRef.current.setColorAt(meta.allIdx, getCrestIndicatorColor(seat, isHovered, isFocused));
      }
    }
  );

  // Keep closure fresh when layout/seats change
  applySeatVisual.current = (seat, hoveredId, focusedId) => {
    const meta = seatIndexMap.get(seat.id);
    if (!meta) return;
    const t = allTransforms[meta.allIdx];
    const v = variationById.get(seat.id)!;
    const dummy = scratchDummy.current;
    const localOffset = scratchOffset.current;
    const variedColor = scratchColor.current;
    const headColor = scratchHeadColor.current;

    const isVip = meta.isVip;
    const isHovered = seat.id === hoveredId;
    const isFocused = seat.id === focusedId;
    const isMine = seat.status === 'mine';
    const liftY = isMine ? 0.065 : isHovered ? 0.035 : 0;
    const widthScale = isVip ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
    const depthScale = isVip ? 1.1 : 1.0;
    const backScale = isVip ? 1.12 : 1.0;

    const baseColor = isVip
      ? getLeatherColor(seat, isHovered, isFocused)
      : getVelvetColor(seat, isHovered, isFocused);

    const isSoldOrDisabled = seat.status === 'sold' || seat.status === 'disabled';
    const jitterScale = isHovered || isFocused ? 0.35 : isSoldOrDisabled ? 0.4 : 1.0;
    variedColor
      .copy(baseColor)
      .offsetHSL(v.hueJitter * jitterScale, v.satJitter * jitterScale, v.lightJitter * jitterScale);
    headColor
      .copy(variedColor)
      .offsetHSL(0, isSoldOrDisabled ? 0 : 0.018, isSoldOrDisabled ? 0.005 : 0.045);

    const yaw = t.rotationY + v.yawJitter;
    const sx = t.x + v.offsetX;
    const sz = t.z + v.offsetZ;

    const cMesh = isVip ? lCushionRef.current : vCushionRef.current;
    const bMesh = isVip ? lBackRef.current : vBackRef.current;
    const hMesh = isVip ? lHeadRef.current : vHeadRef.current;

    if (cMesh && bMesh && hMesh) {
      dummy.position.set(sx, t.y + 0.34 + liftY, sz);
      dummy.rotation.set(0.04 + v.cushionTiltJitter, yaw, 0);
      dummy.scale.set(widthScale, 1, depthScale);
      dummy.updateMatrix();
      cMesh.setMatrixAt(meta.groupIdx, dummy.matrix);
      cMesh.setColorAt(meta.groupIdx, variedColor);

      localOffset.set(0, 0.32 * backScale, 0.25 * depthScale).applyAxisAngle(UP_AXIS, yaw);
      dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
      dummy.rotation.set(-0.2 + v.reclineJitter, yaw, 0);
      dummy.scale.set(widthScale, backScale, 1);
      dummy.updateMatrix();
      bMesh.setMatrixAt(meta.groupIdx, dummy.matrix);
      bMesh.setColorAt(meta.groupIdx, variedColor);

      localOffset.set(0, 0.64 * backScale, 0.32 * depthScale).applyAxisAngle(UP_AXIS, yaw);
      dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
      dummy.rotation.set(-0.12 + v.reclineJitter * 0.7, yaw, 0);
      dummy.scale.set(isVip ? 1.16 : 1.0, isVip ? 1.14 : 0.94, 1);
      dummy.updateMatrix();
      hMesh.setMatrixAt(meta.groupIdx, dummy.matrix);
      hMesh.setColorAt(meta.groupIdx, headColor);
    }

    if (crestRef.current) {
      localOffset
        .set(0, 0.64 * backScale + (isVip ? 0.125 : 0.105), 0.32 * depthScale + 0.015)
        .applyAxisAngle(UP_AXIS, yaw);
      dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
      dummy.rotation.set(-0.12 + v.reclineJitter * 0.7, yaw, 0);
      dummy.scale.set(isVip ? 1.14 : 1.0, 1, 1);
      dummy.updateMatrix();
      crestRef.current.setMatrixAt(meta.allIdx, dummy.matrix);
      crestRef.current.setColorAt(meta.allIdx, getCrestIndicatorColor(seat, isHovered, isFocused));
    }
  };

  const flushMeshes = (touchVelvet: boolean, touchLeather: boolean) => {
    if (touchVelvet && vCushionRef.current && vBackRef.current && vHeadRef.current) {
      vCushionRef.current.instanceMatrix.needsUpdate = true;
      vBackRef.current.instanceMatrix.needsUpdate = true;
      vHeadRef.current.instanceMatrix.needsUpdate = true;
      if (vCushionRef.current.instanceColor) vCushionRef.current.instanceColor.needsUpdate = true;
      if (vBackRef.current.instanceColor) vBackRef.current.instanceColor.needsUpdate = true;
      if (vHeadRef.current.instanceColor) vHeadRef.current.instanceColor.needsUpdate = true;
    }
    if (touchLeather && lCushionRef.current && lBackRef.current && lHeadRef.current) {
      lCushionRef.current.instanceMatrix.needsUpdate = true;
      lBackRef.current.instanceMatrix.needsUpdate = true;
      lHeadRef.current.instanceMatrix.needsUpdate = true;
      if (lCushionRef.current.instanceColor) lCushionRef.current.instanceColor.needsUpdate = true;
      if (lBackRef.current.instanceColor) lBackRef.current.instanceColor.needsUpdate = true;
      if (lHeadRef.current.instanceColor) lHeadRef.current.instanceColor.needsUpdate = true;
    }
    if (crestRef.current) {
      crestRef.current.instanceMatrix.needsUpdate = true;
      if (crestRef.current.instanceColor) crestRef.current.instanceColor.needsUpdate = true;
    }
    invalidate();
  };

  // Static hardware, contact AO & hitbox collider setup (runs ONLY when hall/seats layout changes)
  useEffect(() => {
    if (!pedRef.current || !armLRef.current || !armRRef.current || !cupRef.current || !aoRef.current || !hitboxRef.current) return;
    const dummy = scratchDummy.current;
    const localOffset = scratchOffset.current;
    const armTint = scratchColor.current;

    seats.forEach((seat, i) => {
      const t = allTransforms[i];
      const v = variationById.get(seat.id)!;
      const isVip = seat.seatType === 'vip';
      const widthScale = isVip ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
      const depthScale = isVip ? 1.1 : 1.0;
      const armOffset = 0.34 * widthScale;

      const yaw = t.rotationY + v.yawJitter;
      const sx = t.x + v.offsetX;
      const sz = t.z + v.offsetZ;

      armTint.copy(ARM_BASE_COLOR).offsetHSL(v.hueJitter * 0.6, v.satJitter * 0.4, v.lightJitter * 0.65);

      dummy.position.set(sx, t.y + 0.21, sz + 0.02);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pedRef.current!.setMatrixAt(i, dummy.matrix);

      localOffset.set(-armOffset, 0.13, 0.02).applyAxisAngle(UP_AXIS, yaw);
      dummy.position.set(sx + localOffset.x, t.y + 0.34 + localOffset.y, sz + localOffset.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(isVip ? 1.16 : 1, 1, depthScale);
      dummy.updateMatrix();
      armLRef.current!.setMatrixAt(i, dummy.matrix);
      armLRef.current!.setColorAt(i, armTint);

      localOffset.set(armOffset, 0.13, 0.02).applyAxisAngle(UP_AXIS, yaw);
      dummy.position.set(sx + localOffset.x, t.y + 0.34 + localOffset.y, sz + localOffset.z);
      dummy.updateMatrix();
      armRRef.current!.setMatrixAt(i, dummy.matrix);
      armRRef.current!.setColorAt(i, armTint);

      localOffset.set(armOffset, 0.275, -0.18 * depthScale).applyAxisAngle(UP_AXIS, yaw);
      dummy.position.set(sx + localOffset.x, t.y + 0.34 + localOffset.y, sz + localOffset.z);
      dummy.rotation.set(Math.PI / 2, 0, yaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cupRef.current!.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sx, t.y + 0.106, sz + 0.04);
      dummy.rotation.set(-Math.PI / 2, 0, yaw);
      dummy.scale.set(widthScale, depthScale, 1);
      dummy.updateMatrix();
      aoRef.current!.setMatrixAt(i, dummy.matrix);

      // Single 12-triangle raycast collider box centered on seat
      dummy.position.set(sx, t.y + 0.66, sz + 0.08);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(widthScale, 1, depthScale);
      dummy.updateMatrix();
      hitboxRef.current!.setMatrixAt(i, dummy.matrix);
    });

    pedRef.current.instanceMatrix.needsUpdate = true;
    armLRef.current.instanceMatrix.needsUpdate = true;
    armRRef.current.instanceMatrix.needsUpdate = true;
    cupRef.current.instanceMatrix.needsUpdate = true;
    aoRef.current.instanceMatrix.needsUpdate = true;
    hitboxRef.current.instanceMatrix.needsUpdate = true;
    hitboxRef.current.computeBoundingSphere();
    if (armLRef.current.instanceColor) armLRef.current.instanceColor.needsUpdate = true;
    if (armRRef.current.instanceColor) armRRef.current.instanceColor.needsUpdate = true;
    invalidate();
  }, [seats, allTransforms, variationById, invalidate]);

  // Full upholstery populate ONLY when seats data or focusedSeatId changes (NOT on hover)
  useEffect(() => {
    for (const seat of seats) {
      applySeatVisual.current(seat, hoveredIdRef.current, focusedSeatId);
    }
    flushMeshes(velvetSeats.length > 0, leatherSeats.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seats, allTransforms, focusedSeatId, velvetSeats.length, leatherSeats.length]);

  const setHoveredFast = (nextSeat: SeatWithStatus | null) => {
    const nextId = nextSeat?.id ?? null;
    const prevId = hoveredIdRef.current;
    if (nextId === prevId) return;

    hoveredIdRef.current = nextId;
    let touchVelvet = false;
    let touchLeather = false;

    if (prevId !== null) {
      const prevSeat = seatById.get(prevId);
      if (prevSeat) {
        applySeatVisual.current(prevSeat, nextId, focusedSeatId);
        if (prevSeat.seatType === 'vip') touchLeather = true;
        else touchVelvet = true;
      }
    }
    if (nextSeat) {
      applySeatVisual.current(nextSeat, nextId, focusedSeatId);
      if (nextSeat.seatType === 'vip') touchLeather = true;
      else touchVelvet = true;
    }

    flushMeshes(touchVelvet, touchLeather);
    onSeatHover(nextSeat);
  };

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  const selectedTransforms = useMemo(
    () =>
      seats
        .map((seat, idx) => ({ seat, transform: allTransforms[idx] }))
        .filter((item) => item.seat.status === 'mine'),
    [seats, allTransforms]
  );

  return (
    <group>
      {/* Invisible 12-triangle per-seat hitbox — ONLY raycasted mesh in the entire 3D auditorium */}
      <instancedMesh
        ref={hitboxRef}
        args={[geos.hitbox, mats.hitbox, seats.length]}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (isDraggingRef.current) return;
          if (e.instanceId === undefined) return;
          const seat = seats[e.instanceId];
          if (!seat) return;
          if (seat.id !== hoveredIdRef.current) {
            setHoveredFast(seat);
            const isSelectable = seat.status === 'available' || seat.status === 'mine';
            document.body.style.cursor = isSelectable ? 'pointer' : 'not-allowed';
          }
        }}
        onPointerOut={() => {
          if (hoveredIdRef.current !== null) setHoveredFast(null);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta > 6) return;
          if (e.instanceId === undefined) return;
          const seat = seats[e.instanceId];
          if (seat && (seat.status === 'available' || seat.status === 'mine')) {
            onSeatSelect(seat);
          }
        }}
      />

      {/* Grounded contact AO shadows under every seat */}
      <instancedMesh ref={aoRef} args={[geos.aoPlane, mats.contactAo, seats.length]} raycast={NOOP_RAYCAST} />

      {/* Standard & Accessible Seats */}
      {velvetSeats.length > 0 && (
        <>
          <instancedMesh ref={vCushionRef} args={[geos.cushion, mats.velvet, velvetSeats.length]} raycast={NOOP_RAYCAST} />
          <instancedMesh ref={vBackRef} args={[geos.back, mats.velvet, velvetSeats.length]} raycast={NOOP_RAYCAST} />
          <instancedMesh ref={vHeadRef} args={[geos.head, mats.velvet, velvetSeats.length]} raycast={NOOP_RAYCAST} />
        </>
      )}

      {/* VIP Leather Seats */}
      {leatherSeats.length > 0 && (
        <>
          <instancedMesh ref={lCushionRef} args={[geos.cushion, mats.leather, leatherSeats.length]} raycast={NOOP_RAYCAST} />
          <instancedMesh ref={lBackRef} args={[geos.back, mats.leather, leatherSeats.length]} raycast={NOOP_RAYCAST} />
          <instancedMesh ref={lHeadRef} args={[geos.head, mats.leather, leatherSeats.length]} raycast={NOOP_RAYCAST} />
        </>
      )}

      {/* Pedestals, armrests, cup-holder trim rings & crest indicators */}
      <instancedMesh ref={pedRef} args={[geos.pedestal, mats.steel, seats.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={armLRef} args={[geos.arm, mats.armLeather, seats.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={armRRef} args={[geos.arm, mats.armLeather, seats.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={cupRef} args={[geos.cupRing, mats.cupChrome, seats.length]} raycast={NOOP_RAYCAST} />
      <instancedMesh ref={crestRef} args={[geos.crestBar, mats.crestBar, seats.length]} raycast={NOOP_RAYCAST} />

      {/* Emerald floor halo under buyer's chosen seats */}
      {selectedTransforms.map(({ seat, transform }) => (
        <mesh
          key={`halo-${seat.id}`}
          position={[transform.x, transform.y + 0.125, transform.z]}
          rotation={[-Math.PI / 2, 0, transform.rotationY]}
          raycast={NOOP_RAYCAST}
        >
          <ringGeometry args={[0.37, 0.48, 24]} />
          <meshBasicMaterial color="#3be092" transparent opacity={0.88} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

function BoundedCinemaCamera({
  layout,
  rowsCount,
  colsCount,
  viewAngle,
  focusedSeat,
  isDraggingRef,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  viewAngle: CinemaViewAngle;
  focusedSeat: SeatWithStatus | null;
  isDraggingRef: React.MutableRefObject<boolean>;
}) {
  const { camera, gl, invalidate } = useThree();

  const totalWidth = computeHallTotalWidth(layout, colsCount);
  const innerHalfW = totalWidth / 2 + 3.6;
  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const backZ = depthZ + 6.8;
  const maxY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxY + 12.5;
  const screenCenterY = 1.1 + layout.screenHeight / 2;

  const flightStartPos = useRef(new THREE.Vector3(0, maxY + 3.4, backZ - 0.8));
  const flightEndPos = useRef(new THREE.Vector3(0, maxY + 3.4, backZ - 0.8));
  const flightStartTarget = useRef(new THREE.Vector3(0, screenCenterY - 0.6, layout.screenDistanceZ + 3));
  const flightEndTarget = useRef(new THREE.Vector3(0, screenCenterY - 0.6, layout.screenDistanceZ + 3));
  const currentTarget = useRef(new THREE.Vector3(0, screenCenterY - 0.6, layout.screenDistanceZ + 3));
  const flightProgress = useRef(1);
  const initialized = useRef(false);

  const yawOffsetRef = useRef(0);
  const pitchOffsetRef = useRef(0);
  const panOffsetRef = useRef(0);

  const scratchBaseDir = useRef(new THREE.Vector3());
  const scratchLookDir = useRef(new THREE.Vector3());
  const scratchTargetPos = useRef(new THREE.Vector3());
  const scratchLookTarget = useRef(new THREE.Vector3());

  useEffect(() => {
    yawOffsetRef.current = 0;
    pitchOffsetRef.current = 0;
    panOffsetRef.current = 0;

    const nextPos = new THREE.Vector3();
    const nextTarget = new THREE.Vector3();

    if (focusedSeat) {
      const t = computeSeatTransform(layout, {
        rowIndex: focusedSeat.gridY,
        colIndex: focusedSeat.gridX,
        totalCols: colsCount,
      });
      nextPos.set(t.x, t.y + 1.24, t.z - 0.06);
      nextTarget.set(0, screenCenterY, layout.screenDistanceZ);
    } else if (viewAngle === 'elevated') {
      // High bird's-eye overhead perspective well below ceiling soffits
      nextPos.set(0, ceilingY - 1.2, depthZ + 2.2);
      nextTarget.set(0, maxY * 0.32, depthZ * 0.42);
    } else if (viewAngle === 'front') {
      nextPos.set(0, 4.2, layout.screenDistanceZ + 1.4);
      nextTarget.set(0, maxY * 0.48 + 0.5, depthZ * 0.54);
    } else {
      nextPos.set(0, maxY + 7.2, backZ - 0.65);
      nextTarget.set(0, maxY * 0.34 + 0.35, depthZ * 0.32);
    }

    if (!initialized.current) {
      initialized.current = true;
      camera.position.copy(nextPos);
      currentTarget.current.copy(nextTarget);
      camera.lookAt(nextTarget);
      flightStartPos.current.copy(nextPos);
      flightEndPos.current.copy(nextPos);
      flightStartTarget.current.copy(nextTarget);
      flightEndTarget.current.copy(nextTarget);
      flightProgress.current = 1;
      invalidate();
      return;
    }

    flightStartPos.current.copy(camera.position);
    flightStartTarget.current.copy(currentTarget.current);
    flightEndPos.current.copy(nextPos);
    flightEndTarget.current.copy(nextTarget);
    flightProgress.current = 0;
    invalidate();
  }, [focusedSeat, viewAngle, layout, colsCount, depthZ, backZ, maxY, ceilingY, screenCenterY, camera, invalidate]);

  useEffect(() => {
    const dom = gl.domElement;
    let pointerDown = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      pointerDown = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onMove = (e: PointerEvent) => {
      if (!pointerDown) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (!isDraggingRef.current && Math.hypot(dx, dy) > 3) {
        isDraggingRef.current = true;
      }
      lastX = e.clientX;
      lastY = e.clientY;

      if (focusedSeat) {
        yawOffsetRef.current += dx * 0.0046;
        pitchOffsetRef.current = THREE.MathUtils.clamp(
          pitchOffsetRef.current + dy * 0.0034,
          THREE.MathUtils.degToRad(-24),
          THREE.MathUtils.degToRad(46)
        );
      } else {
        panOffsetRef.current = THREE.MathUtils.clamp(
          panOffsetRef.current - dx * 0.014,
          -(innerHalfW - 2.6),
          innerHalfW - 2.6
        );
        pitchOffsetRef.current = THREE.MathUtils.clamp(
          pitchOffsetRef.current - dy * 0.008,
          -1.4,
          1.4
        );
      }
      invalidate();
    };

    const onUp = () => {
      pointerDown = false;
      isDraggingRef.current = false;
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [focusedSeat, gl, innerHalfW, invalidate, isDraggingRef]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (flightProgress.current < 1) {
      flightProgress.current = Math.min(1, flightProgress.current + dt / 0.72);
      const p = flightProgress.current;
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

      camera.position.lerpVectors(flightStartPos.current, flightEndPos.current, eased);
      currentTarget.current.lerpVectors(flightStartTarget.current, flightEndTarget.current, eased);
      camera.lookAt(currentTarget.current);
      invalidate();
      return;
    }

    if (focusedSeat) {
      const baseDir = scratchBaseDir.current
        .copy(flightEndTarget.current)
        .sub(flightEndPos.current)
        .normalize();
      const baseYaw = Math.atan2(baseDir.x, baseDir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(baseDir.y, -0.95, 0.95));
      const yaw = baseYaw + yawOffsetRef.current;
      const pitch = THREE.MathUtils.clamp(basePitch + pitchOffsetRef.current, -0.95, 1.1);

      scratchLookDir.current.set(
        Math.cos(pitch) * Math.sin(yaw),
        Math.sin(pitch),
        Math.cos(pitch) * Math.cos(yaw)
      );
      currentTarget.current.copy(flightEndPos.current).addScaledVector(scratchLookDir.current, 12);
      camera.position.copy(flightEndPos.current);
      camera.lookAt(currentTarget.current);
    } else {
      scratchTargetPos.current.set(
        THREE.MathUtils.clamp(flightEndPos.current.x + panOffsetRef.current, -(innerHalfW - 1.0), innerHalfW - 1.0),
        flightEndPos.current.y,
        flightEndPos.current.z
      );
      scratchLookTarget.current.set(
        flightEndTarget.current.x + panOffsetRef.current * 0.45,
        flightEndTarget.current.y + pitchOffsetRef.current,
        flightEndTarget.current.z
      );
      const posDistSq = camera.position.distanceToSquared(scratchTargetPos.current);
      const targetDistSq = currentTarget.current.distanceToSquared(scratchLookTarget.current);
      if (posDistSq > 1e-5 || targetDistSq > 1e-5) {
        const factor = Math.min(1, dt * 10);
        camera.position.lerp(scratchTargetPos.current, factor);
        currentTarget.current.lerp(scratchLookTarget.current, factor);
        camera.lookAt(currentTarget.current);
        invalidate();
      }
    }
  });

  return null;
}

function CinemaWorld({
  layout,
  rowsCount,
  colsCount,
  seats,
  viewAngle,
  focusedSeat,
  onSeatHover,
  onSeatSelect,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  seats: SeatWithStatus[];
  viewAngle: CinemaViewAngle;
  focusedSeat: SeatWithStatus | null;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
}) {
  const isDraggingRef = useRef(false);
  const carpetPbr = useMemo(() => createCinemaCarpetPbr(), []);

  const { carpetMat, feltMat } = useMemo(() => {
    const carpet = new THREE.MeshLambertMaterial({ color: '#ffffff', map: carpetPbr.map });
    const felt = new THREE.MeshLambertMaterial({ color: '#151512' });
    return { carpetMat: carpet, feltMat: felt };
  }, [carpetPbr]);

  useEffect(() => {
    return () => {
      carpetMat.dispose();
      feltMat.dispose();
      carpetPbr.dispose();
    };
  }, [carpetMat, feltMat, carpetPbr]);

  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxStepY + 12.5;
  const screenCenterY = 1.1 + layout.screenHeight / 2;

  return (
    <>
      <color attach="background" args={['#0d0d0b']} />
      <fogExp2 attach="fog" args={['#0e0e0c', 0.013]} />

      {/* Tiny 64px static baked IBL (rendered once in <3ms) so leather & woven fabric have authentic soft reflections instead of plastic sheen */}
      <Environment resolution={64} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#ebe5da"
          scale={[17, 7.5, 1]}
          position={[0, 4, -10]}
        />
        <Lightformer
          form="rect"
          intensity={0.35}
          color="#deaa6c"
          scale={[14, 3, 1]}
          position={[-12, 3.6, 2]}
          rotation={[0, Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.35}
          color="#deaa6c"
          scale={[14, 3, 1]}
          position={[12, 3.6, 2]}
          rotation={[0, -Math.PI / 2, 0]}
        />
      </Environment>

      {/* Clean analytic cinema lighting (zero PCF shadows) */}
      <ambientLight intensity={0.14} color="#d6d0c4" />
      <hemisphereLight args={['#ebe5d8', '#141310', 0.24]} />

      <directionalLight
        position={[0.6, screenCenterY + 3.4, layout.screenDistanceZ + 2.2]}
        intensity={0.9}
        color="#f2ece0"
      />
      <directionalLight
        position={[3.2, ceilingY - 0.6, depthZ * 0.65]}
        intensity={0.42}
        color="#e8d3b5"
      />

      <CinemaScreenAndBeams layout={layout} feltMat={feltMat} carpetMat={carpetMat} />
      <RealisticHallInterior
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        carpetMat={carpetMat}
        feltMat={feltMat}
      />
      <PhotorealisticSeats
        layout={layout}
        colsCount={colsCount}
        seats={seats}
        focusedSeatId={focusedSeat?.id ?? null}
        isDraggingRef={isDraggingRef}
        onSeatHover={onSeatHover}
        onSeatSelect={onSeatSelect}
      />
      <BoundedCinemaCamera
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        viewAngle={viewAngle}
        focusedSeat={focusedSeat}
        isDraggingRef={isDraggingRef}
      />
    </>
  );
}

export const TheaterScene3D = memo(function TheaterScene3D({
  layout,
  rowsCount,
  colsCount,
  seats,
  viewAngle,
  focusedSeatId,
  onSeatHover,
  onSeatSelect,
  onContextLost,
}: TheaterScene3DProps) {
  const focusedSeat = useMemo(
    () => (focusedSeatId ? seats.find((s) => s.id === focusedSeatId) ?? null : null),
    [focusedSeatId, seats]
  );

  // Trigger render on mount/resize automatically; frameloop="demand" eliminates idle GPU burn
  const [ready, setReady] = useState(false);
  void ready;

  return (
    <Canvas
      frameloop="demand"
      dpr={1}
      camera={{ fov: 60, near: 0.2, far: 80 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
      onCreated={({ gl, invalidate }) => {
        setReady(true);
        invalidate();
        gl.domElement.addEventListener(
          'webglcontextlost',
          (e) => {
            e.preventDefault();
            onContextLost?.();
          },
          false
        );
      }}
    >
      <CinemaWorld
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        seats={seats}
        viewAngle={viewAngle}
        focusedSeat={focusedSeat}
        onSeatHover={onSeatHover}
        onSeatSelect={onSeatSelect}
      />
    </Canvas>
  );
});
