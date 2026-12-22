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

export function computeRowZ(layout: HallLayoutConfig, rowIndex: number): number {
  let z = rowIndex * layout.rowSpacing;
  const crossRows = layout.crossAisleAfterRows;
  if (crossRows && crossRows.length > 0) {
    const gap = layout.crossAisleDepth ?? 1.2;
    for (const afterRow of crossRows) {
      if (rowIndex > afterRow) {
        z += gap;
      }
    }
  }
  return z;
}

export function computeHallDepth(layout: HallLayoutConfig, rowsCount: number): number {
  if (rowsCount <= 1) return 0;
  return computeRowZ(layout, rowsCount - 1);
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
  const baseZ = computeRowZ(layout, seat.rowIndex);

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

  // Left seats (rawX < 0) angle inward toward center screen (negative rotationY facing -Z);
  // right seats (rawX > 0) angle inward in the opposite direction (positive rotationY).
  return {
    x,
    y,
    z: baseZ - zPullForward,
    rotationY: angle,
  };
}
