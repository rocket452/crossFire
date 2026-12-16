import * as THREE from './vendor/three.module.js';
import {sfx} from './sfx.js?v=feedback1';
import {juice} from './juice.js?v=r372x';

// ───────────────────────── Kage ultimate: THOUSAND CUTS ─────────────────────────
// Every point of damage Kage deals to an enemy lays a "shadow mark" on it (stacking, expiring, capped). The ultimate
// gathers every marked enemy, blinks between them nearest-neighbour from where he stands and lands one slash per mark
// stack on each, storing the damage instead of dealing it. After the final slash all stored damage detonates on every
// target at once and he snaps back to where he started. Marks only decide the payoff: the ultimate itself charges by
// cooldown and kills.
//
// ALL tuning lives in THOUSAND_CUTS below.
export const THOUSAND_CUTS=Object.freeze({
 key:'x',                    // desktop ultimate key (the touch button is #ninja-ultimate)
 debugKey:'j',               // debug: marks every enemy in range (3 stacks) and instantly recharges the ultimate
 debugKeys:true,             // the owner keeps the game in debug mode; set false to ship without the debug key
 // marks
 markSeconds:8,              // a mark expires this long after the latest hit (every new hit refreshes it)
 maxMarkedEnemies:12,        // over this, elites/bosses stay, then the most recently hit
 maxStacks:8,                // stacks per enemy (each stack is one slash)
 eliteHealth:1500,           // an enemy with at least this much max health counts as an elite (bosses always do)
 ignoreKinds:['thousand-cuts'], // damage kinds that never mark (the detonation itself)
 // ultimate
 cooldown:45,                // seconds from use to ready
 killChargeSeconds:2.5,      // each kill Kage makes takes this off the cooldown (charge by kills as well as time)
 startCharged:false,
 slashesPerStack:1,
 damagePerSlash:150,         // stored per slash, per target; detonates after the last cut
 slashInterval:.12,          // seconds between slashes (blinks to a new target use the same beat)
 windup:.18,                 // pause before the first cut
 detonateDelay:.3,           // pause between the last cut and the detonation
 returnDelay:.2,             // pause after the detonation before he snaps home
 maxTotalSlashes:48,         // hard cap on one run (keeps the sequence readable and short)
 maxSequenceSeconds:9,       // safety net: the run always resolves by then
 blinkOffset:2.2,            // fallback distance when no rear landing exists
 reachRange:140,             // marked enemies further than this from Kage are left out
 // feel
 hitstop:.14,freezeFlash:.85,trauma:.55,slashTrauma:.07,
 colors:{sigil:'#ff2a4a',slash:'#ffffff',edge:'#ff2a4a'}
});

// Upgrade hooks. Each is a plain function an upgrade can wrap or replace with `ultimate.hooks.<name>=…` (or merge many at
// once with `ultimate.use({…})`); the defaults leave behaviour exactly as tuned above. Nothing below is an upgrade itself.
export function defaultHooks(config){
 return {
  // Called when a mark lands or is refreshed. (unit, mark, ctx) — e.g. spread marks from here.
  onMarkApplied(){},
  // A marked enemy died (to anything). (unit, mark, ctx) — e.g. "marks spread on death": ctx.marks.add(neighbour,mark.stacks).
  onMarkedDeath(){},
  // Slashes landed per stack on this target during the ultimate. (unit, mark) — e.g. "+1 slash per mark".
  slashesPerStack(){return config.slashesPerStack;},
  // Damage stored by one slash. (unit, mark, slashIndex)
  damagePerSlash(){return config.damagePerSlash;},
  // Cooldown seconds refunded when a target dies to the detonation / during the ultimate. (unit)
  killRefundDuringUltimate(){return 0;},
  // Basic-attack bonus against marked enemies. (unit, power, kind, mark) → new power — e.g. "+X% to marked enemies".
  basicAttackBonus(unit,power){return power;}
 };
}

