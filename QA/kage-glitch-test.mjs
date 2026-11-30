// Kage's digital-glitch energy (dist/kage-glitch.js) without a browser: shader hook, afterimages, overlay budget, decay.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {KageGlitch,KAGE_GLITCH} from '../dist/kage-glitch.js';

// A small skinned stand-in for Kage: two bones, one weighted box.
function character(){
 const root=new THREE.Group(),geometry=new THREE.BoxGeometry(.6,1.8,.4,1,4,1).translate(0,.9,0),n=geometry.attributes.position.count;
 const index=new Uint16Array(n*4),weight=new Float32Array(n*4);
 for(let i=0;i<n;i++){const upper=geometry.attributes.position.getY(i)>.9;index[i*4]=upper?1:0;weight[i*4]=1;}
 geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(index,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weight,4));
 const hip=new THREE.Bone(),chest=new THREE.Bone();chest.position.y=.9;hip.add(chest);
 const material=new THREE.MeshStandardMaterial({color:'#2a2c3c',emissive:'#ff3b4a',emissiveIntensity:.2}),mesh=new THREE.SkinnedMesh(geometry,material);
 mesh.add(hip);mesh.bind(new THREE.Skeleton([hip,chest]));root.add(mesh);root.updateMatrixWorld(true);return{root,mesh,material};
}
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();camera.position.set(0,2,8);camera.lookAt(0,1,0);camera.updateMatrixWorld();
const glitch=new KageGlitch(scene),kage=character(),hero={root:kage.root};
glitch.attach(kage.character??kage);

// Shader hook: compiles into Kage's own material, keeps the base program and leaves step() unshadowed.
const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
kage.material.onBeforeCompile(shader);
assert.match(shader.vertexShader,/kgShift\(floor\(transformed\.y\*uKgBand\)/,'slice displacement after project_vertex');
assert.match(shader.fragmentShader,/totalEmissiveRadiance\+=uKgCrimson/,'crimson/cyan tint in the emissive stage');
assert(!/float\s+step\b/.test(shader.vertexShader),'no GLSL identifier shadows step()');
assert.equal(shader.uniforms.uKgLevel,glitch.uniforms.uKgLevel,'shared level uniform');
assert.match(kage.material.customProgramCacheKey(),/kage-glitch/);
glitch.attach(kage);assert.equal(shader.uniforms.uKgLevel.value,0,'attaching twice is harmless');
assert(kage.material.userData.kageGlitch);

// Dash: a level is held while dashing and afterimages line the path, capped at the configured count.
glitch.dashStart(new THREE.Vector3());assert(glitch.level>=KAGE_GLITCH.dash.burst-1e-6);
for(let i=0;i<40;i++){kage.root.position.z+=.5;glitch.update(1/60,camera,hero);}
assert.equal(glitch.stats.afterimages,KAGE_GLITCH.dash.afterimages,'afterimages along the dash');
assert(glitch.level>=KAGE_GLITCH.body.dashHold-1e-6,'held while dashing');
assert(glitch.ghostMesh.count<=KAGE_GLITCH.pool.ghosts);
const ghost=glitch.ghostMesh.geometry.attributes.position;let height=0;for(let i=0;i<ghost.count;i++)height=Math.max(height,ghost.getY(i));
assert(Math.abs(height-1.8)<.01,'afterimage is the frozen skinned pose');
glitch.dashEnd(kage.root.position);assert(!glitch.dashing);

// Teleport: an afterimage where he vanished and bursts at both ends.
const before=glitch.stats.afterimages;glitch.teleport(new THREE.Vector3(0,0,20),new THREE.Vector3(0,0,38));
assert.equal(glitch.stats.afterimages,before+1);assert.equal(glitch.ghosts.at(-1).at.z,20);
assert(glitch.items.some(q=>q.p.z>36)&&glitch.items.some(q=>q.p.z<22),'bursts at departure and arrival');
assert(glitch.items.some(q=>q.color===glitch.cyan),'cyan data artifacts');

// Attacks and hits; hits are throttled.
glitch.attack('slash',new THREE.Vector3(0,1.2,38),new THREE.Vector3(0,0,1));glitch.attack('throw',new THREE.Vector3(0,1.4,38),new THREE.Vector3(0,0,1));
assert.equal(glitch.stats.attacks,2);
glitch.hit(new THREE.Vector3(0,1,40));glitch.hit(new THREE.Vector3(0,1,40));assert.equal(glitch.stats.hits,1,'hit bursts are throttled');
glitch.update(.1,camera,hero);glitch.hit(new THREE.Vector3(0,1,40));assert.equal(glitch.stats.hits,2);

// Budget: never more than the quad pool, however many events stack up.
for(let i=0;i<40;i++)glitch.teleport(new THREE.Vector3(i,0,0),new THREE.Vector3(i,0,5));
glitch.update(1/60,camera,hero);
assert(glitch.items.length<=KAGE_GLITCH.pool.quads&&glitch.quads.count<=KAGE_GLITCH.pool.quads,'overlay stays within its pool');
assert(glitch.ghosts.length<=KAGE_GLITCH.pool.ghosts);
// Overlay quads sit on the pixel grid and face the camera.
const m=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();glitch.quads.getMatrixAt(0,m);m.decompose(p,q,s);
assert(q.angleTo(camera.quaternion)<1e-4,'camera-facing');

// Everything fades: no quads, ghosts or body displacement a second later.
for(let i=0;i<90;i++)glitch.update(1/60,camera,hero);
assert.deepEqual([glitch.level,glitch.items.length,glitch.quads.count,glitch.ghosts.length,glitch.ghostMesh.count],[0,0,0,0,0],'settles to nothing');
assert.equal(glitch.uniforms.uKgLevel.value,0);

// Reset clears a run mid-effect.
glitch.dashStart(new THREE.Vector3());glitch.update(1/60,camera,hero);glitch.reset();
assert.deepEqual([glitch.level,glitch.dashing,glitch.items.length,glitch.quads.count],[0,false,0,0]);

// The hero wires every event, and the glitch replaces the old cyan dash ring and box trails.
const src=fs.readFileSync('dist/ninja-hero.js','utf8');
for(const hook of ['glitch?.dashStart','glitch.dashEnd','glitch?.teleport','attack(\'slash\'','attack(\'throw\'','glitch?.hit(','glitch?.reset()','glitch?.attach(this.character)'])assert(src.includes(hook),hook);
console.log('PASS Kage glitch: shader hook, dash/teleport afterimages, attack and hit bursts, pool caps, camera-facing grid quads, decay and reset');
