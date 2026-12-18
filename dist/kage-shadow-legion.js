import * as THREE from './vendor/three.module.js';
import {sfx} from './sfx.js?v=flare-1';
import {HumanoidCharacter} from './humanoid-character.js?v=r378x';
import {terrainHeight} from './runner-motion.js?v=feedback1';
import {NINJA} from './ninja-motion.js?v=flare-1';

// ───────────────────────── Kage ultimate: SHADOW LEGION ─────────────────────────
// Hold the ultimate key (X / the ULT button) while a cast bar fills; let go early and nothing happens. When it fills,
// two shadow Kages appear beside him for `duration` seconds. They leap between enemies and cut them for 50% of Kage's
// damage, are invincible, and enemies treat them as heroes (so they draw fire away from him).
// When Kage dashes, both clones dash too, on lines that cross his dash path. A clone's dash kill resets Kage's dash,
// unless his Shadow Strike variant forbids resets (Stocked Strike).
// ALL tuning lives in SHADOW_LEGION below.
export const SHADOW_LEGION=Object.freeze({
 key:'x',
 castSeconds:1,             // hold this long to summon
 duration:12,               // clones last this long
 cooldown:40,               // from the moment they are summoned
 clones:2,
 damageScale:.5,            // of Kage's own numbers
 slashDamage:160,           // Kage's Slash; clones deal damageScale of it
 dashDamage:NINJA.dashDamage,
 dashSpeed:NINJA.dashSpeed,
 dashRadius:2.2,            // enemies this close to a clone's dash line are cut
 dashCross:[.35,.65],       // each clone's dash crosses Kage's dash this far along it
 dashMin:16,dashMax:60,
 attackRange:3.4,           // a clone cuts when it is this close (plus the target's size)
 attackSeconds:.38,strikeAt:.12,attackGap:.18,splash:3.5,
 gravity:44,leapSpeed:26,leapMin:.4,leapMax:1,runSpeed:24,
 seekRange:70,              // only enemies this close to Kage are chased
 followOffset:3.5,
 colors:{body:'#07070c',glow:'#ff2440',blade:'#ff5a6e'}
});
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),UP=V(0,1,0);
const centerOf=u=>{const c=u?.shapes?.[0]?.center;return c?V(c.x,c.y,c.z):null;};
const sizeOf=u=>{const h=u?.shapes?.[0]?.half;return h?Math.min(8,Math.max(h.x||0,h.z||0)):.5;};

