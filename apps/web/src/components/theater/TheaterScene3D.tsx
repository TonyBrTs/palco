import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  computeHallTotalWidth,
  computeSeatTransform,
  type HallLayoutConfig,
  type SeatWithStatus,
} from '@palco/shared';

export type CameraPreset = 'panoramic' | 'aerial' | 'vip' | 'front';

interface TheaterScene3DProps {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  movieTitle: string;
  seats: SeatWithStatus[];
  cameraPreset: CameraPreset;
  povSeatId: number | null;
  onSeatClick: (seat: SeatWithStatus) => void;
  onSeatHover: (seat: SeatWithStatus | null) => void;
  onContextLost?: () => void;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

const SEAT_COLORS = {
  standard: new THREE.Color('#3f4d66'),
  standardHover: new THREE.Color('#61779e'),
  vip: new THREE.Color('#8f2b42'),
  vipHover: new THREE.Color('#ba3d5a'),
  accessible: new THREE.Color('#2f85d4'),
  accessibleHover: new THREE.Color('#57abf7'),
  mine: new THREE.Color('#efb252'),
  mineHover: new THREE.Color('#ffd07d'),
  held: new THREE.Color('#755f3b'),
  sold: new THREE.Color('#21232d'),
  disabled: new THREE.Color('#15161c'),
};

const HEADREST_COLORS = {
  standard: new THREE.Color('#4d5d7a'),
  vip: new THREE.Color('#b53b57'),
  accessible: new THREE.Color('#479ae6'),
  mine: new THREE.Color('#ffd280'),
  held: new THREE.Color('#856d45'),
  sold: new THREE.Color('#272935'),
  disabled: new THREE.Color('#17181f'),
};

function getSeatColor(seat: SeatWithStatus, hovered: boolean): THREE.Color {
  if (seat.status === 'mine') return hovered ? SEAT_COLORS.mineHover : SEAT_COLORS.mine;
  if (seat.status === 'held') return SEAT_COLORS.held;
  if (seat.status === 'sold') return SEAT_COLORS.sold;
  if (seat.status === 'disabled') return SEAT_COLORS.disabled;

  if (seat.seatType === 'vip') return hovered ? SEAT_COLORS.vipHover : SEAT_COLORS.vip;
  if (seat.seatType === 'accessible') return hovered ? SEAT_COLORS.accessibleHover : SEAT_COLORS.accessible;
  return hovered ? SEAT_COLORS.standardHover : SEAT_COLORS.standard;
}

function getHeadrestColor(seat: SeatWithStatus): THREE.Color {
  if (seat.status === 'mine') return HEADREST_COLORS.mine;
  if (seat.status === 'held') return HEADREST_COLORS.held;
  if (seat.status === 'sold') return HEADREST_COLORS.sold;
  if (seat.status === 'disabled') return HEADREST_COLORS.disabled;
  if (seat.seatType === 'vip') return HEADREST_COLORS.vip;
  if (seat.seatType === 'accessible') return HEADREST_COLORS.accessible;
  return HEADREST_COLORS.standard;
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
  bevelSize = 0.035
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

function drawAnimatedScreenFrame(
  ctx: CanvasRenderingContext2D,
  movieTitle: string,
  t: number
): void {
  const w = 1024;
  const h = 512;

  // Shifting cinematic ambient projection glow
  const cx = 512 + Math.sin(t * 0.45) * 110;
  const cy = 235 + Math.cos(t * 0.35) * 30;
  const grad = ctx.createRadialGradient(cx, cy, 40, 512, 256, 580);
  grad.addColorStop(0, '#fcf4e6');
  grad.addColorStop(0.35, '#dfca9f');
  grad.addColorStop(0.72, '#69573f');
  grad.addColorStop(1, '#1c1917');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle moving anamorphic light streaks
  ctx.save();
  ctx.globalAlpha = 0.14;
  const streakGrad = ctx.createLinearGradient(0, 0, w, h);
  streakGrad.addColorStop(0, 'rgba(255,245,220,0)');
  streakGrad.addColorStop(0.5 + Math.sin(t * 0.6) * 0.12, 'rgba(255,235,190,0.9)');
  streakGrad.addColorStop(1, 'rgba(255,245,220,0)');
  ctx.fillStyle = streakGrad;
  ctx.fillRect(0, 120, w, 272);
  ctx.restore();

  // Cinema scope letterbox bars
  ctx.fillStyle = '#09090c';
  ctx.fillRect(0, 0, w, 40);
  ctx.fillRect(0, h - 40, w, 40);

  // Subtle framing hairline
  ctx.strokeStyle = 'rgba(18, 16, 12, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 64, w - 96, h - 128);

  ctx.fillStyle = 'rgba(22, 18, 13, 0.68)';
  ctx.font = '600 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PALCO  ·  PROYECCIÓN DIGITAL', 512, 212);

  ctx.fillStyle = '#120f0b';
  ctx.font = '700 46px Georgia, serif';
  const clippedTitle = movieTitle.length > 34 ? `${movieTitle.slice(0, 32)}...` : movieTitle;
  ctx.fillText(clippedTitle, 512, 276);
}

function ProjectionScreen({ layout, movieTitle }: { layout: HallLayoutConfig; movieTitle: string }) {
  const { canvas, ctx, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const context = c.getContext('2d');
    if (context) {
      drawAnimatedScreenFrame(context, movieTitle, 0);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return { canvas: c, ctx: context, texture: tex };
  }, [movieTitle]);

  const lightRef = useRef<THREE.PointLight>(null);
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
    if (lightRef.current) {
      lightRef.current.intensity = 24 + Math.sin(t * 0.9) * 2.4;
    }
    // Redraw animated projection canvas smoothly (~12fps) for lively modern cinema light without GPU churn
    if (ctx && t - lastDrawRef.current > 0.085) {
      lastDrawRef.current = t;
      drawAnimatedScreenFrame(ctx, movieTitle, t);
      texture.needsUpdate = true;
    }
  });

  const screenCenterY = 1.05 + layout.screenHeight / 2;

  return (
    <group position={[0, screenCenterY, layout.screenDistanceZ]}>
      {/* Architectural dark velvet acoustic baffle behind screen */}
      <mesh position={[0, 0, -0.18]}>
        <boxGeometry args={[layout.screenWidth + 2.4, layout.screenHeight + 1.5, 0.12]} />
        <meshStandardMaterial color="#09090c" roughness={0.95} />
      </mesh>

      {/* Subtle warm ambient backlight strip framing the screen */}
      <mesh position={[0, 0, -0.1]}>
        <boxGeometry args={[layout.screenWidth + 0.95, layout.screenHeight + 0.85, 0.04]} />
        <meshStandardMaterial
          color="#d9a14a"
          emissive="#e0a44b"
          emissiveIntensity={0.45}
          roughness={0.5}
        />
      </mesh>

      {/* Matte black velvet screen masking border */}
      <mesh position={[0, 0, -0.06]}>
        <boxGeometry args={[layout.screenWidth + 0.65, layout.screenHeight + 0.55, 0.1]} />
        <meshStandardMaterial color="#070709" roughness={0.95} />
      </mesh>

      {/* Illuminated projection surface */}
      <mesh>
        <planeGeometry args={[layout.screenWidth, layout.screenHeight]} />
        <meshStandardMaterial
          map={texture}
          emissive="#f0dec0"
          emissiveMap={texture}
          emissiveIntensity={0.72}
          roughness={0.32}
        />
      </mesh>

      {/* Sleek low stage lip beneath the screen */}
      <mesh position={[0, -layout.screenHeight / 2 - 0.65, 0.65]}>
        <boxGeometry args={[layout.screenWidth + 1.6, 0.32, 1.35]} />
        <meshStandardMaterial color="#131319" roughness={0.85} />
      </mesh>
      <mesh position={[0, -layout.screenHeight / 2 - 0.48, 1.33]}>
        <boxGeometry args={[layout.screenWidth + 1.4, 0.025, 0.03]} />
        <meshStandardMaterial color="#e0a44b" emissive="#e0a44b" emissiveIntensity={0.7} />
      </mesh>

      {/* Warm cinema bounce illumination onto the auditorium */}
      <pointLight
        ref={lightRef}
        position={[0, 0.6, 3.2]}
        color="#f5e1c2"
        intensity={24}
        distance={36}
        decay={1.55}
      />
    </group>
  );
}

function createRowPlaqueTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#15151c';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#b5843c';
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, 108, 108);
    ctx.fillStyle = '#f0b95c';
    ctx.font = '700 66px ui-monospace, monospace';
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

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <mesh position={position} rotation={[-Math.PI / 2.2, 0, 0]}>
      <planeGeometry args={[0.44, 0.44]} />
      <meshStandardMaterial
        map={texture}
        emissive="#e8ae52"
        emissiveMap={texture}
        emissiveIntensity={0.48}
        roughness={0.55}
      />
    </mesh>
  );
}

function AcousticWallDetails({
  innerHalfW,
  frontZ,
  backZ,
  ceilingY,
  screenCenterY,
  screenDistanceZ,
}: {
  innerHalfW: number;
  frontZ: number;
  backZ: number;
  ceilingY: number;
  screenCenterY: number;
  screenDistanceZ: number;
}) {
  const ribMeshRef = useRef<THREE.InstancedMesh>(null);
  const sconceMeshRef = useRef<THREE.InstancedMesh>(null);
  const speakerMeshRef = useRef<THREE.InstancedMesh>(null);

  const depth = backZ - frontZ;
  const ribCountPerSide = Math.max(10, Math.floor(depth / 0.65));
  const totalRibs = ribCountPerSide * 2;
  const bayCountPerSide = 5;
  const totalBays = bayCountPerSide * 2;

  const ribGeo = useMemo(() => new THREE.BoxGeometry(0.12, ceilingY - 0.6, 0.16), [ceilingY]);
  const ribMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1b1c24', roughness: 0.78, metalness: 0.12 }),
    []
  );

  const sconceGeo = useMemo(() => new THREE.BoxGeometry(0.05, 2.2, 0.06), []);
  const sconceMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f2bd66',
        emissive: '#e0a44b',
        emissiveIntensity: 1.35,
        roughness: 0.3,
      }),
    []
  );

  const speakerGeo = useMemo(() => new THREE.BoxGeometry(0.32, 0.56, 0.42), []);
  const speakerMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#111217', roughness: 0.65, metalness: 0.3 }),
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
          const z = frontZ + 1.0 + (i / (ribCountPerSide - 1)) * (depth - 2.0);
          dummy.position.set(side * (innerHalfW - 0.07), ceilingY / 2 - 0.2, z);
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
          const frac = (i + 0.6) / bayCountPerSide;
          const z = frontZ + 1.5 + frac * (depth - 3.0);
          const yBase = 2.4 + frac * 1.9;

          // Recessed architectural vertical LED wall sconce
          dummy.position.set(side * (innerHalfW - 0.14), yBase, z);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          sconceMeshRef.current.setMatrixAt(idx, dummy.matrix);

          // Wall-mounted surround cinema speaker angled slightly toward seating bowl
          dummy.position.set(side * (innerHalfW - 0.22), yBase + 1.65, z);
          dummy.rotation.set(0, 0, side * 0.18);
          dummy.updateMatrix();
          speakerMeshRef.current.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }
      sconceMeshRef.current.instanceMatrix.needsUpdate = true;
      speakerMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [innerHalfW, frontZ, depth, ceilingY, ribCountPerSide]);

  // Subtle translucent projector beam from rear booth window toward screen
  const boothY = ceilingY - 1.35;
  const boothZ = backZ - 0.12;
  const beamMidZ = (boothZ + screenDistanceZ) / 2;
  const beamMidY = (boothY + screenCenterY) / 2;
  const beamLength = Math.hypot(boothZ - screenDistanceZ, boothY - screenCenterY);
  const beamTilt = Math.atan2(boothY - screenCenterY, boothZ - screenDistanceZ);

  return (
    <group>
      <instancedMesh ref={ribMeshRef} args={[ribGeo, ribMat, totalRibs]} />
      <instancedMesh ref={sconceMeshRef} args={[sconceGeo, sconceMat, totalBays]} />
      <instancedMesh ref={speakerMeshRef} args={[speakerGeo, speakerMat, totalBays]} />

      {/* Rear projection booth glass window */}
      <group position={[0, boothY, boothZ]}>
        <mesh>
          <boxGeometry args={[3.4, 0.85, 0.14]} />
          <meshStandardMaterial color="#0b0c10" roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0, -0.08]}>
          <planeGeometry args={[3.0, 0.56]} />
          <meshStandardMaterial
            color="#2b2620"
            emissive="#f5d59c"
            emissiveIntensity={0.45}
            roughness={0.2}
            metalness={0.6}
          />
        </mesh>
        {/* Projector lens glint */}
        <mesh position={[0, 0, -0.1]}>
          <circleGeometry args={[0.14, 18]} />
          <meshBasicMaterial color="#fff1d1" />
        </mesh>
      </group>

      {/* Soft volumetric projector light cone */}
      <mesh
        position={[0, beamMidY, beamMidZ]}
        rotation={[Math.PI / 2 - beamTilt, 0, 0]}
      >
        <coneGeometry args={[2.6, beamLength * 0.92, 24, 1, true]} />
        <meshBasicMaterial
          color="#f7dfb3"
          transparent
          opacity={0.032}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

