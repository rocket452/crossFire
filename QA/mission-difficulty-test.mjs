// Mission difficulty: themed ladder, persistence, damage-taken scaling and reward (orb drop odds / heal) scaling.
import assert from 'node:assert/strict';
const mem={};globalThis.localStorage={getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=String(v);},removeItem:k=>{delete mem[k];}};
globalThis.location={search:''};
const el=()=>{const e={hidden:false,style:{},dataset:{},children:[],className:'',textContent:'',offsetWidth:0,classList:{add(){},remove(){}},setAttribute(){},append(...c){e.children.push(...c);},querySelector:()=>el(),remove(){},addEventListener(){}};return e;};
globalThis.document={createElement:()=>el()};
const THREE=await import('../dist/vendor/three.module.js');
const tag=(await import('node:fs')).readFileSync(new URL('../dist/mission-hero-health.js',import.meta.url),'utf8').match(/mission-difficulty\.js\?v=([\w-]+)/)[1];
const D=await import('../dist/mission-difficulty.js?v='+tag);
const {MissionHeroHealth}=await import('../dist/mission-hero-health.js?v='+tag);
assert.deepEqual(D.DIFFICULTIES.map(d=>d.id),['recon','frontline','overrun','zero-hour']);
assert(!D.DIFFICULTIES.some(d=>/easy|medium|hard/i.test(d.name)),'themed names, not easy/medium/hard');
assert.equal(D.getDifficulty().id,'frontline','default');
D.setDifficulty('overrun');assert.equal(D.getDifficulty().id,'overrun','persisted');
D.setDifficulty('bogus');assert.equal(D.getDifficulty().id,'frontline','unknown falls back');
for(let i=1;i<D.DIFFICULTIES.length;i++){assert(D.DIFFICULTIES[i].damage>D.DIFFICULTIES[i-1].damage&&D.DIFFICULTIES[i].reward>D.DIFFICULTIES[i-1].reward,'harder = more damage and more reward');}
const run=(id,hit)=>{D.setDifficulty(id);const h=new MissionHeroHealth({viewer:el(),scene:new THREE.Scene(),groundHeight:()=>0,random:()=>.5});h.start();h.hit(hit);return h;};
assert.equal(run('frontline',20).hp,100);
assert.equal(run('recon',20).hp,108,'recon: 60% damage');
assert.equal(run('overrun',20).hp,90,'overrun: 150% damage');
assert.equal(run('zero-hour',100).hp,120-45*2.2,'zero hour scales the capped hit');
// rewards: a 10% street drop never lands at random=.5 on frontline but does when scaled enough? use deterministic table
const p=(id)=>{D.setDifficulty(id);const h=new MissionHeroHealth({viewer:el(),scene:new THREE.Scene(),groundHeight:()=>0,random:()=>.15});h.start();return h;};
assert.equal(p('frontline').pickups.roll('drone'),null,'0.15 >= 0.12 chance');
assert.equal(p('overrun').pickups.roll('drone'),'small','0.12*1.4=.168 > .15');
assert.equal(p('recon').pickups.roll('elite'),'large');
const h=p('zero-hour');h.hp=20;h.pickups.spawn(new THREE.Vector3(),false);h.update(3,new THREE.Vector3(0,0,0));assert.equal(h.hp,20+15*1.9,'orb heals scaled');
console.log('PASS Mission difficulty: themed ladder, persistence, damage and reward scaling');