const sigilTextures=new Map();
function sigilTexture(stacks,color){
 const key=stacks+color;if(sigilTextures.has(key))return sigilTextures.get(key);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const g=canvas.getContext('2d');
 g.translate(64,64);g.strokeStyle=color;g.fillStyle=color;g.lineCap='round';g.shadowColor=color;g.shadowBlur=10;
 g.lineWidth=5;g.beginPath();g.arc(0,0,40,0,Math.PI*2);g.stroke();
 g.lineWidth=4;for(let i=0;i<4;i++){g.save();g.rotate(i*Math.PI/2+Math.PI/4);g.beginPath();g.moveTo(40,0);g.lineTo(58,0);g.stroke();g.restore();}
 g.beginPath();g.moveTo(-26,-26);g.lineTo(26,26);g.moveTo(26,-26);g.lineTo(-26,26);g.lineWidth=3;g.stroke();
 g.shadowBlur=0;g.fillStyle='#000';g.beginPath();g.arc(0,0,17,0,Math.PI*2);g.fill();
 g.fillStyle='#fff';g.font='bold 30px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(String(stacks),0,2);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;sigilTextures.set(key,texture);return texture;
}

// ───────────────────────────── shadow marks ─────────────────────────────
export class ShadowMarks {
 constructor(hero,config=THOUSAND_CUTS,hooks=defaultHooks(config)){
  this.hero=hero;this.config=config;this.hooks=hooks;this.marks=new Map();this.clock=0;this.sequence=0;
  this.materials=new Map();this.stats={applied:0,expired:0,evicted:0,deaths:0};
 }
 // Only living enemy robots are markable: never civilians, objectives, allies or hidden/phased units.
 // Without the ability in the loadout there are no marks at all.
 equipped(){if(this.forceEquipped)return true;const L=this.hero.liberation?.loadout;return !!L&&L.allows('thousand-cuts');} // strict: no loadout means not equipped
 valid(unit){return !!unit&&unit.kind==='robot'&&unit.alive&&!unit.hidden&&!unit.civilian&&!unit.dashPhased&&unit.shapes?.length>0;}
 isElite(unit){return !!(unit.boss||unit.entity?.boss||unit.entity?.isBoss||unit.maxHealth>=this.config.eliteHealth);}
 get size(){return this.marks.size;}
 stacks(unit){return this.marks.get(unit)?.stacks??0;}
 get(unit){return this.marks.get(unit)||null;}
 list(){return [...this.marks.entries()].filter(([u])=>this.valid(u)).map(([unit,mark])=>({unit,mark}));}
 // Adds `stacks` to an enemy (new mark or refresh). Returns the mark, or null if the target is not markable.
 add(unit,stacks=1,ctx={}){
  if(!this.valid(unit)||!this.equipped())return null;
  let mark=this.marks.get(unit);
  if(!mark){
   mark={stacks:0,until:0,lastHit:0,order:0,sprite:null,elite:this.isElite(unit)};this.marks.set(unit,mark);
   mark.sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:sigilTexture(1,this.config.colors.sigil),transparent:true,depthTest:false,toneMapped:false}));
   mark.sprite.renderOrder=999;mark.sprite.scale.setScalar(1.15);mark.sprite.frustumCulled=false;this.hero.scene.add(mark.sprite);
  }
  mark.stacks=Math.min(this.config.maxStacks,mark.stacks+stacks);mark.until=this.clock+this.config.markSeconds;mark.lastHit=this.clock;mark.order=++this.sequence;
  mark.sprite.material.map=sigilTexture(mark.stacks,this.config.colors.sigil);mark.sprite.material.needsUpdate=true;
  this.stats.applied++;this.enforceCap();this.hooks.onMarkApplied(unit,mark,{marks:this,...ctx});
  return this.marks.has(unit)?mark:null;
 }
 // Over the cap: elites/bosses first, then the most recently hit.
 enforceCap(){
  const cap=this.config.maxMarkedEnemies;if(this.marks.size<=cap)return;
  const ranked=[...this.marks.entries()].sort((a,b)=>(b[1].elite-a[1].elite)||(b[1].order-a[1].order));
  for(const [unit] of ranked.slice(cap)){this.remove(unit);this.stats.evicted++;}
 }
 remove(unit){const mark=this.marks.get(unit);if(!mark)return;this.hero.scene.remove(mark.sprite);mark.sprite.material.dispose();this.marks.delete(unit);}
 clear(){for(const unit of [...this.marks.keys()])this.remove(unit);}
 // Basic-attack bonus hook: damage Kage deals to a marked enemy goes through here before it lands.
 bonus(hit,power,kind){
  const unit=hit?.unit,mark=unit&&this.marks.get(unit);
  return mark&&!this.config.ignoreKinds.includes(kind)?this.hooks.basicAttackBonus(unit,power,kind,mark):power;
 }
 // Called after every Kage hit: a hit that dealt damage marks the target; a kill clears its mark.
 afterHit(hit,kind,result){
  const unit=hit?.unit;if(!unit||this.config.ignoreKinds.includes(kind))return;
  if(result?.killed||!unit.alive){this.death(unit);return;}
  if((result?.damage||0)>0)this.add(unit,1,{kind});
 }
 death(unit){
  const mark=this.marks.get(unit);if(!mark)return;
  this.stats.deaths++;this.hooks.onMarkedDeath(unit,mark,{marks:this});this.remove(unit);
 }
 // paused=true while the ultimate runs: marks neither expire nor tick away mid-sequence.
 step(dt,paused=false){
  if(!paused)this.clock+=dt;
  const camera=this.hero.camera,p=new THREE.Vector3();
  for(const [unit,mark] of [...this.marks]){
   if(!unit.alive){this.death(unit);continue;}
   if(!this.valid(unit)){this.remove(unit);continue;}
   if(!paused&&mark.until<=this.clock){this.remove(unit);this.stats.expired++;continue;}
   unit.entity.root.getWorldPosition(p);let top=p.y;for(const shape of unit.shapes)top=Math.max(top,shape.center.y+shape.half.y);
   mark.sprite.position.set(p.x,top+.9,p.z);
   const left=mark.until-this.clock,pulse=left<1.5&&!paused?.7+.3*Math.sin(this.clock*22):1;
   mark.sprite.scale.setScalar((1.05+Math.min(mark.stacks,8)*.05)*pulse);
   mark.sprite.material.opacity=THREE.MathUtils.clamp(.35+left*.4,.5,1);
  }
 }
}

