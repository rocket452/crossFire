import assert from 'node:assert/strict';
import {MovementFeedback} from '../dist/feedback-sounds.js';
import {RunnerMotion} from '../dist/runner-motion.js';
import {Sfx,SFX_FILES,SFX_DEFAULTS} from '../dist/sfx.js';

for(const hz of [30,60,120]){
 const calls=[],sound={play:(name,opts)=>calls.push({name,...opts})};
 const feedback=new MovementFeedback(sound),dt=1/hz;
 const motion=new RunnerMotion();
 motion.reset({x:0,y:.08,z:0});
 const hero={motion,root:{position:motion.position}};
 function tick(input={}){
  motion.step({...input,player:true},dt);
  hero.root.position=motion.position;
  feedback.update(hero,dt);
 }
 for(let i=0;i<hz;i++)tick();
 assert.equal(calls.length,0);
 tick({jump:true});
 for(let i=0;i<hz*2;i++)tick();
 assert.deepEqual(calls.map(c=>c.name),['jumpTakeoff','playerLand']);
 for(let i=0;i<hz;i++)tick({forward:1});
 const steps=calls.filter(c=>c.name==='footstep');
 assert.ok(steps.length>=2&&steps.length<=7,JSON.stringify(steps));
 assert.deepEqual(steps.slice(0,2).map(c=>c.variant),[0,1]);
 assert.ok(calls.every(c=>c.at));
 const before=calls.length;
 hero.dash={active:true};
 for(let i=0;i<hz;i++)tick({forward:1});
 assert.equal(calls.length,before);
 feedback.update(null,dt);
 hero.dash=null;tick();
 assert.equal(calls.length,before,'no step on hero switch');
}
const player=new Sfx();
const paths=[];
player.load=async url=>{paths.push(url);return url.startsWith('./sfx/')?url:null;};
for(const name of Object.keys(SFX_FILES)){
 assert.ok(SFX_DEFAULTS[name],name);
 for(let i=0;i<SFX_FILES[name].length;i++)assert.ok(await player.clip(name,i),name);
}
assert.equal(await player.clip('heroHurt',0),'./sfx/arcade/punch.mp3');
paths.length=0;
player.load=async url=>{paths.push(url);return url;};
assert.equal(await player.clip('heroHurt',0),'./audio/sfx/hero_hurt.mp3');
assert.deepEqual(paths,['./audio/sfx/hero_hurt.mp3'],'private hit recording takes priority');
for(const [key,end] of [['luxLance','fire'],['energyHitConfirmation','impact'],['luxLanceImpact','impact']]){
 const original=player.file(key,0),generated='./audio/sfx/luxmancer_sunlance_'+end+'.wav';
 for(const available of [original,generated,null]){
  paths.length=0;
  player.load=async url=>{paths.push(url);return url===available||url.includes('/arcade/')?url:null;};
  const clip=await player.clip(key,0);
  assert.equal(paths[0],original);
  if(available!==original)assert.equal(paths[1],generated);
  assert.equal(paths.length,available===original?1:available?2:3);
  if(available)assert.equal(clip,available);
  else assert.match(clip,/arcade/);
 }
}
console.log('PASS ground cadence, jump, landing, dash suppression, all private fallbacks and Sunlance precedence');