function HallArchitecture({
  layout,
  rowsCount,
  colsCount,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
}) {
  const totalWidth = computeHallTotalWidth(layout, colsCount);
  const innerHalfW = totalWidth / 2 + 2.8;
  const hallWidth = innerHalfW * 2;
  const backZ = (rowsCount - 1) * layout.rowSpacing + 3.4;
  const frontZ = layout.screenDistanceZ - 0.45;
  const hallDepth = backZ - frontZ;
  const centerZ = (frontZ + backZ) / 2;
  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxStepY + 5.8;
  const screenCenterY = 1.05 + layout.screenHeight / 2;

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

  const tierDepth = layout.curveAngleDeg > 0 ? layout.rowSpacing + 0.9 : layout.rowSpacing + 0.08;
  const tierOffsetZ = layout.curveAngleDeg > 0 ? -0.35 : 0;

  return (
    <group>
      {/* Carpeted main floor */}
      <mesh position={[0, -0.2, centerZ]} receiveShadow>
        <boxGeometry args={[hallWidth, 0.35, hallDepth]} />
        <meshStandardMaterial color="#121218" roughness={0.94} />
      </mesh>

      {/* Stepped raked seating tiers + illuminated step nosing + offline row plaques */}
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
              <boxGeometry args={[hallWidth - 0.4, stepHeight, tierDepth]} />
              <meshStandardMaterial
                color={rowIndex % 2 === 0 ? '#181820' : '#1d1e27'}
                roughness={0.88}
              />
            </mesh>

            {/* Warm brass LED step nosing */}
            <mesh position={[0, y + 0.095, z + tierOffsetZ - tierDepth / 2 + 0.02]}>
              <boxGeometry args={[hallWidth - 1.2, 0.022, 0.03]} />
              <meshStandardMaterial color="#a67b38" emissive="#e0a44b" emissiveIntensity={0.55} />
            </mesh>

            <RowMarkerPlaque label={label} position={[leftEdge.x - 1.05, y + 0.14, leftEdge.z]} />
            <RowMarkerPlaque label={label} position={[rightEdge.x + 1.05, y + 0.14, rightEdge.z]} />
          </group>
        );
      })}

      {/* Rear mezzanine walkway behind last row */}
      <mesh position={[0, maxStepY / 2 - 0.02, backZ - 1.15]}>
        <boxGeometry args={[hallWidth - 0.2, maxStepY + 0.28, 2.3]} />
        <meshStandardMaterial color="#16171e" roughness={0.92} />
      </mesh>

      {/* Per-row glowing brass aisle floor guides */}
      {aisleStrips.map((strip) => (
        <mesh
          key={strip.key}
          position={[strip.x, strip.y, strip.z]}
          rotation={[0, strip.rotationY, 0]}
        >
          <boxGeometry args={[0.075, 0.02, layout.rowSpacing * 0.72]} />
          <meshStandardMaterial color="#f0b65a" emissive="#e0a44b" emissiveIntensity={1.0} />
        </mesh>
      ))}

      {/* Full enclosed dark architectural interior walls (camera always stays strictly inside) */}
      <mesh position={[0, ceilingY / 2 - 0.2, frontZ]}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#0e0f14" roughness={0.95} />
      </mesh>
      <mesh position={[0, ceilingY / 2 - 0.2, backZ]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[hallWidth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#13141b" roughness={0.94} />
      </mesh>
      <mesh position={[-innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#13141c" roughness={0.94} />
      </mesh>
      <mesh position={[innerHalfW, ceilingY / 2 - 0.2, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth, ceilingY + 0.6]} />
        <meshStandardMaterial color="#13141c" roughness={0.94} />
      </mesh>

      {/* Architectural ceiling + recessed acoustic baffle clouds with indirect warm cove strips */}
      <mesh position={[0, ceilingY, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[hallWidth, hallDepth]} />
        <meshStandardMaterial color="#0c0d11" roughness={0.95} />
      </mesh>
      {[0.2, 0.45, 0.7].map((frac, idx) => {
        const baffleZ = frontZ + frac * hallDepth;
        return (
          <group key={idx} position={[0, ceilingY - 0.26, baffleZ]}>
            <mesh>
              <boxGeometry args={[hallWidth - 2.6, 0.16, 1.8]} />
              <meshStandardMaterial color="#15161e" roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.09, -0.88]}>
              <boxGeometry args={[hallWidth - 3.0, 0.025, 0.05]} />
              <meshStandardMaterial color="#e0a44b" emissive="#e0a44b" emissiveIntensity={0.65} />
            </mesh>
          </group>
        );
      })}

      <AcousticWallDetails
        innerHalfW={innerHalfW}
        frontZ={frontZ}
        backZ={backZ}
        ceilingY={ceilingY}
        screenCenterY={screenCenterY}
        screenDistanceZ={layout.screenDistanceZ}
      />
    </group>
  );
}

function InstancedSeats({
  layout,
  colsCount,
  seats,
  hoveredSeatId,
  onHoverChange,
  onSeatClick,
}: {
  layout: HallLayoutConfig;
  colsCount: number;
  seats: SeatWithStatus[];
  hoveredSeatId: number | null;
  onHoverChange: (seat: SeatWithStatus | null) => void;
  onSeatClick: (seat: SeatWithStatus) => void;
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

  // Sculpted beveled modern cinema recliner geometries
  const pedestalGeo = useMemo(() => new THREE.CylinderGeometry(0.11, 0.16, 0.22, 10), []);
  const cushionGeo = useMemo(() => createBeveledBoxGeometry(0.62, 0.18, 0.56, 0.08, 0.03), []);
  const backrestGeo = useMemo(() => createBeveledBoxGeometry(0.6, 0.58, 0.15, 0.09, 0.03), []);
  const headrestGeo = useMemo(() => createBeveledBoxGeometry(0.46, 0.2, 0.16, 0.08, 0.035), []);
  const armGeo = useMemo(() => createBeveledBoxGeometry(0.1, 0.3, 0.52, 0.04, 0.02), []);

  const fabricMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.52, metalness: 0.08 }),
    []
  );
  const headrestMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0.12 }),
    []
  );
  const armMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#242530', roughness: 0.58, metalness: 0.28 }),
    []
  );
  const pedestalMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#17181f', roughness: 0.65, metalness: 0.45 }),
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
      const isHovered = seat.id === hoveredSeatId;
      const isMine = seat.status === 'mine';
      const liftY = isMine ? 0.09 : isHovered && (seat.status === 'available' || isMine) ? 0.045 : 0;
      const isVip = seat.seatType === 'vip';
      const widthScale = isVip ? 1.15 : seat.seatType === 'accessible' ? 0.94 : 1.0;
      const depthScale = isVip ? 1.1 : 1.0;
      const backScale = isVip ? 1.12 : 1.0;

      const color = getSeatColor(seat, isHovered);
      const headColor = getHeadrestColor(seat);

      // Metallic floor pedestal
      dummy.position.set(t.x, t.y + 0.2 + liftY * 0.4, t.z + 0.02);
      dummy.rotation.set(0, t.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pedestal.setMatrixAt(i, dummy.matrix);

      // Contoured cushion
      dummy.position.set(t.x, t.y + 0.34 + liftY, t.z);
      dummy.rotation.set(0.04, t.rotationY, 0);
      dummy.scale.set(widthScale, 1, depthScale);
      dummy.updateMatrix();
      cushion.setMatrixAt(i, dummy.matrix);
      cushion.setColorAt(i, color);

      // Reclined sculpted backrest
      localOffset.set(0, 0.33 * backScale, 0.25 * depthScale).applyAxisAngle(UP_AXIS, t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(-0.18, t.rotationY, 0);
      dummy.scale.set(widthScale, backScale, 1);
      dummy.updateMatrix();
      backrest.setMatrixAt(i, dummy.matrix);
      backrest.setColorAt(i, color);

      // Plush headrest bolster
      localOffset
        .set(0, 0.66 * backScale, 0.31 * depthScale)
        .applyAxisAngle(UP_AXIS, t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.34 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(-0.12, t.rotationY, 0);
      dummy.scale.set(isVip ? 1.18 : 1.0, isVip ? 1.16 : 0.95, 1);
      dummy.updateMatrix();
      headrest.setMatrixAt(i, dummy.matrix);
      headrest.setColorAt(i, headColor);

      // Left & right padded armrests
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
    if (cushion.instanceColor) cushion.instanceColor.needsUpdate = true;
    if (backrest.instanceColor) backrest.instanceColor.needsUpdate = true;
    if (headrest.instanceColor) headrest.instanceColor.needsUpdate = true;
  }, [seats, transforms, hoveredSeatId]);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const seat = seats[e.instanceId];
    if (!seat || seat.id === hoveredSeatId) return;
    onHoverChange(seat);
    const clickable = seat.status === 'available' || seat.status === 'mine';
    document.body.style.cursor = clickable ? 'pointer' : 'not-allowed';
  };

  const handlePointerOut = () => {
    if (hoveredSeatId !== null) {
      onHoverChange(null);
    }
    document.body.style.cursor = 'auto';
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 5) return;
    if (e.instanceId === undefined) return;
    const seat = seats[e.instanceId];
    if (seat) {
      onSeatClick(seat);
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
      <instancedMesh ref={armLeftRef} args={[armGeo, armMat, seats.length]} />
      <instancedMesh ref={armRightRef} args={[armGeo, armMat, seats.length]} />

      {/* Golden floor selection halo + subtle overhead beacon for buyer's chosen seats */}
      {selectedTransforms.map(({ seat, transform }) => (
        <group key={`halo-${seat.id}`}>
          <mesh
            position={[transform.x, transform.y + 0.13, transform.z]}
            rotation={[-Math.PI / 2, 0, transform.rotationY]}
          >
            <ringGeometry args={[0.36, 0.49, 28]} />
            <meshBasicMaterial color="#ffd07d" transparent opacity={0.9} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CameraController({
  layout,
  rowsCount,
  colsCount,
  cameraPreset,
  povSeat,
}: {
  layout: HallLayoutConfig;
  rowsCount: number;
  colsCount: number;
  cameraPreset: CameraPreset;
  povSeat: SeatWithStatus | null;
}) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const desiredPos = useRef(new THREE.Vector3(0, 5.8, 11.2));
  const desiredTarget = useRef(new THREE.Vector3(0, 2.5, -2.5));
  const isTransitioning = useRef(true);

  const povYawRef = useRef(0);
  const povPitchRef = useRef(0);
  const povBaseLookRef = useRef(new THREE.Vector3(0, 4.0, layout.screenDistanceZ));
  const povEyePosRef = useRef(new THREE.Vector3(0, 2, 2));

  const totalWidth = computeHallTotalWidth(layout, colsCount);
  const innerHalfW = totalWidth / 2 + 2.8;
  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const backZ = depthZ + 3.4;
  const maxY = (rowsCount - 1) * layout.rowElevationStep;
  const ceilingY = maxY + 5.8;
  const screenCenterY = 1.05 + layout.screenHeight / 2;

  // Hard interior envelope bounds: camera can NEVER exit the hall or expose the outer box
  const bounds = useMemo(
    () => ({
      minX: -(innerHalfW - 0.85),
      maxX: innerHalfW - 0.85,
      minY: 1.15,
      maxY: ceilingY - 0.65,
      minZ: layout.screenDistanceZ + 1.6,
      maxZ: backZ - 0.75,
    }),
    [innerHalfW, ceilingY, layout.screenDistanceZ, backZ]
  );

  // Per-preset tight orbital constraints so movement feels guided, smooth and never breaks frame
  const presetLimits = useMemo(() => {
    switch (cameraPreset) {
      case 'aerial':
        return { minDist: 5.0, maxDist: 10.5, minPolar: 0.22, maxPolar: 1.05, minAz: -0.75, maxAz: 0.75 };
      case 'vip':
        return { minDist: 3.5, maxDist: 7.5, minPolar: 0.9, maxPolar: 1.48, minAz: -0.55, maxAz: 0.55 };
      case 'front':
        return { minDist: 5.0, maxDist: 11.0, minPolar: 0.82, maxPolar: 1.45, minAz: -Math.PI, maxAz: Math.PI };
      case 'panoramic':
      default:
        return { minDist: 5.5, maxDist: 11.8, minPolar: 0.78, maxPolar: 1.44, minAz: -0.62, maxAz: 0.62 };
    }
  }, [cameraPreset]);

  useEffect(() => {
    povYawRef.current = 0;
    povPitchRef.current = 0;

    if (povSeat) {
      const t = computeSeatTransform(layout, {
        rowIndex: povSeat.gridY,
        colIndex: povSeat.gridX,
        totalCols: colsCount,
      });
      povEyePosRef.current.set(t.x, t.y + 1.24, t.z - 0.08);
      povBaseLookRef.current.set(0, screenCenterY, layout.screenDistanceZ);
      desiredPos.current.copy(povEyePosRef.current);
      desiredTarget.current.copy(povBaseLookRef.current);
    } else if (cameraPreset === 'aerial') {
      // High interior vantage right below the acoustic baffles for effortless 3D seat picking
      desiredPos.current.set(0, ceilingY - 0.85, depthZ * 0.82 + 1.2);
      desiredTarget.current.set(0, maxY * 0.35, depthZ * 0.38);
    } else if (cameraPreset === 'vip') {
      // Focused view highlighting the plush VIP tier and screen framing
      const vipRowY = Math.max(0, rowsCount - 2) * layout.rowElevationStep;
      const vipRowZ = Math.max(0, rowsCount - 2) * layout.rowSpacing;
      desiredPos.current.set(3.2, vipRowY + 2.35, Math.min(bounds.maxZ - 0.2, vipRowZ + 2.5));
      desiredTarget.current.set(0, vipRowY + 0.9, vipRowZ - 3.6);
    } else if (cameraPreset === 'front') {
      // Looking from the stage apron up the full stadium seating
      desiredPos.current.set(0, 3.8, layout.screenDistanceZ + 2.5);
      desiredTarget.current.set(0, maxY * 0.52 + 0.6, depthZ * 0.56);
    } else {
      // Panorámica: warm mezzanine interior view looking across every row straight at the screen
      desiredPos.current.set(3.8, maxY + 3.8, bounds.maxZ - 0.25);
      desiredTarget.current.set(0, screenCenterY - 0.8, layout.screenDistanceZ + 4.4);
    }

    // Clamp target pose strictly inside interior bounds as well
    desiredPos.current.x = THREE.MathUtils.clamp(desiredPos.current.x, bounds.minX, bounds.maxX);
    desiredPos.current.y = THREE.MathUtils.clamp(desiredPos.current.y, bounds.minY, bounds.maxY);
    desiredPos.current.z = THREE.MathUtils.clamp(desiredPos.current.z, bounds.minZ, bounds.maxZ);
    isTransitioning.current = true;
  }, [layout, rowsCount, colsCount, cameraPreset, povSeat, depthZ, maxY, ceilingY, screenCenterY, bounds]);

  // Clamped in-place head-turn drag listener while in Seat POV mode
  useEffect(() => {
    if (!povSeat) return;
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
      const maxYaw = THREE.MathUtils.degToRad(34);
      const maxPitch = THREE.MathUtils.degToRad(18);
      povYawRef.current = THREE.MathUtils.clamp(povYawRef.current - dx * 0.004, -maxYaw, maxYaw);
      povPitchRef.current = THREE.MathUtils.clamp(povPitchRef.current - dy * 0.003, -maxPitch, maxPitch);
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
  }, [povSeat, gl]);

  useFrame((_, delta) => {
    const step = Math.min(1, delta * 5.2);

    if (povSeat) {
      camera.position.lerp(povEyePosRef.current, step);
      const baseDir = povBaseLookRef.current.clone().sub(povEyePosRef.current).normalize();
      const baseYaw = Math.atan2(baseDir.x, baseDir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(baseDir.y, -0.95, 0.95));
      const yaw = baseYaw + povYawRef.current;
      const pitch = THREE.MathUtils.clamp(basePitch + povPitchRef.current, -0.75, 0.75);

      const lookDir = new THREE.Vector3(
        Math.cos(pitch) * Math.sin(yaw),
        Math.sin(pitch),
        Math.cos(pitch) * Math.cos(yaw)
      );
      const lookPoint = camera.position.clone().add(lookDir.multiplyScalar(10));
      camera.lookAt(lookPoint);
      return;
    }

    const controls = controlsRef.current;
    if (!controls) return;

    if (isTransitioning.current) {
      camera.position.lerp(desiredPos.current, step);
      controls.target.lerp(desiredTarget.current, step);
      controls.update();

      if (
        camera.position.distanceTo(desiredPos.current) < 0.04 &&
        controls.target.distanceTo(desiredTarget.current) < 0.04
      ) {
        camera.position.copy(desiredPos.current);
        controls.target.copy(desiredTarget.current);
        controls.update();
        isTransitioning.current = false;
      }
    }

    // Hard interior containment every frame: zooming or dragging can NEVER leave the room
    const clampedX = THREE.MathUtils.clamp(camera.position.x, bounds.minX, bounds.maxX);
    const clampedY = THREE.MathUtils.clamp(camera.position.y, bounds.minY, bounds.maxY);
    const clampedZ = THREE.MathUtils.clamp(camera.position.z, bounds.minZ, bounds.maxZ);
    if (
      clampedX !== camera.position.x ||
      clampedY !== camera.position.y ||
      clampedZ !== camera.position.z
    ) {
      camera.position.set(clampedX, clampedY, clampedZ);
      controls.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!povSeat}
      enableDamping
      dampingFactor={0.09}
      enablePan={false}
      rotateSpeed={0.55}
      zoomSpeed={0.65}
      minDistance={presetLimits.minDist}
      maxDistance={presetLimits.maxDist}
      minPolarAngle={presetLimits.minPolar}
      maxPolarAngle={presetLimits.maxPolar}
      minAzimuthAngle={presetLimits.minAz}
      maxAzimuthAngle={presetLimits.maxAz}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}

export function TheaterScene3D({
  layout,
  rowsCount,
  colsCount,
  movieTitle,
  seats,
  cameraPreset,
  povSeatId,
  onSeatClick,
  onSeatHover,
  onContextLost,
}: TheaterScene3DProps) {
  const [hoveredSeatId, setHoveredSeatId] = useState<number | null>(null);

  const povSeat = useMemo(
    () => (povSeatId ? seats.find((s) => s.id === povSeatId) ?? null : null),
    [povSeatId, seats]
  );

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 54, near: 0.1, far: 65, position: [3.8, 6.2, 12.2] }}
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
      <color attach="background" args={['#09090d']} />
      <fog attach="fog" args={['#09090d', 22, 46]} />

      <ambientLight intensity={0.62} color="#dcd5c8" />
      <hemisphereLight args={['#f5e8d4', '#161822', 0.58]} />
      <directionalLight position={[5, 11, 8]} intensity={0.95} color="#fff5e3" />
      <directionalLight position={[-6, 9, -2]} intensity={0.45} color="#9db8de" />

      <ProjectionScreen layout={layout} movieTitle={movieTitle} />
      <HallArchitecture layout={layout} rowsCount={rowsCount} colsCount={colsCount} />
      <InstancedSeats
        layout={layout}
        colsCount={colsCount}
        seats={seats}
        hoveredSeatId={hoveredSeatId}
        onHoverChange={(seat) => {
          setHoveredSeatId(seat?.id ?? null);
          onSeatHover(seat);
        }}
        onSeatClick={onSeatClick}
      />
      <CameraController
        layout={layout}
        rowsCount={rowsCount}
        colsCount={colsCount}
        cameraPreset={cameraPreset}
        povSeat={povSeat}
      />
    </Canvas>
  );
}
