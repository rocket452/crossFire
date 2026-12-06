import * as THREE from './vendor/three.module.js';

const IDENTITY_ROTATION = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });
const UP = new THREE.Vector3(0, 1, 0);

// The city is already burning when Mission 3 starts: crossed flame cones on every block plus drifting smoke.
export class CityFire {
  constructor(scene, buildings = []) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'Mission 3 city fires';
    scene.add(this.group);
    this.flames = [];
    this.smoke = [];
    const flameGeometry = new THREE.ConeGeometry(1, 1, 7, 1, true);
    const smokeGeometry = new THREE.ConeGeometry(.55, 1, 6, 1, true);
    for (const [i, building] of buildings.entries()) {
      const footprint = Math.max(6, building.footprint ?? 10);
      const height = Math.max(12, (building.floors ?? 8) * 3);
      for (let k = 0; k < 2; k++) {
        const mesh = new THREE.Mesh(flameGeometry, new THREE.MeshBasicMaterial({
          color: k ? '#ffb02e' : '#ff4d12', transparent: true, opacity: .5, depthWrite: false,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide
        }));
        mesh.position.set(building.x + (k ? .35 : -.3) * footprint, height * (.35 + .2 * k), building.z + (k ? -.3 : .35) * footprint);
        this.group.add(mesh);
        this.flames.push({ mesh, baseY: mesh.position.y, phase: i * 1.7 + k * 2.3, width: 2.2 + Math.min(4, footprint * .18), height: 6 + Math.min(10, height * .25) });
      }
      const smoke = new THREE.Mesh(smokeGeometry, new THREE.MeshBasicMaterial({ color: '#161616', transparent: true, opacity: .32, depthWrite: false, side: THREE.DoubleSide }));
      smoke.position.set(building.x, height * .75, building.z);
      this.group.add(smoke);
      this.smoke.push({ mesh: smoke, baseY: height * .75, phase: i, scale: footprint * .5 });
    }
  }

  update(dt, time) {
    for (const flame of this.flames) {
      const flicker = .75 + .25 * Math.sin(time * 9 + flame.phase) + .12 * Math.sin(time * 23 + flame.phase * 2);
      const sy = flame.height * (.7 + .3 * flicker);
      flame.mesh.scale.set(flame.width * flicker, sy, flame.width * flicker);
      flame.mesh.position.y = flame.baseY + sy / 2;
      flame.mesh.rotation.y = time * .6 + flame.phase;
      flame.mesh.material.opacity = .3 + .25 * flicker;
    }
    for (const puff of this.smoke) {
      puff.mesh.rotation.y = -time * .15 + puff.phase;
      puff.mesh.position.y = puff.baseY + Math.sin(time * .5 + puff.phase) * 1.5;
      puff.mesh.scale.setScalar(puff.scale * (1 + Math.sin(time * .4 + puff.phase) * .12));
    }
  }

  setEnabled(enabled) { this.group.visible = enabled; }
  reset() { this.group.visible = true; }
}

