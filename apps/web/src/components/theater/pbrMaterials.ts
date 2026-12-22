import * as THREE from 'three';

export interface PbrMaterialMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 2;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a scalar heightfield [0..1] into a genuine tangent-space RGB Normal Map
 * using toroidal Sobel derivatives so tile boundaries stay seamless.
 */
function buildNormalCanvasFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const sample = (x: number, y: number) => {
    const wx = (x + size) % size;
    const wy = (y + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = dz * invLen;

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * 1. Woven Cinema Upholstery Fabric (color + tangent normal + roughness):
 * Diagonal twill micro-weave, subtle upholstery tension folds, and stitched vertical seams.
 */
export function createVelvetFabricPbr(): PbrMaterialMaps {
  const size = 256;
  const rng = mulberry32(104729);
  const height = new Float32Array(size * size);

  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = roughCanvas.width = size;
  colorCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const idx = i * 4;
      const u = x / size;
      const v = y / size;

      // Fine twill weave pattern
      const twill = Math.sin((x + y * 0.5) * 1.55) * 0.5 + 0.5;
      const cross = Math.sin((y - x * 0.25) * 1.55) * 0.5 + 0.5;
      const weave = twill * 0.6 + cross * 0.4;

      // Subtle organic cloth tension wrinkles radiating gently across cushion
      const fold =
        Math.sin(u * Math.PI * 6 + Math.sin(v * Math.PI * 4) * 0.8) * 0.08 +
        Math.sin(v * Math.PI * 4) * 0.06;

      // Recessed vertical channel stitching seams with tiny stitch dashes
      const seamDist = Math.min(Math.abs(u - 0.33), Math.abs(u - 0.67));
      const inSeam = seamDist < 0.015 ? 1 - seamDist / 0.015 : 0;
      const stitchPulse = seamDist < 0.004 && Math.floor(y / 6) % 2 === 0 ? 0.25 : 0;

      const microGrain = (rng() - 0.5) * 0.14;
      const hVal = Math.max(0, Math.min(1, 0.55 + (weave - 0.5) * 0.28 + fold + microGrain - inSeam * 0.42 + stitchPulse));
      height[i] = hVal;

      // Neutral monochrome albedo (multiplied by per-instance muted color) with realistic crevice AO
      const ao = 1 - inSeam * 0.22;
      const shade = Math.max(145, Math.min(248, Math.round((224 + (weave - 0.5) * 18 + fold * 42 + microGrain * 26) * ao)));
      cImg.data[idx] = shade;
      cImg.data[idx + 1] = shade;
      cImg.data[idx + 2] = shade;
      cImg.data[idx + 3] = 255;

      // Roughness: matte woven fabric (0.78..0.95)
      const rough = Math.max(198, Math.min(246, Math.round(224 - (weave - 0.5) * 24 + inSeam * 18 + microGrain * 18)));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 2.3);

  const map = configureTexture(colorCanvas, 1.8, 1.8, true);
  const normalMap = configureTexture(normalCanvas, 1.8, 1.8, false);
  const roughnessMap = configureTexture(roughCanvas, 1.8, 1.8, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 2. Soft Worn Leather (color + tangent normal + roughness):
 * Organic leather grain + gentle worn patina along high points + stitched seams for VIP seats and armrests.
 */
export function createWornLeatherPbr(): PbrMaterialMaps {
  const size = 256;
  const rng = mulberry32(48271);

  // Paint organic pebble heightmap on a temporary canvas, then extract Float32Array for Sobel normals
  const hCanvas = document.createElement('canvas');
  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  hCanvas.width = cCanvas.width = rCanvas.width = size;
  hCanvas.height = cCanvas.height = rCanvas.height = size;

  const hCtx = hCanvas.getContext('2d')!;
  const cCtx = cCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, size, size);
  cCtx.fillStyle = '#dcdcdc';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, size, size);

  // Soft worn patina clouds (subtle tonal & gloss variation across leather surface)
  for (let i = 0; i < 42; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 45 + rng() * 90;
    const warmWorn = rng() > 0.45;
    const gradC = cCtx.createRadialGradient(x, y, 4, x, y, rad);
    gradC.addColorStop(0, warmWorn ? 'rgba(250,246,240,0.16)' : 'rgba(130,126,122,0.14)');
    gradC.addColorStop(1, 'rgba(220,220,220,0)');
    cCtx.fillStyle = gradC;
    cCtx.fillRect(0, 0, size, size);

    const gradR = rCtx.createRadialGradient(x, y, 4, x, y, rad);
    gradR.addColorStop(0, warmWorn ? 'rgba(92,92,92,0.22)' : 'rgba(176,176,176,0.2)');
    gradR.addColorStop(1, 'rgba(146,146,146,0)');
    rCtx.fillStyle = gradR;
    rCtx.fillRect(0, 0, size, size);
  }

  // Fine organic leather grain cells
  for (let i = 0; i < 2200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 1.4 + rng() * 2.5;
    const hLum = Math.round(135 + rng() * 75);
    const cLum = Math.round(215 + (rng() - 0.5) * 26);
    const rLum = Math.round(114 + rng() * 58);

    hCtx.fillStyle = `rgb(${hLum},${hLum},${hLum})`;
    hCtx.beginPath();
    hCtx.arc(x, y, rad, 0, Math.PI * 2);
    hCtx.fill();

    cCtx.fillStyle = `rgba(${cLum},${cLum},${cLum},0.35)`;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    rCtx.fillStyle = `rgba(${rLum},${rLum},${rLum},0.35)`;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Soft leather creases and bolster stitching seams
  for (const sy of [size * 0.34, size * 0.68]) {
    hCtx.strokeStyle = '#242424';
    hCtx.lineWidth = 5;
    hCtx.beginPath();
    hCtx.moveTo(0, sy);
    hCtx.lineTo(size, sy);
    hCtx.stroke();

    cCtx.strokeStyle = 'rgba(0,0,0,0.24)';
    cCtx.lineWidth = 4;
    cCtx.beginPath();
    cCtx.moveTo(0, sy);
    cCtx.lineTo(size, sy);
    cCtx.stroke();

    // Fine topstitching thread dashes alongside seam
    cCtx.setLineDash([5, 5]);
    cCtx.strokeStyle = 'rgba(255,245,230,0.22)';
    cCtx.lineWidth = 1.4;
    cCtx.beginPath();
    cCtx.moveTo(0, sy - 6);
    cCtx.lineTo(size, sy - 6);
    cCtx.moveTo(0, sy + 6);
    cCtx.lineTo(size, sy + 6);
    cCtx.stroke();
    cCtx.setLineDash([]);
  }

  const hData = hCtx.getImageData(0, 0, size, size).data;
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    height[i] = hData[i * 4] / 255;
  }
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 2.8);

  const map = configureTexture(cCanvas, 1.5, 1.5, true);
  const normalMap = configureTexture(normalCanvas, 1.5, 1.5, false);
  const roughnessMap = configureTexture(rCanvas, 1.5, 1.5, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 3. Dark Architectural Looped Cinema Carpet (retaining shadow detail, never flat black).
 */
export function createCinemaCarpetPbr(): PbrMaterialMaps {
  const size = 256;
  const rng = mulberry32(99173);
  const height = new Float32Array(size * size);

  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = rCanvas.width = size;
  cCanvas.height = rCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const idx = i * 4;
      const rib = Math.sin(y * 0.38) * 0.5 + 0.5;
      const tuft = Math.sin(x * 1.15) * Math.cos(y * 1.15) * 0.5 + 0.5;
      const noise = (rng() - 0.5) * 0.38;

      height[i] = Math.max(0, Math.min(1, 0.5 + (rib - 0.5) * 0.22 + (tuft - 0.5) * 0.2 + noise));

      // Deep Carbon Black architectural carpet preserving warm shadow detail (#141412..#262521)
      const base = Math.max(17, Math.min(44, Math.round(25 + (rib - 0.5) * 6 + (tuft - 0.5) * 5 + noise * 12)));
      cImg.data[idx] = base + 1;
      cImg.data[idx + 1] = base;
      cImg.data[idx + 2] = Math.max(13, base - 2);
      cImg.data[idx + 3] = 255;

      const rough = Math.max(220, Math.min(252, Math.round(238 + noise * 18)));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 2.2);

  const map = configureTexture(cCanvas, 10, 10, true);
  const normalMap = configureTexture(normalCanvas, 10, 10, false);
  const roughnessMap = configureTexture(rCanvas, 10, 10, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 4. Smoked Dark Walnut Wood PBR maps for vertical acoustic wall slats.
 */
export function createAcousticWoodPbr(): PbrMaterialMaps {
  const size = 256;
  const rng = mulberry32(7331);
  const height = new Float32Array(size * size);

  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = rCanvas.width = size;
  cCanvas.height = rCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const idx = i * 4;
      const u = x / size;
      const v = y / size;

      // Flowing longitudinal wood grain rings + fine pores
      const warp = Math.sin(v * Math.PI * 2 + u * 2.4) * 0.35;
      const rings = Math.sin((u * 18 + warp) * Math.PI * 2) * 0.5 + 0.5;
      const fiber = Math.sin(u * 140 + v * 12) * 0.5 + 0.5;
      const pore = rng() < 0.04 ? -0.3 : (rng() - 0.5) * 0.08;

      const h = Math.max(0, Math.min(1, 0.55 + (rings - 0.5) * 0.22 + (fiber - 0.5) * 0.14 + pore));
      height[i] = h;

      // Deep smoked walnut preserving warm architectural grain
      const r = Math.max(20, Math.min(62, Math.round(35 + (rings - 0.5) * 16 + (fiber - 0.5) * 7 + pore * 12)));
      const g = Math.max(16, Math.min(48, Math.round(27 + (rings - 0.5) * 12 + (fiber - 0.5) * 5 + pore * 10)));
      const b = Math.max(14, Math.min(40, Math.round(23 + (rings - 0.5) * 9 + (fiber - 0.5) * 4 + pore * 8)));
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      const rough = Math.max(132, Math.min(205, Math.round(166 - (rings - 0.5) * 24 - pore * 30)));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 1.9);

  const map = configureTexture(cCanvas, 1, 2, true);
  const normalMap = configureTexture(normalCanvas, 1, 2, false);
  const roughnessMap = configureTexture(rCanvas, 1, 2, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 5. Dark Acoustic Felt PBR maps for backing walls & ceiling soffits (rich charcoal, never clipped pure black).
 */
export function createAcousticFeltPbr(): PbrMaterialMaps {
  const size = 256;
  const rng = mulberry32(21997);
  const height = new Float32Array(size * size);

  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = rCanvas.width = size;
  cCanvas.height = rCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    const n = (rng() - 0.5) * 0.45;
    height[i] = Math.max(0, Math.min(1, 0.5 + n));

    const v = Math.max(15, Math.min(34, Math.round(22 + n * 14)));
    cImg.data[idx] = v + 1;
    cImg.data[idx + 1] = v;
    cImg.data[idx + 2] = Math.max(12, v - 2);
    cImg.data[idx + 3] = 255;

    const rough = Math.max(226, Math.min(254, Math.round(242 + n * 16)));
    rImg.data[idx] = rough;
    rImg.data[idx + 1] = rough;
    rImg.data[idx + 2] = rough;
    rImg.data[idx + 3] = 255;
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 1.5);

  const map = configureTexture(cCanvas, 8, 4, true);
  const normalMap = configureTexture(normalCanvas, 8, 4, false);
  const roughnessMap = configureTexture(rCanvas, 8, 4, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Soft elliptical ambient-occlusion contact shadow placed beneath each cinema seat
 * to ground chairs naturally into the carpeted steps at zero raymarch cost.
 */
export function createContactAoTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(3, 4, 7, 0.78)');
  grad.addColorStop(0.45, 'rgba(3, 4, 7, 0.48)');
  grad.addColorStop(0.78, 'rgba(3, 4, 7, 0.14)');
  grad.addColorStop(1.0, 'rgba(3, 4, 7, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createSoftBeamAlphaMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  grad.addColorStop(0.1, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  grad.addColorStop(0.88, 'rgba(255,255,255,0.05)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
