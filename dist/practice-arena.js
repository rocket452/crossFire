import * as THREE from './vendor/three.module.js';

// A digital-simulation training space layered over the Combat Testing scene: flat grid ground,
// monolithic skyscraper blocks, endless orb targets and quick enemy spawns. The player is already
// invulnerable in testing (no hero health pool), so practice inherits infinite health.
export const PRACTICE = Object.freeze({
  groundColor: '#02100a',
  gridColor: '#2bff86',
  towerColor: '#03150b',
  edgeColor: '#2bff86',
  fogColor: '#010805',
  fogNear: 12,
  fogFar: 190,
  orbColor: '#7dffc4',
  orbCoreColor: '#d9ffe9',
  orbHealth: 60,
  orbRadius: .9,
  orbRespawnSeconds: 2.5,
  orbCount: 8,
  orbMinHeight: 5,
  orbMaxHeight: 15,
  maxOrbs: 24,
});

const ORB_SHAPE_ROTATION = { x: 0, y: 0, z: 0, w: 1 };

export class PracticeArena {
  constructor({ scene, camera, renderer, physics, unitDamage, chunkBatches = {}, buildings = [], bounds, onEvent = () => {} }) {
    Object.assign(this, { scene, camera, renderer, physics, unitDamage, chunkBatches, buildings, onEvent });
    this.bounds = bounds || { minX: -56, maxX: 56, minZ: -56, maxZ: 56 };
    this.clock = 0;
    this.sequence = 0;
    this.orbs = [];
    this.buildEnvironment();
    this.buildHud();
    for (let i = 0; i < PRACTICE.orbCount; i++) this.spawnOrb();
  }

