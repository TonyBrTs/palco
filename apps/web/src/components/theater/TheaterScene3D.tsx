import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import {
  computeHallTotalWidth,
  computeSeatTransform,
  type HallLayoutConfig,
  type SeatWithStatus,
} from '@palco/shared';
import {
  createCinemaCarpetPbr,
  createPebbledLeatherPbr,
  createSoftBeamAlphaMap,
  createVelvetFabricPbr,
} from './pbrMaterials.js';

export type CinemaViewAngle = 'auditorium' | 'elevated' | 'front';

interface TheaterScene3DProps {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  hallName: string;
  movieTitle: string;
  seats: SeatWithStatus[];
  viewAngle: CinemaViewAngle;
  focusedSeatId: number | null;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
  onContextLost?: () => void;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

// Realistic architectural upholstery palette (restrained saturation, authentic cinema materials)
const VELVET_COLORS = {
  standard: new THREE.Color('#2d3748'),
  standardHover: new THREE.Color('#efe0c4'),
  accessible: new THREE.Color('#285580'),
  accessibleHover: new THREE.Color('#78b4eb'),
  mine: new THREE.Color('#d99b3e'),
  mineHover: new THREE.Color('#f2be6b'),
  held: new THREE.Color('#5c4c34'),
  sold: new THREE.Color('#1a1c22'),
  disabled: new THREE.Color('#121318'),
};

const LEATHER_COLORS = {
  vip: new THREE.Color('#5e1e2b'),
  vipHover: new THREE.Color('#e8c9b0'),
  mine: new THREE.Color('#c98b32'),
  mineHover: new THREE.Color('#ebb665'),
  held: new THREE.Color('#57442c'),
  sold: new THREE.Color('#1d191c'),
  disabled: new THREE.Color('#121318'),
};

function getVelvetColor(seat: SeatWithStatus, hovered: boolean, focused: boolean): THREE.Color {
  if (seat.status === 'disabled') return VELVET_COLORS.disabled;
  if (seat.status === 'sold') return focused ? new THREE.Color('#2c303b') : VELVET_COLORS.sold;
  if (seat.status === 'held') return VELVET_COLORS.held;
  if (seat.status === 'mine') return hovered || focused ? VELVET_COLORS.mineHover : VELVET_COLORS.mine;
  if (seat.seatType === 'accessible') {
    return hovered || focused ? VELVET_COLORS.accessibleHover : VELVET_COLORS.accessible;
  }
  return hovered || focused ? VELVET_COLORS.standardHover : VELVET_COLORS.standard;
}

function getLeatherColor(seat: SeatWithStatus, hovered: boolean, focused: boolean): THREE.Color {
  if (seat.status === 'disabled') return LEATHER_COLORS.disabled;
  if (seat.status === 'sold') return focused ? new THREE.Color('#30262b') : LEATHER_COLORS.sold;
  if (seat.status === 'held') return LEATHER_COLORS.held;
  if (seat.status === 'mine') return hovered || focused ? LEATHER_COLORS.mineHover : LEATHER_COLORS.mine;
  return hovered || focused ? LEATHER_COLORS.vipHover : LEATHER_COLORS.vip;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createPlushGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevelSize: number
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(
    Math.max(0.05, width - bevelSize * 2),
    Math.max(0.05, height - bevelSize * 2),
    radius
  );
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - bevelSize * 2),
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 5,
    curveSegments: 12,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function drawRealisticCinemaScreen(ctx: CanvasRenderingContext2D, movieTitle: string, t: number): void {
  const w = 1024;
  const h = 512;

  // Deep cinema dark-blue-to-warm atmospheric frame (like real cinema projector idle screen)
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0f131c');
  bg.addColorStop(0.5, '#1b1d28');
  bg.addColorStop(1, '#121016');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle shifting warm projection light wash
  const cx = 512 + Math.sin(t * 0.35) * 90;
  const cy = 248 + Math.cos(t * 0.25) * 20;
  const wash = ctx.createRadialGradient(cx, cy, 30, cx, cy, 460);
  wash.addColorStop(0, 'rgba(235, 206, 162, 0.42)');
  wash.addColorStop(0.45, 'rgba(150, 128, 108, 0.18)');
  wash.addColorStop(1, 'rgba(12, 14, 20, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);

  // Subtle cool-blue cinema rim wash on opposite side
  const coolX = 512 - Math.sin(t * 0.35) * 140;
  const cool = ctx.createRadialGradient(coolX, 270, 20, coolX, 270, 420);
  cool.addColorStop(0, 'rgba(120, 152, 204, 0.22)');
  cool.addColorStop(1, 'rgba(12, 14, 20, 0)');
  ctx.fillStyle = cool;
  ctx.fillRect(0, 0, w, h);

  // Cinema 2.39:1 matte letterbox bars
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillRect(0, h - 34, w, 34);

  // Clean editorial projection typography
  ctx.fillStyle = 'rgba(225, 218, 208, 0.62)';
  ctx.font = '500 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PALCO  ·  PROYECCIÓN DIGITAL', 512, 206);

  ctx.fillStyle = '#f6f2eb';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 24;
  ctx.font = '600 48px Georgia, serif';
  const clipped = movieTitle.length > 32 ? `${movieTitle.slice(0, 30)}...` : movieTitle;
  ctx.fillText(clipped, 512, 274);
  ctx.shadowBlur = 0;
}

function createRowPlaqueTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#14151b';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(218, 174, 108, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 108, 108);
  ctx.fillStyle = '#d9b171';
  ctx.font = '600 62px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 68);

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
    <mesh position={position} rotation={[-Math.PI / 2.1, 0, 0]}>
      <planeGeometry args={[0.38, 0.38]} />
      <meshStandardMaterial
        map={texture}
        emissive="#c49a5a"
        emissiveMap={texture}
        emissiveIntensity={0.32}
        roughness={0.65}
      />
    </mesh>
  );
}

