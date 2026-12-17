// Mission difficulty: themed ladder, persistence, damage-taken scaling scaling, with orbs identical on every level.
import assert from 'node:assert/strict';
const mem={};globalThis.localStorage={getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=String(v);},removeItem:k=>{delete mem[k];}};
globalThis.location={search:''};
const el=()=>{const e={hidden:false,style:{},dataset:{},children:[],className:'',textContent:'',offsetWidth:0,classList:{add(){},remove(){}},setAttribute(){},append(...c){e.children.push(...c);},querySelector:()=>el(),remove(){},addEventListener(){}};return e;};
globalThis.document={createElement:()=>el()};
const THREE=await import('../dist/vendor/three.module.js');
const tag=(await import('node:fs')).readFileSync(new URL('../dist/mission-hero-health.js',import.meta.url),'utf8').match(/mission-difficulty\.js\?v=([\w-]+)/)[1];
const D=await import('../dist/mission-difficulty.js?v=missile-45'+tag);
const {MissionHeroHealth}=await import('../dist/mission-hero-health.js?v=legion-1'+tag);
assert.deepEqual(D.DIFFICULTIES.map(d=>d.id),['easy','normal','hard','zero-hour']);
assert.equal(D.getDifficulty().id,'normal','default');
D.setDifficulty('hard');assert.equal(D.getDifficulty().id,'hard','persisted');
D.setDifficulty('bogus');assert.equal(D.getDifficulty().id,'normal','unknown falls back');
for(let i=1;i<D.DIFFICULTIES.length;i++){assert(D.DIFFICULTIES[i].damage>D.DIFFICULTIES[i-1].damage,'harder = more damage taken');}
const run=(id,hit)=>{D.setDifficulty(id);const h=new MissionHeroHealth({viewer:el(),scene:new THREE.Scene(),groundHeight:()=>0,random:()=>.5});h.start();h.hit(hit);return h;};
assert.equal(run('hard',20).hp,100);
assert.equal(run('normal',20).hp,108,'normal: 60% damage');
assert.equal(run('easy',20).hp,112,'easy: 40% damage');
assert.equal(run('zero-hour',100).hp,120-45*2.2,'zero hour scales the capped hit');
// rewards: drop odds are identical on every level; orbs heal and drop the same
const p=(id)=>{D.setDifficulty(id);const h=new MissionHeroHealth({viewer:el(),scene:new THREE.Scene(),groundHeight:()=>0,random:()=>.15});h.start();return h;};
for(const id of ['easy','normal','hard','zero-hour'])assert.equal(p(id).pickups.roll('drone'),null,id+': 0.15 >= 0.12 chance on every level');
assert.equal(p('hard').pickups.roll('elite'),'large');
const h=p('zero-hour');h.hp=20;h.pickups.spawn(new THREE.Vector3(),false);h.update(3,new THREE.Vector3(0,0,0));assert.equal(h.hp,20+15,'orb heals the same on every level');
console.log('PASS Mission difficulty: themed ladder, persistence, damage scaling, identical orbs');

// Enemy counts scale with difficulty (Zero Hour +50%), never below the designed count.
{
 const {scaledCount,difficultyById}=await import('../dist/mission-difficulty.js');
 const at=(id,n)=>scaledCount(n,difficultyById(id));
 assert.deepEqual([at('easy',5),at('normal',5),at('hard',5),at('zero-hour',5)],[5,5,5,8],'phase 1 Bruisers 5 / 5 / 5 / 8');
 assert.deepEqual([at('easy',8),at('normal',8),at('hard',8),at('zero-hour',8)],[8,8,8,12],'reinforcement Bruisers 8 / 8 / 8 / 12');
 assert.deepEqual([at('hard',4),at('zero-hour',4)],[4,6],'drones');
 assert.equal(at('zero-hour',2),3,'Dreadnought carrier Bruisers 2 -> 3');
 assert.equal(at('zero-hour',0),0);
 assert(difficultyById('zero-hour').enemies<=1.5,'perf guard: never more than +50% enemies');
 console.log('PASS difficulty enemy counts');
}
