import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
const THREE=await import('../dist/vendor/three.module.js');
const {separateShips,MISSION2}=await import('../dist/mission2-battle.js');
const ship=(x,z,vx=0,vz=0)=>{const root=new THREE.Object3D();root.position.set(x,46,z);return {root,vel:new THREE.Vector3(vx,0,vz)};};
// Two ships closing on each other, each steering back toward the same spot every frame, end up apart.
const a=ship(-10,0),b=ship(10,0),S=MISSION2.separation;
for(let i=0;i<600;i++){for(const s of[a,b]){s.vel.x+=(0-s.root.position.x)*.02;s.vel.multiplyScalar(.96);s.root.position.addScaledVector(s.vel,1/60);}separateShips([a,b],1/60);}
const d=a.root.position.distanceTo(b.root.position);
assert.ok(d>S.radius*.7,'steering into each other, they stay mostly separated: '+d.toFixed(1));
// Soft: one frame of deep overlap moves them only a little, never a jump.
const c=ship(0,0),e=ship(5,0);separateShips([c,e],1/60);assert.ok(e.root.position.x-c.root.position.x<8,'gentle push');
// Stacked exactly: split apart; far apart: untouched; altitude never changes.
const f=ship(0,0),g=ship(0,0);for(let i=0;i<300;i++)separateShips([f,g],1/60);assert.ok(f.root.position.distanceTo(g.root.position)>20&&f.root.position.y===46);
const h=ship(0,0),k=ship(S.radius+1,0);separateShips([h,k],1/60);assert.equal(h.root.position.x,0);
console.log('PASS Dreadnought soft separation: d='+d.toFixed(1));
