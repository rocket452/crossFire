import assert from 'node:assert/strict';
import fs from 'node:fs';
const THREE=await import('../dist/vendor/three.module.js');
const {EvacuationBastionReinforcement}=await import('../dist/evacuation-bastion-reinforcement.js');
const config=JSON.parse(fs.readFileSync(new URL('../dist/evacuation-reinforcement-config.json',import.meta.url)));
const make=getFacingTarget=>{
 const boss={root:new THREE.Object3D(),model:{sync(){}},sync(){}};
 const adapter={boss,enabled:false,reset(e){this.enabled=e;},update(){}};
 const walker={dead:true,root:new THREE.Object3D()};walker.root.position.set(10,0,-20);
 const r=new EvacuationBastionReinforcement(new THREE.Scene(),adapter,config,{getWalker:()=>walker,getGroundHeight:()=>0,getFacingTarget});
 const run=(seconds,each)=>{for(let t=0;t<seconds;t+=1/30){each?.(t);r.update(1/30);}};
 return {r,boss,run};
};
const forward=o=>new THREE.Vector3(0,0,1).applyAxisAngle(new THREE.Vector3(0,1,0),o.rotation.y);
// Facing the player: the player stands west of the wreck, then moves south while the dropship hovers.
const player=new THREE.Vector3(-60,0,-20);
const A=make(()=>player);
A.run(config.wreckDelay+.1);assert.equal(A.r.phase,'approach');
const start=A.r.root.position.clone();assert.ok(start.x>10+200,'approaches from the far side of the wreck, away from the player');
const nose=new THREE.Vector3(0,0,-1).applyEuler(A.r.root.rotation);assert.ok(nose.x<-.99,'dropship nose points at the player');
A.run(config.approachSeconds);assert.ok(Math.hypot(A.r.root.position.x-10,A.r.root.position.z+20)<1,'arrives over the wreck');
player.set(10,0,60); // the player runs round to the south
A.run(config.hoverSeconds+config.dropSeconds+.2);
assert.ok(A.boss.root.visible!==false);const f=forward(A.boss.root);assert.ok(f.z>.97,'Bastion lands facing the player’s current position ('+f.toArray().map(v=>v.toFixed(2))+')');
assert.equal(A.r.phase,'departure');A.run(2);assert.ok(A.r.root.position.z>-20+5,'departs nose-first over the player');
// Other modes keep the fixed approach (from +z, nose -z, cargo unrotated).
const B=make(null);B.run(config.wreckDelay+.1);
assert.ok(Math.abs(B.r.root.position.x-10)<1e-6&&B.r.root.position.z>-20+200,'fixed approach from +z');assert.equal(B.r.root.rotation.y,0);
B.run(config.approachSeconds+config.hoverSeconds+config.dropSeconds+.2);assert.equal(B.boss.root.rotation.y,0,'cargo not rotated');
console.log('PASS Bastion dropship: approaches facing the player, tracks them while hovering, lands the Bastion facing them; fixed approach elsewhere');
// Mission 1: the drop faces the furthest map wall, whatever the player does.
{const {furthestWall}=await import('../dist/evacuation-bastion-reinforcement.js?v=wall-1');const b={minX:-100,maxX:100,minZ:-120,maxZ:80};
 assert.deepEqual(furthestWall({x:50,z:0},b),{x:-100,z:0},'landing east of centre: faces the west wall');
 assert.deepEqual(furthestWall({x:0,z:60},b),{x:0,z:-120},'landing near the south wall: faces the north wall');
 assert.deepEqual(furthestWall({x:-90,z:-110},b),{x:100,z:-110},'corner landing: the longer axis wins');
 console.log('PASS dropship faces the furthest wall');}