  // ---- world look -------------------------------------------------------------------------
  buildEnvironment() {
    const b = this.bounds, width = Math.max(1, b.maxX - b.minX), depth = Math.max(1, b.maxZ - b.minZ);
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    if (this.scene.fog) {
      this.scene.fog.color.set(PRACTICE.fogColor);
      this.scene.fog.near = PRACTICE.fogNear;
      this.scene.fog.far = Math.min(this.scene.fog.far, PRACTICE.fogFar);
    }
    this.scene.background = new THREE.Color(PRACTICE.fogColor);

    // Plain ground: one dark sheet over the streets, with a faint neon lattice above it.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 2.4, depth * 2.4),
      new THREE.MeshBasicMaterial({ color: PRACTICE.groundColor, side: THREE.DoubleSide })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(cx, .06, cz);
    ground.name = 'practice-ground';
    this.scene.add(ground);

    const span = Math.max(width, depth) * 2.4;
    const grid = new THREE.GridHelper(span, Math.max(2, Math.round(span / 6)), PRACTICE.gridColor, PRACTICE.gridColor);
    grid.material.transparent = true;
    grid.material.opacity = .30;
    grid.material.depthWrite = false;
    grid.position.set(cx, .075, cz);
    this.scene.add(grid);

    // Tall monoliths where the skyscrapers stand: dark slabs with a wireframe outline.
    this.towers = [];
    for (const building of this.buildings) {
      // The slab is drawn from the building's real collision chunks, so what you see is what you hit.
      const box = this.collisionBox(building);
      const footprint = Math.max(8, (building.footprint ?? 12) * 1.15);
      const height = box ? box.top - box.bottom : Math.max(26, (building.floors ?? 12) * 3.2 + 12);
      const geometry = box
        ? new THREE.BoxGeometry(box.maxX - box.minX, height, box.maxZ - box.minZ)
        : new THREE.BoxGeometry(footprint, height, footprint);
      const slab = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: PRACTICE.towerColor }));
      slab.position.set(box ? (box.minX + box.maxX) / 2 : building.x, box ? (box.top + box.bottom) / 2 : height / 2, box ? (box.minZ + box.maxZ) / 2 : building.z);
      const outline = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry),
        new THREE.LineBasicMaterial({ color: PRACTICE.edgeColor, transparent: true, opacity: .5 })
      );
      outline.position.copy(slab.position);
      this.scene.add(slab, outline);
      this.towers.push(slab, outline);
    }

    // The detailed city is replaced by the slabs and grid; its collision stays where it was.
    for (const batch of Object.values(this.chunkBatches || {})) {
      if (batch?.main) batch.main.visible = false;
      if (batch?.shadow) batch.shadow.visible = false;
    }
  }

  // Axis-aligned bounds of a building's intact collision chunks (null when the physics has no record of it).
  collisionBox(building) {
    const record = this.physics?.buildings?.get?.(building.id);
    if (!record?.chunks?.length) return null;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, top = -Infinity, bottom = Infinity;
    for (const c of record.chunks) {
      if (c.collisionDisabled || c.hidden || c.hasDetached) continue;
      const p = c.body.position, yaw = c.yaw || 0, cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw));
      const ex = c.size[0] / 2 * cos + c.size[2] / 2 * sin, ez = c.size[0] / 2 * sin + c.size[2] / 2 * cos;
      minX = Math.min(minX, p.x - ex); maxX = Math.max(maxX, p.x + ex);
      minZ = Math.min(minZ, p.z - ez); maxZ = Math.max(maxZ, p.z + ez);
      top = Math.max(top, p.y + c.size[1] / 2); bottom = Math.min(bottom, Math.max(0, p.y - c.size[1] / 2));
    }
    return Number.isFinite(minX) && top - bottom > 3 ? { minX, maxX, minZ, maxZ, top, bottom } : null;
  }

  // ---- orb targets ------------------------------------------------------------------------
  randomOrbPosition() {
    const b = this.bounds, inset = 12;
    return new THREE.Vector3(
      b.minX + inset + Math.random() * Math.max(1, b.maxX - b.minX - inset * 2),
      PRACTICE.orbMinHeight + Math.random() * (PRACTICE.orbMaxHeight - PRACTICE.orbMinHeight),
      b.minZ + inset + Math.random() * Math.max(1, b.maxZ - b.minZ - inset * 2)
    );
  }

  spawnOrb(position = null) {
    if (this.orbs.length >= PRACTICE.maxOrbs) return null;
    const radius = PRACTICE.orbRadius;
    const mesh = new THREE.Group();
    const cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius, 1),
      new THREE.MeshBasicMaterial({ color: PRACTICE.orbColor, wireframe: true, transparent: true, opacity: .75 })
    );
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius * .5, 1),
      new THREE.MeshBasicMaterial({ color: PRACTICE.orbCoreColor })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.3, .02, 6, 28),
      new THREE.MeshBasicMaterial({ color: PRACTICE.orbCoreColor, transparent: true, opacity: .55 })
    );
    mesh.add(cage, core, ring);
    const at = position || this.randomOrbPosition();
    mesh.position.copy(at);
    this.scene.add(mesh);

    const id = 'practice-orb-' + (++this.sequence);
    const unit = this.unitDamage.add(id, 'orb', { root: mesh, isPracticeOrb: true, hitFlash: 0, recordHit() { this.hitFlash = .12; } }, PRACTICE.orbHealth);
    unit.shapes = [{ center: { x: at.x, y: at.y, z: at.z }, half: { x: radius, y: radius, z: radius }, rotation: ORB_SHAPE_ROTATION }];
    const orb = { unit, mesh, ring, base: at.clone(), phase: Math.random() * Math.PI * 2, respawnAt: 0 };
    this.orbs.push(orb);
    return orb;
  }

  clearOrbs() {
    for (const orb of this.orbs) {
      this.scene.remove(orb.mesh);
      const index = this.unitDamage.units.indexOf(orb.unit);
      if (index >= 0) this.unitDamage.units.splice(index, 1);
    }
    this.orbs.length = 0;
  }

  // Called from disableUnit() before the generic unit path handles an orb.
  disable(unit) {
    if (unit?.kind !== 'orb') return false;
    const orb = this.orbs.find(entry => entry.unit === unit);
    if (!orb) return false;
    orb.respawnAt = this.clock + PRACTICE.orbRespawnSeconds;
    orb.mesh.visible = false;
    this.onEvent('Orb target down · reforming.');
    return true;
  }

  // ---- frame update -----------------------------------------------------------------------
  update(dt, time) {
    this.clock = time;
    for (const orb of this.orbs) {
      if (!orb.unit.alive) {
        if (orb.mesh.visible) orb.mesh.visible = false;
        if (orb.respawnAt && time >= orb.respawnAt) {
          orb.unit.health = orb.unit.maxHealth;
          orb.unit.alive = true;
          orb.respawnAt = 0;
        }
        continue;
      }
      orb.mesh.visible = true;
      const y = orb.base.y + Math.sin(time * 1.3 + orb.phase) * .5;
      orb.mesh.position.y = y;
      orb.mesh.rotation.y += dt * .8;
      orb.mesh.rotation.x += dt * .35;
      orb.ring.rotation.z += dt * 1.6;
      const flash = orb.unit.entity.hitFlash || 0;
      orb.mesh.scale.setScalar(1 + flash * 1.5);
      orb.unit.entity.hitFlash = Math.max(0, flash - dt);
      const shape = orb.unit.shapes[0];
      if (shape) { shape.center.x = orb.mesh.position.x; shape.center.y = y; shape.center.z = orb.mesh.position.z; }
    }
  }

  // ---- spawn controls ---------------------------------------------------------------------
  setControl(id, value) {
    const element = document.getElementById(id);
    if (!element) return false;
    element.value = value;
    element.dispatchEvent(new Event('change'));
    return true;
  }

  spawnEnemies(kind) {
    if (kind === 'bruisers') {
      this.setControl('test-enemy-preset', 'basic');
      this.setControl('test-drones', '0');
    } else if (kind === 'drone') {
      this.setControl('test-enemy-preset', 'drone');
    } else return;
    document.getElementById('test-spawn')?.click();
    this.onEvent(kind === 'drone' ? 'Combat drone deployed.' : 'Bruiser squad deployed.');
  }

  action(name) {
    if (name === 'orb') this.spawnOrb();
    else if (name === 'clear-orbs') this.clearOrbs();
    else this.spawnEnemies(name);
  }

  buildHud() {
    if (document.querySelector('.practice-hud')) return;
    const style = document.createElement('style');
    style.textContent = `
.practice-hud{position:fixed;left:16px;bottom:16px;z-index:40;display:flex;flex-direction:column;gap:8px;padding:13px 15px;background:rgba(1,12,6,.84);border:1px solid rgba(43,255,134,.65);color:#8bffc9;font:12px/1.45 ui-monospace,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;box-shadow:0 0 26px rgba(43,255,134,.16);max-width:min(320px,calc(100vw - 32px))}
.practice-hud b{color:#d2ffe5;font-size:13px;letter-spacing:.16em}
.practice-hud small{opacity:.65;text-transform:none;letter-spacing:.02em}
.practice-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.practice-hud button{appearance:none;background:rgba(43,255,134,.06);border:1px solid rgba(43,255,134,.45);color:#b9ffd7;font:inherit;padding:7px 8px;cursor:pointer;text-align:left}
.practice-hud button:hover{background:rgba(43,255,134,.18);border-color:#2bff86}
.practice-scanlines{position:fixed;inset:0;z-index:39;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,30,12,.25) 0 1px,transparent 1px 3px);opacity:.35}`;
    document.head.append(style);
    const hud = this.hud = document.createElement('div');
    hud.className = 'practice-hud';
    hud.innerHTML = `<b>⌗ Practice Arena</b><small>Simulation space · infinite health</small>
<div class="practice-actions">
<button type="button" data-practice="bruisers">Spawn bruisers</button>
<button type="button" data-practice="drone">Spawn drone</button>
<button type="button" data-practice="orb">Spawn orb</button>
<button type="button" data-practice="clear-orbs">Clear orbs</button>
</div>`;
    hud.addEventListener('click', event => {
      const action = event.target.closest?.('[data-practice]')?.dataset.practice;
      if (action) this.action(action);
    });
    document.body.append(hud);
    const scanlines = document.createElement('div');
    scanlines.className = 'practice-scanlines';
    document.body.append(scanlines);
  }
}