function CinemaScreenAndBeams({
  layout,
  movieTitle,
  ceilingY,
  beamAlphaMap,
}: {
  layout: HallLayoutConfig;
  movieTitle: string;
  ceilingY: number;
  beamAlphaMap: THREE.CanvasTexture;
}) {
  const { canvas, ctx, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const context = c.getContext('2d');
    if (context) drawRealisticCinemaScreen(context, movieTitle, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return { canvas: c, ctx: context, texture: tex };
  }, [movieTitle]);

  const bounceLightRef = useRef<THREE.PointLight>(null);
  const lastDrawRef = useRef(0);

  useEffect(() => {
    return () => {
      texture.dispose();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [texture, canvas]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (bounceLightRef.current) {
      bounceLightRef.current.intensity = 18 + Math.sin(t * 0.7) * 1.6;
    }
    if (ctx && t - lastDrawRef.current > 0.1) {
      lastDrawRef.current = t;
      drawRealisticCinemaScreen(ctx, movieTitle, t);
      texture.needsUpdate = true;
    }
  });

  const screenCenterY = 1.1 + layout.screenHeight / 2;

  return (
    <group position={[0, screenCenterY, layout.screenDistanceZ]}>
      {/* Dark acoustic curtain/velvet masking surrounding the screen */}
      <mesh position={[0, 0, -0.22]}>
        <boxGeometry args={[layout.screenWidth + 4.0, layout.screenHeight + 2.4, 0.14]} />
        <meshStandardMaterial color="#08080b" roughness={0.96} />
      </mesh>

      {/* Matte black velvet screen border */}
      <mesh position={[0, 0, -0.08]}>
        <boxGeometry args={[layout.screenWidth + 0.52, layout.screenHeight + 0.44, 0.12]} />
        <meshStandardMaterial color="#050507" roughness={0.95} />
      </mesh>

      {/* Perforated cinema projection screen */}
      <mesh>
        <planeGeometry args={[layout.screenWidth, layout.screenHeight]} />
        <meshStandardMaterial
          map={texture}
          emissive="#dce4f2"
          emissiveMap={texture}
          emissiveIntensity={0.82}
          roughness={0.42}
        />
      </mesh>

      {/* Subtle architectural curtain side wash strips */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (layout.screenWidth / 2 + 1.4), 0, -0.1]}>
          <boxGeometry args={[0.03, layout.screenHeight * 0.9, 0.03]} />
          <meshStandardMaterial
            color="#d6b482"
            emissive="#c99e63"
            emissiveIntensity={0.65}
            roughness={0.4}
          />
        </mesh>
      ))}

      {/* Low carpeted stage lip beneath screen */}
      <mesh position={[0, -layout.screenHeight / 2 - 0.72, 0.65]} receiveShadow>
        <boxGeometry args={[layout.screenWidth + 2.6, 0.34, 1.45]} />
        <meshStandardMaterial color="#101116" roughness={0.94} />
      </mesh>

      {/* Realistic soft light bounce from screen onto the front seating rows */}
      <pointLight
        ref={bounceLightRef}
        position={[0, 0.4, 3.8]}
        color="#d4def0"
        intensity={18}
        distance={32}
        decay={1.7}
      />
    </group>
  );
}

