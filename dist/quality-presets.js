export const PRESETS = {
  low: {
    label: 'Low',
    renderScale: 0.6,
    maxPixelRatio: 1.0,
    minPixelRatio: 0.6,
    maxPixels: 900000,
    shadowMapSize: 512,
    shadowDistance: 45,
    physicsIterations: 3,
    cameraFar: 700, // draw distance matches High (battle.js also copies High's live values at boot)
    fogFar: 520,
    maxActiveDebris: 40,
  },
  medium: {
    label: 'Medium',
    renderScale: 0.85,
    maxPixelRatio: 1.2,
    minPixelRatio: 0.75,
    maxPixels: 1500000,
    shadowMapSize: 1024,
    shadowDistance: 80,
    physicsIterations: 4,
    cameraFar: 700,
    fogFar: 520,
    maxActiveDebris: 120,
  },
  // High reproduces the scene's existing defaults. Values that vary by scene
  // mode or device are captured at boot in battle.js before initQuality().
  high: {
    label: 'High',
    renderScale: 1.0,
    maxPixelRatio: 1.15, // PIXEL_RATIO_CAP: the runtime cap in battle.js
    minPixelRatio: 0.75,
    maxPixels: 2000000,
    shadowMapSize: 1024, // sun.shadow.mapSize
    shadowDistance: 120, // SHADOW_FOCUS.halfSize
    physicsIterations: 5, // world.solver.iterations
    cameraFar: 700,
    fogFar: 520,
    maxActiveDebris: Infinity,
  },
};

const KEY = 'crossfire.quality';
const appliers = [];
let current = 'high';

export function onApply(fn) { appliers.push(fn); }
export function getPreset(name) { return PRESETS[name] || PRESETS.high; }
export function getQuality() { return current; }

export function applyQuality(name) {
  if (!PRESETS[name]) name = 'high';
  current = name;
  const p = PRESETS[name];
  for (const fn of appliers) fn(p, name);
}

export function setQuality(name) {
  if (!PRESETS[name]) return;
  localStorage.setItem(KEY, name);
  applyQuality(name);
}

export function initQuality() {
  const saved = localStorage.getItem(KEY);
  applyQuality(PRESETS[saved] ? saved : 'high');
}

// Bloom (the neon glow pass) can be switched off from the options menu, e.g. to test its frame cost. Remembered in localStorage.
const BLOOM_KEY = 'crossfire.bloom';
export const bloomOption = {
  enabled: (() => { try { return localStorage.getItem(BLOOM_KEY) !== 'off'; } catch { return true; } })(),
  set(on) { this.enabled = !!on; try { localStorage.setItem(BLOOM_KEY, on ? 'on' : 'off'); } catch {} }
};
