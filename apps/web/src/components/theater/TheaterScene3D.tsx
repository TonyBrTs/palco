import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  computeHallTotalWidth,
  computeSeatTransform,
  type HallLayoutConfig,
  type SeatWithStatus,
} from '@palco/shared';
import type { HallZone } from './hallZones.js';

export type ViewLevel = 'overview' | 'section' | 'seat';

interface TheaterScene3DProps {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  hallName: string;
  movieTitle: string;
  seats: SeatWithStatus[];
  zones: HallZone[];
  level: ViewLevel;
  activeZoneId: string | null;
  focusedSeatId: number | null;
  hoveredZoneId: string | null;
  onZoneHover: (zone: HallZone | null) => void;
  onZoneSelect: (zone: HallZone) => void;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
  onContextLost?: () => void;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

const SEAT_COLORS = {
  standard: new THREE.Color('#2c3547'),
  standardZoneGlow: new THREE.Color('#4d5f80'),
  vip: new THREE.Color('#5f2336'),
  vipZoneGlow: new THREE.Color('#9e3a57'),
  accessible: new THREE.Color('#255c96'),
  accessibleZoneGlow: new THREE.Color('#4794e6'),
  hoverCream: new THREE.Color('#f7e7c4'),
  mine: new THREE.Color('#f0b24e'),
  mineHover: new THREE.Color('#ffda8c'),
  held: new THREE.Color('#695535'),
  sold: new THREE.Color('#181a22'),
  disabled: new THREE.Color('#111217'),
};

function getSeatPalette(
  seat: SeatWithStatus,
  isHovered: boolean,
  isFocused: boolean,
  inHoveredZone: boolean,
  inActiveZone: boolean
): { body: THREE.Color; head: THREE.Color } {
  if (seat.status === 'disabled') {
    return { body: SEAT_COLORS.disabled, head: SEAT_COLORS.disabled };
  }
  if (seat.status === 'sold') {
    const c = isFocused ? new THREE.Color('#343848') : SEAT_COLORS.sold;
    return { body: c, head: c };
  }
  if (seat.status === 'held') {
    return { body: SEAT_COLORS.held, head: SEAT_COLORS.held };
  }
  if (seat.status === 'mine') {
    const c = isHovered || isFocused ? SEAT_COLORS.mineHover : SEAT_COLORS.mine;
    return { body: c, head: SEAT_COLORS.hoverCream };
  }
  if (isHovered || isFocused) {
    return { body: SEAT_COLORS.hoverCream, head: new THREE.Color('#fff7e6') };
  }

  const boosted = inHoveredZone || inActiveZone;
  if (seat.seatType === 'vip') {
    const c = boosted ? SEAT_COLORS.vipZoneGlow : SEAT_COLORS.vip;
    return { body: c, head: c.clone().offsetHSL(0, 0.04, 0.08) };
  }
  if (seat.seatType === 'accessible') {
    const c = boosted ? SEAT_COLORS.accessibleZoneGlow : SEAT_COLORS.accessible;
    return { body: c, head: c.clone().offsetHSL(0, 0, 0.1) };
  }
  const c = boosted ? SEAT_COLORS.standardZoneGlow : SEAT_COLORS.standard;
  return { body: c, head: c.clone().offsetHSL(0, 0, 0.07) };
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

function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.06,
  bevelSize = 0.032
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
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

function drawCinematicScreen(ctx: CanvasRenderingContext2D, movieTitle: string, t: number): void {
  const w = 1024;
  const h = 512;

  // Deep modern cinema gradient with luminous warm focal core
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#18141c');
  bg.addColorStop(0.5, '#3b2b20');
  bg.addColorStop(1, '#121015');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = 512 + Math.sin(t * 0.42) * 95;
  const cy = 248 + Math.cos(t * 0.3) * 26;
  const orb = ctx.createRadialGradient(cx, cy, 24, cx, cy, 440);
  orb.addColorStop(0, 'rgba(246, 206, 134, 0.55)');
  orb.addColorStop(0.36, 'rgba(216, 154, 76, 0.42)');
  orb.addColorStop(0.72, 'rgba(116, 64, 44, 0.22)');
  orb.addColorStop(1, 'rgba(14, 13, 18, 0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal anamorphic light flare
  const flare = ctx.createLinearGradient(0, 246, w, 266);
  flare.addColorStop(0, 'rgba(255,235,195,0)');
  flare.addColorStop(0.5 + Math.sin(t * 0.5) * 0.08, 'rgba(255,240,210,0.28)');
  flare.addColorStop(1, 'rgba(255,235,195,0)');
  ctx.fillStyle = flare;
  ctx.fillRect(0, 244, w, 24);

  // Cinema scope letterbox frame
  ctx.fillStyle = '#07070a';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillRect(0, h - 34, w, 34);

  ctx.fillStyle = 'rgba(255, 247, 234, 0.85)';
  ctx.font = '600 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PALCO  ·  PROYECCIÓN EN SALA', 512, 206);

  ctx.fillStyle = '#fff9f0';
  ctx.shadowColor = 'rgba(12, 10, 8, 0.65)';
  ctx.shadowBlur = 22;
  ctx.font = '700 50px Georgia, serif';
  const clipped = movieTitle.length > 32 ? `${movieTitle.slice(0, 30)}...` : movieTitle;
  ctx.fillText(clipped, 512, 274);
  ctx.shadowBlur = 0;
}

function createRibbonTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, '#18141c');
    grad.addColorStop(0.5, '#2b2016');
    grad.addColorStop(1, '#18141c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 96);

    ctx.fillStyle = '#e0a44b';
    ctx.fillRect(0, 0, 1024, 3);
    ctx.fillRect(0, 93, 1024, 3);

    ctx.fillStyle = '#f4ead8';
    ctx.font = '600 28px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const repeated = `${text}   ·   ${text}   ·   ${text}`;
    ctx.fillText(repeated, 512, 50);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createRowPlaqueTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#121319';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#9e7538';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 108, 108);
    ctx.fillStyle = '#f2be66';
    ctx.font = '700 64px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 68);
  }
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
      <planeGeometry args={[0.42, 0.42]} />
      <meshStandardMaterial
        map={texture}
        emissive="#e8ae52"
        emissiveMap={texture}
        emissiveIntensity={0.5}
        roughness={0.55}
      />
    </mesh>
  );
}

