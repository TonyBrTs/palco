import {
  computeSeatTransform,
  type HallLayoutConfig,
  type SeatWithStatus,
} from '@palco/shared';

export interface HallZone {
  id: string;
  name: string;
  subtitle: string;
  seatIds: Set<number>;
  seatCount: number;
  availableCount: number;
  minPriceCrc: number;
  isVip: boolean;
  // 3D bounding box for floor/hover outline and Level 2 camera targeting
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
    centerX: number;
    centerY: number;
    centerZ: number;
  };
}

function getColumnBlockIndex(colNumber: number, aisleAfterCols: number[]): number {
  let block = 0;
  for (const aisleCol of aisleAfterCols) {
    if (colNumber > aisleCol) block += 1;
  }
  return block;
}

export function buildHallZones(
  layout: HallLayoutConfig,
  rowsCount: number,
  colsCount: number,
  seats: SeatWithStatus[]
): HallZone[] {
  const numBlocks = layout.aisleAfterCols.length + 1;
  const buckets = new Map<
    string,
    { name: string; subtitle: string; isVip: boolean; seats: SeatWithStatus[] }
  >();

  const addSeat = (id: string, name: string, subtitle: string, isVip: boolean, seat: SeatWithStatus) => {
    let bucket = buckets.get(id);
    if (!bucket) {
      bucket = { name, subtitle, isVip, seats: [] };
      buckets.set(id, bucket);
    }
    bucket.seats.push(seat);
  };

  for (const seat of seats) {
    if (seat.status === 'disabled') continue;

    if (seat.seatType === 'vip') {
      addSeat('vip', 'Zona VIP', 'Butacas reclinables premium', true, seat);
      continue;
    }

    if (seat.gridY <= 1) {
      addSeat('front', 'Preferencial Frente', 'Filas A y B · Incluye accesibles', false, seat);
      continue;
    }

    const blockIdx = getColumnBlockIndex(seat.colNumber, layout.aisleAfterCols);

    if (numBlocks === 3) {
      if (blockIdx === 0) {
        addSeat('left', 'Platea Izquierda', 'Vista lateral izquierda', false, seat);
      } else if (blockIdx === 1) {
        addSeat('center', 'Platea Central', 'Eje directo a la pantalla', false, seat);
      } else {
        addSeat('right', 'Platea Derecha', 'Vista lateral derecha', false, seat);
      }
    } else if (numBlocks === 2) {
      if (blockIdx === 0) {
        addSeat('left', 'Platea Izquierda', 'Filas C a F · Bloque izquierdo', false, seat);
      } else {
        addSeat('right', 'Platea Derecha', 'Filas C a F · Bloque derecho', false, seat);
      }
    } else {
      addSeat('center', 'Platea General', 'Sección principal', false, seat);
    }
  }

  const zones: HallZone[] = [];
  for (const [id, bucket] of buckets.entries()) {
    if (bucket.seats.length === 0) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let availableCount = 0;
    let minPriceCrc = Infinity;

    for (const s of bucket.seats) {
      const t = computeSeatTransform(layout, {
        rowIndex: s.gridY,
        colIndex: s.gridX,
        totalCols: colsCount,
      });
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.y < minY) minY = t.y;
      if (t.y > maxY) maxY = t.y;
      if (t.z < minZ) minZ = t.z;
      if (t.z > maxZ) maxZ = t.z;
      if (s.status === 'available') availableCount += 1;
      if (s.priceCrc < minPriceCrc) minPriceCrc = s.priceCrc;
    }

    zones.push({
      id,
      name: bucket.name,
      subtitle: bucket.subtitle,
      seatIds: new Set(bucket.seats.map((s) => s.id)),
      seatCount: bucket.seats.length,
      availableCount,
      minPriceCrc: Number.isFinite(minPriceCrc) ? minPriceCrc : 0,
      isVip: bucket.isVip,
      bounds: {
        minX: minX - 0.55,
        maxX: maxX + 0.55,
        minY,
        maxY,
        minZ: minZ - 0.55,
        maxZ: maxZ + 0.55,
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
        centerZ: (minZ + maxZ) / 2,
      },
    });
  }

  // Keep consistent visual order: Front -> Left -> Center -> Right -> VIP
  const order = ['front', 'left', 'center', 'right', 'vip'];
  zones.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return zones;
}
