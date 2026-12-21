import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Bloom, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import {
  computeHallTotalWidth,
  computeSeatTransform,
  type HallLayoutConfig,
  type SeatWithStatus,
} from '@palco/shared';
import {
  createAcousticFeltPbr,
  createAcousticWoodPbr,
  createCinemaCarpetPbr,
  createContactAoTexture,
  createVelvetFabricPbr,
  createWornLeatherPbr,
} from './pbrMaterials.js';
import {
  attachInstanceRoughnessShader,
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
  seats: SeatWithStatus[];
  viewAngle: CinemaViewAngle;
  focusedSeatId: number | null;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
  onContextLost?: () => void;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

// Deep, refined architectural palette: blue = standard available, yellow = VIP leather, emerald green = mine, red = unavailable
const VELVET_COLORS = {
  standard: new THREE.Color('#324d6e'),
  standardHover: new THREE.Color('#cfdcf0'),
  accessible: new THREE.Color('#246a7d'),
  accessibleHover: new THREE.Color('#7ccde0'),
  mine: new THREE.Color('#238c5c'),
  mineHover: new THREE.Color('#38b57c'),
  held: new THREE.Color('#5c5347'),
  sold: new THREE.Color('#6e1e26'),
  disabled: new THREE.Color('#121318'),
};

const LEATHER_COLORS = {
  vip: new THREE.Color('#a67c1c'),
  vipHover: new THREE.Color('#f0d88b'),
  mine: new THREE.Color('#218557'),
  mineHover: new THREE.Color('#36b078'),
  held: new THREE.Color('#574e42'),
  sold: new THREE.Color('#6b1d24'),
  disabled: new THREE.Color('#121318'),
};

// Sleek recessed headrest-crest status indicators (subtle architectural backlit tags)
const CREST_INDICATOR_COLORS = {
  standard: new THREE.Color('#6ca8e6'),
  vip: new THREE.Color('#f2c94c'),
  accessible: new THREE.Color('#47c4d6'),
  mine: new THREE.Color('#3de094'),
  held: new THREE.Color('#948978'),
  hover: new THREE.Color('#f5f7fa'),
  sold: new THREE.Color('#cc434b'),
  disabled: new THREE.Color('#16171e'),
};

function getCrestIndicatorColor(seat: SeatWithStatus, hovered: boolean, focused: boolean): THREE.Color {
  if (seat.status === 'disabled') return CREST_INDICATOR_COLORS.disabled;
  if (seat.status === 'sold') return focused ? new THREE.Color('#e05c64') : CREST_INDICATOR_COLORS.sold;
  if (seat.status === 'held') return CREST_INDICATOR_COLORS.held;
  if (seat.status === 'mine') return CREST_INDICATOR_COLORS.mine;
  if (hovered || focused) return CREST_INDICATOR_COLORS.hover;
  if (seat.seatType === 'vip') return CREST_INDICATOR_COLORS.vip;
  if (seat.seatType === 'accessible') return CREST_INDICATOR_COLORS.accessible;
  return CREST_INDICATOR_COLORS.standard;
}

const ARM_BASE_COLOR = new THREE.Color('#242228');

function getVelvetColor(seat: SeatWithStatus, hovered: boolean, focused: boolean): THREE.Color {
  if (seat.status === 'disabled') return VELVET_COLORS.disabled;
  if (seat.status === 'sold') return focused ? new THREE.Color('#8a2b34') : VELVET_COLORS.sold;
  if (seat.status === 'held') return VELVET_COLORS.held;
  if (seat.status === 'mine') return hovered || focused ? VELVET_COLORS.mineHover : VELVET_COLORS.mine;
  if (seat.seatType === 'accessible') {
    return hovered || focused ? VELVET_COLORS.accessibleHover : VELVET_COLORS.accessible;
  }
  return hovered || focused ? VELVET_COLORS.standardHover : VELVET_COLORS.standard;
}

function getLeatherColor(seat: SeatWithStatus, hovered: boolean, focused: boolean): THREE.Color {
  if (seat.status === 'disabled') return LEATHER_COLORS.disabled;
  if (seat.status === 'sold') return focused ? new THREE.Color('#872831') : LEATHER_COLORS.sold;
  if (seat.status === 'held') return LEATHER_COLORS.held;
  if (seat.status === 'mine') return hovered || focused ? LEATHER_COLORS.mineHover : LEATHER_COLORS.mine;
  return hovered || focused ? LEATHER_COLORS.vipHover : LEATHER_COLORS.vip;
}

function drawRealisticCinemaScreen(ctx: CanvasRenderingContext2D, movieTitle: string, t: number): void {
  const w = 1024;
  const h = 512;

  // Deep photographic cinema projection backdrop with warm/cool tonal falloff
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#121722');
  bg.addColorStop(0.5, '#202432');
  bg.addColorStop(1, '#16131a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle shifting warm projection light wash
  const cx = 512 + Math.sin(t * 0.35) * 90;
  const cy = 248 + Math.cos(t * 0.25) * 20;
  const wash = ctx.createRadialGradient(cx, cy, 30, cx, cy, 480);
  wash.addColorStop(0, 'rgba(238, 214, 174, 0.48)');
  wash.addColorStop(0.45, 'rgba(154, 134, 114, 0.2)');
  wash.addColorStop(1, 'rgba(14, 16, 22, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);

  // Subtle cool-slate cinema rim wash on opposite side
  const coolX = 512 - Math.sin(t * 0.35) * 140;
  const cool = ctx.createRadialGradient(coolX, 270, 20, coolX, 270, 440);
  cool.addColorStop(0, 'rgba(128, 162, 214, 0.26)');
  cool.addColorStop(1, 'rgba(14, 16, 22, 0)');
  ctx.fillStyle = cool;
  ctx.fillRect(0, 0, w, h);

  // Cinema 2.39:1 matte letterbox bars
  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillRect(0, h - 34, w, 34);

  // Clean editorial projection typography
  ctx.fillStyle = 'rgba(225, 218, 208, 0.68)';
  ctx.font = '500 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PALCO  ·  PROYECCIÓN DIGITAL', 512, 206);

  ctx.fillStyle = '#f5f0e8';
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
  ctx.fillStyle = '#15161c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(208, 164, 102, 0.48)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 108, 108);
  ctx.fillStyle = '#d4aa6a';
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
        emissive="#be9456"
        emissiveMap={texture}
        emissiveIntensity={0.44}
        roughness={0.68}
      />
    </mesh>
  );
}

function CinemaScreenAndBeams({
  layout,
  movieTitle,
  feltMat,
  carpetMat,
}: {
  layout: HallLayoutConfig;
  movieTitle: string;
  feltMat: THREE.MeshStandardMaterial;
  carpetMat: THREE.MeshStandardMaterial;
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

  const centerBounceRef = useRef<THREE.PointLight>(null);
  const leftBounceRef = useRef<THREE.PointLight>(null);
  const rightBounceRef = useRef<THREE.PointLight>(null);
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
    const wave = Math.sin(t * 0.45);
    if (centerBounceRef.current) {
      centerBounceRef.current.intensity = 20 + wave * 2.2;
    }
    if (leftBounceRef.current) {
      leftBounceRef.current.intensity = 11 - wave * 1.4;
    }
    if (rightBounceRef.current) {
      rightBounceRef.current.intensity = 11 + wave * 1.4;
    }
    if (ctx && t - lastDrawRef.current > 0.1) {
      lastDrawRef.current = t;
      drawRealisticCinemaScreen(ctx, movieTitle, t);
      texture.needsUpdate = true;
    }
  });

  const screenCenterY = 1.1 + layout.screenHeight / 2;
  const sideSpan = layout.screenWidth * 0.34;

  return (
    <group position={[0, screenCenterY, layout.screenDistanceZ]}>
      {/* Dark acoustic felt masking surrounding the screen */}
      <mesh position={[0, 0, -0.22]} material={feltMat}>
        <boxGeometry args={[layout.screenWidth + 4.0, layout.screenHeight + 2.4, 0.14]} />
      </mesh>

      {/* Matte velvet screen border */}
      <mesh position={[0, 0, -0.08]}>
        <boxGeometry args={[layout.screenWidth + 0.52, layout.screenHeight + 0.44, 0.12]} />
        <meshStandardMaterial color="#0b0c10" roughness={0.96} />
      </mesh>

      {/* Perforated cinema projection screen (self-luminous matte surface: zero external specular orbs) */}
      <mesh>
        <planeGeometry args={[layout.screenWidth, layout.screenHeight]} />
        <meshStandardMaterial
          color="#000000"
          emissive="#ffffff"
          emissiveMap={texture}
          emissiveIntensity={1.12}
          roughness={1.0}
          metalness={0.0}
        />
      </mesh>

      {/* Subtle architectural curtain side wash strips */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (layout.screenWidth / 2 + 1.4), 0, -0.1]}>
          <boxGeometry args={[0.03, layout.screenHeight * 0.9, 0.03]} />
          <meshStandardMaterial
            color="#d4b07e"
            emissive="#c49454"
            emissiveIntensity={0.85}
            roughness={0.4}
          />
        </mesh>
      ))}

      {/* Low carpeted stage lip beneath screen */}
      <mesh position={[0, -layout.screenHeight / 2 - 0.72, 0.65]} material={carpetMat} receiveShadow>
        <boxGeometry args={[layout.screenWidth + 2.6, 0.34, 1.45]} />
      </mesh>

      {/* Primary cinema screen reflection bounce rig illuminating the seating bowl */}
      <pointLight
        ref={centerBounceRef}
        position={[0, 0.7, 3.6]}
        color="#d4e0f2"
        intensity={20}
        distance={34}
        decay={1.85}
      />
      <pointLight
        ref={leftBounceRef}
        position={[-sideSpan, 0.4, 2.8]}
        color="#bfd3ee"
        intensity={11}
        distance={26}
        decay={1.9}
      />
      <pointLight
        ref={rightBounceRef}
        position={[sideSpan, 0.4, 2.8]}
        color="#e4d2b8"
        intensity={11}
        distance={26}
        decay={1.9}
      />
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
  carpetMat: THREE.MeshStandardMaterial;
  feltMat: THREE.MeshStandardMaterial;
}) {
  const woodPbr = useMemo(() => createAcousticWoodPbr(), []);
  useEffect(() => () => woodPbr.dispose(), [woodPbr]);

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

  // Per-row aisle guides (restrained warm tungsten low-glare recessed LEDs)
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

  // Smoked walnut acoustic wall slats & warm recessed wall sconces
  const ribMeshRef = useRef<THREE.InstancedMesh>(null);
  const sconceMeshRef = useRef<THREE.InstancedMesh>(null);
  const speakerMeshRef = useRef<THREE.InstancedMesh>(null);

  const ribCountPerSide = Math.max(14, Math.floor(hallDepth / 0.58));
  const bayCountPerSide = 4;

  const ribGeo = useMemo(() => new THREE.BoxGeometry(0.11, ceilingY - 0.3, 0.13), [ceilingY]);
  const ribMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: woodPbr.map,
        normalMap: woodPbr.normalMap,
        normalScale: new THREE.Vector2(0.82, 0.82),
        roughnessMap: woodPbr.roughnessMap,
        roughness: 0.82,
        metalness: 0.04,
      }),
    [woodPbr]
  );
  const sconceGeo = useMemo(() => new THREE.BoxGeometry(0.035, 1.85, 0.05), []);
  const sconceMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e6c084',
        emissive: '#d89f52',
        emissiveIntensity: 1.35,
        roughness: 0.35,
      }),
    []
  );
  const speakerGeo = useMemo(() => new THREE.BoxGeometry(0.28, 0.52, 0.36), []);
  const speakerMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#14151b', roughness: 0.68, metalness: 0.32 }),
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

  // Rear projection booth position
  const boothY = ceilingY - 1.25;
  const boothZ = backZ - 0.12;

  // Dim warm architectural wall-wash & aisle-adjacent grazing point lights
  const wallLightZ = [frontZ + hallDepth * 0.34, frontZ + hallDepth * 0.72];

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
            {/* Dim warm recessed step nosing */}
            <mesh position={[0, y + 0.095, z + tierOffsetZ - tierDepth / 2 + 0.02]}>
              <boxGeometry args={[hallWidth - 1.4, 0.016, 0.025]} />
              <meshStandardMaterial color="#8f6c38" emissive="#c9964e" emissiveIntensity={0.48} />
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

      {/* Dim warm aisle step lights */}
      {aisleStrips.map((strip) => (
        <mesh
          key={strip.key}
          position={[strip.x, strip.y, strip.z]}
          rotation={[0, strip.rotationY, 0]}
        >
          <boxGeometry args={[0.055, 0.016, layout.rowSpacing * 0.62]} />
          <meshStandardMaterial color="#e5be80" emissive="#d99f4a" emissiveIntensity={0.96} />
        </mesh>
      ))}

      {/* Enclosed acoustic felt walls and ceiling (retaining rich charcoal detail) */}
      <mesh position={[0, ceilingY / 2 - 0.2, frontZ]} material={feltMat}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
      </mesh>
      <mesh position={[0, ceilingY / 2 - 0.2, backZ]} rotation={[0, Math.PI, 0]} material={feltMat}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
      </mesh>
      <mesh position={[-innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, Math.PI / 2, 0]} material={feltMat} receiveShadow>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
      </mesh>
      <mesh position={[innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, -Math.PI / 2, 0]} material={feltMat} receiveShadow>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
      </mesh>
      <mesh position={[0, ceilingY, centerZ]} rotation={[Math.PI / 2, 0, 0]} material={feltMat}>
        <planeGeometry args={[hallWidth, hallDepth]} />
      </mesh>

      {/* Suspended architectural ceiling acoustic felt soffits with soft warm indirect coves */}
      {[0.24, 0.5, 0.76].map((frac, idx) => {
        const z = frontZ + frac * hallDepth;
        return (
          <group key={idx} position={[0, ceilingY - 0.24, z]}>
            <mesh material={feltMat}>
              <boxGeometry args={[hallWidth - 2.4, 0.16, 1.9]} />
            </mesh>
            <mesh position={[0, -0.085, -0.92]}>
              <boxGeometry args={[hallWidth - 2.8, 0.02, 0.04]} />
              <meshStandardMaterial color="#d4a664" emissive="#cc964b" emissiveIntensity={0.78} />
            </mesh>
          </group>
        );
      })}

      {/* Smoked dark walnut vertical slats, warm sconces & surround speakers */}
      <instancedMesh ref={ribMeshRef} args={[ribGeo, ribMat, ribCountPerSide * 2]} receiveShadow />
      <instancedMesh ref={sconceMeshRef} args={[sconceGeo, sconceMat, bayCountPerSide * 2]} />
      <instancedMesh ref={speakerMeshRef} args={[speakerGeo, speakerMat, bayCountPerSide * 2]} />

      {/* Warm dim tungsten wall-wash point lights grazing the smoked walnut slats & outer aisles */}
      {wallLightZ.map((wz, i) => (
        <group key={i}>
          <pointLight
            position={[-(innerHalfW - 0.95), 3.3 + i * 0.85, wz]}
            color="#ebb873"
            intensity={4.2}
            distance={11}
            decay={2}
          />
          <pointLight
            position={[innerHalfW - 0.95, 3.3 + i * 0.85, wz]}
            color="#ebb873"
            intensity={4.2}
            distance={11}
            decay={2}
          />
        </group>
      ))}

      {/* Subtle warm floor-level aisle glow light mid-auditorium */}
      <pointLight
        position={[0, maxStepY * 0.45 + 0.55, depthZ * 0.52]}
        color="#d99f54"
        intensity={2.4}
        distance={13}
        decay={2}
      />

      {/* Rear projection booth window */}
      <group position={[0, boothY, boothZ]}>
        <mesh>
          <boxGeometry args={[3.2, 0.78, 0.12]} />
          <meshStandardMaterial color="#101218" roughness={0.48} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0, -0.07]}>
          <planeGeometry args={[2.85, 0.5]} />
          <meshPhysicalMaterial
            color="#1c1f29"
            emissive="#c9a87c"
            emissiveIntensity={0.34}
            roughness={0.14}
            metalness={0.18}
            clearcoat={0.85}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Photorealistic Dual-Material Instanced Cinema Seats:
 * - Organic sculpted geometries (rounded edges, concave cushion depression, stitch channels, folds)
 * - Full PBR albedo + tangent-space normal + roughness maps (woven upholstery & soft worn leather)
 * - Per-seat deterministic tone, roughness (`aRoughnessOffset`), and subtle rotational/positional variation
 * - Grounded contact-shadow AO planes beneath every seat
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
  const leatherPbr = useMemo(() => createWornLeatherPbr(), []);
  const contactAoTex = useMemo(() => createContactAoTexture(), []);

  useEffect(() => {
    return () => {
      velvetPbr.dispose();
      leatherPbr.dispose();
      contactAoTex.dispose();
    };
  }, [velvetPbr, leatherPbr, contactAoTex]);

  // Split seats cleanly into Woven Fabric (Standard/Accessible) vs Worn Leather (VIP)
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

  const allTransforms = useMemo(
    () =>
      seats.map((s) =>
        computeSeatTransform(layout, { rowIndex: s.gridY, colIndex: s.gridX, totalCols: colsCount })
      ),
    [layout, colsCount, seats]
  );

  // Separate geometry clones per instanced group so each holds its own per-instance `aRoughnessOffset` attribute
  const geos = useMemo(() => {
    const baseCushion = createSculptedCushionGeometry();
    const baseBack = createSculptedBackrestGeometry();
    const baseHead = createSculptedHeadrestGeometry();

    const vCushion = baseCushion;
    const vBack = baseBack;
    const vHead = baseHead;
    const lCushion = baseCushion.clone();
    const lBack = baseBack.clone();
    const lHead = baseHead.clone();
    const arm = createSculptedArmrestGeometry();
    const pedestal = new THREE.CylinderGeometry(0.085, 0.14, 0.24, 14);
    const cupRing = new THREE.TorusGeometry(0.038, 0.008, 8, 18);
    const aoPlane = new THREE.PlaneGeometry(0.98, 0.88);
    const crestBar = new THREE.BoxGeometry(0.32, 0.024, 0.044);

    // Seed default 1-element roughness offset attributes so frame 0 shader bind is always valid
    for (const g of [vCushion, vBack, vHead, lCushion, lBack, lHead, arm]) {
      g.setAttribute('aRoughnessOffset', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    }

    return { vCushion, vBack, vHead, lCushion, lBack, lHead, arm, pedestal, cupRing, aoPlane, crestBar };
  }, []);

  // Authentic PBR Materials with tangent-space normal maps & per-instance roughness variation
  const velvetMat = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: velvetPbr.map,
      normalMap: velvetPbr.normalMap,
      normalScale: new THREE.Vector2(0.92, 0.92),
      roughnessMap: velvetPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.42,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color('#8c98ae'),
    });
    attachInstanceRoughnessShader(mat, 'palco-velvet-roughness-v1');
    return mat;
  }, [velvetPbr]);

  const leatherMat = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: leatherPbr.map,
      normalMap: leatherPbr.normalMap,
      normalScale: new THREE.Vector2(0.92, 0.92),
      roughnessMap: leatherPbr.roughnessMap,
      roughness: 0.48,
      metalness: 0.03,
      clearcoat: 0.14,
      clearcoatRoughness: 0.48,
    });
    attachInstanceRoughnessShader(mat, 'palco-leather-roughness-v1');
    return mat;
  }, [leatherPbr]);

  const armLeatherMat = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: leatherPbr.map,
      normalMap: leatherPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: leatherPbr.roughnessMap,
      roughness: 0.52,
      metalness: 0.05,
      clearcoat: 0.11,
      clearcoatRoughness: 0.5,
    });
    attachInstanceRoughnessShader(mat, 'palco-arm-leather-roughness-v1');
    return mat;
  }, [leatherPbr]);

  const steelMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1f212b',
        roughness: 0.42,
        metalness: 0.72,
      }),
    []
  );

  const chromeRingMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#5f6473',
        roughness: 0.28,
        metalness: 0.84,
      }),
    []
  );

  const contactAoMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: contactAoTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    [contactAoTex]
  );

  const crestBarMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        toneMapped: true,
      }),
    []
  );

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      velvetMat.dispose();
      leatherMat.dispose();
      armLeatherMat.dispose();
      steelMat.dispose();
      chromeRingMat.dispose();
      contactAoMat.dispose();
      crestBarMat.dispose();
    };
  }, [geos, velvetMat, leatherMat, armLeatherMat, steelMat, chromeRingMat, contactAoMat, crestBarMat]);

  // Refs for Woven Fabric group
  const vCushionRef = useRef<THREE.InstancedMesh>(null);
  const vBackRef = useRef<THREE.InstancedMesh>(null);
  const vHeadRef = useRef<THREE.InstancedMesh>(null);
  // Refs for Worn Leather (VIP) group
  const lCushionRef = useRef<THREE.InstancedMesh>(null);
  const lBackRef = useRef<THREE.InstancedMesh>(null);
  const lHeadRef = useRef<THREE.InstancedMesh>(null);
  // Shared hardware, contact AO & status crest refs (all seats)
  const pedRef = useRef<THREE.InstancedMesh>(null);
  const armLRef = useRef<THREE.InstancedMesh>(null);
  const armRRef = useRef<THREE.InstancedMesh>(null);
  const cupRef = useRef<THREE.InstancedMesh>(null);
  const aoRef = useRef<THREE.InstancedMesh>(null);
  const crestRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const localOffset = new THREE.Vector3();
    const variedColor = new THREE.Color();
    const headColor = new THREE.Color();

    const populateUpholstery = (
      groupSeats: SeatWithStatus[],
      groupTransforms: ReturnType<typeof computeSeatTransform>[],
      cMesh: THREE.InstancedMesh | null,
      bMesh: THREE.InstancedMesh | null,
      hMesh: THREE.InstancedMesh | null,
      cGeo: THREE.BufferGeometry,
      bGeo: THREE.BufferGeometry,
      hGeo: THREE.BufferGeometry,
      isVipGroup: boolean
    ) => {
      if (!cMesh || !bMesh || !hMesh || groupSeats.length === 0) return;

      const roughnessOffsets = new Float32Array(groupSeats.length);

      groupSeats.forEach((seat, i) => {
        const t = groupTransforms[i];
        const v = computeSeatVariation(seat.id);
        const isHovered = seat.id === hoveredSeatId;
        const isFocused = seat.id === focusedSeatId;
        const isMine = seat.status === 'mine';
        const liftY = isMine ? 0.065 : isHovered ? 0.035 : 0;
        const widthScale = isVipGroup ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
        const depthScale = isVipGroup ? 1.1 : 1.0;
        const backScale = isVipGroup ? 1.12 : 1.0;

        const baseColor = isVipGroup
          ? getLeatherColor(seat, isHovered, isFocused)
          : getVelvetColor(seat, isHovered, isFocused);

        const isSoldOrDisabled = seat.status === 'sold' || seat.status === 'disabled';

        // Apply subtle per-seat tonal variation (dampened slightly on active hover or dark sold seats)
        const jitterScale = isHovered || isFocused ? 0.35 : isSoldOrDisabled ? 0.4 : 1.0;
        variedColor
          .copy(baseColor)
          .offsetHSL(v.hueJitter * jitterScale, v.satJitter * jitterScale, v.lightJitter * jitterScale);
        headColor.copy(variedColor).offsetHSL(0, isSoldOrDisabled ? 0 : 0.018, isSoldOrDisabled ? 0.005 : 0.045);

        const yaw = t.rotationY + v.yawJitter;
        const sx = t.x + v.offsetX;
        const sz = t.z + v.offsetZ;

        // Sold seats stay flatter/matter so available upholstery stands out naturally
        roughnessOffsets[i] = v.roughnessOffset + (isSoldOrDisabled ? 0.22 : 0);

        dummy.position.set(sx, t.y + 0.34 + liftY, sz);
        dummy.rotation.set(0.04 + v.cushionTiltJitter, yaw, 0);
        dummy.scale.set(widthScale, 1, depthScale);
        dummy.updateMatrix();
        cMesh.setMatrixAt(i, dummy.matrix);
        cMesh.setColorAt(i, variedColor);

        localOffset.set(0, 0.32 * backScale, 0.25 * depthScale).applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.rotation.set(-0.2 + v.reclineJitter, yaw, 0);
        dummy.scale.set(widthScale, backScale, 1);
        dummy.updateMatrix();
        bMesh.setMatrixAt(i, dummy.matrix);
        bMesh.setColorAt(i, variedColor);

        localOffset.set(0, 0.64 * backScale, 0.32 * depthScale).applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.rotation.set(-0.12 + v.reclineJitter * 0.7, yaw, 0);
        dummy.scale.set(isVipGroup ? 1.16 : 1.0, isVipGroup ? 1.14 : 0.94, 1);
        dummy.updateMatrix();
        hMesh.setMatrixAt(i, dummy.matrix);
        hMesh.setColorAt(i, headColor);
      });

      const attr = new THREE.InstancedBufferAttribute(roughnessOffsets, 1);
      cGeo.setAttribute('aRoughnessOffset', attr);
      bGeo.setAttribute('aRoughnessOffset', attr);
      hGeo.setAttribute('aRoughnessOffset', attr);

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

    populateUpholstery(
      velvetSeats,
      velvetTransforms,
      vCushionRef.current,
      vBackRef.current,
      vHeadRef.current,
      geos.vCushion,
      geos.vBack,
      geos.vHead,
      false
    );
    populateUpholstery(
      leatherSeats,
      leatherTransforms,
      lCushionRef.current,
      lBackRef.current,
      lHeadRef.current,
      geos.lCushion,
      geos.lBack,
      geos.lHead,
      true
    );

    // Populate shared pedestals, worn-leather armrests, cup-holder rings, contact AO, and crest indicators
    if (pedRef.current && armLRef.current && armRRef.current && cupRef.current && aoRef.current && crestRef.current) {
      const armRoughOffsets = new Float32Array(seats.length);
      const armTint = new THREE.Color();

      seats.forEach((seat, i) => {
        const t = allTransforms[i];
        const v = computeSeatVariation(seat.id);
        const isVip = seat.seatType === 'vip';
        const isMine = seat.status === 'mine';
        const isHovered = seat.id === hoveredSeatId;
        const isFocused = seat.id === focusedSeatId;
        const liftY = isMine ? 0.065 : isHovered ? 0.035 : 0;
        const widthScale = isVip ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
        const depthScale = isVip ? 1.1 : 1.0;
        const backScale = isVip ? 1.12 : 1.0;
        const armOffset = 0.34 * widthScale;

        const yaw = t.rotationY + v.yawJitter;
        const sx = t.x + v.offsetX;
        const sz = t.z + v.offsetZ;

        armRoughOffsets[i] = v.roughnessOffset * 0.9;
        armTint.copy(ARM_BASE_COLOR).offsetHSL(v.hueJitter * 0.6, v.satJitter * 0.4, v.lightJitter * 0.65);

        dummy.position.set(sx, t.y + 0.21 + liftY * 0.3, sz + 0.02);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pedRef.current!.setMatrixAt(i, dummy.matrix);

        localOffset.set(-armOffset, 0.13, 0.02).applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(isVip ? 1.16 : 1, 1, depthScale);
        dummy.updateMatrix();
        armLRef.current!.setMatrixAt(i, dummy.matrix);
        armLRef.current!.setColorAt(i, armTint);

        localOffset.set(armOffset, 0.13, 0.02).applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.updateMatrix();
        armRRef.current!.setMatrixAt(i, dummy.matrix);
        armRRef.current!.setColorAt(i, armTint);

        // Recessed cup-holder ring on front right armrest
        localOffset.set(armOffset, 0.275, -0.18 * depthScale).applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.rotation.set(Math.PI / 2, 0, yaw);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cupRef.current!.setMatrixAt(i, dummy.matrix);

        // Soft ambient-occlusion contact shadow grounded directly onto the carpeted riser
        dummy.position.set(sx, t.y + 0.106, sz + 0.04);
        dummy.rotation.set(-Math.PI / 2, 0, yaw);
        dummy.scale.set(widthScale, depthScale, 1);
        dummy.updateMatrix();
        aoRef.current!.setMatrixAt(i, dummy.matrix);

        // Sleek recessed headrest-crest status indicator bar (instantly readable from rear & front angles)
        localOffset
          .set(0, 0.64 * backScale + (isVip ? 0.125 : 0.105), 0.32 * depthScale + 0.015)
          .applyAxisAngle(UP_AXIS, yaw);
        dummy.position.set(sx + localOffset.x, t.y + 0.34 + liftY + localOffset.y, sz + localOffset.z);
        dummy.rotation.set(-0.12 + v.reclineJitter * 0.7, yaw, 0);
        dummy.scale.set(isVip ? 1.14 : 1.0, 1, 1);
        dummy.updateMatrix();
        crestRef.current!.setMatrixAt(i, dummy.matrix);
        crestRef.current!.setColorAt(i, getCrestIndicatorColor(seat, isHovered, isFocused));
      });

      geos.arm.setAttribute('aRoughnessOffset', new THREE.InstancedBufferAttribute(armRoughOffsets, 1));

      pedRef.current.instanceMatrix.needsUpdate = true;
      armLRef.current.instanceMatrix.needsUpdate = true;
      armRRef.current.instanceMatrix.needsUpdate = true;
      cupRef.current.instanceMatrix.needsUpdate = true;
      aoRef.current.instanceMatrix.needsUpdate = true;
      crestRef.current.instanceMatrix.needsUpdate = true;
      if (armLRef.current.instanceColor) armLRef.current.instanceColor.needsUpdate = true;
      if (armRRef.current.instanceColor) armRRef.current.instanceColor.needsUpdate = true;
      if (crestRef.current.instanceColor) crestRef.current.instanceColor.needsUpdate = true;
      armLRef.current.computeBoundingBox();
      armRRef.current.computeBoundingBox();
      armLRef.current.computeBoundingSphere();
      armRRef.current.computeBoundingSphere();
    }
  }, [
    seats,
    allTransforms,
    velvetSeats,
    velvetTransforms,
    leatherSeats,
    leatherTransforms,
    geos,
    hoveredSeatId,
    focusedSeatId,
  ]);

  const makeHandlers = (list: SeatWithStatus[]) => ({
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (e.instanceId === undefined) return;
      const seat = list[e.instanceId];
      if (!seat || seat.id === hoveredSeatId) return;
      onSeatHover(seat);
      const isSelectable = seat.status === 'available' || seat.status === 'mine';
      document.body.style.cursor = isSelectable ? 'pointer' : 'not-allowed';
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
      if (seat && (seat.status === 'available' || seat.status === 'mine')) {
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
      {/* Grounded ambient-occlusion contact shadows under every seat (non-interactive) */}
      <instancedMesh
        ref={aoRef}
        args={[geos.aoPlane, contactAoMat, seats.length]}
        raycast={() => null}
      />

      {/* Woven Upholstery Standard & Accessible Seats */}
      {velvetSeats.length > 0 && (
        <>
          <instancedMesh
            ref={vCushionRef}
            args={[geos.vCushion, velvetMat, velvetSeats.length]}
            castShadow
            receiveShadow
            {...velvetHandlers}
          />
          <instancedMesh
            ref={vBackRef}
            args={[geos.vBack, velvetMat, velvetSeats.length]}
            castShadow
            receiveShadow
            {...velvetHandlers}
          />
          <instancedMesh
            ref={vHeadRef}
            args={[geos.vHead, velvetMat, velvetSeats.length]}
            castShadow
            receiveShadow
            {...velvetHandlers}
          />
        </>
      )}

      {/* Soft Worn Leather VIP Recliners */}
      {leatherSeats.length > 0 && (
        <>
          <instancedMesh
            ref={lCushionRef}
            args={[geos.lCushion, leatherMat, leatherSeats.length]}
            castShadow
            receiveShadow
            {...leatherHandlers}
          />
          <instancedMesh
            ref={lBackRef}
            args={[geos.lBack, leatherMat, leatherSeats.length]}
            castShadow
            receiveShadow
            {...leatherHandlers}
          />
          <instancedMesh
            ref={lHeadRef}
            args={[geos.lHead, leatherMat, leatherSeats.length]}
            castShadow
            receiveShadow
            {...leatherHandlers}
          />
        </>
      )}

      {/* Hardware: steel pedestals, soft worn-leather armrests, cup-holder trim rings */}
      <instancedMesh ref={pedRef} args={[geos.pedestal, steelMat, seats.length]} />
      <instancedMesh
        ref={armLRef}
        args={[geos.arm, armLeatherMat, seats.length]}
        castShadow
        receiveShadow
        {...allHandlers}
      />
      <instancedMesh
        ref={armRRef}
        args={[geos.arm, armLeatherMat, seats.length]}
        castShadow
        receiveShadow
        {...allHandlers}
      />
      <instancedMesh ref={cupRef} args={[geos.cupRing, chromeRingMat, seats.length]} />
      <instancedMesh
        ref={crestRef}
        args={[geos.crestBar, crestBarMat, seats.length]}
        raycast={() => null}
      />

      {/* Subtle emerald floor halo under buyer's chosen seats */}
      {selectedTransforms.map(({ seat, transform }) => (
        <mesh
          key={`halo-${seat.id}`}
          position={[transform.x, transform.y + 0.125, transform.z]}
          rotation={[-Math.PI / 2, 0, transform.rotationY]}
          raycast={() => null}
        >
          <ringGeometry args={[0.37, 0.48, 28]} />
          <meshBasicMaterial color="#3de094" transparent opacity={0.82} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Bounded interior cinema camera rig (unchanged layout, angles, and interaction):
 * - Always stays strictly INSIDE the auditorium (never exposes the outside box)
 * - 3 curated auditorium angles (Vista de sala / Vista alta / Desde frente)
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
      const t = computeSeatTransform(layout, {
        rowIndex: focusedSeat.gridY,
        colIndex: focusedSeat.gridX,
        totalCols: colsCount,
      });
      nextPos.set(t.x, t.y + 1.24, t.z - 0.06);
      nextTarget.set(0, screenCenterY, layout.screenDistanceZ);
    } else if (viewAngle === 'elevated') {
      nextPos.set(0, ceilingY - 0.45, backZ - 0.9);
      nextTarget.set(0, maxY * 0.25, depthZ * 0.48);
    } else if (viewAngle === 'front') {
      nextPos.set(0, 4.2, layout.screenDistanceZ + 1.4);
      nextTarget.set(0, maxY * 0.48 + 0.5, depthZ * 0.54);
    } else {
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

/**
 * Shared architectural PBR materials & photographic post-processing inside Canvas context.
 */
function CinemaWorld({
  layout,
  rowsCount,
  colsCount,
  movieTitle,
  seats,
  viewAngle,
  focusedSeat,
  hoveredSeatId,
  onSeatHover,
  onSeatSelect,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  movieTitle: string;
  seats: SeatWithStatus[];
  viewAngle: CinemaViewAngle;
  focusedSeat: SeatWithStatus | null;
  hoveredSeatId: number | null;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
}) {
  const carpetPbr = useMemo(() => createCinemaCarpetPbr(), []);
  const feltPbr = useMemo(() => createAcousticFeltPbr(), []);

  const carpetMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: carpetPbr.map,
        normalMap: carpetPbr.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: carpetPbr.roughnessMap,
        roughness: 0.96,
        metalness: 0.01,
      }),
    [carpetPbr]
  );

  const feltMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: feltPbr.map,
        normalMap: feltPbr.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: feltPbr.roughnessMap,
        roughness: 0.97,
        metalness: 0.0,
      }),
    [feltPbr]
  );

  useEffect(() => {
    return () => {
      carpetMat.dispose();
      feltMat.dispose();
      carpetPbr.dispose();
      feltPbr.dispose();
    };
  }, [carpetMat, feltMat, carpetPbr, feltPbr]);

  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxStepY + 8.2;
  const screenCenterY = 1.1 + layout.screenHeight / 2;

  // Dynamic focus target for subtle optical Depth of Field so active subject stays razor-sharp
  const dofTarget = useMemo<[number, number, number]>(() => {
    if (focusedSeat) {
      return [0, screenCenterY, layout.screenDistanceZ];
    }
    if (viewAngle === 'front') {
      return [0, maxStepY * 0.45 + 0.5, depthZ * 0.48];
    }
    return [0, maxStepY * 0.35 + 0.4, depthZ * 0.42];
  }, [focusedSeat, viewAngle, screenCenterY, layout.screenDistanceZ, maxStepY, depthZ]);

  return (
    <>
      <color attach="background" args={['#090a0e']} />
      <fogExp2 attach="fog" args={['#0a0b10', 0.014]} />

      {/* Calibrated Offline Cinema IBL: screen reflection dominates leather & fabric specular highlights */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.9}
          color="#dce6f7"
          scale={[17, 7.5, 1]}
          position={[0, 4, -10]}
        />
        <Lightformer
          form="rect"
          intensity={0.28}
          color="#edd2a6"
          scale={[18, 12, 1]}
          position={[0, 12, 2]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.42}
          color="#e3b172"
          scale={[14, 3, 1]}
          position={[-12, 3.6, 2]}
          rotation={[0, Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.42}
          color="#e3b172"
          scale={[14, 3, 1]}
          position={[12, 3.6, 2]}
          rotation={[0, -Math.PI / 2, 0]}
        />
      </Environment>

      {/* Very low ambient fill so screen bounce and soft shadows shape the cinema space */}
      <ambientLight intensity={0.055} color="#a9b7cf" />
      <hemisphereLight args={['#b8c7e0', '#0f1016', 0.095]} />

      {/* Primary screen-direction soft shadow-casting bounce light across all seating rows */}
      <directionalLight
        position={[0.6, screenCenterY + 3.4, layout.screenDistanceZ + 2.2]}
        intensity={0.72}
        color="#d0ddf2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={38}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-radius={4.5}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      />

      {/* Restrained overhead architectural fill preserving shadow detail on seat backs without washing out contrast */}
      <directionalLight position={[3.2, ceilingY - 0.6, depthZ * 0.65]} intensity={0.36} color="#ebd6b6" />

      <CinemaScreenAndBeams
        layout={layout}
        movieTitle={movieTitle}
        feltMat={feltMat}
        carpetMat={carpetMat}
      />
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
        hoveredSeatId={hoveredSeatId}
        onSeatHover={onSeatHover}
        onSeatSelect={onSeatSelect}
      />
      <BoundedCinemaCamera
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        viewAngle={viewAngle}
        focusedSeat={focusedSeat}
      />

      {/* Photographic camera finishing: subtle DoF, restrained light bloom, vignette, fine film grain & ACES Filmic */}
      <EffectComposer multisampling={2} frameBufferType={THREE.HalfFloatType}>
        <DepthOfField
          target={dofTarget}
          worldFocusRange={focusedSeat ? 24 : 22}
          bokehScale={focusedSeat ? 0.75 : 0.92}
          resolutionScale={0.5}
        />
        <Bloom
          mipmapBlur
          luminanceThreshold={0.86}
          luminanceSmoothing={0.28}
          intensity={0.26}
          radius={0.58}
        />
        <Vignette eskil={false} offset={0.28} darkness={0.44} />
        <Noise opacity={0.026} blendFunction={BlendFunction.SOFT_LIGHT} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  );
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

  const focusedSeat = useMemo(
    () => (focusedSeatId ? seats.find((s) => s.id === focusedSeatId) ?? null : null),
    [focusedSeatId, seats]
  );

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 60, near: 0.1, far: 85 }}
      gl={{
        antialias: false,
        powerPreference: 'high-performance',
        toneMapping: THREE.NoToneMapping,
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
      <CinemaWorld
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        movieTitle={movieTitle}
        seats={seats}
        viewAngle={viewAngle}
        focusedSeat={focusedSeat}
        hoveredSeatId={hoveredSeatId}
        onSeatHover={(seat) => {
          setHoveredSeatId(seat?.id ?? null);
          onSeatHover(seat);
        }}
        onSeatSelect={onSeatSelect}
      />
    </Canvas>
  );
}