function StageAndScreen({
  layout,
  movieTitle,
  ceilingY,
}: {
  layout: HallLayoutConfig;
  movieTitle: string;
  ceilingY: number;
}) {
  const { canvas, ctx, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const context = c.getContext('2d');
    if (context) drawCinematicScreen(context, movieTitle, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return { canvas: c, ctx: context, texture: tex };
  }, [movieTitle]);

  const screenLightRef = useRef<THREE.PointLight>(null);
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
    if (screenLightRef.current) {
      screenLightRef.current.intensity = 28 + Math.sin(t * 0.9) * 3;
    }
    if (ctx && t - lastDrawRef.current > 0.085) {
      lastDrawRef.current = t;
      drawCinematicScreen(ctx, movieTitle, t);
      texture.needsUpdate = true;
    }
  });

  const screenCenterY = 1.15 + layout.screenHeight / 2;
  const beamOffsets = [-5.2, -3.1, -1.0, 1.0, 3.1, 5.2];

  return (
    <group position={[0, screenCenterY, layout.screenDistanceZ]}>
      {/* Deep acoustic backdrop wall behind screen */}
      <mesh position={[0, 0, -0.22]}>
        <boxGeometry args={[layout.screenWidth + 3.2, layout.screenHeight + 2.0, 0.14]} />
        <meshStandardMaterial color="#07070a" roughness={0.95} />
      </mesh>

      {/* Luminous gold halo trim framing the projection screen */}
      <mesh position={[0, 0, -0.11]}>
        <boxGeometry args={[layout.screenWidth + 0.72, layout.screenHeight + 0.62, 0.05]} />
        <meshStandardMaterial
          color="#eab154"
          emissive="#e0a44b"
          emissiveIntensity={0.6}
          roughness={0.4}
        />
      </mesh>

      {/* Matte black masking */}
      <mesh position={[0, 0, -0.06]}>
        <boxGeometry args={[layout.screenWidth + 0.48, layout.screenHeight + 0.4, 0.08]} />
        <meshStandardMaterial color="#060608" roughness={0.95} />
      </mesh>

      {/* Main animated cinema screen */}
      <mesh>
        <planeGeometry args={[layout.screenWidth, layout.screenHeight]} />
        <meshStandardMaterial
          map={texture}
          emissive="#f5dfc0"
          emissiveMap={texture}
          emissiveIntensity={0.85}
          roughness={0.28}
        />
      </mesh>

      {/* Sleek flanking vertical light columns beside the screen */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (layout.screenWidth / 2 + 1.05), 0, 0.05]}>
          <mesh>
            <boxGeometry args={[0.14, layout.screenHeight * 0.86, 0.08]} />
            <meshStandardMaterial color="#12131a" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0, 0.05]}>
            <planeGeometry args={[0.045, layout.screenHeight * 0.78]} />
            <meshBasicMaterial color="#f5cf8e" />
          </mesh>
        </group>
      ))}

      {/* Stage apron beneath screen */}
      <mesh position={[0, -layout.screenHeight / 2 - 0.72, 0.7]}>
        <boxGeometry args={[layout.screenWidth + 2.2, 0.34, 1.5]} />
        <meshStandardMaterial color="#121319" roughness={0.86} />
      </mesh>
      <mesh position={[0, -layout.screenHeight / 2 - 0.54, 1.46]}>
        <boxGeometry args={[layout.screenWidth + 2.0, 0.025, 0.03]} />
        <meshStandardMaterial color="#f0b65a" emissive="#e0a44b" emissiveIntensity={0.9} />
      </mesh>

      {/* Atmospheric overhead architectural light beams fanning gently from above the screen */}
      {beamOffsets.map((bx, idx) => {
        const beamY = ceilingY - screenCenterY - 0.35;
        return (
          <group key={idx} position={[bx, beamY, 0.7]}>
            <mesh>
              <cylinderGeometry args={[0.1, 0.14, 0.14, 10]} />
              <meshBasicMaterial color="#fff3dc" />
            </mesh>
            <mesh position={[0, -3.2, 1.35]} rotation={[-0.36, 0, bx * 0.025]} raycast={() => null}>
              <coneGeometry args={[1.25, 6.8, 18, 1, true]} />
              <meshBasicMaterial
                color="#f7e3c1"
                transparent
                opacity={0.042}
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        );
      })}

      <pointLight
        ref={screenLightRef}
        position={[0, 0.6, 3.6]}
        color="#f5e2c6"
        intensity={28}
        distance={38}
        decay={1.5}
      />
    </group>
  );
}

