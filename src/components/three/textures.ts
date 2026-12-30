import * as THREE from 'three';

export interface ProceduralTextureSet {
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Subtle stylized turf texture with tonal blade noise
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 256;
  grassCanvas.height = 256;
  const gctx = grassCanvas.getContext('2d')!;
  gctx.fillStyle = '#264b3d';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 97) % 256;
    const y = (i * 53 + Math.floor(i / 256) * 19) % 256;
    const light = (i % 5 === 0) ? '#32604e' : (i % 3 === 0) ? '#1f4034' : '#2c5444';
    gctx.fillStyle = light;
    gctx.fillRect(x, y, 2, 3);
  }
  const grass = new THREE.CanvasTexture(grassCanvas);
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.wrapS = THREE.RepeatWrapping;
  grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(14, 14);
  grass.anisotropy = maxAnisotropy;

  // 2. Asphalt road texture with fine aggregate and subtle tire sheen
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 256;
  roadCanvas.height = 128;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#2f3d42';
  rctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 71) % 256;
    const y = (i * 37) % 128;
    rctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    rctx.fillRect(x, y, 2, 2);
  }
  // Edge curb lines
  rctx.fillStyle = '#5c7073';
  rctx.fillRect(0, 4, 256, 3);
  rctx.fillRect(0, 121, 256, 3);
  // Dashed center line
  rctx.fillStyle = '#d3e0d6';
  for (let x = 14; x < 256; x += 64) {
    rctx.fillRect(x, 62, 34, 4);
  }
  const asphalt = new THREE.CanvasTexture(roadCanvas);
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.wrapT = THREE.ClampToEdgeWrapping;
  asphalt.repeat.set(9, 1);
  asphalt.anisotropy = maxAnisotropy;

  // 3. Subtle roof shingle courses
  const roofCanvas = document.createElement('canvas');
  roofCanvas.width = 128;
  roofCanvas.height = 128;
  const fctx = roofCanvas.getContext('2d')!;
  fctx.fillStyle = '#f2f2f2';
  fctx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 8; row++) {
    const y = row * 16;
    fctx.fillStyle = row % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    fctx.fillRect(0, y, 128, 14);
    fctx.fillStyle = 'rgba(0,0,0,0.16)';
    fctx.fillRect(0, y + 14, 128, 2);
    const offset = row % 2 === 0 ? 0 : 12;
    for (let x = offset; x < 128; x += 24) {
      fctx.fillRect(x, y, 1.5, 16);
    }
  }
  const roofTile = new THREE.CanvasTexture(roofCanvas);
  roofTile.colorSpace = THREE.SRGBColorSpace;
  roofTile.wrapS = THREE.RepeatWrapping;
  roofTile.wrapT = THREE.RepeatWrapping;
  roofTile.repeat.set(2, 2);
  roofTile.anisotropy = maxAnisotropy;

  // 4. Soft radial contact shadow decal texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(3, 14, 16, 0.65)');
  grad.addColorStop(0.55, 'rgba(3, 14, 16, 0.3)');
  grad.addColorStop(1, 'rgba(3, 14, 16, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const shadowBlob = new THREE.CanvasTexture(shadowCanvas);

  return {
    grass,
    asphalt,
    roofTile,
    shadowBlob,
    dispose: () => {
      grass.dispose();
      asphalt.dispose();
      roofTile.dispose();
      shadowBlob.dispose();
    },
  };
}