// Short burning rubble piles left where buildings were cleared from the player's start area.
export class RubbleField {
  constructor(scene, spots = []) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'Mission 3 burning rubble';
    scene.add(this.group);
    this.flames = [];
    const flameGeometry = new THREE.ConeGeometry(1, 1, 7, 1, true);
    const rubbleMaterial = new THREE.MeshStandardMaterial({ color: '#2a2420', roughness: 1 });
    for (const [i, spot] of spots.entries()) {
      const footprint = Math.max(6, spot.footprint ?? 10);
      const height = 1.1 + (i % 3) * .45;
      const pile = new THREE.Mesh(new THREE.BoxGeometry(footprint * .55, height, footprint * .5), rubbleMaterial);
      pile.position.set(spot.x, height / 2, spot.z);
      pile.rotation.y = i * .7;
      this.group.add(pile);
      for (let k = 0; k < 3; k++) {
        const size = 1.2 + k * .5;
        const piece = new THREE.Mesh(new THREE.BoxGeometry(size, .55, size * .8), rubbleMaterial);
        piece.position.set(spot.x + Math.cos(k * 2.1) * footprint * .32, .28, spot.z + Math.sin(k * 2.1) * footprint * .32);
        piece.rotation.set(k * .4, k * 1.1, k * .2);
        this.group.add(piece);
      }
      for (let k = 0; k < 2; k++) {
        const mesh = new THREE.Mesh(flameGeometry, new THREE.MeshBasicMaterial({
          color: k ? '#ffb02e' : '#ff4d12', transparent: true, opacity: .5, depthWrite: false,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide
        }));
        mesh.position.set(spot.x + (k - .5) * footprint * .3, height, spot.z + (k ? -.3 : .3) * footprint * .3);
        this.group.add(mesh);
        this.flames.push({ mesh, baseY: height, phase: i * 1.9 + k * 2.1, width: 2 + footprint * .1, height: 3.5 + (i % 3) });
      }
    }
  }

  update(dt, time) {
    for (const flame of this.flames) {
      const flicker = .75 + .25 * Math.sin(time * 9 + flame.phase) + .12 * Math.sin(time * 23 + flame.phase * 2);
      const sy = flame.height * (.7 + .3 * flicker);
      flame.mesh.scale.set(flame.width * flicker, sy, flame.width * flicker);
      flame.mesh.position.y = flame.baseY + sy / 2;
      flame.mesh.rotation.y = time * .6 + flame.phase;
      flame.mesh.material.opacity = .3 + .25 * flicker;
    }
  }
}

