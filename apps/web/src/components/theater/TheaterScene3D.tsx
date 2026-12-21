import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  computeHallTotalWidth,
  computeSeatTransform,
  type HallLayoutConfig,
  type SeatWithStatus,
} from '@palco/shared';

export type CameraPreset = 'overview' | 'front' | 'back';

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
}

const SEAT_COLORS = {
  standard: new THREE.Color('#3a4150'),
  standardHover: new THREE.Color('#5a657d'),
  vip: new THREE.Color('#7c2d3e'),
  vipHover: new THREE.Color('#a83f56'),
  accessible: new THREE.Color('#3882c4'),
  accessibleHover: new THREE.Color('#5aa6ea'),
  mine: new THREE.Color('#e0a44b'),
  mineHover: new THREE.Color('#f0be6e'),
  held: new THREE.Color('#6b5839'),
  sold: new THREE.Color('#1f2026'),
  disabled: new THREE.Color('#141418'),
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

function createScreenTexture(movieTitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(512, 230, 40, 512, 256, 560);
    grad.addColorStop(0, '#f4ead8');
    grad.addColorStop(0.5, '#cbb591');
    grad.addColorStop(1, '#342c22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle cinema letterbox frame
    ctx.fillStyle = '#0e0e11';
    ctx.fillRect(0, 0, 1024, 38);
    ctx.fillRect(0, 474, 1024, 38);

    ctx.fillStyle = 'rgba(18, 16, 12, 0.72)';
    ctx.font = '600 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PALCO · PANTALLA', 512, 210);

    ctx.fillStyle = '#12100c';
    ctx.font = '700 44px Georgia, serif';
    const clippedTitle = movieTitle.length > 34 ? `${movieTitle.slice(0, 32)}...` : movieTitle;
    ctx.fillText(clippedTitle, 512, 272);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function ProjectionScreen({ layout, movieTitle }: { layout: HallLayoutConfig; movieTitle: string }) {
  const texture = useMemo(() => createScreenTexture(movieTitle), [movieTitle]);
  const lightRef = useRef<THREE.PointLight>(null);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  useFrame(({ clock }) => {
    if (lightRef.current) {
      lightRef.current.intensity = 18 + Math.sin(clock.getElapsedTime() * 1.1) * 2.2;
    }
  });

  const screenCenterY = 0.75 + layout.screenHeight / 2;

  return (
    <group position={[0, screenCenterY, layout.screenDistanceZ]}>
      {/* Dark screen border frame */}
      <mesh position={[0, 0, -0.08]}>
        <boxGeometry args={[layout.screenWidth + 0.7, layout.screenHeight + 0.6, 0.14]} />
        <meshStandardMaterial color="#0b0b0d" roughness={0.9} />
      </mesh>
      {/* Illuminated projection surface */}
      <mesh>
        <planeGeometry args={[layout.screenWidth, layout.screenHeight]} />
        <meshStandardMaterial
          map={texture}
          emissive="#e6d3b3"
          emissiveMap={texture}
          emissiveIntensity={0.62}
          roughness={0.35}
        />
      </mesh>
      {/* Warm bounce illumination toward seating bowl */}
      <pointLight
        ref={lightRef}
        position={[0, 0.4, 2.2]}
        color="#f0d9b5"
        intensity={18}
        distance={28}
        decay={1.8}
      />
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
  const hallWidth = totalWidth + 5.6;
  const hallDepth = rowsCount * layout.rowSpacing + Math.abs(layout.screenDistanceZ) + 4.5;
  const backZ = (rowsCount - 1) * layout.rowSpacing + 2.6;
  const centerZ = (layout.screenDistanceZ + backZ) / 2;
  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const wallHeight = maxStepY + 6.5;

  // Compute aisle strip X coordinates
  const aislePositionsX = useMemo(() => {
    return layout.aisleAfterCols.map((afterCol) => {
      const leftSeat = computeSeatTransform(layout, {
        rowIndex: 0,
        colIndex: afterCol - 1,
        totalCols: colsCount,
      });
      const rightSeat = computeSeatTransform(layout, {
        rowIndex: 0,
        colIndex: afterCol,
        totalCols: colsCount,
      });
      return (leftSeat.x + rightSeat.x) / 2;
    });
  }, [layout, colsCount]);

  return (
    <group>
      {/* Main base floor */}
      <mesh position={[0, -0.2, centerZ]} receiveShadow>
        <boxGeometry args={[hallWidth, 0.35, hallDepth]} />
        <meshStandardMaterial color="#121216" roughness={0.92} />
      </mesh>

      {/* Stepped raked tiers and row labels */}
      {Array.from({ length: rowsCount }).map((_, rowIndex) => {
        const y = rowIndex * layout.rowElevationStep;
        const z = rowIndex * layout.rowSpacing;
        const stepHeight = y + 0.25;
        const label = String.fromCharCode(65 + rowIndex);
        const edgeX = totalWidth / 2 + 1.35;

        return (
          <group key={label}>
            <mesh position={[0, stepHeight / 2 - 0.15, z]} receiveShadow>
              <boxGeometry args={[totalWidth + 3.4, stepHeight, layout.rowSpacing + 0.04]} />
              <meshStandardMaterial
                color={rowIndex % 2 === 0 ? '#17171d' : '#1b1b22'}
                roughness={0.88}
              />
            </mesh>

            {/* Subtle brass step riser edge */}
            <mesh position={[0, y + 0.08, z - layout.rowSpacing / 2 + 0.02]}>
              <boxGeometry args={[totalWidth + 3.2, 0.025, 0.03]} />
              <meshStandardMaterial color="#7d5c2b" emissive="#e0a44b" emissiveIntensity={0.35} />
            </mesh>

            {/* Left & Right row markers */}
            <Text
              position={[-edgeX, y + 0.14, z]}
              rotation={[-Math.PI / 2.6, 0, 0]}
              fontSize={0.36}
              color="#e0a44b"
              anchorX="center"
              anchorY="middle"
            >
              {label}
            </Text>
            <Text
              position={[edgeX, y + 0.14, z]}
              rotation={[-Math.PI / 2.6, 0, 0]}
              fontSize={0.36}
              color="#e0a44b"
              anchorX="center"
              anchorY="middle"
            >
              {label}
            </Text>
          </group>
        );
      })}

      {/* Glowing brass aisle guides */}
      {aislePositionsX.map((ax, idx) => (
        <group key={idx}>
          {Array.from({ length: rowsCount }).map((_, r) => {
            const y = r * layout.rowElevationStep + 0.11;
            const z = r * layout.rowSpacing;
            return (
              <mesh key={r} position={[ax, y, z]}>
                <boxGeometry args={[0.07, 0.02, layout.rowSpacing * 0.72]} />
                <meshStandardMaterial color="#e0a44b" emissive="#e0a44b" emissiveIntensity={0.8} />
              </mesh>
            );
          })}
        </group>
      ))}

      {/* Minimal dark acoustic enclosure walls */}
      <mesh position={[-hallWidth / 2, wallHeight / 2 - 0.3, centerZ]}>
        <boxGeometry args={[0.25, wallHeight, hallDepth]} />
        <meshStandardMaterial color="#111115" roughness={0.95} />
      </mesh>
      <mesh position={[hallWidth / 2, wallHeight / 2 - 0.3, centerZ]}>
        <boxGeometry args={[0.25, wallHeight, hallDepth]} />
        <meshStandardMaterial color="#111115" roughness={0.95} />
      </mesh>
      <mesh position={[0, wallHeight / 2 - 0.3, backZ + 1.4]}>
        <boxGeometry args={[hallWidth, wallHeight, 0.25]} />
        <meshStandardMaterial color="#101014" roughness={0.95} />
      </mesh>
      <mesh position={[0, wallHeight / 2 - 0.3, layout.screenDistanceZ - 0.55]}>
        <boxGeometry args={[hallWidth, wallHeight, 0.25]} />
        <meshStandardMaterial color="#0d0d10" roughness={0.95} />
      </mesh>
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
  const baseMeshRef = useRef<THREE.InstancedMesh>(null);
  const backMeshRef = useRef<THREE.InstancedMesh>(null);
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

  const baseGeo = useMemo(() => new THREE.BoxGeometry(0.62, 0.22, 0.54), []);
  const backGeo = useMemo(() => new THREE.BoxGeometry(0.62, 0.64, 0.14), []);
  const armGeo = useMemo(() => new THREE.BoxGeometry(0.08, 0.34, 0.5), []);

  const seatMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65, metalness: 0.08 }),
    []
  );
  const armMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#26262e', roughness: 0.75, metalness: 0.2 }),
    []
  );

  useEffect(() => {
    return () => {
      baseGeo.dispose();
      backGeo.dispose();
      armGeo.dispose();
      seatMat.dispose();
      armMat.dispose();
    };
  }, [baseGeo, backGeo, armGeo, seatMat, armMat]);

  useEffect(() => {
    const baseMesh = baseMeshRef.current;
    const backMesh = backMeshRef.current;
    const armL = armLeftRef.current;
    const armR = armRightRef.current;
    if (!baseMesh || !backMesh || !armL || !armR) return;

    const dummy = new THREE.Object3D();
    const localOffset = new THREE.Vector3();

    seats.forEach((seat, i) => {
      const t = transforms[i];
      const isHovered = seat.id === hoveredSeatId;
      const isMine = seat.status === 'mine';
      const liftY = isMine ? 0.1 : isHovered && (seat.status === 'available' || isMine) ? 0.05 : 0;
      const widthScale = seat.seatType === 'vip' ? 1.16 : seat.seatType === 'accessible' ? 0.94 : 1.0;
      const backHeightScale = seat.seatType === 'vip' ? 1.14 : 1.0;
      const color = getSeatColor(seat, isHovered);

      // Cushion base
      dummy.position.set(t.x, t.y + 0.32 + liftY, t.z);
      dummy.rotation.set(0, t.rotationY, 0);
      dummy.scale.set(widthScale, 1, 1);
      dummy.updateMatrix();
      baseMesh.setMatrixAt(i, dummy.matrix);
      baseMesh.setColorAt(i, color);

      // Slightly reclined backrest positioned behind cushion in local seat space
      localOffset.set(0, 0.36 * backHeightScale, 0.24).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.32 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(-0.14, t.rotationY, 0);
      dummy.scale.set(widthScale, backHeightScale, 1);
      dummy.updateMatrix();
      backMesh.setMatrixAt(i, dummy.matrix);
      backMesh.setColorAt(i, color);

      // Left & Right armrests
      const armOffset = 0.34 * widthScale;
      localOffset.set(-armOffset, 0.12, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.32 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(0, t.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      armL.setMatrixAt(i, dummy.matrix);

      localOffset.set(armOffset, 0.12, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.32 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.updateMatrix();
      armR.setMatrixAt(i, dummy.matrix);
    });

    baseMesh.instanceMatrix.needsUpdate = true;
    backMesh.instanceMatrix.needsUpdate = true;
    armL.instanceMatrix.needsUpdate = true;
    armR.instanceMatrix.needsUpdate = true;
    if (baseMesh.instanceColor) baseMesh.instanceColor.needsUpdate = true;
    if (backMesh.instanceColor) backMesh.instanceColor.needsUpdate = true;
  }, [seats, transforms, hoveredSeatId]);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const seat = seats[e.instanceId];
    if (!seat) return;
    onHoverChange(seat);
    const clickable = seat.status === 'available' || seat.status === 'mine';
    document.body.style.cursor = clickable ? 'pointer' : 'not-allowed';
  };

  const handlePointerOut = () => {
    onHoverChange(null);
    document.body.style.cursor = 'auto';
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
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

  return (
    <group>
      <instancedMesh
        ref={baseMeshRef}
        args={[baseGeo, seatMat, seats.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />
      <instancedMesh
        ref={backMeshRef}
        args={[backGeo, seatMat, seats.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />
      <instancedMesh ref={armLeftRef} args={[armGeo, armMat, seats.length]} />
      <instancedMesh ref={armRightRef} args={[armGeo, armMat, seats.length]} />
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
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const desiredPos = useRef(new THREE.Vector3(0, 9.5, 13.5));
  const desiredTarget = useRef(new THREE.Vector3(0, 1.8, 1.5));
  const isTransitioning = useRef(true);

  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const maxY = (rowsCount - 1) * layout.rowElevationStep;
  const screenCenterY = 0.75 + layout.screenHeight / 2;

  useEffect(() => {
    if (povSeat) {
      const t = computeSeatTransform(layout, {
        rowIndex: povSeat.gridY,
        colIndex: povSeat.gridX,
        totalCols: colsCount,
      });
      desiredPos.current.set(t.x, t.y + 1.18, t.z - 0.08);
      desiredTarget.current.set(0, screenCenterY, layout.screenDistanceZ);
    } else if (cameraPreset === 'back') {
      desiredPos.current.set(0, maxY + 4.2, depthZ + 5.8);
      desiredTarget.current.set(0, screenCenterY - 0.4, layout.screenDistanceZ + 2);
    } else if (cameraPreset === 'front') {
      desiredPos.current.set(0, 4.4, layout.screenDistanceZ + 2.4);
      desiredTarget.current.set(0, maxY * 0.55 + 0.6, depthZ * 0.58);
    } else {
      // overview: clear 3/4 view showing both the screen and every raked row
      desiredPos.current.set(9.2, maxY + 6.4, depthZ + 5.2);
      desiredTarget.current.set(0, maxY * 0.35 + 0.8, depthZ * 0.3);
    }
    isTransitioning.current = true;
  }, [layout, rowsCount, colsCount, cameraPreset, povSeat, depthZ, maxY, screenCenterY]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (isTransitioning.current) {
      const step = Math.min(1, delta * 5.2);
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
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      enableZoom={!povSeat}
      minDistance={povSeat ? 0.5 : 5.5}
      maxDistance={povSeat ? 24 : 26}
      minPolarAngle={povSeat ? Math.PI * 0.38 : Math.PI * 0.12}
      maxPolarAngle={povSeat ? Math.PI * 0.62 : Math.PI * 0.47}
      onStart={() => {
        // Let the user take over camera immediately on drag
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
}: TheaterScene3DProps) {
  const [hoveredSeatId, setHoveredSeatId] = useState<number | null>(null);

  const povSeat = useMemo(
    () => (povSeatId ? seats.find((s) => s.id === povSeatId) ?? null : null),
    [povSeatId, seats]
  );

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 50, near: 0.1, far: 90, position: [9.2, 8.8, 14.5] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <color attach="background" args={['#0b0b0e']} />
      <fog attach="fog" args={['#0b0b0e', 24, 52]} />

      <ambientLight intensity={0.48} color="#d6d0c4" />
      <directionalLight position={[6, 14, 10]} intensity={0.85} color="#fff6e6" />
      <directionalLight position={[-8, 10, -4]} intensity={0.35} color="#9fb6d4" />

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
