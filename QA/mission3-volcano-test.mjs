import assert from 'node:assert/strict';
// Deterministic randomness so the scattered lava targets repeat between runs.
let seed = 12345; Math.random = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822507) + 1013904223 >>> 0) / 4294967296);
globalThis.document = { getElementById: () => null };
const root = new URL('../dist/', import.meta.url).href;
const T = await import(root + 'vendor/three.module.js');
const { Volcano } = await import(root + 'mission3-volcano.js');

const scene = new T.Scene();
const bounds = { minX: -80, maxX: 80, minZ: -80, maxZ: 80 };
const booms = [], rumbles = [], impacts = [];
const vol = new Volcano(scene, {
  position: { x: 0, z: 0 }, bounds, groundY: .08, height: 38, maxBalls: 10, ballInterval: .62,
  riseSeconds: 9, rumbleSeconds: 4.5, sinkSeconds: 3.2,
  getPlayerPosition: () => ({ x: 24, y: 0, z: -18 }),
  onImpact: p => impacts.push(p), onRumble: n => rumbles.push(n), onBoom: p => booms.push(p)
});

const dt = 1 / 60;
const step = seconds => { for (let i = 0; i < Math.round(seconds / dt); i++) vol.update(dt, i * dt); };

vol.rise(9);
vol.startEruption(10);
assert.equal(vol.stage, 'rumble', 'the ground cracks before the rock moves');
assert.equal(vol.group.visible, true);
assert.equal(vol.raise, 0, 'nothing has risen yet');

step(2);
assert.equal(vol.stage, 'rumble');
assert.equal(vol.raise, 0, 'the mountain stays underground while the ground splits');
assert(vol.cracks.some(crack => crack.material.opacity > 0), 'the ground fissures glow during the rumble');
assert(booms.length >= 1, 'the rumble booms');

step(2.6);
assert.equal(vol.stage, 'rising', 'the rock breaks ground after the rumble');
assert(vol.raise > 0 && vol.raise < 1, 'the rise starts slowly');
const firstRaise = vol.raise;
step(2);
assert(vol.raise > firstRaise, 'the mountain keeps climbing');
assert(vol.raise < 1, 'it does not snap to full height');

step(4);
assert.equal(vol.erupting, true, 'the eruption starts while the mountain is still climbing');
assert(vol.raise >= .6, 'the eruption waits for the crater to clear the ground');

step(6);
assert.equal(vol.raise, 1, 'the mountain finishes its slow climb');
assert.equal(vol.stage, 'risen');
assert(booms.length >= 4, 'booms punctuate the rise: ' + booms.length);
assert(rumbles.length > 100, 'camera rumble runs through the whole sequence');
assert(Math.max(...rumbles) <= 1, 'rumble strength is normalised');

step(4);
assert.equal(vol.erupting, false);
assert.equal(vol.stage, 'sinking', 'the eruption hands over to a slow sink');
const sinkingRaise = vol.raise;
step(1);
assert(vol.raise < sinkingRaise, 'the mountain keeps sinking');
step(3);
assert.equal(vol.raise, 0);
assert.equal(vol.group.visible, false, 'the volcano hides once it has sunk');

assert(impacts.length >= 8, 'lava lands across the map: ' + impacts.length);
assert(impacts.every(p => p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ), 'impacts stay on the map');
console.log('PASS staged volcano: rumble, slow rise, eruption at 60% height, slow sink', JSON.stringify({
  booms: booms.length, rumbleFrames: rumbles.length, impacts: impacts.length
}));
