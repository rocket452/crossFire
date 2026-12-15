import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from '../dist/vendor/three.module.js';
import {LUX_SOLAR_DISC_ENABLED} from '../dist/hero-ability-config.js';
import {Luxmancer,LuxPlayer} from '../dist/luxmancer.js';
import {UnitDamage,traceImpact} from '../dist/combat-collision.js';
import {HeroRoster} from '../dist/hero-roster.js';
import {SpiderBruiser} from '../dist/spider-bruiser.js';
registerHooks({resolve(name,context,next){
 return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,context);
}});
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const bytes=fs.readFileSync('dist/city-assets/licensed-characters/luxmancer.glb');
const model=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const scene=new T.Scene(),targets=[],hits=[],ray=new T.Vector3(0,0,1);
const hero=new Luxmancer(scene,model,{getUnits:()=>targets,visible:()=>true,
 traceBolt:(a,b)=>traceImpact(a,b,{targets,ground:false}),onHit:(hit,p,damage)=>hits.push([hit.unit,damage])});
const camera=new T.PerspectiveCamera();camera.position.set(0,1.5,-5);camera.lookAt(0,1.5,50);
const p=Object.assign(Object.create(LuxPlayer.prototype),{hero,camera,keys:new Set(),taps:new Set(),
 hurt:{step(){},applyPose(){}},output:{},grounded:true,yaw:0,move(){},frame(){},available:()=>true});
hero.player=p;hero.active=true;hero.setEnabled(true);
assert(new HeroRoster({maxHeroes:1,luxAvailable:true}).apply(['lux']));
assert.equal(hero.character.bones.length,53);
const origin=new T.Vector3(0,10,0);
hero.shoot('lance',origin,ray);
const {SOLAR_CONFIG,LUX_UPGRADES}=await import('../dist/lux-solar.js');
Object.assign(p,{
 grounded:true,vertical:0,stick:{value:{x:0,y:0}},
 bounds:{minX:-200,maxX:200,minZ:-200,maxZ:200},
 terrain:()=>0,blocked:()=>null,roofBelow:()=>null,getPlatforms:()=>[]
});
delete p.move;
const step=frames=>{for(let i=0;i<frames;i++)hero.update(1/60);};
// Sunburst stays available while sprinting; holding Sunlance locks movement even during sprint.
targets.length=0;hero.reset();p.keys.clear();p.taps.clear();p.grounded=true;p.vertical=0;p.yaw=0;hero.root.position.set(0,.1,0);
for(const key of ['ShiftLeft','KeyW','KeyG'])p.keys.add(key);
step(30);
assert(hero.shots.length>=3&&hero.shots.every(s=>s.kind==='spray'),'Sunburst fires while sprinting ('+hero.shots.length+' shots)');
assert(hero.energy<100,'the cast spent energy');
p.keys.delete('KeyG');hero.shots.length=0;hero.reset();hero.root.position.set(0,.1,0);
p.keys.add('KeyF');step(30);
assert(hero.lanceCharge>0,'Sunlance charges while sprinting');
assert.equal(hero.root.position.z,0,'Sunlance prevents sprint movement while charging');
console.log('PASS Luxmancer Sunburst sprint and Sunlance movement lock');
