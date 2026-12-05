// TargetAwareness: heroes are forgotten after 15 s without line of sight; the last-seen bearing is kept; sight restores the lock.
// Run: node QA/target-awareness-test.mjs
import assert from 'node:assert/strict';
const {TargetAwareness,LOSE_LOCK_SECONDS,coverBlocked}=await import('../dist/target-awareness.js');
assert.equal(LOSE_LOCK_SECONDS,15);
let covered=false;
const A=new TargetAwareness({blocked:()=>covered,origin:()=>({x:0,y:2,z:0})});
const hero={id:'h',kind:'hero',shapes:[{center:{x:30,y:1,z:0}}]},heli={id:'p',kind:'helicopter',shapes:[{center:{x:5,y:1,z:5}}]};
const units=()=>[hero,heli];
const run=(s)=>{for(let t=0;t<s;t+=.1){A.update(.1);A.filter(units());}};
run(5);assert(A.filter(units()).includes(hero),'in view: targeted');assert.equal(A.heading(units()),null);
covered=true;run(14);assert(A.filter(units()).includes(hero),'14 s behind cover: still locked');assert.equal(A.heading(units()),null);
run(2);const f=A.filter(units());assert(!f.includes(hero),'over 15 s behind cover: hero dropped');assert(f.includes(heli),'non-hero units are never forgotten');
const h=A.heading(units());assert(h&&Math.abs(h.x-1)<1e-6&&Math.abs(h.z)<1e-6,'heads toward the last-seen bearing (+x)');
hero.shapes[0].center={x:-20,y:1,z:40};// hero moves while hidden: the remembered bearing does not follow
assert(Math.abs(A.heading(units()).x-1)<1e-6,'does not track the hidden hero');
covered=false;run(.5);assert(A.filter(units()).includes(hero),'sight regained: lock restored');assert.equal(A.heading(units()),null);
assert(coverBlocked(()=>({kind:'building',t:.5}),'x')({},{}),'building in the way counts');
assert(!coverBlocked(()=>({kind:'hero',t:.5}),'x')({},{}),'a unit in the way is not cover');
console.log('PASS target awareness');
