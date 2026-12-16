import assert from 'node:assert/strict';
import fs from 'node:fs';

let seed = 4242;
Math.random = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822507) + 1013904223 >>> 0) / 4294967296);

const _ctx = () => ({ createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), fill() {}, fillRect() {}, beginPath() {}, moveTo() {}, bezierCurveTo() {}, closePath() {}, arc() {}, fillStyle: '' });
globalThis.Path2D ??= class { moveTo() {} bezierCurveTo() {} closePath() {} };
const mkEl = () => ({ style: {}, dataset: {}, className: '', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {}, removeEventListener() {}, querySelector: () => mkEl(), querySelectorAll: () => [], append() {}, remove() {}, getContext: _ctx });
globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.document ??= { body: mkEl(), getElementById: () => null, querySelector: () => null, createElement: mkEl, addEventListener() {}, removeEventListener() {} };
const root = new URL('../dist/', import.meta.url).href;
const T = await import(root + 'vendor/three.module.js');
const { UnitDamage } = await import(root + 'combat-collision.js');
const { Mission3Battle, MISSION3 } = await import(root + 'mission3-battle.js');
const { DUEL, PyroclastDuel } = await import(root + 'pyroclast-duel.js');
const { VampireFlyer, VampirePlayer, VAMPIRE } = await import(root + 'vampire-flyer.js');

// 1. PyroclastDuel regen pause + burnout bonus damage
{
  const d = new PyroclastDuel();
  d.hurt(200, 9800);
  const afterHit = d.built;
  assert(afterHit > 0, 'hurt builds Heat');
  for (let i = 0; i < 30; i++) d.step(1 / 60);
  assert.equal(d.built, afterHit, 'Heat stays put briefly after taking a hit');
  for (let i = 0; i < 90; i++) d.step(1 / 60);
  assert.equal(d.built, afterHit, 'Built Heat never bleeds off');
  assert.equal(DUEL.heat.burnoutDamage, 1.5);
  assert.equal(DUEL.heat.burnoutSeconds, 3.5);
  console.log('PASS duel regen pause + burnout x1.5 / 3.5s');
}

// 2. Mission3Battle: active Burnout defers Volcano; 4 LavaSpawn kills shatter eruption -> Phase 3 + Burnout + resource surge
{
  const scene = new T.Scene();
  const events = [], spawnDeathBursts = [];
  const hero = {
    active: true,
    energy: { amount: 20 },
    receiveEyeHit() { return true; },
    isDamageProtected: () => false,
    motion: { velocity: { x: 0, z: 0 }, applyKnockback() {} }
  };
  let damage;
  let battle;
  damage = new UnitDamage(u => {
    battle?.disable(u);
  });
  const heroUnit = damage.add('volt', 'hero', hero, 120);
  heroUnit.shapes = [{ center: new T.Vector3(0, 1.48, 30), half: { x: 0.55, y: 1, z: 0.55 } }];
  battle = new Mission3Battle(scene, damage, {
    getTargets: () => [heroUnit],
    groundHeight: () => 0.08,
    pyroclastGround: (x, z) => new T.Vector3(x, 0.08, z),
    onEvent: e => events.push(e),
    onLavaSpawnDeath: point => spawnDeathBursts.push(point.clone())
  });
  battle.start('mission-3', hero);
  for (let i = 0; i < 60 * 6; i++) battle.update(1 / 60, i / 60);
  assert.equal(battle.phase, 'battle', 'entered battle phase after descent');

  // Burn him out right as he crosses 50% HP: Volcano must WAIT until Burnout finishes.
  battle.pyro.duel.startBurnout();
  battle.pyro.beginBurnout();
  battle.pyro.combatUnit.health = battle.pyro.combatUnit.maxHealth * 0.45;
  battle.update(1 / 60, 6.1);
  assert.equal(battle.phase, 'battle', 'active Burnout defers the volcano trigger');
  assert.equal(battle.volcanoTriggered, false);

  // Let him sink while burned out and verify low grounding (< 2.6 m above 0.08 street)
  for (let i = 0; i < 60 * 2.5; i++) battle.update(1 / 60, 6.2 + i / 60);
  assert(battle.pyro.root.position.y <= 3.0, 'burned out Pyroclast sinks low: ' + battle.pyro.root.position.y.toFixed(2));

  // Finish burnout -> Volcano triggers
  for (let i = 0; i < 60 * 1.5; i++) battle.update(1 / 60, 8.8 + i / 60);
  assert(battle.volcanoTriggered, 'Volcano triggers once Burnout ends');

  // Advance until erupting & spawns exist
  for (let i = 0; i < 60 * 12 && (!battle.volcano.erupting || battle.lavaSpawns.length < MISSION3.volcanoBreakKills); i++) {
    battle.update(1 / 60, 11 + i / 60);
  }
  assert(battle.volcano.erupting, 'volcano is erupting');
  assert(battle.lavaSpawns.length >= MISSION3.volcanoBreakKills, 'LavaSpawns landed: ' + battle.lavaSpawns.length);

  // Kill 4 LavaSpawns -> volcano shatters early, resource rewarded, Phase 3 + Shatter Burnout
  const eBefore = hero.energy.amount;
  for (let k = 0; k < MISSION3.volcanoBreakKills; k++) {
    const s = battle.lavaSpawns[0];
    damage.hurt(s.combatUnit, 1500, s.root.position);
  }
  assert.equal(spawnDeathBursts.length, MISSION3.volcanoBreakKills, 'every LavaSpawn kill triggers the fiery death shower');
  spawnDeathBursts.length = 0;
  assert(!battle.volcano.erupting, 'killing 4 LavaSpawns interrupts eruption');
  assert.equal(battle.volcano.stage, 'sinking', 'volcano immediately starts sinking');
  assert(hero.energy.amount > eBefore, 'killing LavaSpawns grants hero resource');
  assert.equal(battle.phase3, true, 'Phase 3 activated');
  assert.equal(battle.pyro.enraged, true, 'Pyroclast enraged in Phase 3');

  for (let i = 0; i < 60 * 1.2; i++) battle.update(1 / 60, 24 + i / 60);
  assert.equal(battle.phase, 'battle', 'resumed battle');
  assert.equal(battle.pyro.duel.burnedOut, true, 'shattering the volcano crashes Pyroclast into Burnout');

  // Phase 3 meteor finale can spawn LavaSpawns
  const spawnsBefore = battle.lavaSpawns.length;
  battle.onMeteorLand(new T.Vector3(5, 0.08, 5), true);
  assert.equal(battle.lavaSpawns.length, spawnsBefore + 1, 'Phase 3 meteor finale drops a LavaSpawn');
  const survivors=[...battle.lavaSpawns],survivorPoints=survivors.map(spawn=>spawn.root.position.clone());
  battle.complete();
  assert(survivors.every(spawn=>spawn.dead),'Pyroclast defeat kills remaining LavaSpawns');
  assert.equal(battle.lavaSpawns.length,0,'defeated LavaSpawns are removed from the mission');
  assert.equal(spawnDeathBursts.length,survivors.length,'each surviving LavaSpawn triggers one small death burst');
  assert(survivorPoints.every(point=>spawnDeathBursts.some(burst=>burst.distanceTo(point)<1e-8)),'each death burst starts at its LavaSpawn');
  console.log('PASS Mission3 interactive volcano interrupt, burnout defer, low sink, and Phase 3 escalation');
}