// ───────────────────────────── slash afterimages ─────────────────────────────
class CutEffects {
 constructor(scene,config){
  this.scene=scene;this.config=config;this.pool=[];this.geometry=new THREE.PlaneGeometry(1,1);
  this.group=new THREE.Group();scene.add(this.group);
 }
 acquire(){
  let item=this.pool.find(entry=>!entry.live);
  if(!item){
   if(this.pool.length>=72)item=this.pool.reduce((a,b)=>a.age>b.age?a:b);
   else{const material=new THREE.MeshBasicMaterial({color:this.config.colors.slash,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(this.geometry,material);mesh.frustumCulled=false;this.group.add(mesh);item={mesh,live:false,age:0,life:.4};this.pool.push(item);}
  }
  return item;
 }
 // A thin white blade line (crimson edge) at `point`, as a camera-facing streak at a random roll — the slash's afterimage.
 cut(point,camera,{length=4.2,thick=.1,life=.42,roll=Math.random()*Math.PI,color=null}={}){
  const item=this.acquire();item.live=true;item.age=0;item.life=life;item.length=length;item.thick=thick;
  item.mesh.position.copy(point);item.mesh.quaternion.copy(camera.quaternion);item.mesh.rotateZ(roll);
  item.mesh.material.color.set(color||this.config.colors.slash);item.mesh.visible=true;item.mesh.scale.set(.01,thick,1);return item;
 }
 // Detonation: a star of cuts on one target.
 star(point,camera,big=1){for(let i=0;i<5;i++)this.cut(point,camera,{length:6.5*big,thick:.16,life:.6,roll:i*Math.PI/5,color:i%2?this.config.colors.edge:null});}
 update(dt){
  for(const item of this.pool){
   if(!item.live)continue;item.age+=dt;const k=item.age/item.life;
   if(k>=1){item.live=false;item.mesh.visible=false;continue;}
   const grow=Math.min(1,k*6);item.mesh.scale.set(item.length*grow,item.thick*(1-k*.85),1);item.mesh.material.opacity=(1-k)**1.6;
  }
 }
 clear(){for(const item of this.pool){item.live=false;item.mesh.visible=false;}}
}

// ───────────────────────────── the ultimate ─────────────────────────────
export class ThousandCuts {
 constructor(hero,config=THOUSAND_CUTS){
  this.hero=hero;this.config=config;this.hooks=defaultHooks(config);
  this.marks=new ShadowMarks(hero,config,this.hooks);this.fx=new CutEffects(hero.scene,config);
  this.cooldown=config.startCharged?0:config.cooldown;this.run=null;this.pending=false;
  this.stats={uses:0,slashes:0,detonations:0,kills:0,blinks:0,aborted:0,noMarks:0};
 }
 // Merge upgrade hooks: ultimate.use({slashesPerStack:(u,m)=>2,…}).
 use(overrides){Object.assign(this.hooks,overrides);return this;}
 get active(){return !!this.run;}
 get charge(){return this.config.cooldown>0?1-THREE.MathUtils.clamp(this.cooldown/this.config.cooldown,0,1):1;}
 get ready(){return this.cooldown<=0&&!this.run;}
 // Kills feed the charge. Called from NinjaHero.hit for every kill Kage makes.
 onKill(){if(this.run){this.run.kills++;return;}this.cooldown=Math.max(0,this.cooldown-this.config.killChargeSeconds);}

 hud(){
  const hero=this.hero,el=hero.attacks?.panel?.querySelector('[data-ultimate]');if(!el)return;
  el.hidden=!this.marks.equipped();if(el.hidden)return;
  const marked=this.marks.list().length;
  el.textContent=this.run?'THOUSAND CUTS · '+Math.min(this.run.index,this.run.sequence.length)+' / '+this.run.sequence.length:
   this.ready?'THOUSAND CUTS READY · X · '+marked+' MARKED':'THOUSAND CUTS · '+Math.floor(this.charge*100)+'%';
  el.dataset.ready=String(this.ready);
  const button=document.getElementById('ninja-ultimate');if(button){button.disabled=!this.ready;button.dataset.charge=String(Math.floor(this.charge*100));button.textContent='ULT · '+(this.ready?'X':Math.floor(this.charge*100)+'%');}
 }

 // Nearest-neighbour order starting from `from`.
 order(entries,from){
  const left=[...entries],out=[],cursor=from.clone(),p=new THREE.Vector3();
  while(left.length){
   let best=0,bestD=Infinity;
   for(let i=0;i<left.length;i++){left[i].unit.entity.root.getWorldPosition(p);const d=p.distanceToSquared(cursor);if(d<bestD){bestD=d;best=i;}}
   const [next]=left.splice(best,1);out.push(next);next.unit.entity.root.getWorldPosition(cursor);
  }
  return out;
 }
 centre(unit,target=new THREE.Vector3()){
  const shape=unit.shapes?.[0];
  if(shape)return target.copy(shape.center);
  return unit.entity.root.getWorldPosition(target).add(new THREE.Vector3(0,1.2,0));
 }
 inBounds(point){
  const b=this.hero.motion.body.bounds;if(!b)return true;
  return point.x>=(b.minX??-Infinity)&&point.x<=(b.maxX??Infinity)&&point.z>=(b.minZ??-Infinity)&&point.z<=(b.maxZ??Infinity);
 }

 // Press: consumes nothing unless there is at least one valid mark.
 activate(){
  const h=this.hero;if(this.run||!h.active)return false;
  if(!this.marks.equipped()){h.showNotice('THOUSAND CUTS IS NOT IN YOUR LOADOUT');return false;}
  this.marks.step(0);
  if(this.cooldown>0){h.showNotice('THOUSAND CUTS · '+Math.floor(this.charge*100)+'% CHARGED');return false;}
  const origin=h.root.position,range2=this.config.reachRange**2,p=new THREE.Vector3();
  const entries=this.marks.list().filter(({unit})=>{unit.entity.root.getWorldPosition(p);return p.distanceToSquared(origin)<=range2;});
  if(!entries.length){this.stats.noMarks++;h.showNotice('THOUSAND CUTS · NO MARKS');sfx.tone?.({freq:150,to:110,dur:.12,type:'sine',gain:.2});return false;}
  const ordered=this.order(entries,origin),sequence=[];
  for(const {unit,mark} of ordered){
   const count=Math.max(1,Math.round(mark.stacks*this.hooks.slashesPerStack(unit,mark)));
   for(let i=0;i<count;i++){if(sequence.length>=this.config.maxTotalSlashes)break;sequence.push({unit,mark,first:i===0,slash:i});}
  }
  this.stats.uses++;
  this.run={sequence,index:0,timer:this.config.windup,elapsed:0,phase:'cut',phaseTimer:0,stored:new Map(),start:origin.clone(),startYaw:h.yaw,kills:0,refund:0,landing:null};
  h.attacks?.cancelHold?.();
  juice.flash?.(.35,'255,40,70');sfx.tone?.({freq:90,to:520,dur:.28,type:'sawtooth',gain:.3,attack:.01,tail:.1});
  return true;
 }

 step(dt){
  const h=this.hero;
  if(!this.run){
   this.cooldown=Math.max(0,this.cooldown-dt);
   this.marks.step(dt,false);this.fx.update(dt);
   if(this.pending){this.pending=false;if(h.active&&h.canInput())this.activate();}
   if(h.active)this.hud();
   return;
  }
  this.pending=false;
  this.marks.step(dt,true);this.fx.update(dt);
  const run=this.run,cfg=this.config;run.elapsed+=dt;
  // Hold him in place between blinks (no gravity drift, no input).
  h.motion.body.velocity={x:0,y:0,z:0};
  if(!h.active||!h.enabled||h.ragdoll?.active){this.finish('interrupted');return;}
  if(run.elapsed>cfg.maxSequenceSeconds){this.finish('timeout');return;}
  if(run.phase==='cut'){
   run.timer-=dt;
   while(run.timer<=0&&run.index<run.sequence.length){
    const advanced=this.slash(run.sequence[run.index++]);
    if(advanced)run.timer+=cfg.slashInterval;
   }
   if(run.index>=run.sequence.length&&run.timer<=0){run.phase='detonate';run.phaseTimer=cfg.detonateDelay;}
  }else if(run.phase==='detonate'){
   run.phaseTimer-=dt;if(run.phaseTimer<=0){this.detonate();run.phase='return';run.phaseTimer=cfg.returnDelay;}
  }else if(run.phase==='return'){
   run.phaseTimer-=dt;if(run.phaseTimer<=0)this.finish('done');
  }
  this.hud();
 }

 // One slash. Returns false when the target was gone (no beat is spent on it).
 slash({unit,mark,first,slash}){
  const h=this.hero,run=this.run;
  if(!this.marks.valid(unit)){return false;}
  const centre=this.centre(unit);
  if(!this.inBounds(centre)){return false;}   // out-of-bounds targets are skipped: nothing stored, nothing wasted
  if(first){
   // Blink behind the target (rear landing); if no clear landing exists, cut from where he is.
   const landing=h.shurikenWorld.rearLanding(unit,centre);
   if(landing?.valid&&this.inBounds(landing.point)){
    h.arrive(landing.point,{...h.shurikenConfig.arrival,preserveVelocity:false},false);this.stats.blinks++;
   }
   const away=h.root.position;h.yaw=h.motion.body.yaw=Math.atan2(centre.x-away.x,centre.z-away.z);
  }
  // The afterimage cut: a crossing blade streak on the target; damage is stored, not dealt.
  const stored=run.stored.get(unit)||{damage:0,slashes:0};
  stored.damage+=this.hooks.damagePerSlash(unit,mark,slash);stored.slashes++;run.stored.set(unit,stored);
  const jitter=new THREE.Vector3((Math.random()-.5)*.8,(Math.random()-.5)*.8,(Math.random()-.5)*.8);
  this.fx.cut(centre.clone().add(jitter),h.camera,{length:4.4,thick:.09});
  h.glitch?.attack?.('slash',centre,null);h.burst(centre,4);h.throwPose=.12;
  sfx.play('kageSlash',{at:centre,volume:.7});juice.trauma?.(this.config.slashTrauma);
  this.stats.slashes++;
  return true;
 }

 // All stored damage lands on every target at the same moment.
 detonate(){
  const h=this.hero,run=this.run,cfg=this.config;let count=0;
  for(const [unit,stored] of run.stored){
   if(!unit.alive)continue;
   const centre=this.centre(unit),near=h.shurikenWorld.nearest(unit,centre);
   const result=h.hit({kind:'unit',unit,part:near?.part,point:near?.point?near.point:centre},stored.damage,'thousand-cuts');
   this.fx.star(centre,h.camera,unit.maxHealth>=cfg.eliteHealth?1.5:1);h.burst(centre,14);count++;
   if(result?.killed||!unit.alive){run.kills++;run.refund+=this.hooks.killRefundDuringUltimate(unit)||0;}
  }
  this.stats.detonations++;this.stats.kills+=run.kills;
  if(count){
   juice.freeze(cfg.hitstop);juice.flash?.(cfg.freezeFlash,'255,235,240');juice.trauma?.(cfg.trauma);juice.ring?.(1.6);
   sfx.play('explosionCrunch',{volume:.9,priority:true});sfx.tone?.({freq:60,to:38,dur:.5,type:'sine',gain:.45,attack:.005,tail:.2});
  }
  run.detonated=true;
 }

 // Ends the run: clears marks, returns him home and starts the cooldown. `how`: done | interrupted | timeout.
 finish(how){
  const h=this.hero,run=this.run;if(!run)return;
  // An interrupted/timed-out run still pays out whatever it already stored (the payoff was earned).
  if(!run.detonated&&run.stored.size)this.detonate();
  this.run=null;this.marks.clear();
  if(how!=='done')this.stats.aborted++;
  const ground=h.shurikenWorld.support?.(run.start);
  if(h.active&&h.enabled){h.arrive(run.start,{...h.shurikenConfig.arrival,preserveVelocity:false},false);h.yaw=h.motion.body.yaw=run.startYaw;h.pitch=0;}
  else{h.motion.body.position={x:run.start.x,y:run.start.y,z:run.start.z};h.root.position.copy(run.start);}
  void ground;
  this.cooldown=Math.max(0,this.config.cooldown-run.refund);
  this.hud();
 }

 // Scene rebuild / mission restart: drop everything without paying out.
 reset(){
  const run=this.run;this.run=null;this.pending=false;this.marks.clear();this.fx.clear();
  this.cooldown=this.config.startCharged?0:this.config.cooldown;
  if(run&&this.hero.enabled){this.hero.motion.body.position={x:run.start.x,y:run.start.y,z:run.start.z};this.hero.root.position.copy(run.start);}
 }
 // Debug: marks every markable enemy in range with `stacks` and recharges the ultimate.
 debugMarkAll(stacks=3){
  if(!this.marks.equipped()){this.hero.showNotice('THOUSAND CUTS IS NOT IN YOUR LOADOUT');return 0;}
  let n=0;for(const unit of this.hero.getDashEnemies()){if(this.marks.valid(unit)&&this.marks.add(unit,stacks,{debug:true}))n++;}
  this.cooldown=0;this.hero.showNotice('DEBUG · '+n+' MARKED · THOUSAND CUTS READY');return n;
 }
 diagnostics(){return {...this.stats,marked:this.marks.size,cooldown:+this.cooldown.toFixed(2),charge:+this.charge.toFixed(3),active:this.active,phase:this.run?.phase||null,index:this.run?.index||0,length:this.run?.sequence.length||0,marks:{...this.marks.stats}};}
}
