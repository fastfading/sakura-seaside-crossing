import * as THREE from 'three';

// ---- World / diorama constants -------------------------------------------------
export const BASE_HALF = 10;
export const BASE_BOTTOM = -1.45;
export const SEA_EDGE_Z = 6.15;         // quay wall line; sea is z > SEA_EDGE_Z
export const WATER_Y = -0.045;
export const SEABED_Y = -1.16;
export const ROAD_NEAR_Z = 4.40;        // coastal road, z range
export const ROAD_FAR_Z = 5.62;
export const ROAD_MID_Z = 5.01;
export const ROAD_Y = 0.055;
export const PROMENADE_Y = 0.072;
export const PATH_ZJ = -1.40;           // zebra / path meeting point x on the coastal road

// Track coordinate frame. Local +X runs along the rails (slight +Z slope in world),
// local +Z points across the rails toward the sea. Origin sits at the crossing.
export const RF_ROT = Math.atan2(-0.305, 0.952); // -0.3096 rad
export const RF_POS = new THREE.Vector3(0, 0, 0.1);
const C = Math.cos(RF_ROT), S = Math.sin(RF_ROT);
export function rfToWorld(x, y, z) {
  return new THREE.Vector3(RF_POS.x + x * C + z * S, y, RF_POS.z - x * S + z * C);
}
export function worldToRf(x, z) {
  const dx = x - RF_POS.x, dz = z - RF_POS.z;
  return { x: dx * C - dz * S, z: dx * S + dz * C };
}
export function rfPoint(x, z, y = 0) {
  const p = rfToWorld(x, y, z);
  return [p.x, p.y, p.z];
}

// Track geometry (in RF local units)
export const RAIL_TOP_Y = 0.242;
export const DECK_TOP_Y = 0.188;
export const GAUGE_HALF = 0.48;
export const PORTAL_X = 9.55;           // tunnel mouths; train is clipped here

export const PALETTE = {
  ink: 0x3b2238,
  inkSoft: 0x53344f,
  plum: 0x6f3d67,
  mauve: 0x9b5f90,
  rose: 0xf28bb0,
  pink: 0xffb5cb,
  blush: 0xffd6e0,
  cream: 0xfff0dc,
  gold: 0xffc46b,
  amber: 0xffa24d,
  horizon: 0xffb08a,
  skyMid: 0xb993d6,
  skyTop: 0x5f5fa8,
  seaDeep: 0x2f6d9e,
  seaMid: 0x47a6bd,
  seaShallow: 0x8edbd2,
  asphalt: 0x5d566b,
  stone: 0xaaa2a6,
  moss: 0x7d9c6e,
  leaf: 0x5c8f6d,
  leafDark: 0x38655a,
  steel: 0x595260,
};

export const SUN_DIR = new THREE.Vector3(0.84, 0.3, 0.45).normalize();
