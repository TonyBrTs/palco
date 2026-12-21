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
  onContextLost?: () => void;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

const SEAT_COLORS = {
  standard: new THREE.Color('#4a556a'),
  standardHover: new THREE.Color('#6a7996'),
  vip: new THREE.Color('#96354a'),
  vipHover: new THREE.Color('#be4a63'),
  accessible: new THREE.Color('#3f92db'),
  accessibleHover: new THREE.Color('#64b4f7'),
  mine: new THREE.Color('#e8ae52'),
  mineHover: new THREE.Color('#f7c777'),
  held: new THREE.Color('#7a6542'),
  sold: new THREE.Color('#252730'),
  disabled: new THREE.Color('#16161b'),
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
    grad.addColorStop(0, '#f8efe0');
    grad.addColorStop(0.55, '#d6bf9a');
    grad.addColorStop(1, '#3b3226');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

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
      lightRef.current.intensity = 22 + Math.sin(clock.getElapsedTime() * 1.1) * 2.5;
    }
  });

  const screenCenterY = 0.85 + layout.screenHeight / 2;

  return (
    <group position={[0, screenCenterY, layout.screenDistanceZ]}>
      <mesh position={[0, 0, -0.09]}>
        <boxGeometry args={[layout.screenWidth + 0.7, layout.screenHeight + 0.6, 0.16]} />
        <meshStandardMaterial color="#0b0b0e" roughness={0.9} />
      </mesh>
      <mesh>
        <planeGeometry args={[layout.screenWidth, layout.screenHeight]} />
        <meshStandardMaterial
          map={texture}
          emissive="#eedbc0"
          emissiveMap={texture}
          emissiveIntensity={0.68}
          roughness={0.35}
        />
      </mesh>
      <pointLight
        ref={lightRef}
        position={[0, 0.5, 2.8]}
        color="#f5e2c4"
        intensity={22}
        distance={34}
        decay={1.6}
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
    ctx.fillStyle = '#18181f';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#9a7134';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#e8ae52';
    ctx.font = '700 68px ui-monospace, monospace';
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
      <planeGeometry args={[0.48, 0.48]} />
      <meshStandardMaterial
        map={texture}
        emissive="#e8ae52"
        emissiveMap={texture}
        emissiveIntensity={0.45}
        roughness={0.6}
      />
    </mesh>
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
  const hallWidth = totalWidth + 5.8;
  const backZ = (rowsCount - 1) * layout.rowSpacing + 2.8;
  const frontZ = layout.screenDistanceZ - 0.6;
  const hallDepth = backZ - frontZ;
  const centerZ = (frontZ + backZ) / 2;
  const maxStepY = (rowsCount - 1) * layout.rowElevationStep;
  const wallHeight = maxStepY + 6.8;

  // Per-row aisle guides aligned to curved or flat row transforms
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

  // Extra tier depth when curved so outer seats stay firmly seated on their step
  const tierDepth = layout.curveAngleDeg > 0 ? layout.rowSpacing + 0.85 : layout.rowSpacing + 0.06;
  const tierOffsetZ = layout.curveAngleDeg > 0 ? -0.35 : 0;

  return (
    <group>
      {/* Main base floor */}
      <mesh position={[0, -0.2, centerZ]} receiveShadow>
        <boxGeometry args={[hallWidth, 0.35, hallDepth]} />
        <meshStandardMaterial color="#15151b" roughness={0.9} />
      </mesh>

      {/* Stepped raked tiers and row markers */}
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
              <boxGeometry args={[totalWidth + 3.8, stepHeight, tierDepth]} />
              <meshStandardMaterial
                color={rowIndex % 2 === 0 ? '#1b1b23' : '#21212a'}
                roughness={0.86}
              />
            </mesh>

            {/* Subtle warm brass riser line */}
            <mesh position={[0, y + 0.09, z + tierOffsetZ - tierDepth / 2 + 0.02]}>
              <boxGeometry args={[totalWidth + 3.5, 0.025, 0.03]} />
              <meshStandardMaterial color="#8f6a32" emissive="#e0a44b" emissiveIntensity={0.45} />
            </mesh>

            <RowMarkerPlaque label={label} position={[leftEdge.x - 1.08, y + 0.14, leftEdge.z]} />
            <RowMarkerPlaque label={label} position={[rightEdge.x + 1.08, y + 0.14, rightEdge.z]} />
          </group>
        );
      })}

      {/* Per-row glowing brass aisle guides */}
      {aisleStrips.map((strip) => (
        <mesh
          key={strip.key}
          position={[strip.x, strip.y, strip.z]}
          rotation={[0, strip.rotationY, 0]}
        >
          <boxGeometry args={[0.08, 0.02, layout.rowSpacing * 0.7]} />
          <meshStandardMaterial color="#e0a44b" emissive="#e0a44b" emissiveIntensity={0.9} />
        </mesh>
      ))}

      {/* Single-sided inward-facing acoustic walls: solid from inside (POV/room), auto-culled from outside orbit */}
      {/* Front wall behind screen (faces +Z) */}
      <mesh position={[0, wallHeight / 2 - 0.3, frontZ]}>
        <planeGeometry args={[hallWidth, wallHeight]} />
        <meshStandardMaterial color="#111116" roughness={0.95} side={THREE.FrontSide} />
      </mesh>
      {/* Back wall behind last row (faces -Z) */}
      <mesh position={[0, wallHeight / 2 - 0.3, backZ]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[hallWidth, wallHeight]} />
        <meshStandardMaterial color="#14141a" roughness={0.95} side={THREE.FrontSide} />
      </mesh>
      {/* Left wall (faces +X) */}
      <mesh position={[-hallWidth / 2, wallHeight / 2 - 0.3, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth, wallHeight]} />
        <meshStandardMaterial color="#14141b" roughness={0.95} side={THREE.FrontSide} />
      </mesh>
      {/* Right wall (faces -X) */}
      <mesh position={[hallWidth / 2, wallHeight / 2 - 0.3, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[hallDepth, wallHeight]} />
        <meshStandardMaterial color="#14141b" roughness={0.95} side={THREE.FrontSide} />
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
  const backGeo = useMemo(() => new THREE.BoxGeometry(0.62, 0.66, 0.14), []);
  const armGeo = useMemo(() => new THREE.BoxGeometry(0.08, 0.34, 0.5), []);

  const seatMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.58, metalness: 0.08 }),
    []
  );
  const armMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#2c2d38', roughness: 0.72, metalness: 0.2 }),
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
      const liftY = isMine ? 0.11 : isHovered && (seat.status === 'available' || isMine) ? 0.05 : 0;
      const widthScale = seat.seatType === 'vip' ? 1.16 : seat.seatType === 'accessible' ? 0.94 : 1.0;
      const backHeightScale = seat.seatType === 'vip' ? 1.15 : 1.0;
      const color = getSeatColor(seat, isHovered);

      dummy.position.set(t.x, t.y + 0.32 + liftY, t.z);
      dummy.rotation.set(0, t.rotationY, 0);
      dummy.scale.set(widthScale, 1, 1);
      dummy.updateMatrix();
      baseMesh.setMatrixAt(i, dummy.matrix);
      baseMesh.setColorAt(i, color);

      localOffset.set(0, 0.37 * backHeightScale, 0.24).applyAxisAngle(UP_AXIS, t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.32 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(-0.14, t.rotationY, 0);
      dummy.scale.set(widthScale, backHeightScale, 1);
      dummy.updateMatrix();
      backMesh.setMatrixAt(i, dummy.matrix);
      backMesh.setColorAt(i, color);

      const armOffset = 0.34 * widthScale;
      localOffset.set(-armOffset, 0.12, 0.02).applyAxisAngle(UP_AXIS, t.rotationY);
      dummy.position.set(t.x + localOffset.x, t.y + 0.32 + liftY + localOffset.y, t.z + localOffset.z);
      dummy.rotation.set(0, t.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      armL.setMatrixAt(i, dummy.matrix);

      localOffset.set(armOffset, 0.12, 0.02).applyAxisAngle(UP_AXIS, t.rotationY);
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
    // Ignore pointer-up events after an orbit camera drag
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

      {/* Subtle golden floor selection halos under the buyer's selected seats */}
      {selectedTransforms.map(({ seat, transform }) => (
        <mesh
          key={`halo-${seat.id}`}
          position={[transform.x, transform.y + 0.13, transform.z]}
          rotation={[-Math.PI / 2, 0, transform.rotationY]}
        >
          <ringGeometry args={[0.36, 0.48, 24]} />
          <meshBasicMaterial color="#f5c879" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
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
  const desiredPos = useRef(new THREE.Vector3(7.5, 9.5, 13.5));
  const desiredTarget = useRef(new THREE.Vector3(0, 1.8, 1.5));
  const isTransitioning = useRef(true);

  // In-place clamped head-turn offsets for Seat POV mode
  const povYawRef = useRef(0);
  const povPitchRef = useRef(0);
  const povBaseLookRef = useRef(new THREE.Vector3(0, 3.8, layout.screenDistanceZ));
  const povEyePosRef = useRef(new THREE.Vector3(0, 2, 2));

  const depthZ = (rowsCount - 1) * layout.rowSpacing;
  const maxY = (rowsCount - 1) * layout.rowElevationStep;
  const screenCenterY = 0.85 + layout.screenHeight / 2;

  useEffect(() => {
    povYawRef.current = 0;
    povPitchRef.current = 0;

    if (povSeat) {
      const t = computeSeatTransform(layout, {
        rowIndex: povSeat.gridY,
        colIndex: povSeat.gridX,
        totalCols: colsCount,
      });
      povEyePosRef.current.set(t.x, t.y + 1.2, t.z - 0.08);
      povBaseLookRef.current.set(0, screenCenterY, layout.screenDistanceZ);
      desiredPos.current.copy(povEyePosRef.current);
      desiredTarget.current.copy(povBaseLookRef.current);
    } else if (cameraPreset === 'back') {
      desiredPos.current.set(0, maxY + 4.0, depthZ + 2.1);
      desiredTarget.current.set(0, screenCenterY - 0.3, layout.screenDistanceZ + 1.5);
    } else if (cameraPreset === 'front') {
      desiredPos.current.set(0, 4.2, layout.screenDistanceZ + 2.6);
      desiredTarget.current.set(0, maxY * 0.55 + 0.6, depthZ * 0.56);
    } else {
      // overview: clear elevated 3/4 view showing both illuminated screen and all raked rows
      desiredPos.current.set(8.2, maxY + 6.8, depthZ + 4.6);
      desiredTarget.current.set(0, maxY * 0.32 + 0.9, depthZ * 0.25);
    }
    isTransitioning.current = true;
  }, [layout, rowsCount, colsCount, cameraPreset, povSeat, depthZ, maxY, screenCenterY]);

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
    const step = Math.min(1, delta * 5.5);

    if (povSeat) {
      camera.position.lerp(povEyePosRef.current, step);
      // Compute head-turn target anchored at eye position
      const baseDir = povBaseLookRef.current.clone().sub(povEyePosRef.current).normalize();
      const baseYaw = Math.atan2(baseDir.x, baseDir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(baseDir.y, -0.95, 0.95));
      const yaw = baseYaw + povYawRef.current;
      const pitch = THREE.MathUtils.clamp(basePitch + povPitchRef.current, -0.8, 0.8);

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
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!povSeat}
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      minDistance={5.5}
      maxDistance={24}
      minPolarAngle={Math.PI * 0.12}
      maxPolarAngle={Math.PI * 0.46}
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
      camera={{ fov: 50, near: 0.1, far: 90, position: [8.2, 9.2, 14.2] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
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
      <color attach="background" args={['#0d0d11']} />
      <fog attach="fog" args={['#0d0d11', 28, 56]} />

      <ambientLight intensity={0.72} color="#ded8cc" />
      <hemisphereLight args={['#f5ead8', '#1b1d26', 0.55]} />
      <directionalLight position={[8, 16, 10]} intensity={1.0} color="#fff7e8" />
      <directionalLight position={[-8, 12, -4]} intensity={0.45} color="#a9c0de" />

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