export class ShadowLegion{
 constructor(hero,config=SHADOW_LEGION){
  this.hero=hero;this.config=config;this.cooldown=0;this.cast=0;this.time=0;this.clones=[];this.touchHeld=false;this.lastDash=null;
  this.stats={summons:0,slashes:0,dashes:0,kills:0,dashResets:0};
  this.bar=null;
 }
 equipped(){const L=this.hero.liberation?.loadout;return !!L&&L.allows('shadow-legion');}
 get active(){return this.time>0;}
 held(){const h=this.hero;return !!h.active&&(this.touchHeld||!!h.heldAbilityKeys?.has(this.config.key))&&(h.canInput?.()??true);}
 // ---- cast bar ----
 showBar(p){
  if(typeof document==='undefined')return;
  if(!this.bar){const el=document.createElement('div');el.className='kage-cast-bar';el.hidden=true;el.setAttribute('role','progressbar');
   el.style.cssText='position:absolute;left:50%;bottom:24%;transform:translateX(-50%);width:min(280px,60vw);padding:6px 10px 8px;background:rgba(8,6,14,.78);border:1px solid #ff2440;border-radius:6px;color:#ffd7dd;font:700 12px/1.2 system-ui,sans-serif;letter-spacing:.12em;text-align:center;z-index:30;pointer-events:none;box-shadow:0 0 18px rgba(255,36,64,.35)';
   el.innerHTML='<div>SHADOW LEGION</div><div style="margin-top:5px;height:8px;background:#2a1019;border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:0;background:linear-gradient(90deg,#ff2440,#ff9aa8)"></i></div>';
   (document.querySelector('.viewer')||document.body).append(el);this.bar=el;}
  this.bar.hidden=p===null;if(p!==null)this.bar.querySelector('i').style.width=(Math.max(0,Math.min(1,p))*100).toFixed(1)+'%';
 }
 // ---- clones ----
 makeClone(i){
  const h=this.hero,c=this.config,group=new THREE.Group();group.name='Kage shadow clone '+(i+1);group.visible=false;h.scene.add(group);
  let character=null,blade=null;
  if(h.model){
   try{
    character=new HumanoidCharacter(h.model,{variant:'ninja',height:2.318});
    if(character.nodes.B_KageScarf&&!character.metadata.textured)character.root.scale.set(1.24,1,1.24);
    // Shade the real skinned silhouette. One shared material for both decoys.
    if(!this.material){
     this.material=new THREE.MeshStandardMaterial({color:c.colors.body,roughness:.55,metalness:.25,emissive:c.colors.glow,emissiveIntensity:.035,transparent:true,opacity:.94});
     this.phase={value:0};this.fade={value:0};
     this.material.onBeforeCompile=shader=>{
      shader.uniforms.legionAge=this.phase;shader.uniforms.legionFade=this.fade;
      shader.fragmentShader='uniform float legionAge,legionFade;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
       float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.3);
       float scan=smoothstep(.83,1.,sin(vViewPosition.y*53.+legionAge*13.));
       float flare=1.-smoothstep(0.,.42,legionAge);
       outgoingLight+=vec3(1.,.014,.092)*(rim*(.82+.48*flare)+scan*.026)+vec3(.041,.003,.115)*flare;
       float row=fract(sin(floor(vViewPosition.y*24.)*37.1)*4375.31);
       if(row<legionFade)discard;
       outgoingLight+=vec3(.38,.02,.65)*legionFade*scan;
       #include <opaque_fragment>
      `);
     };
    }
    character.body.traverse(o=>{if(o.isMesh){o.material=Array.isArray(o.material)?o.material.map(()=>this.material):this.material;o.castShadow=true;}});
    group.add(character.root);
    const hand=character.nodes.B_L_Hand;
    if(hand&&h.blade){blade=h.blade.clone();blade.material=new THREE.MeshBasicMaterial({color:c.colors.blade,toneMapped:false});blade.visible=false;hand.add(blade);}
   }catch(error){console.warn('Shadow clone model failed',error);character=null;}
  }
  const root=new THREE.Group();
  const clone={i,side:i%2?1:-1,group,character,blade,pos:V(),vel:V(),mode:'ground',yaw:0,target:null,retarget:0,attack:null,cd:0,dash:null,airAge:0,
   unit:null};
  // Enemies see a clone as a hero: an invincible decoy that never takes damage.
  const entity={root,decoy:true,enabled:true,active:false,shadowClone:true,bodyUp:UP,receiveEyeHit:()=>false,recordHit(){},isDamageProtected:()=>false};
  clone.unit={id:'kage-shadow-clone-'+i,kind:'hero',decoy:true,shadowClone:true,alive:false,entity,shapes:[]};
  clone.root=root;
  return clone;
 }
 summon(){
  const h=this.hero,c=this.config;this.time=c.duration;this.cooldown=c.cooldown;this.stats.summons++;
  while(this.clones.length<c.clones)this.clones.push(this.makeClone(this.clones.length));
  const p=V().copy(h.motion.position),yaw=h.root?.rotation?.y||0,right=V(Math.cos(yaw),0,-Math.sin(yaw));
  for(const k of this.clones){
   k.pos.copy(p).addScaledVector(right,k.side*c.followOffset);k.pos.y=Math.max(k.pos.y,this.ground(k.pos,p.y));
   h.artFX?.blink(p,k.pos);h.artFX?.seal(k.pos);
   k.vel.set(0,10,0);k.mode='air';k.airAge=0;k.target=null;k.attack=null;k.dash=null;k.cd=0;k.yaw=yaw;k.group.visible=true;k.unit.alive=true;
   h.glitch?.hit?.(k.pos.clone().add(V(0,1.2,0)));h.burst?.(k.pos.clone().add(V(0,1,0)),14);
  }
  this.lastDash=h.motion.dash||null;
  sfx.play('kageDash',{at:p,volume:.8,rate:.7,priority:true});
 }
 dismiss(){for(const k of this.clones){if(k.group.visible){this.hero.artFX?.end(k,k.pos);this.hero.artFX?.seal(k.pos);this.hero.burst?.(k.pos.clone().add(V(0,1,0)),10);}k.group.visible=false;k.unit.alive=false;k.unit.shapes=[];k.dash=null;k.attack=null;if(k.blade)k.blade.visible=false;}this.time=0;}
 reset(){this.dismiss();this.cooldown=0;this.cast=0;this.touchHeld=false;this.showBar(null);}
 // Decoy targets for the enemies (only while the clones are out).
 units(){return this.time>0?this.clones.filter(k=>k.unit.alive).map(k=>k.unit):[];}
 ground(p,near=p.y){
  let y=terrainHeight(p.x,p.z);
  const trace=this.hero.traceWorld;
  if(trace){try{const hit=trace(V(p.x,near+30,p.z),V(p.x,y-1,p.z),{sectionsOnly:true});if(hit?.point&&hit.point.y>y)y=hit.point.y;}catch{}}
  return y;
 }
 enemies(){const list=this.hero.getDashEnemies?.()||[],home=this.hero.motion.position,r=this.config.seekRange;
  return list.filter(u=>u.alive&&u.shapes?.length&&!u.decoy&&centerOf(u).distanceTo(V(home.x,home.y,home.z))<=r);}
 pickTarget(k,enemies){
  const other=this.clones.find(o=>o!==k)?.target;let best=null,bestD=Infinity,alt=null,altD=Infinity;
  for(const u of enemies){const d=centerOf(u).distanceTo(k.pos);if(u===other){if(d<altD){alt=u;altD=d;}continue;}if(d<bestD){best=u;bestD=d;}}
  return best&&bestD<=altD*1.5?best:alt||best;
 }
 // A clone's hit, through Kage's own hit pipeline at clone strength.
 strike(unit,power,dash){
  const h=this.hero,point=centerOf(unit);if(!point)return null;
  const hit={kind:'unit',unit,point,distance:0,shadowClone:true},result=h.hit?.(hit,power,'shadow-clone')||{damage:0,killed:false};
  if(result.killed){this.stats.kills++;
   if(dash){const m=h.motion,allowed=m.liberation?.dashReset?.(hit)??true;
    if(allowed){m.cooldown=0;m.resets=(m.resets||0)+1;this.stats.dashResets++;h.showDashReset?.('SHADOW CLONE KILL · DASH RESET');}}}
  return result;
 }
 leap(k,to){
  const c=this.config,d=V(to.x-k.pos.x,0,to.z-k.pos.z),flat=d.length(),T=Math.min(c.leapMax,Math.max(c.leapMin,flat/c.leapSpeed));
  k.vel.set(d.x/T,(to.y-k.pos.y+.5*c.gravity*T*T)/T,d.z/T);k.mode='air';k.airAge=0;
 }
 // Kage dashed: each clone dashes on a line through a point of his dash path.
 mirrorDash(dash){
  const c=this.config,len=NINJA.dashRange,o=V(dash.origin.x,dash.origin.y,dash.origin.z),dir=V(dash.direction.x,dash.direction.y,dash.direction.z).normalize();
  this.clones.forEach((k,n)=>{if(!k.unit.alive)return;
   const cross=o.clone().addScaledVector(dir,len*(c.dashCross[n%c.dashCross.length]));cross.y=Math.max(cross.y,k.pos.y);
   let v=cross.clone().sub(k.pos),dist=v.length();
   if(dist<3){v=V().crossVectors(dir,UP).multiplyScalar(k.side);if(v.lengthSq()<1e-6)v.set(1,0,0);v.normalize();k.pos.addScaledVector(v,-3);dist=6;}
   v.normalize();
   k.dash={dir:v,left:Math.min(c.dashMax,Math.max(c.dashMin,dist*2)),hit:new Set()};k.mode='dash';k.attack=null;if(k.blade)k.blade.visible=true;this.stats.dashes++;
   this.hero.glitch?.hit?.(k.pos.clone().add(V(0,1.2,0)));
  });
 }
 step(dt){
  const h=this.hero,c=this.config;if(!(dt>0))return;
  this.cooldown=Math.max(0,this.cooldown-dt);
  // Casting: hold to fill the bar; release early cancels with no cost.
  const equipped=this.equipped(),down=equipped&&this.held()&&!h.ragdoll?.active&&!h.ultimate?.active;
  if(down&&!this.active&&this.cooldown<=0){this.cast+=dt;this.showBar(this.cast/c.castSeconds);if(this.cast>=c.castSeconds){this.cast=0;this.showBar(null);this.summon();}}
  else{if(down&&this.cooldown>0&&!this.active&&!this.warned){this.warned=true;h.showNotice?.('SHADOW LEGION READY IN '+Math.ceil(this.cooldown)+' S');}
   if(!down)this.warned=false;
   if(this.cast>0){this.cast=0;}this.showBar(null);}
  if(!this.active)return;
  this.time=Math.max(0,this.time-dt);if(this.time<=0||!h.active){this.dismiss();return;}
  if(this.phase){this.phase.value=c.duration-this.time;this.fade.value=1-THREE.MathUtils.smoothstep(this.time,0,.36);}
  const dash=h.motion.dash||null;if(dash&&dash!==this.lastDash)this.mirrorDash(dash);this.lastDash=dash;
  const enemies=this.enemies(),kage=V().copy(h.motion.position);
  for(const k of this.clones)this.stepClone(k,dt,enemies,kage);
 }
 stepClone(k,dt,enemies,kage){
  const c=this.config;k.cd=Math.max(0,k.cd-dt);
  if(k.target&&!k.target.alive)k.target=null;
  k.retarget-=dt;if(k.retarget<=0||!k.target){k.retarget=.35;k.target=this.pickTarget(k,enemies);}
  if(k.mode==='dash'){
   const step=Math.min(k.dash.left,c.dashSpeed*dt),from=k.pos.clone();k.pos.addScaledVector(k.dash.dir,step);k.dash.left-=step;
   this.hero.artFX?.trail(k,from,k.pos);
   const seg=new THREE.Line3(from.add(V(0,1.2,0)),k.pos.clone().add(V(0,1.2,0))),near=V();   // the clone's chest
   for(const u of enemies){if(k.dash.hit.has(u))continue;const p=centerOf(u);seg.closestPointToPoint(p,true,near);if(near.distanceTo(p)<=c.dashRadius+sizeOf(u)*.5){k.dash.hit.add(u);this.strike(u,c.dashDamage*c.damageScale,true);}}
   k.yaw=Math.atan2(k.dash.dir.x,k.dash.dir.z);
   if(k.dash.left<=1e-6){this.hero.artFX?.end(k,k.pos);k.dash=null;if(k.blade)k.blade.visible=false;k.vel.set(0,0,0);const g=this.ground(k.pos);k.mode=k.pos.y>g+.2?'air':'ground';if(k.mode==='ground')k.pos.y=g;k.airAge=0;}
  }else if(k.mode==='air'){
   k.airAge+=dt;k.vel.y-=c.gravity*dt;k.pos.addScaledVector(k.vel,dt);
   if(Math.hypot(k.vel.x,k.vel.z)>1)k.yaw=Math.atan2(k.vel.x,k.vel.z);
   const g=this.ground(k.pos);if(k.pos.y<=g&&k.vel.y<=0){k.pos.y=g;k.vel.set(0,0,0);k.mode='ground';}
  }else if(k.mode==='attack'){
   const a=k.attack;a.t+=dt;
   if(!a.struck&&a.t>=c.strikeAt){a.struck=true;this.stats.slashes++;const at=centerOf(a.target)||k.pos;
    if(a.target?.alive)this.strike(a.target,c.slashDamage*c.damageScale,false);
    for(const u of enemies)if(u!==a.target&&u.alive&&centerOf(u).distanceTo(at)<=c.splash)this.strike(u,c.slashDamage*c.damageScale,false);
    this.hero.artFX?.slice(at,k.side*.85,.78,Math.min(3,sizeOf(a.target)+.14));this.hero.burst?.(at,6);sfx.play('kageSlash',{at:k.pos,volume:.45,rate:1.25});}
   if(a.t>=c.attackSeconds){k.attack=null;k.mode='ground';k.cd=c.attackGap;if(k.blade)k.blade.visible=false;}
  }
  if(k.mode==='ground'){
   if(k.target){
    const p=centerOf(k.target),reach=c.attackRange+sizeOf(k.target),flat=Math.hypot(p.x-k.pos.x,p.z-k.pos.z);
    k.yaw=Math.atan2(p.x-k.pos.x,p.z-k.pos.z);
    if(flat<=reach){if(k.cd<=0){k.mode='attack';k.attack={t:0,struck:false,target:k.target};if(k.blade)k.blade.visible=true;}}
    else{const dir=V(p.x-k.pos.x,0,p.z-k.pos.z).normalize(),to=V(p.x,0,p.z).addScaledVector(dir,-(reach*.6));to.y=this.ground(to,Math.max(k.pos.y,p.y));this.leap(k,to);}
   }else{
    // No enemy in reach: stay at Kage's side.
    const yaw=this.hero.root?.rotation?.y||0,right=V(Math.cos(yaw),0,-Math.sin(yaw)),home=kage.clone().addScaledVector(right,k.side*c.followOffset),d=Math.hypot(home.x-k.pos.x,home.z-k.pos.z);
    if(d>12){home.y=this.ground(home,kage.y);this.leap(k,home);}
    else if(d>1.2){const s=Math.min(d,c.runSpeed*dt),dir=V(home.x-k.pos.x,0,home.z-k.pos.z).normalize();k.pos.addScaledVector(dir,s);k.pos.y=this.ground(k.pos);k.yaw=Math.atan2(dir.x,dir.z);k.moving=true;}
    else k.moving=false;
   }
  }
  // Pose and decoy target.
  k.group.position.copy(k.pos);
  const delta=Math.atan2(Math.sin(k.yaw-k.group.rotation.y),Math.cos(k.yaw-k.group.rotation.y));k.group.rotation.y+=delta*Math.min(1,dt*18);
  k.root.position.copy(k.pos);k.root.updateMatrixWorld(true);
  k.unit.shapes=[{center:k.pos.clone().add(V(0,1.4,0)),half:{x:.5,y:1,z:.5},rotation:k.group.quaternion.clone()}];
  this.pose(k,dt);
 }
 pose(k,dt){
  const ch=k.character;if(!ch)return;
  const air=k.mode==='air',clip=k.mode==='dash'?'Run':air?(k.vel.y>1?'Jump':'Fall'):k.moving&&k.mode==='ground'?'Run':'Idle';
  const duration=ch.clips.get(clip)?.duration||1,progress=clip==='Jump'?Math.min(.58,k.airAge/.32*.58):Math.min(.7,Math.max(0,-k.vel.y)/NINJA.terminalSpeed*.7);
  ch.update(clip,dt,{rate:clip==='Run'?1.6:1,loop:!air,time:air?duration*progress:null});
  const n=ch.nodes;
  if(k.mode==='dash'){n.B_Spine1?.rotateX(.4);n.B_L_Thigh?.rotateX(-.8);n.B_R_Thigh?.rotateX(.3);n.B_L_Calf?.rotateX(.9);n.B_R_Calf?.rotateX(.5);}
  if(air){
   const lift=Math.min(1,Math.abs(k.vel.y)/10);
   n.B_Spine1?.rotateX(.26);n.B_Spine1?.rotateY(.32*k.side);
   n.B_L_Thigh?.rotateX(-.74*lift);n.B_L_Calf?.rotateX(.91*lift);
   n.B_R_Thigh?.rotateX(.34*lift);
  }
  k.group.updateMatrixWorld(true);
  if(k.mode==='attack'&&k.attack){
   const c=this.config,t=k.attack.t,s=THREE.MathUtils.smoothstep(t,.02,c.strikeAt+.06);
   const follow=1-THREE.MathUtils.smoothstep(t,c.strikeAt+.08,c.attackSeconds);
   const arc=(2*s-1)*follow;
   n.B_Spine1?.rotateY(arc*.65);n.B_Spine1?.rotateX(.24*follow);
   n.B_L_Thigh?.rotateX(-.45*follow);n.B_L_Calf?.rotateX(.67*follow);
   ch.arm('L',k.group.localToWorld(V(arc,1.55+k.side*.64*arc,1.15)));
   ch.arm('R',k.group.localToWorld(V(.65-.42*arc,1.44,-.34)));
  }
  else if(k.mode==='dash'){ch.arm?.('L',k.group.localToWorld(V(-.5,1.7,1)));}
 }
 diagnostics(){return{active:this.active,time:this.time,cooldown:this.cooldown,cast:this.cast,clones:this.clones.map(k=>({mode:k.mode,alive:k.unit.alive,visible:k.group.visible,hasModel:!!k.character,target:k.target?.id||null,pos:[+k.pos.x.toFixed(1),+k.pos.y.toFixed(1),+k.pos.z.toFixed(1)]})),stats:{...this.stats}};}
}
