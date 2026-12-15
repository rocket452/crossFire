import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
const THREE=await import('../dist/vendor/three.module.js');
const {BunkerBarrage}=await import('../dist/dreadnought-bunker-fire.js');
// A stub battleship with live turrets, gatlings, a missile block and the keel cannon.
const pool=()=>Array.from({length:12},()=>({group:{visible:false,position:new THREE.Vector3()},glow:{scale:new THREE.Vector3()},halo:{scale:new THREE.Vector3()},body:{id:1,rotation:new THREE.Euler()}}));
const bolts=pool(),tracers=Array.from({length:40},()=>({visible:false,position:new THREE.Vector3(),quaternion:new THREE.Quaternion()}));
let kills=0;const ship={mode:'active',hold:false,state:{name:'battle'},combatUnit:{alive:true},root:{position:new THREE.Vector3(0,40,200)},options:{bunkerPoint:()=>new THREE.Vector3(0,0,-30)},
 turrets:[{art:{},dead:false,shots:0},{art:{},dead:false,shots:0}],gatlings:[{art:{muzzle:{getWorldPosition:v=>v.set(3,40,200)}},dead:false}],sys:{vls:[{dead:false,v:{group:{getWorldPosition:v=>v.set(-4,40,200)}}}],cannon:{dead:false}},
 ship:{muzzle:()=>new THREE.Vector3(1,40,200),cannonMuzzle:()=>new THREE.Vector3(0,36,190)},
 fx:{bolt:()=>bolts.find(b=>!b.group.visible)||null,placeBolt:(a,p)=>{a.group.visible=true;a.group.position.copy(p);},tracer:()=>tracers.find(t=>!t.visible)||null,placeTracer:(m,p)=>{m.visible=true;m.position.copy(p);},muzzle(){},explosion(){},kit:{kit:{glow(){},spark(){}}}}};
const b=new BunkerBarrage(ship);let launched=0,damaged=0;const orig=b.launch.bind(b);b.launch=(...a)=>{launched++;orig(...a);};
ship.damage={hurt:()=>damaged++};
for(let i=0;i<30*20;i++)b.update(1/30);
assert.ok(launched>=6,'turrets, missile blocks and the keel cannon all fire at the bunker ('+launched+')');
assert.ok(b.impacts>=6,'their shots burst on the bunker shielding');
assert.equal(damaged,0,'the barrage never damages anything');
ship.mode='dying';b.update(1/30);assert.ok(bolts.every(x=>!x.group.visible)&&tracers.every(t=>!t.visible),'the barrage stops when the ship is gone');
console.log('PASS Dreadnought bunker barrage: every weapon fires at the bunker, harmlessly');