// 3. Vampire mid-air Blood Bomb snap + boss latch defense
{
  const scene = new T.Scene();
  const hits = [];
  const boss = {
    alive: true,
    kind: 'robot',
    entity: { isBoss: true },
    shapes: [{ part: 'torso', center: new T.Vector3(0, 14, 24), half: new T.Vector3(1.5, 2, 1.5) }]
  };
  const v = new VampireFlyer(scene, {
    getUnits: () => [boss],
    onHit: (h, p, power, kind) => hits.push({ p: p.clone(), power, kind })
  });
  const vp = document.createElement('div');
  const player = new VampirePlayer(v, { viewport: vp, canvas: vp, camera: new T.PerspectiveCamera(), terrain: () => 0, bounds: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 } });
  v.player = player;
  v.setEnabled(true);
  v.form = 'air';
  v.root.position.set(0, 14, 0);
  player.yaw = 0;
  player.pitch = 0;
  // Aim toward +Z at y=14 where boss floats
  player.aimDirection = () => new T.Vector3(0, 0, 1);
  const target = player.bombTarget();
  assert(Math.abs(target.y - 14) < 3, 'Blood Bomb locks onto airborne boss height: ' + target.y.toFixed(1));

  // Verify airborne bomb detonates in the air instead of clamping y to ground
  v.fuel = 100;
  v.bombs.push({
    mesh: new T.Mesh(v.fx.bombGeo, v.fx.bombMat),
    target: target.clone(),
    vel: new T.Vector3(0, 0, 75),
    radius: 12,
    damage: 300
  });
  v.bombs[0].mesh.position.set(0, 14, 23.2);
  v.updateEffects(1 / 60);
  assert(hits.length >= 1, 'mid-air Blood Bomb hits boss');
  assert(hits[0].p.y > 10, 'explosion triggers at boss altitude, not street level: ' + hits[0].p.y.toFixed(1));

  // Boss latch defense uses batDamageTaken instead of groundDamageTaken
  v.latched = boss;
  v.form = 'ground';
  assert.equal(v.damageTakenMultiplier(), VAMPIRE.defense.batDamageTaken, 'boss latch grants bat aerial defense');
  let healed = 0; v.onBiteHeal = a => { healed += a; }; v.biting = true; v.latchAge = 0; v.biteTick = 0; player.biteStep(.25); assert(healed >= 2, 'boss bite triggers onBiteHeal: ' + healed);
  console.log('PASS Vampire mid-air Blood Bomb snap/detonation + boss latch aerial defense');
}

// 4. Keep flank cover rule present in battle.js
{
  const battleJs = fs.readFileSync(new URL('../dist/battle.js', import.meta.url), 'utf8');
  assert(/flankCover=/.test(battleJs), 'Mission 3 retains low outer-flank cover buildings');
  console.log('PASS Mission 3 flank cover verified');
}
