import { describe, expect, it } from 'vitest';
import {
  CURRENCY,
  HOLD_TTL_SECONDS,
  MAX_SEATS_PER_ORDER,
  AcquireHoldSchema,
  CreateReservationSchema,
  LookupReservationSchema,
  calculateSeatPriceCrc,
  computeSeatTransform,
  formatCRC,
  type HallLayoutConfig,
} from '../src/index.js';

describe('@palco/shared pricing, schemas & 3D geometry', () => {
  it('exports spec constants and formats CRC without decimals', () => {
    expect(CURRENCY).toBe('CRC');
    expect(HOLD_TTL_SECONDS).toBe(300);
    expect(MAX_SEATS_PER_ORDER).toBe(8);
    expect(formatCRC(3800)).toBe('₡3,800');
    expect(formatCRC(12750)).toBe('₡12,750');
    expect(formatCRC(0)).toBe('₡0');
  });

  it('computes rounded integer CRC seat prices for standard, VIP and reduced tickets', () => {
    expect(calculateSeatPriceCrc(3800, 1.0, 'general')).toBe(3800);
    expect(calculateSeatPriceCrc(3800, 1.5, 'general')).toBe(5700);
    expect(calculateSeatPriceCrc(3800, 1.0, 'reduced')).toBe(3040);
    expect(calculateSeatPriceCrc(5500, 1.5, 'reduced')).toBe(6600);
  });

  it('validates hold, reservation and lookup payloads strictly', () => {
    expect(
      AcquireHoldSchema.safeParse({
        sessionId: '11111111-1111-4111-8111-111111111111',
        seatId: 5,
      }).success
    ).toBe(true);

    expect(
      CreateReservationSchema.safeParse({
        showtimeId: 1,
        sessionId: '11111111-1111-4111-8111-111111111111',
        buyerName: 'A',
        buyerEmail: 'not-an-email',
        seats: [],
      }).success
    ).toBe(false);

    expect(
      LookupReservationSchema.safeParse({
        code: 'plc-7k3m9q',
        email: '  Ana@Example.com ',
      }).success
    ).toBe(true);
  });

  it('computes raked elevation and optional curved arc in 3D seat transforms', () => {
    const flatHall: HallLayoutConfig = {
      screenWidth: 14,
      screenHeight: 6,
      screenDistanceZ: -6,
      rowSpacing: 1.35,
      seatSpacing: 0.92,
      rowElevationStep: 0.32,
      aisleAfterCols: [6],
      aisleWidth: 1.4,
      curveAngleDeg: 0,
    };

    const rowA = computeSeatTransform(flatHall, { rowIndex: 0, colIndex: 0, totalCols: 12 });
    const rowH = computeSeatTransform(flatHall, { rowIndex: 7, colIndex: 0, totalCols: 12 });
    const leftOfAisle = computeSeatTransform(flatHall, { rowIndex: 0, colIndex: 5, totalCols: 12 });
    const rightOfAisle = computeSeatTransform(flatHall, { rowIndex: 0, colIndex: 6, totalCols: 12 });

    expect(rowH.y).toBeGreaterThan(rowA.y);
    expect(rowH.z).toBeGreaterThan(rowA.z);
    expect(rowA.rotationY).toBe(0);
    expect(rightOfAisle.x - leftOfAisle.x).toBeGreaterThan(flatHall.seatSpacing);

    const curvedHall: HallLayoutConfig = { ...flatHall, curveAngleDeg: 22 };
    const leftSeat = computeSeatTransform(curvedHall, { rowIndex: 4, colIndex: 0, totalCols: 14 });
    const rightSeat = computeSeatTransform(curvedHall, { rowIndex: 4, colIndex: 13, totalCols: 14 });
    expect(leftSeat.rotationY).toBeLessThan(0);
    expect(rightSeat.rotationY).toBeGreaterThan(0);
  });
});