// A massive volcano that rises under Pyroclast, erupts for a fixed time and sinks again. Lava balls are ballistic and
// each carries a ground-ring telegraph marking where it will land; the landing is reported through onImpact.
export class Volcano {
  constructor(scene, { position, bounds, groundY = 0, height = 30, maxBalls = 9, ballInterval = .62, getPlayerPosition = null, onImpact = () => {}, onEruptionEnd = () => {} }) {
    Object.assign(this, { scene, bounds, groundY, height, maxBalls, ballInterval, getPlayerPosition, onImpact, onEruptionEnd });
    this.center = new THREE.Vector3(position.x, groundY, position.z);
    this.group = new THREE.Group();
    this.group.position.set(position.x, groundY, position.z);
    this.group.visible = false;
    scene.add(this.group);

    this.rock = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 20, height, 12, 3),
      new THREE.MeshStandardMaterial({ color: '#241612', roughness: .95, metalness: .05, flatShading: true })
    );
    this.crater = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 1.4, 14), new THREE.MeshBasicMaterial({ color: '#ff7a1a' }));
    this.fountain = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 10, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    this.light = new THREE.PointLight('#ff6a22', 0, 90, 2);
    this.group.add(this.rock, this.crater, this.fountain, this.light);

    this.ballGeometry = new THREE.IcosahedronGeometry(1.15, 1);
    this.glowGeometry = new THREE.IcosahedronGeometry(1.9, 1);
    this.ballMaterial = new THREE.MeshBasicMaterial({ color: '#ff7a1a' });
    this.glowMaterial = new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ringGeometry = new THREE.RingGeometry(1.5, 2.1, 24).rotateX(-Math.PI / 2);
    this.balls = [];
    this.flashes = [];
    this.raise = 0;
    this.rising = false;
    this.erupting = false;
    this.sinking = false;
  }

  craterWorld(target = new THREE.Vector3()) {
    return target.set(this.center.x, this.groundY + this.height * this.raise + 2.5, this.center.z);
  }

  reset() {
    for (const ball of this.balls) { this.scene.remove(ball.mesh); this.scene.remove(ball.ring); }
    this.balls.length = 0;
    for (const flash of this.flashes) this.scene.remove(flash.ring);
    this.flashes.length = 0;
    this.raise = 0;
    this.rising = this.erupting = this.sinking = false;
    this.group.visible = false;
    this.light.intensity = 0;
  }

  rise(seconds = 1.4) {
    this.rising = true;
    this.raiseSeconds = seconds;
    this.group.visible = true;
  }

  startEruption(seconds = 10) {
    this.erupting = true;
    this.eruptSeconds = seconds;
    this.eruptClock = 0;
    this.ballClock = 0;
  }

  randomTarget() {
    const b = this.bounds, inset = 8;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const player = this.getPlayerPosition?.();
    // Most impacts land around the player so there is something to dodge; the rest scatter across the map.
    if (player && Math.random() < .6) {
      return new THREE.Vector3(
        clamp(player.x + (Math.random() - .5) * 70, b.minX + inset, b.maxX - inset),
        this.groundY,
        clamp(player.z + (Math.random() - .5) * 70, b.minZ + inset, b.maxZ - inset)
      );
    }
    return new THREE.Vector3(
      b.minX + inset + Math.random() * Math.max(1, b.maxX - b.minX - inset * 2),
      this.groundY,
      b.minZ + inset + Math.random() * Math.max(1, b.maxZ - b.minZ - inset * 2)
    );
  }

  spawnBall() {
    const start = this.craterWorld();
    const target = this.randomTarget();
    const time = 1.5 + Math.random() * .7, gravity = 26;
    const velocity = new THREE.Vector3(
      (target.x - start.x) / time,
      (target.y - start.y + .5 * gravity * time * time) / time,
      (target.z - start.z) / time
    );
    const mesh = new THREE.Mesh(this.ballGeometry, this.ballMaterial);
    mesh.position.copy(start);
    const glow = new THREE.Mesh(this.glowGeometry, this.glowMaterial);
    mesh.add(glow);
    this.scene.add(mesh);
    const ring = new THREE.Mesh(this.ringGeometry, new THREE.MeshBasicMaterial({ color: '#ff5a1f', transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.set(target.x, this.groundY + .08, target.z);
    this.scene.add(ring);
    this.balls.push({ mesh, ring, start, target, velocity, time, age: 0, gravity });
  }

  impact(ball) {
    this.scene.remove(ball.mesh);
    ball.ring.material.opacity = .9;
    ball.ring.scale.setScalar(1);
    this.flashes.push({ ring: ball.ring, age: 0 });
    this.onImpact(ball.target.clone(), ball);
  }

  update(dt, time) {
    if (this.rising) {
      this.raise = Math.min(1, this.raise + dt / this.raiseSeconds);
      if (this.raise >= 1) this.rising = false;
    }
    if (this.sinking) {
      this.raise = Math.max(0, this.raise - dt / .9);
      if (this.raise <= 0) { this.sinking = false; this.group.visible = false; }
    }
    const top = this.height * this.raise;
    this.rock.position.y = this.height / 2 - (1 - this.raise) * this.height;
    this.crater.position.y = top;
    this.fountain.position.y = top + 5;
    this.fountain.scale.y = .8 + .35 * Math.sin(time * 12);
    this.fountain.material.opacity = this.erupting ? .55 + .3 * Math.abs(Math.sin(time * 9)) : 0;
    this.light.position.y = top + 4;
    this.light.intensity = this.raise * (this.erupting ? 4 + Math.abs(Math.sin(time * 17)) * 3 : 1.2);

    if (this.erupting) {
      this.eruptClock += dt;
      this.ballClock -= dt;
      if (this.ballClock <= 0 && this.balls.length < this.maxBalls) { this.spawnBall(); this.ballClock = this.ballInterval; }
      if (this.eruptClock >= this.eruptSeconds) {
        this.erupting = false;
        this.sinking = true;
        this.onEruptionEnd();
      }
    }

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      ball.age += dt;
      ball.velocity.y -= ball.gravity * dt;
      ball.mesh.position.addScaledVector(ball.velocity, dt);
      const k = Math.min(1, ball.age / ball.time);
      ball.ring.material.opacity = .25 + .55 * k;
      ball.ring.scale.setScalar(1.35 - .55 * k + .06 * Math.sin(ball.age * 24));
      ball.mesh.rotation.x += dt * 3;
      ball.mesh.rotation.y += dt * 4;
      if (ball.age >= ball.time || ball.mesh.position.y <= this.groundY + .6) {
        this.impact(ball);
        this.balls.splice(i, 1);
      }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const flash = this.flashes[i];
      flash.age += dt;
      const k = flash.age / .45;
      flash.ring.material.opacity = Math.max(0, .9 * (1 - k));
      flash.ring.scale.setScalar(1 + k * 3);
      if (k >= 1) { this.scene.remove(flash.ring); this.flashes.splice(i, 1); }
    }
  }
}

// A small molten creature left where a lava ball lands. It stalks the player and lobs fireballs at them.
export class LavaSpawn {
  constructor(scene, damage, { id, position, getTargets, hurtHeroes, onEvent = () => {} }) {
    Object.assign(this, { scene, damage, id, getTargets, hurtHeroes, onEvent });
    this.type = 'lava-spawn';
    this.evac = true; // keeps refreshUnitShapes out of its collision shapes
    this.dead = false;
    this.flash = 0;
    this.fireballs = [];
    this.root = new THREE.Group();
    this.root.position.set(position.x, position.y ?? 0, position.z);
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(.8, 1), new THREE.MeshBasicMaterial({ color: '#ff6a1e' }));
    body.position.y = 1;
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 1), new THREE.MeshBasicMaterial({ color: '#ffd27a', wireframe: true, transparent: true, opacity: .6 }));
    shell.position.y = 1;
    this.root.add(body, shell);
    scene.add(this.root);
    this.combatUnit = damage.add(id, 'robot', this, 90);
    this.shapes = [{ center: { x: position.x, y: (position.y ?? 0) + 1, z: position.z }, half: { x: .8, y: 1, z: .8 }, rotation: IDENTITY_ROTATION }];
    this.throwClock = 1.6 + Math.random();
    this.age = 0;
  }

  recordHit() { this.flash = .12; }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    this.combatUnit.alive = false;
    this.root.visible = false;
    for (const fireball of this.fireballs) this.scene.remove(fireball.mesh);
    this.fireballs.length = 0;
    this.scene.remove(this.root);
  }

  throwFireball(player) {
    const from = this.root.position.clone();
    from.y += 1.2;
    const to = new THREE.Vector3(player.x, player.y + 1, player.z);
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(.35, 1), new THREE.MeshBasicMaterial({ color: '#ff9a3c' }));
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.fireballs.push({ mesh, velocity: to.sub(from).normalize().multiplyScalar(19), life: 2.4 });
  }

  update(dt, time, player) {
    this.age += dt;
    if (!this.combatUnit.alive) return;
    const p = this.root.position;
    if (player) {
      const dx = player.x - p.x, dz = player.z - p.z, distance = Math.sqrt(dx * dx + dz * dz);
      if (distance > 6) { p.x += dx / distance * 2.2 * dt; p.z += dz / distance * 2.2 * dt; }
      this.root.rotation.y = Math.atan2(dx, dz);
    }
    this.root.position.y = .1 + Math.abs(Math.sin(time * 2 + this.age)) * .15;
    const shape = this.shapes[0];
    shape.center.x = p.x; shape.center.y = p.y + 1; shape.center.z = p.z;
    this.flash = Math.max(0, this.flash - dt);
    this.root.scale.setScalar(1 + this.flash * 2);
    this.throwClock -= dt;
    if (this.throwClock <= 0 && player) { this.throwClock = 2.8 + Math.random() * 1.2; this.throwFireball(player); }
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fireball = this.fireballs[i];
      fireball.life -= dt;
      fireball.mesh.position.addScaledVector(fireball.velocity, dt);
      fireball.mesh.rotation.y += dt * 6;
      const landed = fireball.life <= 0 || fireball.mesh.position.y <= .3;
      if (landed) {
        this.hurtHeroes?.(fireball.mesh.position, 3, 9);
        this.scene.remove(fireball.mesh);
        this.fireballs.splice(i, 1);
      }
    }
  }
}
