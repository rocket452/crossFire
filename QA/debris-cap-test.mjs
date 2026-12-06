// Debris cap (Low quality = 40): only dead robot wrecks are recycled. A live body (a drone's own) is never evicted, which used to leave drones stuck in mid-air.
import assert from 'node:assert/strict';
const mem={};globalThis.localStorage={getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=String(v);},removeItem:k=>{delete mem[k];}};
const CANNON=await import('../dist/vendor/cannon-es.js');
const {DestructionWorld}=await import('../dist/destruction.js');
const world=new DestructionWorld({});world.maxActiveDebris=3;
const body=()=>new CANNON.Body({mass:5,shape:new CANNON.Box(new CANNON.Vec3(.5,.5,.5))});
const live=world.addDynamicBody(body());           // like a live drone: untracked
const a=world.addDynamicBody(body()),b=world.addDynamicBody(body());
let expired=0;world.trackRobotWreck(a,()=>expired++);world.trackRobotWreck(b,()=>expired++);
const c=world.addDynamicBody(body());              // over the cap: recycles the oldest tracked wreck, not the live body
assert(world.wrecks.includes(live),'live body kept');assert(!world.wrecks.includes(a),'oldest tracked wreck recycled');assert.equal(expired,1);assert(world.wrecks.includes(c));
// nothing evictable: the cap yields instead of removing live bodies
const w2=new DestructionWorld({});w2.maxActiveDebris=2;const l1=w2.addDynamicBody(body()),l2=w2.addDynamicBody(body()),l3=w2.addDynamicBody(body());
assert([l1,l2,l3].every(x=>w2.wrecks.includes(x)),'no live body is ever evicted');
console.log('PASS debris cap recycles only dead robot wrecks; live bodies stay');
