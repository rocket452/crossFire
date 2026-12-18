import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {SiegeWalker} from '../dist/siege-walker.js';
import {DestructionWorld} from '../dist/destruction.js';
import {crushWalkerContacts} from '../dist/walker-fall.js';
import {spec,gltfModel} from './walker-fixture.mjs';

for(const [hz,yaw] of [[30,0],[60,Math.PI/2],[120,-.76]]){
 const dt=1/hz,events=[],world=new DestructionWorld({onCollapse:id=>events.push(id)});
 const building=(id,x,y,z,size,indestructible=false)=>{
  const p=new T.Vector3(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),yaw);
  return world.addChunk({building:id,x:p.x,y:p.y,z:p.z,type:'wall',floor:0,yaw:yaw+.35,size,indestructible});
 };
 const tower=building('tower',0,9,16,[4,18,3]),roof=building('tower',0,20,16,[5,1,4]);
 const low=building('low',0,2,21,[3,4,1]);
 const clipped=building('clipped',11,10,14,[2,20,5]);
 const neighbor=building('neighbor',12.5,10,14,[2,20,5]),behind=building('behind',0,6,-6,[6,12,2]);
 const landmark=building('landmark',0,8,12,[4,16,2],true);
 let shots=0,steps=0;
 const w=new SiegeWalker(new T.Scene(),gltfModel,spec,{
  onCrush:actor=>crushWalkerContacts(world,actor),onDeath:()=>shots++,onFootfall:()=>steps++
 });
 w.reset({yaw});w.destroy();w.destroy();
 let hops=0;
 for(let i=0;i<4*hz;i++){
  const before=w.fall?.speed||0;w.update(dt,i*dt,[]);world.step(dt);if(before>0&&(w.fall?.speed||0)<0)hops++;
  if(i===hz)assert(!w.broken&&tower.hp===tower.maxHp);
  if(i===2*hz)assert(!w.broken&&w.fall.angle>0);
 }
 // The hull rebounds slightly on first contact, then settles on the second.
  for(let i=0;i<3*hz&&!w.broken;i++){w.update(dt,(4*hz+i)*dt,[]);world.step(dt);}
 assert.ok(w.fall.bounced&&w.broken&&hops===1,'rebounds once, then comes to rest');assert.ok(w.fall.landed>0);
 assert.deepEqual(events,['tower','clipped','low']);assert.equal(world.collapses,3);
 assert.ok(tower.collisionDisabled&&roof.collisionDisabled&&clipped.collisionDisabled&&low.collisionDisabled);
 for(const c of [neighbor,behind,landmark])assert.equal(c.hp,c.maxHp);
 assert.ok(w.broken&&w.root.visible);assert.equal(steps,1);assert.equal(shots,2);
 assert.ok(w.nodes.chest.getWorldPosition(new T.Vector3()).y<4);
 assert.ok(Object.values(w.meshes).every(mesh=>mesh.parent.parent!==null&&mesh.matrixWorld.elements.every(Number.isFinite)));
 w.update(16,20,[]);assert(!w.root.visible);
 w.reset();world.reset();assert(w.root.visible&&!w.dead&&!w.fall&&!tower.collisionDisabled&&tower.hp===tower.maxHp);
}
console.log('PASS Walker brace, impact timing, rotated building contacts, nearby and protected structures, cleanup and reset');
{const {SiegeWalker}=await import('../dist/siege-walker.js');const src=(await import('node:fs')).readFileSync(new URL('../dist/siege-walker.js',import.meta.url),'utf8');
assert(/stumbleFx\(dt\)/.test(src)&&/if\(!this\.broken\)this\.stumbleFx\(dt\)/.test(src),'the stumbling Walker pours smoke and sparks until it lands');}
