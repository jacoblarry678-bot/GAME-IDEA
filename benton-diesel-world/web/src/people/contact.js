// Contact shadows: a soft dark patch on the ground under each person's
// feet. It grounds people everywhere, and is the only shadow they have on
// low quality (no shadow maps).
import * as THREE from 'three';

let texture = null;
function blobTexture() {
  if (texture) return texture;
  const N = 64;
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const d = Math.hypot((x + 0.5) / N * 2 - 1, (y + 0.5) / N * 2 - 1);
      const a = Math.pow(1 - THREE.MathUtils.smoothstep(d, 0.15, 1), 1.6);
      data[(y * N + x) * 4 + 3] = Math.round(a * 255);
    }
  }
  texture = new THREE.DataTexture(data, N, N);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

let geometry = null;
export function contactGeometry() {
  geometry ||= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return geometry;
}

// strength: darker where there are no shadow maps
export function contactMaterial(strength = 0.3) {
  return new THREE.MeshBasicMaterial({
    color: 0x000000, map: blobTexture(), transparent: true, opacity: strength, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
}

// size of the patch for a person of a given width (studs)
export const CONTACT_W = 1.7, CONTACT_L = 2.1;
