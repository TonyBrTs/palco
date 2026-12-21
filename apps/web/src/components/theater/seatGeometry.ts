import * as THREE from 'three';

/**
 * Deterministic PRNG hash in [0, 1) keyed by seat ID + channel salt
 * so every seat retains consistent organic variation across re-renders.
 */
export function seatHash(seatId: number, salt: number): number {
  let h = (Math.imul(seatId ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(salt + 1, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export interface SeatOrganicVariation {
  yawJitter: number;
  reclineJitter: number;
  cushionTiltJitter: number;
  offsetX: number;
  offsetZ: number;
  hueJitter: number;
  satJitter: number;
  lightJitter: number;
  roughnessOffset: number;
}

/**
 * Subtle real-world manufacturing & wear variation per seat so rows look
 * physically assembled rather than mathematically cloned.
 */
export function computeSeatVariation(seatId: number): SeatOrganicVariation {
  const signed = (salt: number) => seatHash(seatId, salt) * 2 - 1;
  return {
    yawJitter: signed(1) * 0.018,
    reclineJitter: signed(2) * 0.016,
    cushionTiltJitter: signed(3) * 0.011,
    offsetX: signed(4) * 0.007,
    offsetZ: signed(5) * 0.007,
    hueJitter: signed(6) * 0.007,
    satJitter: signed(7) * 0.032,
    lightJitter: signed(8) * 0.026,
    roughnessOffset: signed(9) * 0.085,
  };
}

/**
 * Injects per-instance roughness variation (`aRoughnessOffset` InstancedBufferAttribute)
 * into MeshPhysicalMaterial without breaking Three.js PBR lighting or shadows.
 */
export function attachInstanceRoughnessShader(
  material: THREE.MeshPhysicalMaterial,
  cacheKey: string
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aRoughnessOffset;
varying float vRoughnessOffset;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vRoughnessOffset = aRoughnessOffset;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vRoughnessOffset;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + vRoughnessOffset, 0.16, 0.98);`
      );
  };
}

/**
 * Projects a subdivided BoxGeometry onto a smooth rounded-corner hull, then runs
 * a custom vertex sculpting pass for depressions, bolsters, seams, and cloth folds.
 */
function buildSculptedBox(
  width: number,
  height: number,
  depth: number,
  radius: number,
  segX: number,
  segY: number,
  segZ: number,
  sculpt: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => [number, number, number]
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, segX, segY, segZ);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  const hw = width / 2;
  const hh = height / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.85, hh * 0.85, hd * 0.85);
  const ix = Math.max(0.004, hw - r);
  const iy = Math.max(0.004, hh - r);
  const iz = Math.max(0.004, hd - r);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const cx = Math.max(-ix, Math.min(ix, x));
    const cy = Math.max(-iy, Math.min(iy, y));
    const cz = Math.max(-iz, Math.min(iz, z));

    const dx = x - cx;
    const dy = y - cy;
    const dz = z - cz;
    const len = Math.hypot(dx, dy, dz);

    let px = x;
    let py = y;
    let pz = z;
    if (len > 1e-6) {
      const inv = r / len;
      px = cx + dx * inv;
      py = cy + dy * inv;
      pz = cz + dz * inv;
    }

    const nx = px / hw;
    const ny = py / hh;
    const nz = pz / hd;
    const [sx, sy, sz] = sculpt(px, py, pz, nx, ny, nz);
    pos.setXYZ(i, sx, sy, sz);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Plush cinema seat cushion:
 * - Rounded upholstery bevels & perimeter piping
 * - Gentle concave center sitting depression
 * - Raised lateral thigh bolsters + waterfall front edge
 * - Subtle recessed stitching channels & organic fabric tension folds
 */
export function createSculptedCushionGeometry(): THREE.BufferGeometry {
  return buildSculptedBox(0.62, 0.175, 0.56, 0.052, 16, 6, 14, (x, y, z, nx, ny, nz) => {
    const topMask = Math.max(0, ny);
    const frontWaterfall = nz < -0.5 ? -0.015 * Math.pow((-nz - 0.5) / 0.5, 1.8) * topMask : 0;

    // Gentle ergonomic sitting depression in the center of the seat pan
    const sitBowl = Math.exp(-(nx * nx * 2.5 + (nz - 0.05) * (nz - 0.05) * 2.7));
    const depression = -0.025 * sitBowl * topMask;

    // Soft side thigh bolsters
    const sideBolster =
      0.011 *
      Math.exp(-Math.pow((Math.abs(nx) - 0.74) / 0.21, 2)) *
      topMask *
      (1 - nz * nz * 0.4);

    // Two subtle stitched upholstery channel seams
    const seamGroove =
      -0.0045 *
      Math.exp(-Math.pow((Math.abs(nx) - 0.5) / 0.06, 2)) *
      topMask *
      (1 - Math.abs(nz) * 0.25);

    // Fine organic tension creases across top upholstery
    const crease =
      (Math.sin(nx * 10.5 + nz * 4.0) * 0.002 + Math.cos(nz * 8.5 - nx * 3.0) * 0.0014) *
      topMask *
      (1 - Math.abs(nx) * 0.35);

    // Subtle piping welt ridge around upper perimeter
    const edgeDist = Math.max(Math.abs(nx), Math.abs(nz));
    const welt =
      0.0032 *
      Math.exp(-Math.pow((edgeDist - 0.88) / 0.06, 2)) *
      Math.exp(-Math.pow((ny - 0.72) / 0.24, 2));

    return [x, y + depression + sideBolster + seamGroove + crease + frontWaterfall + welt, z];
  });
}

/**
 * Ergonomic cinema backrest:
 * - Front (-Z): contoured lumbar curve, gentle central cradle, proud side wings, horizontal stitch seam
 * - Rear (+Z): tailored convex shell with dual vertical upholstery seams (clearly visible from auditorium view)
 */
export function createSculptedBackrestGeometry(): THREE.BufferGeometry {
  return buildSculptedBox(0.6, 0.56, 0.155, 0.05, 16, 14, 6, (x, y, z, nx, ny, nz) => {
    const frontMask = Math.max(0, -nz);
    const rearMask = Math.max(0, nz);

    // Front side wings curving gently toward viewer (-Z)
    const wingCurve =
      -0.024 *
      Math.exp(-Math.pow((Math.abs(nx) - 0.78) / 0.22, 2)) *
      frontMask *
      (1 - ny * ny * 0.3);

    // Subtle lumbar support curve + gentle central torso depression
    const lumbar = -0.014 * Math.exp(-Math.pow((ny + 0.34) / 0.38, 2)) * frontMask;
    const centerCradle = 0.015 * Math.exp(-(nx * nx * 2.8 + (ny - 0.12) * (ny - 0.12) * 2.2)) * frontMask;

    // Horizontal tufted channel seam across mid-upper backrest
    const horizSeam = 0.0065 * Math.exp(-Math.pow((ny - 0.14) / 0.075, 2)) * frontMask;

    // Organic diagonal cloth creases on front backrest
    const frontCrease = Math.sin(nx * 9.0 + ny * 7.5) * 0.0018 * frontMask * (1 - Math.abs(nx) * 0.3);

    // Rear sculpted upholstery crown + tailored vertical panel seams
    const rearCrown = 0.013 * (1 - nx * nx * 0.72) * (1 - ny * ny * 0.6) * rearMask;
    const rearVerticalSeam = -0.0055 * Math.exp(-Math.pow((Math.abs(nx) - 0.54) / 0.06, 2)) * rearMask;

    return [
      x,
      y,
      z + wingCurve + lumbar + centerCradle + horizSeam + frontCrease + rearCrown + rearVerticalSeam,
    ];
  });
}

/**
 * Soft pillowed cinema headrest with subtle stitched center crease and plump crown.
 */
export function createSculptedHeadrestGeometry(): THREE.BufferGeometry {
  return buildSculptedBox(0.49, 0.215, 0.165, 0.055, 12, 8, 6, (x, y, z, nx, ny, nz) => {
    const pillow = 0.014 * (1 - nx * nx * 0.78) * (1 - ny * ny * 0.78);
    const centerPinch = -0.0045 * Math.exp(-Math.pow(ny / 0.14, 2)) * (1 - nx * nx * 0.5);
    const dir = nz < 0 ? -1 : 1;
    const zMask = Math.abs(nz);
    return [x, y + 0.005 * (1 - nx * nx) * Math.max(0, ny), z + dir * (pillow + centerPinch) * zMask];
  });
}

/**
 * Padded worn-leather cinema armrest:
 * - Soft rounded top bolster slightly wider than the lower housing
 * - Recessed stitched welt seam beneath the leather cap
 * - Subtle ergonomic forearm depression along the top pad
 */
export function createSculptedArmrestGeometry(): THREE.BufferGeometry {
  return buildSculptedBox(0.105, 0.28, 0.53, 0.032, 8, 8, 14, (x, y, z, nx, ny, nz) => {
    const topCap = ny > 0.35 ? (ny - 0.35) / 0.65 : 0;
    const flareX = Math.sign(nx) * 0.011 * topCap * Math.abs(nx);
    const weltIndent = -Math.sign(nx) * 0.0045 * Math.exp(-Math.pow((ny - 0.36) / 0.09, 2)) * Math.abs(nx);
    const elbowDip =
      -0.0055 *
      Math.exp(-Math.pow((nz - 0.06) / 0.42, 2)) *
      Math.max(0, ny) *
      (1 - nx * nx * 0.5);
    return [x + flareX + weltIndent, y + elbowDip, z];
  });
}
