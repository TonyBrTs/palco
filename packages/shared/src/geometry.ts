import type { HallLayoutConfig, SeatPlacement, SeatTransform3D } from './types.js';

function computeLinearX(layout: HallLayoutConfig, colIndex: number): number {
  let offset = colIndex * layout.seatSpacing;
  for (const aisleAfterCol of layout.aisleAfterCols) {
    if (colIndex >= aisleAfterCol) {
      offset += layout.aisleWidth;
    }
  }
  return offset;
}

export function computeHallTotalWidth(layout: HallLayoutConfig, totalCols: number): number {
  if (totalCols <= 1) return 0;
  return computeLinearX(layout, totalCols - 1);
}

export function computeSeatTransform(
  layout: HallLayoutConfig,
  seat: SeatPlacement
): SeatTransform3D {
  const totalWidth = computeHallTotalWidth(layout, seat.totalCols);
  const rawX = computeLinearX(layout, seat.colIndex) - totalWidth / 2;
  const y = seat.rowIndex * layout.rowElevationStep;
  const baseZ = seat.rowIndex * layout.rowSpacing;

  if (!layout.curveAngleDeg || layout.curveAngleDeg <= 0 || totalWidth <= 0) {
    return {
      x: rawX,
      y,
      z: baseZ,
      rotationY: 0,
    };
  }

  const maxHalfRad = ((layout.curveAngleDeg * Math.PI) / 180) / 2;
  const normalizedX = rawX / (totalWidth / 2); // -1 (left) to +1 (right)
  const angle = normalizedX * maxHalfRad;

  // Radius scales smoothly with row depth so rows stay concentric around the screen focal point
  const radius = Math.max(totalWidth / (2 * Math.sin(maxHalfRad)), 8) + seat.rowIndex * 0.55;
  const x = Math.sin(angle) * radius;
  const zPullForward = (1 - Math.cos(angle)) * radius;

  // Left seat (rawX < 0) turns slightly right toward center screen (negative Y rotation in Three.js
  // when seat faces -Z: wait, facing -Z, turning right (+X) is negative rotationY!)
  // Right seat (rawX > 0) turns slightly left toward center screen (positive rotationY).
  return {
    x,
    y,
    z: baseZ - zPullForward,
    rotationY: angle,
  };
}