function ArchitecturalInterior({
  layout,
  rowsCount,
  colsCount,
  hallName,
  movieTitle,
  showCeilingFixtures,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  hallName: string;
  movieTitle: string;
  showCeilingFixtures: boolean;
}) {
  const totalWidth = computeHallTotalWidth(layout, colsCount);
  const innerHalfW = totalWidth / 2 + 2.9;
  const hallWidth = innerHalfW * 2;
  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const backZ = depthZ + 3.6;
  const frontZ = layout.screenDistanceZ - 0.45;
  const hallDepth = backZ - frontZ;
  const centerZ = (frontZ + backZ) / 2;
  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxStepY + 6.4;

  const ribbonTexture = useMemo(
    () => createRibbonTexture(`PALCO · ${hallName.toUpperCase()} · ${movieTitle.toUpperCase()}`),
    [hallName, movieTitle]
  );

  useEffect(() => () => ribbonTexture.dispose(), [ribbonTexture]);

  useFrame((_, delta) => {
    // Subtle slow architectural marquee drift along the side/back LED fascia
    ribbonTexture.offset.x = (ribbonTexture.offset.x + delta * 0.018) % 1;
  });

  // Per-row aisle step light strips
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
          y: r * layout.rowElevationStep + 0.11,
          z: (leftSeat.z + rightSeat.z) / 2,
          rotationY: (leftSeat.rotationY + rightSeat.rotationY) / 2,
        });
      }
    }
    return strips;
  }, [layout, rowsCount, colsCount]);

  // Acoustic vertical wall ribs via InstancedMesh
  const ribMeshRef = useRef<THREE.InstancedMesh>(null);
  const ribCountPerSide = Math.max(12, Math.floor(hallDepth / 0.72));
  const ribGeo = useMemo(() => new THREE.BoxGeometry(0.11, ceilingY - 0.4, 0.14), [ceilingY]);
  const ribMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#171922', roughness: 0.82, metalness: 0.1 }),
    []
  );

  useEffect(() => {
    return () => {
      ribGeo.dispose();
      ribMat.dispose();
    };
  }, [ribGeo, ribMat]);

  useEffect(() => {
    const mesh = ribMeshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < ribCountPerSide; i++) {
        const z = frontZ + 0.8 + (i / (ribCountPerSide - 1)) * (hallDepth - 1.6);
        dummy.position.set(side * (innerHalfW - 0.06), ceilingY / 2 - 0.15, z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [ribCountPerSide, frontZ, hallDepth, innerHalfW, ceilingY]);

  const tierDepth = layout.curveAngleDeg > 0 ? layout.rowSpacing + 0.92 : layout.rowSpacing + 0.08;
  const tierOffsetZ = layout.curveAngleDeg > 0 ? -0.35 : 0;
  const ribbonY = maxStepY + 2.45;

  // Ceiling volumetric downlights (atmospheric cinema haze)
  const ceilingSpots = useMemo(() => {
    const spots: Array<{ x: number; z: number }> = [];
    for (const xFrac of [-0.34, 0, 0.34]) {
      for (const zFrac of [0.32, 0.68]) {
        spots.push({
          x: xFrac * hallWidth,
          z: frontZ + zFrac * hallDepth,
        });
      }
    }
    return spots;
  }, [hallWidth, frontZ, hallDepth]);

  return (
    <group>
      {/* Main dark carpeted floor */}
      <mesh position={[0, -0.2, centerZ]} receiveShadow>
        <boxGeometry args={[hallWidth, 0.35, hallDepth]} />
        <meshStandardMaterial color="#101117" roughness={0.94} />
      </mesh>

      {/* Stepped raked seating tiers + subtle illuminated risers + offline row plaques */}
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
            <mesh position={[0, stepHeight / 2 - 0.15, z + tierOffsetZ]} receiveShadow>
              <boxGeometry args={[hallWidth - 0.3, stepHeight, tierDepth]} />
              <meshStandardMaterial
                color={rowIndex % 2 === 0 ? '#161821' : '#1b1d28'}
                roughness={0.88}
              />
            </mesh>
            <mesh position={[0, y + 0.095, z + tierOffsetZ - tierDepth / 2 + 0.02]}>
              <boxGeometry args={[hallWidth - 1.0, 0.02, 0.03]} />
              <meshStandardMaterial color="#9e7437" emissive="#e0a44b" emissiveIntensity={0.45} />
            </mesh>
            <RowMarkerPlaque label={label} position={[leftEdge.x - 1.02, y + 0.14, leftEdge.z]} />
            <RowMarkerPlaque label={label} position={[rightEdge.x + 1.02, y + 0.14, rightEdge.z]} />
          </group>
        );
      })}

      {/* Rear mezzanine platform */}
      <mesh position={[0, maxStepY / 2 - 0.02, backZ - 1.25]}>
        <boxGeometry args={[hallWidth - 0.2, maxStepY + 0.28, 2.5]} />
        <meshStandardMaterial color="#14161e" roughness={0.92} />
      </mesh>

      {/* Illuminated aisle step guides */}
      {aisleStrips.map((strip) => (
        <mesh
          key={strip.key}
          position={[strip.x, strip.y, strip.z]}
          rotation={[0, strip.rotationY, 0]}
        >
          <boxGeometry args={[0.08, 0.02, layout.rowSpacing * 0.68]} />
          <meshStandardMaterial color="#f5d59c" emissive="#e0a44b" emissiveIntensity={0.95} />
        </mesh>
      ))}

      {/* Single-sided inward walls + ceiling (transparent only when viewed from outside in top-down overview!) */}
      <mesh position={[0, ceilingY / 2 - 0.2, frontZ]}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#0b0c11" roughness={0.95} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[0, ceilingY / 2 - 0.2, backZ]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#12141c" roughness={0.94} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[-innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#12141d" roughness={0.94} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#12141d" roughness={0.94} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[0, ceilingY, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[hallWidth, hallDepth]} />
        <meshStandardMaterial color="#0a0b10" roughness={0.95} side={THREE.FrontSide} />
      </mesh>

      {/* Acoustic vertical slats */}
      <instancedMesh ref={ribMeshRef} args={[ribGeo, ribMat, ribCountPerSide * 2]} />

      {/* Architectural glowing LED fascia ribbon wrapping left, right and rear mezzanine walls */}
      <mesh position={[-innerHalfW + 0.14, ribbonY, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth - 1.2, 0.56]} />
        <meshStandardMaterial
          map={ribbonTexture}
          emissive="#f0cfa0"
          emissiveMap={ribbonTexture}
          emissiveIntensity={0.65}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[innerHalfW - 0.14, ribbonY, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth - 1.2, 0.56]} />
        <meshStandardMaterial
          map={ribbonTexture}
          emissive="#f0cfa0"
          emissiveMap={ribbonTexture}
          emissiveIntensity={0.65}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[0, ribbonY, backZ - 0.14]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[hallWidth - 0.8, 0.56]} />
        <meshStandardMaterial
          map={ribbonTexture}
          emissive="#f0cfa0"
          emissiveMap={ribbonTexture}
          emissiveIntensity={0.65}
          roughness={0.35}
        />
      </mesh>

      {/* Rear projection booth window */}
      <group position={[0, ceilingY - 1.45, backZ - 0.12]}>
        <mesh>
          <boxGeometry args={[3.4, 0.85, 0.12]} />
          <meshStandardMaterial color="#0a0b10" roughness={0.5} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0, -0.07]}>
          <planeGeometry args={[3.0, 0.56]} />
          <meshStandardMaterial
            color="#2b2520"
            emissive="#f5d59c"
            emissiveIntensity={0.55}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* Overhead ceiling spotlights with atmospheric volumetric light cones (visible inside section & seat views) */}
      {showCeilingFixtures &&
        ceilingSpots.map((sp, i) => (
          <group key={i} position={[sp.x, ceilingY - 0.08, sp.z]}>
            <mesh>
              <cylinderGeometry args={[0.16, 0.22, 0.12, 12]} />
              <meshBasicMaterial color="#fff3dc" />
            </mesh>
            <mesh position={[0, -2.9, 0]} raycast={() => null}>
              <coneGeometry args={[2.1, 5.8, 18, 1, true]} />
              <meshBasicMaterial
                color="#f3e2c8"
                transparent
                opacity={0.028}
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        ))}
    </group>
  );
}