function RealisticHallInterior({
  layout,
  rowsCount,
  colsCount,
  beamAlphaMap,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  beamAlphaMap: THREE.CanvasTexture;
}) {
  const carpetPbr = useMemo(() => createCinemaCarpetPbr(), []);
  useEffect(() => () => carpetPbr.dispose(), [carpetPbr]);

  const totalWidth = computeHallTotalWidth(layout, colsCount);
  const innerHalfW = totalWidth / 2 + 3.6;
  const hallWidth = innerHalfW * 2;
  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const backZ = depthZ + 6.8;
  const frontZ = layout.screenDistanceZ - 0.45;
  const hallDepth = backZ - frontZ;
  const centerZ = (frontZ + backZ) / 2;
  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxStepY + 8.2;
  const screenCenterY = 1.1 + layout.screenHeight / 2;

  const carpetMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: carpetPbr.map,
        bumpMap: carpetPbr.bumpMap,
        bumpScale: 0.025,
        roughnessMap: carpetPbr.roughnessMap,
        roughness: 0.96,
        metalness: 0.02,
      }),
    [carpetPbr]
  );

  useEffect(() => () => carpetMat.dispose(), [carpetMat]);

  // Per-row aisle guides (restrained warm low-glare recessed tungsten)
  const aisleStrips = useMemo(() => {
    const strips: Array<{ key: string; x: number; y: number; z: number; rotationY: number }> = [];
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
          key: `${r}-${afterCol}`,
          x: (leftSeat.x + rightSeat.x) / 2,
          y: r * layout.rowElevationStep + 0.105,
          z: (leftSeat.z + rightSeat.z) / 2,
          rotationY: (leftSeat.rotationY + rightSeat.rotationY) / 2,
        });
      }
    }
    return strips;
  }, [layout, rowsCount, colsCount]);

  // Fluted dark acoustic wall slats & wall sconces (InstancedMesh)
  const ribMeshRef = useRef<THREE.InstancedMesh>(null);
  const sconceMeshRef = useRef<THREE.InstancedMesh>(null);
  const speakerMeshRef = useRef<THREE.InstancedMesh>(null);

  const ribCountPerSide = Math.max(14, Math.floor(hallDepth / 0.58));
  const bayCountPerSide = 4;

  const ribGeo = useMemo(() => new THREE.BoxGeometry(0.11, ceilingY - 0.3, 0.13), [ceilingY]);
  const ribMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#17171d', roughness: 0.85, metalness: 0.08 }),
    []
  );
  const sconceGeo = useMemo(() => new THREE.BoxGeometry(0.035, 1.85, 0.05), []);
  const sconceMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e6c28a',
        emissive: '#d4a35d',
        emissiveIntensity: 0.9,
        roughness: 0.35,
      }),
    []
  );
  const speakerGeo = useMemo(() => new THREE.BoxGeometry(0.28, 0.52, 0.36), []);
  const speakerMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#101116', roughness: 0.65, metalness: 0.35 }),
    []
  );

  useEffect(() => {
    return () => {
      ribGeo.dispose();
      ribMat.dispose();
      sconceGeo.dispose();
      sconceMat.dispose();
      speakerGeo.dispose();
      speakerMat.dispose();
    };
  }, [ribGeo, ribMat, sconceGeo, sconceMat, speakerGeo, speakerMat]);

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
  }, [ribCountPerSide, frontZ, hallDepth, innerHalfW, ceilingY]);

  const tierDepth = layout.curveAngleDeg > 0 ? layout.rowSpacing + 0.92 : layout.rowSpacing + 0.08;
  const tierOffsetZ = layout.curveAngleDeg > 0 ? -0.35 : 0;

  // Rear projector beam cone with soft gradient alpha map
  const boothY = ceilingY - 1.25;
  const boothZ = backZ - 0.12;
  const beamMidZ = (boothZ + layout.screenDistanceZ) / 2;
  const beamMidY = (boothY + screenCenterY) / 2;
  const beamLen = Math.hypot(boothZ - layout.screenDistanceZ, boothY - screenCenterY);
  const beamTilt = Math.atan2(boothY - screenCenterY, boothZ - layout.screenDistanceZ);

  // Subtle recessed architectural wall-wash point lights
  const wallLightZ = [frontZ + hallDepth * 0.35, frontZ + hallDepth * 0.72];

  return (
    <group>
      {/* Carpeted main floor */}
      <mesh position={[0, -0.2, centerZ]} material={carpetMat} receiveShadow>
        <boxGeometry args={[hallWidth, 0.35, hallDepth]} />
      </mesh>

      {/* Stepped carpeted tiers + subtle tungsten riser nosing + row plaques */}
      {Array.from({ length: rowsCount }).map((_, rowIndex) => {
        const y = rowIndex * layout.rowElevationStep;
        const z = rowIndex * layout.rowSpacing;
        const stepHeight = y + 0.25;
        const label = String.fromCharCode(65 + rowIndex);
        const leftEdge = computeSeatTransform(layout, {
          rowIndex,
          colIndex: 0,
          totalCols: colsCount,
        });
        const rightEdge = computeSeatTransform(layout, {
          rowIndex,
          colIndex: colsCount - 1,
          totalCols: colsCount,
        });

        return (
          <group key={label}>
            <mesh position={[0, stepHeight / 2 - 0.15, z + tierOffsetZ]} material={carpetMat} receiveShadow>
              <boxGeometry args={[hallWidth - 0.3, stepHeight, tierDepth]} />
            </mesh>
            {/* Subtle warm recessed step nosing */}
            <mesh position={[0, y + 0.095, z + tierOffsetZ - tierDepth / 2 + 0.02]}>
              <boxGeometry args={[hallWidth - 1.4, 0.016, 0.025]} />
              <meshStandardMaterial color="#8f6c38" emissive="#c4934d" emissiveIntensity={0.35} />
            </mesh>
            <RowMarkerPlaque label={label} position={[leftEdge.x - 1.0, y + 0.14, leftEdge.z]} />
            <RowMarkerPlaque label={label} position={[rightEdge.x + 1.0, y + 0.14, rightEdge.z]} />
          </group>
        );
      })}

      {/* Rear mezzanine landing */}
      <mesh position={[0, maxStepY / 2 - 0.02, backZ - 2.85]} material={carpetMat} receiveShadow>
        <boxGeometry args={[hallWidth - 0.2, maxStepY + 0.28, 5.7]} />
      </mesh>

      {/* Low-glare warm aisle step lights */}
      {aisleStrips.map((strip) => (
        <mesh
          key={strip.key}
          position={[strip.x, strip.y, strip.z]}
          rotation={[0, strip.rotationY, 0]}
        >
          <boxGeometry args={[0.055, 0.016, layout.rowSpacing * 0.62]} />
          <meshStandardMaterial color="#e5c185" emissive="#d49f4e" emissiveIntensity={0.68} />
        </mesh>
      ))}

      {/* Enclosed matte dark acoustic walls and ceiling */}
      <mesh position={[0, ceilingY / 2 - 0.2, frontZ]}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#0b0c10" roughness={0.96} />
      </mesh>
      <mesh position={[0, ceilingY / 2 - 0.2, backZ]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#111218" roughness={0.94} />
      </mesh>
      <mesh position={[-innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#111218" roughness={0.94} />
      </mesh>
      <mesh position={[innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#111218" roughness={0.94} />
      </mesh>
      <mesh position={[0, ceilingY, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[hallWidth, hallDepth]} />
        <meshStandardMaterial color="#0b0c11" roughness={0.95} />
      </mesh>

      {/* Suspended architectural ceiling acoustic soffits with soft warm indirect coves */}
      {[0.24, 0.5, 0.76].map((frac, idx) => {
        const z = frontZ + frac * hallDepth;
        return (
          <group key={idx} position={[0, ceilingY - 0.24, z]}>
            <mesh>
              <boxGeometry args={[hallWidth - 2.4, 0.16, 1.9]} />
              <meshStandardMaterial color="#14151c" roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.085, -0.92]}>
              <boxGeometry args={[hallWidth - 2.8, 0.02, 0.04]} />
              <meshStandardMaterial color="#d4a664" emissive="#c4924c" emissiveIntensity={0.48} />
            </mesh>
          </group>
        );
      })}

      {/* Acoustic vertical slats, recessed wall sconces & surround speakers */}
      <instancedMesh ref={ribMeshRef} args={[ribGeo, ribMat, ribCountPerSide * 2]} />
      <instancedMesh ref={sconceMeshRef} args={[sconceGeo, sconceMat, bayCountPerSide * 2]} />
      <instancedMesh ref={speakerMeshRef} args={[speakerGeo, speakerMat, bayCountPerSide * 2]} />

      {/* Warm low-intensity wall-wash point lights grazing the acoustic side ribs */}
      {wallLightZ.map((wz, i) => (
        <group key={i}>
          <pointLight position={[-(innerHalfW - 0.9), 3.6 + i * 0.8, wz]} color="#f0c88d" intensity={4.5} distance={10} decay={2} />
          <pointLight position={[innerHalfW - 0.9, 3.6 + i * 0.8, wz]} color="#f0c88d" intensity={4.5} distance={10} decay={2} />
        </group>
      ))}

      {/* Rear projection booth window + ultra-subtle feathered volumetric beam */}
      <group position={[0, boothY, boothZ]}>
        <mesh>
          <boxGeometry args={[3.2, 0.78, 0.12]} />
          <meshStandardMaterial color="#090a0e" roughness={0.45} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0, -0.07]}>
          <planeGeometry args={[2.85, 0.5]} />
          <meshPhysicalMaterial
            color="#1c1f29"
            emissive="#c9a87c"
            emissiveIntensity={0.28}
            roughness={0.12}
            metalness={0.2}
            clearcoat={0.9}
          />
        </mesh>
      </group>
      <mesh
        position={[0, beamMidY, beamMidZ]}
        rotation={[Math.PI / 2 - beamTilt, 0, 0]}
        raycast={() => null}
      >
        <coneGeometry args={[2.4, beamLen * 0.92, 24, 1, true]} />
        <meshBasicMaterial
          color="#dce4f2"
          alphaMap={beamAlphaMap}
          transparent
          opacity={0.026}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

/**
 * Dual-material PBR Instanced Cinema Seats:
 * - Standard & Accessible -> MeshPhysicalMaterial with procedural woven velvet + grazing sheen
 * - VIP Recliners -> MeshPhysicalMaterial with procedural pebbled leather + subtle clearcoat
 */
function PhotorealisticSeats({
  layout,
  colsCount,
  seats,
  focusedSeatId,
  hoveredSeatId,
  onSeatHover,
  onSeatSelect,
}: {
  layout: HallLayoutConfig;
  colsCount: number;
  seats: SeatWithStatus[];
  focusedSeatId: number | null;
  hoveredSeatId: number | null;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
}) {
  const velvetPbr = useMemo(() => createVelvetFabricPbr(), []);
  const leatherPbr = useMemo(() => createPebbledLeatherPbr(), []);

  useEffect(() => {
    return () => {
      velvetPbr.dispose();
      leatherPbr.dispose();
    };
  }, [velvetPbr, leatherPbr]);

  // Split indices cleanly into Velvet (Standard/Accessible) vs Pebbled Leather (VIP)
  const { velvetSeats, leatherSeats } = useMemo(() => {
    const v: SeatWithStatus[] = [];
    const l: SeatWithStatus[] = [];
    for (const s of seats) {
      if (s.seatType === 'vip') l.push(s);
      else v.push(s);
    }
    return { velvetSeats: v, leatherSeats: l };
  }, [seats]);

  const velvetTransforms = useMemo(
    () =>
      velvetSeats.map((s) =>
        computeSeatTransform(layout, { rowIndex: s.gridY, colIndex: s.gridX, totalCols: colsCount })
      ),
    [layout, colsCount, velvetSeats]
  );

  const leatherTransforms = useMemo(
    () =>
      leatherSeats.map((s) =>
        computeSeatTransform(layout, { rowIndex: s.gridY, colIndex: s.gridX, totalCols: colsCount })
      ),
    [layout, colsCount, leatherSeats]
  );

  // Sculpted high-segment plush upholstery geometries
  const cushionGeo = useMemo(() => createPlushGeometry(0.62, 0.17, 0.56, 0.09, 0.036), []);
  const backrestGeo = useMemo(() => createPlushGeometry(0.6, 0.56, 0.15, 0.1, 0.038), []);
  const headrestGeo = useMemo(() => createPlushGeometry(0.48, 0.21, 0.16, 0.08, 0.042), []);
  const armGeo = useMemo(() => createPlushGeometry(0.1, 0.28, 0.52, 0.04, 0.022), []);
  const pedestalGeo = useMemo(() => new THREE.CylinderGeometry(0.085, 0.14, 0.24, 14), []);
  const cupRingGeo = useMemo(() => new THREE.TorusGeometry(0.038, 0.008, 8, 18), []);

  // Authentic PBR Materials
  const velvetMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        map: velvetPbr.map,
        bumpMap: velvetPbr.bumpMap,
        bumpScale: 0.018,
        roughnessMap: velvetPbr.roughnessMap,
        roughness: 0.86,
        metalness: 0.0,
        sheen: 0.85,
        sheenRoughness: 0.58,
        sheenColor: new THREE.Color('#c8d2e6'),
      }),
    [velvetPbr]
  );

  const leatherMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        map: leatherPbr.map,
        bumpMap: leatherPbr.bumpMap,
        bumpScale: 0.022,
        roughnessMap: leatherPbr.roughnessMap,
        roughness: 0.44,
        metalness: 0.04,
        clearcoat: 0.18,
        clearcoatRoughness: 0.42,
      }),
    [leatherPbr]
  );

  const armLeatherMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#1b1c24',
        bumpMap: leatherPbr.bumpMap,
        bumpScale: 0.014,
        roughness: 0.52,
        metalness: 0.08,
        clearcoat: 0.12,
        clearcoatRoughness: 0.45,
      }),
    [leatherPbr]
  );

  const steelMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1f212b',
        roughness: 0.38,
        metalness: 0.78,
      }),
    []
  );

  const chromeRingMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#6b7080',
        roughness: 0.25,
        metalness: 0.88,
      }),
    []
  );

  useEffect(() => {
    return () => {
      cushionGeo.dispose();
      backrestGeo.dispose();
      headrestGeo.dispose();
      armGeo.dispose();
      pedestalGeo.dispose();
      cupRingGeo.dispose();
      velvetMat.dispose();
      leatherMat.dispose();
      armLeatherMat.dispose();
      steelMat.dispose();
      chromeRingMat.dispose();
    };
  }, [
    cushionGeo,
    backrestGeo,
    headrestGeo,
    armGeo,
    pedestalGeo,
    cupRingGeo,
    velvetMat,
    leatherMat,
    armLeatherMat,
    steelMat,
    chromeRingMat,
  ]);

  // Refs for Velvet group
  const vCushionRef = useRef<THREE.InstancedMesh>(null);
  const vBackRef = useRef<THREE.InstancedMesh>(null);
  const vHeadRef = useRef<THREE.InstancedMesh>(null);
  // Refs for Leather (VIP) group
  const lCushionRef = useRef<THREE.InstancedMesh>(null);
  const lBackRef = useRef<THREE.InstancedMesh>(null);
  const lHeadRef = useRef<THREE.InstancedMesh>(null);
  // Shared hardware refs (all seats)
  const pedRef = useRef<THREE.InstancedMesh>(null);
  const armLRef = useRef<THREE.InstancedMesh>(null);
  const armRRef = useRef<THREE.InstancedMesh>(null);
  const cupRef = useRef<THREE.InstancedMesh>(null);

  const allTransforms = useMemo(
    () =>
      seats.map((s) =>
        computeSeatTransform(layout, { rowIndex: s.gridY, colIndex: s.gridX, totalCols: colsCount })
      ),
    [layout, colsCount, seats]
  );

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const localOffset = new THREE.Vector3();

    const populateUpholstery = (
      groupSeats: SeatWithStatus[],
      groupTransforms: ReturnType<typeof computeSeatTransform>[],
      cMesh: THREE.InstancedMesh | null,
      bMesh: THREE.InstancedMesh | null,
      hMesh: THREE.InstancedMesh | null,
      isVipGroup: boolean
    ) => {
      if (!cMesh || !bMesh || !hMesh || groupSeats.length === 0) return;

      groupSeats.forEach((seat, i) => {
        const t = groupTransforms[i];
        const isHovered = seat.id === hoveredSeatId;
        const isFocused = seat.id === focusedSeatId;
        const isMine = seat.status === 'mine';
        const liftY = isMine ? 0.065 : isHovered ? 0.035 : 0;
        const widthScale = isVipGroup ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
        const depthScale = isVipGroup ? 1.1 : 1.0;
        const backScale = isVipGroup ? 1.12 : 1.0;

        const color = isVipGroup
          ? getLeatherColor(seat, isHovered, isFocused)
          : getVelvetColor(seat, isHovered, isFocused);
        const headColor = color.clone().offsetHSL(0, 0.02, 0.045);

        dummy.position.set(t.x, t.y + 0.34 + liftY, t.z);
        dummy.rotation.set(0.04, t.rotationY, 0);
        dummy.scale.set(widthScale, 1, depthScale);
        dummy.updateMatrix();
        cMesh.setMatrixAt(i, dummy.matrix);
        cMesh.setColorAt(i, color);

        localOffset.set(0, 0.32 * backScale, 0.25 * depthScale).applyAxisAngle(UP_AXIS, t.rotationY);
        dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
        dummy.rotation.set(-0.2, t.rotationY, 0);
        dummy.scale.set(widthScale, backScale, 1);
        dummy.updateMatrix();
        bMesh.setMatrixAt(i, dummy.matrix);
        bMesh.setColorAt(i, color);

        localOffset.set(0, 0.64 * backScale, 0.32 * depthScale).applyAxisAngle(UP_AXIS, t.rotationY);
        dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
        dummy.rotation.set(-0.12, t.rotationY, 0);
        dummy.scale.set(isVipGroup ? 1.16 : 1.0, isVipGroup ? 1.14 : 0.94, 1);
        dummy.updateMatrix();
        hMesh.setMatrixAt(i, dummy.matrix);
        hMesh.setColorAt(i, headColor);
      });

      cMesh.instanceMatrix.needsUpdate = true;
      bMesh.instanceMatrix.needsUpdate = true;
      hMesh.instanceMatrix.needsUpdate = true;
      cMesh.computeBoundingBox();
      bMesh.computeBoundingBox();
      hMesh.computeBoundingBox();
      cMesh.computeBoundingSphere();
      bMesh.computeBoundingSphere();
      hMesh.computeBoundingSphere();
      if (cMesh.instanceColor) cMesh.instanceColor.needsUpdate = true;
      if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
      if (hMesh.instanceColor) hMesh.instanceColor.needsUpdate = true;
    };

    populateUpholstery(velvetSeats, velvetTransforms, vCushionRef.current, vBackRef.current, vHeadRef.current, false);
    populateUpholstery(leatherSeats, leatherTransforms, lCushionRef.current, lBackRef.current, lHeadRef.current, true);

    // Populate shared pedestals, armrests & cup-holder rings
    if (pedRef.current && armLRef.current && armRRef.current && cupRef.current) {
      seats.forEach((seat, i) => {
        const t = allTransforms[i];
        const isVip = seat.seatType === 'vip';
        const isMine = seat.status === 'mine';
        const isHovered = seat.id === hoveredSeatId;
        const liftY = isMine ? 0.065 : isHovered ? 0.035 : 0;
        const widthScale = isVip ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
        const depthScale = isVip ? 1.1 : 1.0;
        const armOffset = 0.34 * widthScale;

        dummy.position.set(t.x, t.y + 0.21 + liftY * 0.3, t.z + 0.02);
        dummy.rotation.set(0, t.rotationY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pedRef.current!.setMatrixAt(i, dummy.matrix);

        localOffset.set(-armOffset, 0.13, 0.02).applyAxisAngle(UP_AXIS, t.rotationY);
        dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
        dummy.rotation.set(0, t.rotationY, 0);
        dummy.scale.set(isVip ? 1.16 : 1, 1, depthScale);
        dummy.updateMatrix();
        armLRef.current!.setMatrixAt(i, dummy.matrix);

        localOffset.set(armOffset, 0.13, 0.02).applyAxisAngle(UP_AXIS, t.rotationY);
        dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
        dummy.updateMatrix();
        armRRef.current!.setMatrixAt(i, dummy.matrix);

        // Recessed cup-holder ring on front right armrest
        localOffset.set(armOffset, 0.275, -0.18 * depthScale).applyAxisAngle(UP_AXIS, t.rotationY);
        dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
        dummy.rotation.set(Math.PI / 2, 0, t.rotationY);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cupRef.current!.setMatrixAt(i, dummy.matrix);
      });

      pedRef.current.instanceMatrix.needsUpdate = true;
      armLRef.current.instanceMatrix.needsUpdate = true;
      armRRef.current.instanceMatrix.needsUpdate = true;
      cupRef.current.instanceMatrix.needsUpdate = true;
      armLRef.current.computeBoundingBox();
      armRRef.current.computeBoundingBox();
      armLRef.current.computeBoundingSphere();
      armRRef.current.computeBoundingSphere();
    }
  }, [seats, allTransforms, velvetSeats, velvetTransforms, leatherSeats, leatherTransforms, hoveredSeatId, focusedSeatId]);

  const makeHandlers = (list: SeatWithStatus[]) => ({
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (e.instanceId === undefined) return;
      const seat = list[e.instanceId];
      if (!seat || seat.id === hoveredSeatId) return;
      onSeatHover(seat);
      document.body.style.cursor = seat.status !== 'disabled' ? 'pointer' : 'not-allowed';
    },
    onPointerOut: () => {
      if (hoveredSeatId !== null) onSeatHover(null);
      document.body.style.cursor = 'auto';
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta > 6) return;
      if (e.instanceId === undefined) return;
      const seat = list[e.instanceId];
      if (seat && seat.status !== 'disabled') {
        onSeatSelect(seat);
      }
    },
  });

  const velvetHandlers = makeHandlers(velvetSeats);
  const leatherHandlers = makeHandlers(leatherSeats);
  const allHandlers = makeHandlers(seats);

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
      {/* Velvet Standard & Accessible Seats */}
      {velvetSeats.length > 0 && (
        <>
          <instancedMesh
            ref={vCushionRef}
            args={[cushionGeo, velvetMat, velvetSeats.length]}
            castShadow
            receiveShadow
            {...velvetHandlers}
          />
          <instancedMesh
            ref={vBackRef}
            args={[backrestGeo, velvetMat, velvetSeats.length]}
            castShadow
            receiveShadow
            {...velvetHandlers}
          />
          <instancedMesh
            ref={vHeadRef}
            args={[headrestGeo, velvetMat, velvetSeats.length]}
            castShadow
            {...velvetHandlers}
          />
        </>
      )}

      {/* Pebbled Leather VIP Recliners */}
      {leatherSeats.length > 0 && (
        <>
          <instancedMesh
            ref={lCushionRef}
            args={[cushionGeo, leatherMat, leatherSeats.length]}
            castShadow
            receiveShadow
            {...leatherHandlers}
          />
          <instancedMesh
            ref={lBackRef}
            args={[backrestGeo, leatherMat, leatherSeats.length]}
            castShadow
            receiveShadow
            {...leatherHandlers}
          />
          <instancedMesh
            ref={lHeadRef}
            args={[headrestGeo, leatherMat, leatherSeats.length]}
            castShadow
            {...leatherHandlers}
          />
        </>
      )}

      {/* Hardware: steel pedestals, leather armrests, cup-holder trim rings */}
      <instancedMesh ref={pedRef} args={[pedestalGeo, steelMat, seats.length]} />
      <instancedMesh
        ref={armLRef}
        args={[armGeo, armLeatherMat, seats.length]}
        castShadow
        {...allHandlers}
      />
      <instancedMesh
        ref={armRRef}
        args={[armGeo, armLeatherMat, seats.length]}
        castShadow
        {...allHandlers}
      />
      <instancedMesh ref={cupRef} args={[cupRingGeo, chromeRingMat, seats.length]} />

      {/* Subtle warm floor halo under buyer's chosen seats */}
      {selectedTransforms.map(({ seat, transform }) => (
        <mesh
          key={`halo-${seat.id}`}
          position={[transform.x, transform.y + 0.125, transform.z]}
          rotation={[-Math.PI / 2, 0, transform.rotationY]}
        >
          <ringGeometry args={[0.37, 0.48, 28]} />
          <meshBasicMaterial color="#f2c472" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Bounded interior cinema camera rig:
 * - Always stays strictly INSIDE the auditorium (never exposes the outside box!)
 * - 3 curated auditorium angles (Vista de sala / Vista alta / Desde frente) with gentle subtle look tilt
 * - Clicking any seat performs a smooth cubic flight down into eye-level 360° Seat POV
 */
function BoundedCinemaCamera({
  layout,
  rowsCount,
  colsCount,
  viewAngle,
  focusedSeat,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  viewAngle: CinemaViewAngle;
  focusedSeat: SeatWithStatus | null;
}) {
  const { camera, gl } = useThree();

  const totalWidth = computeHallTotalWidth(layout, colsCount);
  const innerHalfW = totalWidth / 2 + 3.6;
  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const backZ = depthZ + 6.8;
  const maxY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxY + 8.2;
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

  useEffect(() => {
    yawOffsetRef.current = 0;
    pitchOffsetRef.current = 0;
    panOffsetRef.current = 0;

    const nextPos = new THREE.Vector3();
    const nextTarget = new THREE.Vector3();

    if (focusedSeat) {
      // Smooth dive right into eye height of the chosen seat facing the screen
      const t = computeSeatTransform(layout, {
        rowIndex: focusedSeat.gridY,
        colIndex: focusedSeat.gridX,
        totalCols: colsCount,
      });
      nextPos.set(t.x, t.y + 1.24, t.z - 0.06);
      nextTarget.set(0, screenCenterY, layout.screenDistanceZ);
    } else if (viewAngle === 'elevated') {
      // Wide high interior overview framing 100% of rows (A..last) and side edges with generous safe margin
      nextPos.set(0, ceilingY - 0.45, backZ - 0.9);
      nextTarget.set(0, maxY * 0.25, depthZ * 0.48);
    } else if (viewAngle === 'front') {
      // Standing in front of the screen looking cleanly up the entire stadium seating
      nextPos.set(0, 4.2, layout.screenDistanceZ + 1.4);
      nextTarget.set(0, maxY * 0.48 + 0.5, depthZ * 0.54);
    } else {
      // Default 'auditorium': elevated rear mezzanine angle framing ALL rows (A..last) comfortably above the bottom dock + screen
      nextPos.set(0, ceilingY - 0.65, backZ - 0.65);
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
      return;
    }

    flightStartPos.current.copy(camera.position);
    flightStartTarget.current.copy(currentTarget.current);
    flightEndPos.current.copy(nextPos);
    flightEndTarget.current.copy(nextTarget);
    flightProgress.current = 0;
  }, [focusedSeat, viewAngle, layout, colsCount, depthZ, backZ, maxY, ceilingY, screenCenterY, camera]);

  // Smooth drag: full 360° head-turn in Seat POV; gentle bounded pan/tilt in auditorium views (no zoom out!)
  useEffect(() => {
    const dom = gl.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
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
    };

    const onUp = () => {
      dragging = false;
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [focusedSeat, gl, innerHalfW]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (flightProgress.current < 1) {
      flightProgress.current = Math.min(1, flightProgress.current + dt / 0.85);
      const p = flightProgress.current;
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

      camera.position.lerpVectors(flightStartPos.current, flightEndPos.current, eased);
      currentTarget.current.lerpVectors(flightStartTarget.current, flightEndTarget.current, eased);
      camera.lookAt(currentTarget.current);
      return;
    }

    if (focusedSeat) {
      const baseDir = flightEndTarget.current.clone().sub(flightEndPos.current).normalize();
      const baseYaw = Math.atan2(baseDir.x, baseDir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(baseDir.y, -0.95, 0.95));
      const yaw = baseYaw + yawOffsetRef.current;
      const pitch = THREE.MathUtils.clamp(basePitch + pitchOffsetRef.current, -0.95, 1.1);

      const lookDir = new THREE.Vector3(
        Math.cos(pitch) * Math.sin(yaw),
        Math.sin(pitch),
        Math.cos(pitch) * Math.cos(yaw)
      );
      currentTarget.current.copy(flightEndPos.current).add(lookDir.multiplyScalar(12));
      camera.position.copy(flightEndPos.current);
      camera.lookAt(currentTarget.current);
    } else {
      const targetPos = new THREE.Vector3(
        THREE.MathUtils.clamp(flightEndPos.current.x + panOffsetRef.current, -(innerHalfW - 1.0), innerHalfW - 1.0),
        flightEndPos.current.y,
        flightEndPos.current.z
      );
      const lookTarget = new THREE.Vector3(
        flightEndTarget.current.x + panOffsetRef.current * 0.45,
        flightEndTarget.current.y + pitchOffsetRef.current,
        flightEndTarget.current.z
      );
      camera.position.lerp(targetPos, Math.min(1, dt * 7));
      currentTarget.current.lerp(lookTarget, Math.min(1, dt * 7));
      camera.lookAt(currentTarget.current);
    }
  });

  return null;
}

export function TheaterScene3D({
  layout,
  rowsCount,
  colsCount,
  movieTitle,
  seats,
  viewAngle,
  focusedSeatId,
  onSeatHover,
  onSeatSelect,
  onContextLost,
}: TheaterScene3DProps) {
  const [hoveredSeatId, setHoveredSeatId] = useState<number | null>(null);
  const beamAlphaMap = useMemo(() => createSoftBeamAlphaMap(), []);
  useEffect(() => () => beamAlphaMap.dispose(), [beamAlphaMap]);

  const focusedSeat = useMemo(
    () => (focusedSeatId ? seats.find((s) => s.id === focusedSeatId) ?? null : null),
    [focusedSeatId, seats]
  );

  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxStepY + 8.2;

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 60, near: 0.1, far: 85 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.12,
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
      onCreated={({ gl }) => {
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
      <color attach="background" args={['#08090d']} />
      <fogExp2 attach="fog" args={['#090a0f', 0.018]} />

      {/* 100% Offline Procedural Studio/Cinema IBL Reflections for realistic leather & velvet sheen */}
      <Environment resolution={256} frames={1}>
        {/* Simulated luminous cinema screen reflection source */}
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#dce6f7"
          scale={[16, 7, 1]}
          position={[0, 4, -10]}
        />
        {/* Soft warm overhead architectural ceiling bounce */}
        <Lightformer
          form="rect"
          intensity={0.95}
          color="#f2d5a7"
          scale={[18, 12, 1]}
          position={[0, 12, 2]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        {/* Subtle warm left & right wall sconce reflections */}
        <Lightformer
          form="rect"
          intensity={0.7}
          color="#e8b878"
          scale={[14, 3, 1]}
          position={[-12, 4, 2]}
          rotation={[0, Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.7}
          color="#e8b878"
          scale={[14, 3, 1]}
          position={[12, 4, 2]}
          rotation={[0, -Math.PI / 2, 0]}
        />
      </Environment>

      {/* Low ambient fill so real soft shadows create authentic cinema depth */}
      <ambientLight intensity={0.18} color="#cfd6e3" />
      <hemisphereLight args={['#d9e2f2', '#101118', 0.28]} />

      {/* Soft shadow-casting overhead architectural key light */}
      <directionalLight
        position={[3.5, ceilingY - 0.5, 4.5]}
        intensity={0.95}
        color="#f7ead6"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={34}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={13}
        shadow-camera-bottom={-13}
        shadow-bias={-0.0005}
      />

      {/* Cool front screen-angle rim light separating sculpted seat backs cleanly */}
      <directionalLight position={[-4, 5, -9]} intensity={0.45} color="#b8cdf0" />

      <CinemaScreenAndBeams
        layout={layout}
        movieTitle={movieTitle}
        ceilingY={ceilingY}
        beamAlphaMap={beamAlphaMap}
      />
      <RealisticHallInterior
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        beamAlphaMap={beamAlphaMap}
      />
      <PhotorealisticSeats
        layout={layout}
        colsCount={colsCount}
        seats={seats}
        focusedSeatId={focusedSeatId}
        hoveredSeatId={hoveredSeatId}
        onSeatHover={(seat) => {
          setHoveredSeatId(seat?.id ?? null);
          onSeatHover(seat);
        }}
        onSeatSelect={onSeatSelect}
      />
      <BoundedCinemaCamera
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        viewAngle={viewAngle}
        focusedSeat={focusedSeat}
      />
    </Canvas>
  );
}
