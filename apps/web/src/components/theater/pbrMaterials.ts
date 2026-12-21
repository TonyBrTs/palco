import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic pseudo-random generator for consistent realistic micro-grain across renders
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

function configureTileTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Woven cinema velvet / upholstery fabric PBR maps:
 * subtle micro-weave + soft vertical channel stitching + fine fiber roughness variation.
 */
export function createVelvetFabricPbr(): PbrTextureSet {
  const size = 512;
  const rng = mulberry32(104729);

  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Fine cross-hatch textile weave
      const warp = Math.sin(x * 1.45) * 0.5 + 0.5;
      const weft = Math.sin(y * 1.45 + (x % 4 === 0 ? 1.2 : 0)) * 0.5 + 0.5;
      const weave = (warp * 0.55 + weft * 0.45);
      const fiberNoise = (rng() - 0.5) * 18;

      // Subtle vertical upholstery channel seam creases (3 channels across seat)
      const u = x / size;
      const seamDist = Math.min(Math.abs(u - 0.33), Math.abs(u - 0.67));
      const seamDip = seamDist < 0.016 ? (1 - seamDist / 0.016) * 46 : 0;

      // Neutral white-grey base so instance color multiplies cleanly while preserving subtle AO/grain
      const shade = Math.max(150, Math.min(255, Math.round(234 + (weave - 0.5) * 18 + fiberNoise - seamDip)));
      cImg.data[idx] = shade;
      cImg.data[idx + 1] = shade;
      cImg.data[idx + 2] = shade;
      cImg.data[idx + 3] = 255;

      const bump = Math.max(0, Math.min(255, Math.round(135 + (weave - 0.5) * 58 + fiberNoise * 1.4 - seamDip * 1.8)));
      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      // Velvet stays matte in crevices and slightly smoother along woven ridges
      const rough = Math.max(165, Math.min(245, Math.round(212 - (weave - 0.5) * 26 + seamDip * 0.6 + fiberNoise * 0.5)));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = configureTileTexture(colorCanvas, 1.5, 1.5, true);
  const bumpMap = configureTileTexture(bumpCanvas, 1.5, 1.5, false);
  const roughnessMap = configureTileTexture(roughCanvas, 1.5, 1.5, false);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Pebbled luxury leather PBR maps for VIP recliners:
 * organic leather cell grain + subtle quilted stitching + realistic specular roughness variation.
 */
export function createPebbledLeatherPbr(): PbrTextureSet {
  const size = 512;
  const rng = mulberry32(48271);

  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base fill
  cCtx.fillStyle = '#ebebeb';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#8c8c8c';
  rCtx.fillRect(0, 0, size, size);

  // Organic pebble cells
  for (let i = 0; i < 6500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 1.6 + rng() * 2.6;
    const lum = Math.round(138 + rng() * 72);
    const colLum = Math.round(228 + (rng() - 0.5) * 18);
    const roughLum = Math.round(108 + rng() * 52);

    bCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();

    cCtx.fillStyle = `rgb(${colLum},${colLum},${colLum})`;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    rCtx.fillStyle = `rgb(${roughLum},${roughLum},${roughLum})`;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Subtle horizontal bolster stitching crease
  for (const sy of [size * 0.34, size * 0.68]) {
    cCtx.strokeStyle = 'rgba(0,0,0,0.18)';
    cCtx.lineWidth = 4;
    cCtx.beginPath();
    cCtx.moveTo(0, sy);
    cCtx.lineTo(size, sy);
    cCtx.stroke();

    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 5;
    bCtx.beginPath();
    bCtx.moveTo(0, sy);
    bCtx.lineTo(size, sy);
    bCtx.stroke();
  }

  const map = configureTileTexture(colorCanvas, 1.4, 1.4, true);
  const bumpMap = configureTileTexture(bumpCanvas, 1.4, 1.4, false);
  const roughnessMap = configureTileTexture(roughCanvas, 1.4, 1.4, false);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Dark architectural cinema carpet PBR maps (fine looped pile texture).
 */
export function createCinemaCarpetPbr(): PbrTextureSet {
  const size = 256;
  const rng = mulberry32(99173);

  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const stripe = Math.sin(y * 0.45) * 4;
      const n = (rng() - 0.5) * 16;
      const base = Math.max(12, Math.min(44, Math.round(22 + stripe * 0.5 + n * 0.5)));
      cImg.data[idx] = base;
      cImg.data[idx + 1] = base + 1;
      cImg.data[idx + 2] = base + 4;
      cImg.data[idx + 3] = 255;

      const bump = Math.max(0, Math.min(255, Math.round(128 + n * 4 + stripe * 4)));
      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      const rough = Math.max(210, Math.min(255, Math.round(236 + n)));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = configureTileTexture(colorCanvas, 12, 12, true);
  const bumpMap = configureTileTexture(bumpCanvas, 12, 12, false);
  const roughnessMap = configureTileTexture(roughCanvas, 12, 12, false);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Soft-feathered vertical alpha gradient texture so volumetric light cones
 * fade organically into the theater air without hard geometric edges.
 */
export function createSoftBeamAlphaMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  grad.addColorStop(0.08, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  grad.addColorStop(0.85, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
