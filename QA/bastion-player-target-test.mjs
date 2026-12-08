import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';

// Minimal DOM so the arena adapter can build its status panel in Node.
function element(){
 const node={style:{},classList:{toggle(){},add(){},remove(){}},dataset:{},value:0,hidden:false,textContent:'',innerHTML:''};
 node.querySelector=()=>element();node.querySelectorAll=()=>[];node.append=()=>{};node.addEventListener=()=>{};node.setAttribute=()=>{};node.remove=()=>{};
 return node;
}
globalThis.document={createElement:()=>element(),head:{append(){}},getElementById:()=>element(),querySelector:()=>element(),querySelectorAll:()=>[]};
globalThis.window=globalThis.window||{addEventListener(){}};

const {UnitDamage}=await import('../dist/combat-collision.js');
const {BastionTesting}=await import('../dist/bastion-testing.js');
const config=JSON.parse(fs.readFileSync('dist/bastion-config.json'));

// A mock hero records Bastion hits through receiveEyeHit and loses health.
function makeHero(id,position){
 const h={id,active:false,enabled:true,health:120,hits:0,root:{position:new THREE.Vector3(...position)},motion:{mode:'ground',normal:{x:0,y:1,z:0}}};
 h.receiveEyeHit=(point,power)=>{h.hits++;h.health-=power;};
 return h;
}
function adapterFor(list,active){
 return new BastionTesting(new THREE.Scene(),new UnitDamage(),config,{getHeroes:()=>list,getPlayer:active?()=>active:undefined,mission:true,traceProjectile:()=>null,rainLanding:()=>null,onRainImpact:()=>{}});
}

// The mission roster heroes (volt, ninja, lux) must be the hero the Bastion
// fights, even when the adapter's looser hero list omits them.
for(const id of['volt','ninja','lux']){
 const hero=makeHero(id,[30,.08,40]);
 const other=makeHero(id+'-other',[60,.08,60]);
 const adapter=adapterFor([other],hero);
 adapter.reset(true);
 const target=adapter.player();
 assert.equal(target.entity,hero,'the controlled hero is the target for '+id);
 assert(target.position.distanceTo(hero.root.position)<1e-8,'target position is the controlled hero position');

 // A beam-wall sweep must reach the controlled hero through boss.playerHit.
 const boss=adapter.boss;
 boss.player=target;boss.hitCooldown=0;
 boss.state.enter('windup');
 boss.state.enter('barrage');
 boss.beamWalls.begin();
 for(const w of boss.beamWalls.waves)w.gap=0;
 const dt=1/60;
 for(let t=0;t<boss.beamWalls.duration+.2;t+=dt){
  const previous=target.position.clone();
  boss.updateWorld(dt,t,target);
  boss.afterPlayer(dt,target,previous);
 }
 assert(hero.hits>=1,'the sweeping laser wall damages the '+id+' hero');
 assert(hero.health<120,'the '+id+' hero health is reduced by the wall damage');
 assert.equal(other.hits||0,0,'an unrelated enabled hero is not damaged');
}

// Without a controlled hero getter the old list behaviour is preserved.
const volt=makeHero('volt',[30,.08,40]);
const fallback=adapterFor([volt],null);fallback.reset(true);
assert.equal(fallback.player().entity,volt,'falls back to the enabled hero list');

console.log('PASS Bastion targets and damages the hero the player actually controls, including loadout picks missing from the legacy hero list');