function ZoneHoverOverlays({
  zones,
  level,
  hoveredZoneId,
  onZoneHover,
  onZoneSelect,
}: {
  zones: HallZone[];
  level: ViewLevel;
  hoveredZoneId: string | null;
  onZoneHover: (zone: HallZone | null) => void;
  onZoneSelect: (zone: HallZone) => void;
}) {
  if (level !== 'overview') return null;

  return (
    <group>
      {zones.map((zone) => {
        const w = zone.bounds.maxX - zone.bounds.minX;
        const d = zone.bounds.maxZ - zone.bounds.minZ;
        const cx = zone.bounds.centerX;
        const cz = zone.bounds.centerZ;
        const y = zone.bounds.maxY + 0.95;
        const isHovered = hoveredZoneId === zone.id;

        return (
          <group key={zone.id} position={[cx, y, cz]}>
            {/* Invisible generous hit plane for smooth zone picking in overview */}
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              onPointerMove={(e) => {
                e.stopPropagation();
                if (!isHovered) onZoneHover(zone);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                onZoneHover(null);
                document.body.style.cursor = 'auto';
              }}
              onClick={(e) => {
                e.stopPropagation();
                onZoneSelect(zone);
              }}
            >
              <planeGeometry args={[w, d]} />
              <meshBasicMaterial
                color={zone.isVip ? '#e0a44b' : '#ffffff'}
                transparent
                opacity={isHovered ? 0.12 : 0.015}
                depthWrite={false}
              />
            </mesh>

            {/* Crisp luminous architectural outline border when hovering a zone (matching reference video!) */}
            {isHovered && (
              <group position={[0, 0.04, 0]}>
                <mesh position={[0, 0, -d / 2]}>
                  <boxGeometry args={[w, 0.05, 0.09]} />
                  <meshBasicMaterial color="#fff7e6" />
                </mesh>
                <mesh position={[0, 0, d / 2]}>
                  <boxGeometry args={[w, 0.05, 0.09]} />
                  <meshBasicMaterial color="#fff7e6" />
                </mesh>
                <mesh position={[-w / 2, 0, 0]}>
                  <boxGeometry args={[0.09, 0.05, d]} />
                  <meshBasicMaterial color="#fff7e6" />
                </mesh>
                <mesh position={[w / 2, 0, 0]}>
                  <boxGeometry args={[0.09, 0.05, d]} />
                  <meshBasicMaterial color="#fff7e6" />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

function InstancedSeats({
  layout,
  colsCount,
  seats,
  zones,
  level,
  activeZoneId,
  hoveredZoneId,
  focusedSeatId,
  hoveredSeatId,
  onSeatHover,
  onSeatSelect,
}: {
  layout: HallLayoutConfig;
  colsCount: number;
  seats: SeatWithStatus[];
  zones: HallZone[];
  level: ViewLevel;
  activeZoneId: string | null;
  hoveredZoneId: string | null;
  focusedSeatId: number | null;
  hoveredSeatId: number | null;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onSeatSelect: (seat: SeatWithStatus) => void;
}) {
  const pedestalRef = useRef<THREE.InstancedMesh>(null);
  const cushionRef = useRef<THREE.InstancedMesh>(null);
  const backrestRef = useRef<THREE.InstancedMesh>(null);
  const headrestRef = useRef<THREE.InstancedMesh>(null);
  const armLeftRef = useRef<THREE.InstancedMesh>(null);
  const armRightRef = useRef<THREE.InstancedMesh>(null);

  const transforms = useMemo(
    () =>
      seats.map((seat) =>
        computeSeatTransform(layout, {
          rowIndex: seat.gridY,
          colIndex: seat.gridX,
          totalCols: colsCount,
        })
      ),
    [layout, colsCount, seats]
  );

  const hoveredZoneSeatIds = useMemo(
    () => zones.find((z) => z.id === hoveredZoneId)?.seatIds ?? null,
    [zones, hoveredZoneId]
  );
  const activeZoneSeatIds = useMemo(
    () => zones.find((z) => z.id === activeZoneId)?.seatIds ?? null,
    [zones, activeZoneId]
  );

  const pedestalGeo = useMemo(() => new THREE.CylinderGeometry(0.1, 0.15, 0.22, 10), []);
  const cushionGeo = useMemo(() => createBeveledBoxGeometry(0.62, 0.18, 0.56, 0.08, 0.03), []);
  const backrestGeo = useMemo(() => createBeveledBoxGeometry(0.6, 0.58, 0.15, 0.09, 0.03), []);
  const headrestGeo = useMemo(() => createBeveledBoxGeometry(0.46, 0.2, 0.16, 0.08, 0.035), []);
  const armGeo = useMemo(() => createBeveledBoxGeometry(0.1, 0.3, 0.52, 0.04, 0.02), []);

  const fabricMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0.08 }),
    []
  );
  const headrestMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.12 }),
    []
  );
  const armMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#20222d', roughness: 0.55, metalness: 0.3 }),
    []
  );
  const pedestalMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#15161e', roughness: 0.65, metalness: 0.45 }),
    []
  );

  useEffect(() => {
    return () => {
      pedestalGeo.dispose();
      cushionGeo.dispose();
      backrestGeo.dispose();
      headrestGeo.dispose();
      armGeo.dispose();
      fabricMat.dispose();
      headrestMat.dispose();
      armMat.dispose();
      pedestalMat.dispose();
    };
  }, [pedestalGeo, cushionGeo, backrestGeo, headrestGeo, armGeo, fabricMat, headrestMat, armMat, pedestalMat]);

  useEffect(() => {
    const pedestal = pedestalRef.current;
    const cushion = cushionRef.current;
    const backrest = backrestRef.current;
    const headrest = headrestRef.current;
    const armL = armLeftRef.current;
    const armR = armRightRef.current;
    if (!pedestal || !cushion || !backrest || !headrest || !armL || !armR) return;

    const dummy = new THREE.Object3D();
    const localOffset = new THREE.Vector3();

    seats.forEach((seat, i) => {
      const t = transforms[i];
      const isHovered = level !== 'overview' && seat.id === hoveredSeatId;
      const isFocused = level === 'seat' && seat.id === focusedSeatId;
      const isMine = seat.status === 'mine';
      const inHoveredZone = level === 'overview' && Boolean(hoveredZoneSeatIds?.has(seat.id));
      const inActiveZone = level === 'section' && Boolean(activeZoneSeatIds?.has(seat.id));

      const liftY = isMine ? 0.09 : isHovered ? 0.06 : 0;
      const isVip = seat.seatType === 'vip';
      const widthScale = isVip ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
      const depthScale = isVip ? 1.1 : 1.0;
      const backScale = isVip ? 1.12 : 1.0;

      const palette = getSeatPalette(seat, isHovered, isFocused, inHoveredZone, inActiveZone);

      dummy.position.set(t.x, t.y + 0.2 + liftY * 0.4, t.z + 0.02);
      dummy.rotation.set(0, t.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pedestal.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + 0.34 + liftY, t.z);
      dummy.rotation.set(0.04, t.rotationY, 0);
      dummy.scale.set(widthScale, 1, depthScale);
      dummy.updateMatrix();
      cushion.setMatrixAt(i, dummy.matrix);
      cushion.setColorAt(i, palette.body);

      localOffset.set(0, 0.33 * backScale, 0.25 * depthScale).applyAxisAngle(UP_AXIS, t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(-0.18, t.rotationY, 0);
      dummy.scale.set(widthScale, backScale, 1);
      dummy.updateMatrix();
      backrest.setMatrixAt(i, dummy.matrix);
      backrest.setColorAt(i, palette.body);

      localOffset.set(0, 0.66 * backScale, 0.31 * depthScale).applyAxisAngle(UP_AXIS, t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(-0.12, t.rotationY, 0);
      dummy.scale.set(isVip ? 1.18 : 1.0, isVip ? 1.16 : 0.95, 1);
      dummy.updateMatrix();
      headrest.setMatrixAt(i, dummy.matrix);
      headrest.setColorAt(i, palette.head);

      const armOffset = 0.34 * widthScale;
      localOffset.set(-armOffset, 0.13, 0.02).applyAxisAngle(UP_AXIS, t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(0, t.rotationY, 0);
      dummy.scale.set(isVip ? 1.15 : 1, 1, depthScale);
      dummy.updateMatrix();
      armL.setMatrixAt(i, dummy.matrix);

      localOffset.set(armOffset, 0.13, 0.02).applyAxisAngle(UP_AXIS, t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.updateMatrix();
      armR.setMatrixAt(i, dummy.matrix);
    });

    pedestal.instanceMatrix.needsUpdate = true;
    cushion.instanceMatrix.needsUpdate = true;
    backrest.instanceMatrix.needsUpdate = true;
    headrest.instanceMatrix.needsUpdate = true;
    armL.instanceMatrix.needsUpdate = true;
    armR.instanceMatrix.needsUpdate = true;
    cushion.computeBoundingSphere();
    backrest.computeBoundingSphere();
    headrest.computeBoundingSphere();
    armL.computeBoundingSphere();
    armR.computeBoundingSphere();
    if (cushion.instanceColor) cushion.instanceColor.needsUpdate = true;
    if (backrest.instanceColor) backrest.instanceColor.needsUpdate = true;
    if (headrest.instanceColor) headrest.instanceColor.needsUpdate = true;
  }, [seats, transforms, level, hoveredSeatId, focusedSeatId, hoveredZoneSeatIds, activeZoneSeatIds]);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (level === 'overview') return;
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const seat = seats[e.instanceId];
    if (!seat || seat.id === hoveredSeatId) return;
    onSeatHover(seat);
    document.body.style.cursor = seat.status !== 'disabled' ? 'pointer' : 'not-allowed';
  };

  const handlePointerOut = () => {
    if (level === 'overview') return;
    if (hoveredSeatId !== null) onSeatHover(null);
    document.body.style.cursor = 'auto';
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (level === 'overview') return;
    e.stopPropagation();
    if (e.delta > 6) return;
    if (e.instanceId === undefined) return;
    const seat = seats[e.instanceId];
    if (seat && seat.status !== 'disabled') {
      onSeatSelect(seat);
    }
  };

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  const selectedTransforms = useMemo(
    () =>
      seats
        .map((seat, idx) => ({ seat, transform: transforms[idx] }))
        .filter((item) => item.seat.status === 'mine'),
    [seats, transforms]
  );

  return (
    <group>
      <instancedMesh ref={pedestalRef} args={[pedestalGeo, pedestalMat, seats.length]} />
      <instancedMesh
        ref={cushionRef}
        args={[cushionGeo, fabricMat, seats.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />
      <instancedMesh
        ref={backrestRef}
        args={[backrestGeo, fabricMat, seats.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />
      <instancedMesh
        ref={headrestRef}
        args={[headrestGeo, headrestMat, seats.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />
      <instancedMesh
        ref={armLeftRef}
        args={[armGeo, armMat, seats.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />
      <instancedMesh
        ref={armRightRef}
        args={[armGeo, armMat, seats.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />

      {selectedTransforms.map(({ seat, transform }) => (
        <mesh
          key={`halo-${seat.id}`}
          position={[transform.x, transform.y + 0.13, transform.z]}
          rotation={[-Math.PI / 2, 0, transform.rotationY]}
        >
          <ringGeometry args={[0.36, 0.49, 28]} />
          <meshBasicMaterial color="#ffd07d" transparent opacity={0.92} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

// Smooth cubic ease-in-out cinematic camera flight between Overview -> Section -> 360° Seat POV
function CinematicCameraRig({
  layout,
  rowsCount,
  colsCount,
  level,
  activeZone,
  focusedSeat,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  level: ViewLevel;
  activeZone: HallZone | null;
  focusedSeat: SeatWithStatus | null;
}) {
  const { camera, gl } = useThree();

  const totalWidth = computeHallTotalWidth(layout, colsCount);
  const innerHalfW = totalWidth / 2 + 2.9;
  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const backZ = depthZ + 3.6;
  const maxY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxY + 6.4;
  const screenCenterY = 1.15 + layout.screenHeight / 2;

  const flightStartPos = useRef(new THREE.Vector3(0, ceilingY + 5.8, depthZ * 0.55));
  const flightEndPos = useRef(new THREE.Vector3(0, ceilingY + 5.8, depthZ * 0.55));
  const flightStartTarget = useRef(new THREE.Vector3(0, 1.2, depthZ * 0.25));
  const flightEndTarget = useRef(new THREE.Vector3(0, 1.2, depthZ * 0.25));
  const currentTarget = useRef(new THREE.Vector3(0, 1.2, depthZ * 0.25));
  const flightProgress = useRef(1);
  const flightDuration = useRef(0.95);
  const initialized = useRef(false);

  // Interactive look-around offsets: full 360° yaw in Seat POV, gentle clamped pan/tilt in Section
  const lookYawRef = useRef(0);
  const lookPitchRef = useRef(0);
  const sectionPanXRef = useRef(0);

  useEffect(() => {
    lookYawRef.current = 0;
    lookPitchRef.current = 0;
    sectionPanXRef.current = 0;

    const nextPos = new THREE.Vector3();
    const nextTarget = new THREE.Vector3();

    if (level === 'seat' && focusedSeat) {
      const t = computeSeatTransform(layout, {
        rowIndex: focusedSeat.gridY,
        colIndex: focusedSeat.gridX,
        totalCols: colsCount,
      });
      nextPos.set(t.x, t.y + 1.26, t.z - 0.06);
      nextTarget.set(0, screenCenterY, layout.screenDistanceZ);
      flightDuration.current = 0.85;
    } else if (level === 'section' && activeZone) {
      const b = activeZone.bounds;
      // Stand behind & slightly above the selected zone looking across its seats toward the screen!
      const camX = THREE.MathUtils.clamp(b.centerX * 0.55, -(innerHalfW - 1.2), innerHalfW - 1.2);
      const camY = Math.min(ceilingY - 0.85, b.maxY + 3.4);
      const camZ = Math.min(backZ - 0.7, b.maxZ + 3.6);
      nextPos.set(camX, camY, camZ);
      nextTarget.set(b.centerX * 0.65, b.centerY + 0.6, Math.min(b.minZ - 1.5, b.centerZ - 2.6));
      flightDuration.current = 0.9;
    } else {
      // Level 1 Overview: clean high architectural overview looking straight down into the entire cinema
      // (walls & ceiling use FrontSide so from above they are invisible, revealing the clean glowing interior!)
      nextPos.set(0, ceilingY + 8.5, depthZ * 0.72 + 4.4);
      nextTarget.set(0, maxY * 0.25, depthZ * 0.12 - 0.8);
      flightDuration.current = 0.95;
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
  }, [level, activeZone, focusedSeat, layout, colsCount, innerHalfW, depthZ, backZ, maxY, ceilingY, screenCenterY, camera]);

  // Smooth drag look-around: 360° in Seat POV, gentle bounded look in Section, locked in Overview
  useEffect(() => {
    if (level === 'overview') return;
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

      if (level === 'seat') {
        // Full 360-degree smooth horizontal head turn + generous look up/down inside the cinema!
        lookYawRef.current += dx * 0.0048;
        lookPitchRef.current = THREE.MathUtils.clamp(
          lookPitchRef.current + dy * 0.0036,
          THREE.MathUtils.degToRad(-28),
          THREE.MathUtils.degToRad(48)
        );
      } else if (level === 'section') {
        // Gentle clamped framing shift within the section (never escapes the hall!)
        sectionPanXRef.current = THREE.MathUtils.clamp(
          sectionPanXRef.current - dx * 0.012,
          -2.6,
          2.6
        );
        lookPitchRef.current = THREE.MathUtils.clamp(
          lookPitchRef.current - dy * 0.008,
          -1.4,
          1.6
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
  }, [level, gl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (flightProgress.current < 1) {
      flightProgress.current = Math.min(1, flightProgress.current + dt / flightDuration.current);
      // Cubic ease-in-out for cinema-grade smooth flight
      const p = flightProgress.current;
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

      camera.position.lerpVectors(flightStartPos.current, flightEndPos.current, eased);
      currentTarget.current.lerpVectors(flightStartTarget.current, flightEndTarget.current, eased);
      camera.lookAt(currentTarget.current);
      return;
    }

    if (level === 'seat') {
      // Full 360° look-around anchored at exact seat eye position
      const baseDir = flightEndTarget.current.clone().sub(flightEndPos.current).normalize();
      const baseYaw = Math.atan2(baseDir.x, baseDir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(baseDir.y, -0.95, 0.95));
      const yaw = baseYaw + lookYawRef.current;
      const pitch = THREE.MathUtils.clamp(basePitch + lookPitchRef.current, -1.05, 1.15);

      const lookDir = new THREE.Vector3(
        Math.cos(pitch) * Math.sin(yaw),
        Math.sin(pitch),
        Math.cos(pitch) * Math.cos(yaw)
      );
      currentTarget.current.copy(flightEndPos.current).add(lookDir.multiplyScalar(12));
      camera.position.copy(flightEndPos.current);
      camera.lookAt(currentTarget.current);
    } else if (level === 'section') {
      const targetCamX = THREE.MathUtils.clamp(
        flightEndPos.current.x + sectionPanXRef.current,
        -(innerHalfW - 0.95),
        innerHalfW - 0.95
      );
      const targetPos = new THREE.Vector3(targetCamX, flightEndPos.current.y, flightEndPos.current.z);
      const lookTarget = new THREE.Vector3(
        flightEndTarget.current.x + sectionPanXRef.current * 0.55,
        flightEndTarget.current.y + lookPitchRef.current,
        flightEndTarget.current.z
      );
      camera.position.lerp(targetPos, Math.min(1, dt * 8));
      currentTarget.current.lerp(lookTarget, Math.min(1, dt * 8));
      camera.lookAt(currentTarget.current);
    } else {
      camera.position.copy(flightEndPos.current);
      camera.lookAt(flightEndTarget.current);
    }
  });

  return null;
}

export function TheaterScene3D({
  layout,
  rowsCount,
  colsCount,
  hallName,
  movieTitle,
  seats,
  zones,
  level,
  activeZoneId,
  focusedSeatId,
  hoveredZoneId,
  onZoneHover,
  onZoneSelect,
  onSeatHover,
  onSeatSelect,
  onContextLost,
}: TheaterScene3DProps) {
  const [hoveredSeatId, setHoveredSeatId] = useState<number | null>(null);

  const activeZone = useMemo(
    () => (activeZoneId ? zones.find((z) => z.id === activeZoneId) ?? null : null),
    [activeZoneId, zones]
  );

  const focusedSeat = useMemo(
    () => (focusedSeatId ? seats.find((s) => s.id === focusedSeatId) ?? null : null),
    [focusedSeatId, seats]
  );

  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxStepY + 6.4;

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 56, near: 0.1, far: 85 }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping }}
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
      <fog attach="fog" args={['#08090d', 28, 66]} />

      <ambientLight intensity={0.62} color="#dcd6cc" />
      <hemisphereLight args={['#f5ebd8', '#151824', 0.6]} />
      <directionalLight position={[6, 15, 10]} intensity={0.9} color="#fff5e6" />
      <directionalLight position={[-7, 12, -3]} intensity={0.45} color="#9db8e0" />

      <StageAndScreen layout={layout} movieTitle={movieTitle} ceilingY={ceilingY} />
      <ArchitecturalInterior
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        hallName={hallName}
        movieTitle={movieTitle}
        showCeilingFixtures={level !== 'overview'}
      />
      <InstancedSeats
        layout={layout}
        colsCount={colsCount}
        seats={seats}
        zones={zones}
        level={level}
        activeZoneId={activeZoneId}
        hoveredZoneId={hoveredZoneId}
        focusedSeatId={focusedSeatId}
        hoveredSeatId={hoveredSeatId}
        onSeatHover={(seat) => {
          setHoveredSeatId(seat?.id ?? null);
          onSeatHover(seat);
        }}
        onSeatSelect={onSeatSelect}
      />
      <ZoneHoverOverlays
        zones={zones}
        level={level}
        hoveredZoneId={hoveredZoneId}
        onZoneHover={onZoneHover}
        onZoneSelect={onZoneSelect}
      />
      <CinematicCameraRig
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        level={level}
        activeZone={activeZone}
        focusedSeat={focusedSeat}
      />
    </Canvas>
  );
}
