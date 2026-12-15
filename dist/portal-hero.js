import {sfx} from './sfx.js?v=r346x';
import * as THREE from './vendor/three.module.js';
import {RiftSpell,RIFT_CAST_SECONDS} from './rift-spell.js?v=rift-cast-55';
import {PortalEnergy} from './portal-energy.js?v=rift-energy-53';
import {findPortalRescue,choosePortalExit,roadPortalPositions} from './portal-policy.js?v=rift-47';
const UP=new THREE.Vector3(0,1,0),FORWARD=new THREE.Vector3(0,0,1);
const SHOT_INTERVAL=.25,BOLT_SPEED=65,TRACE_LIMIT=8;
export const PERSONAL_TELEPORT_TRACE=Object.freeze({speed:160,minDuration:.22,maxDuration:.38,fade:.10,length:6,radius:.045,pathRadius:.025});
import {HumanoidCharacter} from './humanoid-character.js?v=r346x';
export class PortalHero {
 constructor(scene,model,spec,{characterModel=null,getRobot,getUnits,getThreats,traceThreat,traceBolt,isExitClear,onTeleport,onBoltHit,onEvent=()=>{},getTravelPositions=roadPortalPositions}){
  Object.assign(this,{scene,spec,getRobot,getUnits,getThreats,traceThreat,traceBolt,isExitClear,onTeleport,onBoltHit,onEvent,getTravelPositions});this.root=new THREE.Group();this.root.name='Rift Warden';scene.add(this.root);this.nodes={};model.scene.updateMatrixWorld(true);
  const hasArmor=!!characterModel?.scene.userData.character?.preserveMaterials;
  for(const p of spec.parts){const src=model.scene.getObjectByName(p.name);if(!src?.isMesh)throw Error('Missing portal hero part '+p.name);const geometry=src.geometry.clone().applyMatrix4(src.matrixWorld);geometry.translate(-p.pivot[0],-p.pivot[1],-p.pivot[2]);const material=src.material.clone();if(['eyes','sigil'].includes(p.name)){material.emissive=new THREE.Color('#6dffc2');material.emissiveIntensity=3;}const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;if(hasArmor||characterModel&&!['eyes','sigil','coat_l','coat_r'].includes(p.name))mesh.visible=false;const node=new THREE.Group();node.add(mesh);const parentPivot=p.parent?spec.parts.find(q=>q.name===p.parent).pivot:[0,0,0];node.position.set(...p.pivot.map((v,i)=>v-parentPivot[i]));(p.parent?this.nodes[p.parent]:this.root).add(node);this.nodes[p.name]=node;}
  this.character=characterModel?new HumanoidCharacter(characterModel,{variant:'rift',height:spec.height}):null;if(this.character)this.root.add(this.character.root);
  this.ringGeometry=new THREE.TorusGeometry(1,.055,4,32);this.discGeometry=new THREE.CircleGeometry(.97,32);this.ringMaterial=new THREE.MeshBasicMaterial({color:'#ffd477',toneMapped:false});this.innerMaterial=new THREE.MeshBasicMaterial({color:'#6affc0',transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  this.discMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,uniforms:{time:{value:0}},vertexShader:'varying vec2 uvp;void main(){uvp=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'varying vec2 uvp;uniform float time;void main(){vec2 p=uvp*2.0-1.0;float r=length(p),a=atan(p.y,p.x);float swirl=pow(.5+.5*sin(a*6.0-r*17.0+time*5.0),5.0);float rim=smoothstep(.6,.96,r);vec3 c=mix(vec3(.005,.045,.035),vec3(.08,.65,.36),swirl*.7)+vec3(.75,.43,.08)*rim;gl_FragColor=vec4(c,(.86+swirl*.12)*(1.0-smoothstep(.94,1.0,r)));}'});
  this.tickGeometry=new THREE.BoxGeometry(.09,.21,.055);this.boltGeometry=new THREE.IcosahedronGeometry(1,0);this.boltMaterial=new THREE.MeshBasicMaterial({color:'#fff0a2',toneMapped:false});this.boltPool=new THREE.InstancedMesh(this.boltGeometry,this.boltMaterial,64);this.boltPool.frustumCulled=false;scene.add(this.boltPool);this.sparkPool=new THREE.InstancedMesh(this.boltGeometry,this.innerMaterial,120);this.sparkPool.frustumCulled=false;scene.add(this.sparkPool);
  this.glowMaterial=new THREE.MeshBasicMaterial({color:'#7affb9',transparent:true,opacity:.25,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const pool=(geometry,material,count)=>{const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.frustumCulled=false;scene.add(mesh);return mesh;};
  this.boltGlowPool=pool(this.boltGeometry,this.glowMaterial,64);
  // Three crossed diamonds make a twinkle visible from every camera angle.
  const star=[];for(let axis=0;axis<3;axis++){const points=[[0,1],[.18,0],[0,-1],[-.18,0]];for(const i of [0,1,2,0,2,3]){const p=[0,0,0];p[axis]=points[i][0];p[(axis+1)%3]=points[i][1];star.push(...p);}}
  this.glintGeometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(star,3));this.glintMaterial=new THREE.MeshBasicMaterial({color:'#ffffd5',side:THREE.DoubleSide,toneMapped:false});this.glintPool=pool(this.glintGeometry,this.glintMaterial,192);
  this.traceGeometry=new THREE.CylinderGeometry(1,1,1,5);this.traceMaterial=this.boltMaterial.clone();this.traceMaterial.color.set('#d9fff1');this.traceGlowMaterial=this.glowMaterial.clone();this.traceGlowMaterial.opacity=.35;this.traceGlowMaterial.depthTest=false;
  this.tracePool=pool(this.traceGeometry,this.traceMaterial,TRACE_LIMIT);this.traceGlowPool=pool(this.traceGeometry,this.traceGlowMaterial,TRACE_LIMIT);this.traceGlowPool.renderOrder=105;
  this.dummy=new THREE.Object3D();this.portalEnergy=new PortalEnergy();this.spell=new RiftSpell(scene);this.reset();
 }
 reset(){this.spell.reset();this.character?.reset();for(const p of this.portals||[]){if(p.energy)this.portalEnergy.remove(p.energy);this.scene.remove(p.group);p.ticks.dispose();}this.portals=[];this.bolts=[];this.sparks=[];this.traces=[];this.tracesCreated=0;this.boltPool.count=this.sparkPool.count=0;this.root.position.set(-24,.08,0);this.root.scale.setScalar(1);this.root.rotation.set(0,0,0);for(const n of Object.values(this.nodes))n.rotation.set(0,0,0);this.root.updateMatrixWorld(true);this.time=0;this.castRemaining=0;this.castKind=null;this.mode='watching';this.pair=null;this.redirected=0;this.civilianRescues=0;this.travel=null;this.travelCooldown=.8;this.attackCooldown=1.3;this.rescueCooldown=0;this.rescueScan=0;this.unitCooldown=new Map();this.sequence=0;this.teleports=0;this.rescues=0;this.tankRescues=0;this.infantryRescues=0;this.shots=0;this.damage=0;this.robotHits=0;this.portalsOpened=0;this.closed=[];this.lastRescue=null;this.lastDestination=null;this.renderEffects(0);}
 setEnabled(enabled){this.enabled=!!enabled;this.reset();this.root.visible=this.enabled;for(const p of[this.boltPool,this.sparkPool,this.boltGlowPool,this.glintPool,this.tracePool,this.traceGlowPool])p.visible=this.enabled;}
 addTrace(kind,from,to,height=1.2){
  if(this.traces.length>=TRACE_LIMIT){const index=this.traces.findIndex(t=>t.kind!=='hero');if(index<0&&kind!=='hero')return;this.traces.splice(Math.max(0,index),1);}const start=from.clone().addScaledVector(UP,height),end=to.clone().addScaledVector(UP,height),distance=start.distanceTo(end);
  const personal=kind==='hero',fx=PERSONAL_TELEPORT_TRACE;this.traces.push({kind,from:start,to:end,age:0,duration:personal?THREE.MathUtils.clamp(distance/fx.speed,fx.minDuration,fx.maxDuration):THREE.MathUtils.clamp(distance/55,.65,1.1),fade:personal?fx.fade:.14,arc:Math.min(personal?2:3,distance*.055),head:0});this.tracesCreated++;
 }
 tracePoint(trace,t){return trace.from.clone().lerp(trace.to,t).addScaledVector(UP,Math.sin(Math.PI*t)*trace.arc);}
 openPortal(kind,position,normal,radius){
  if(this.portals.length>=12)return null;const group=new THREE.Group();group.position.copy(position);group.quaternion.setFromUnitVectors(FORWARD,normal.clone().normalize());this.scene.add(group);const spin=new THREE.Group();group.add(spin);const outer=new THREE.Mesh(this.ringGeometry,this.ringMaterial),inner=new THREE.Mesh(this.ringGeometry,this.innerMaterial),disc=new THREE.Mesh(this.discGeometry,this.discMaterial);inner.scale.setScalar(.83);inner.position.z=.025;spin.add(outer,inner);group.add(disc);disc.visible=kind!=='transport-preview';
  const ticks=new THREE.InstancedMesh(this.tickGeometry,this.ringMaterial,6);for(let i=0;i<6;i++){const a=i*Math.PI/3;this.dummy.position.set(Math.cos(a)*.87,Math.sin(a)*.87,.04);this.dummy.rotation.set(0,0,a);this.dummy.scale.setScalar(1);this.dummy.updateMatrix();ticks.setMatrixAt(i,this.dummy.matrix);}spin.add(ticks);
  const p={id:'rift-'+(++this.sequence),kind,position:position.clone(),normal:normal.clone(),radius,createdAt:this.time,expiresAt:this.time+(kind.startsWith('travel-')?1.5:5),group,spin,disc,ticks,shotClock:0};if(kind==='attack'){p.energy=this.portalEnergy.create(group);this.portalEnergy.update(p.energy,0,0);}sfx.play('riftOpen',{at:position});this.portals.push(p);this.portalsOpened++;this.emit(position,10,radius*.7);return p;
 }
 emit(position,count,spread=1){for(let i=0;i<count;i++){if(this.sparks.length>=120)this.sparks.shift();const a=i*2.399+this.sequence;this.sparks.push({p:position.clone(),v:new THREE.Vector3(Math.cos(a)*spread,Math.sin(a*1.7)*spread,Math.sin(a)*spread),life:.35+(i%4)*.1,max:.65});}}
 startTravel(){
  const positions=this.getTravelPositions().filter(p=>!this.lastDestination||Math.hypot(p.x-this.lastDestination.x,p.z-this.lastDestination.z)>8);if(!positions.length||this.portals.length>9)return false;const p=positions[this.teleports%positions.length],destination=new THREE.Vector3(p.x,p.y,p.z),from=this.root.position.clone();const facing=this.getRobot().root.position.clone().sub(destination);facing.y=0;facing.normalize();if(facing.lengthSq()<.5)facing.set(0,0,1);
  this.openPortal('travel-entry',from.clone().addScaledVector(UP,1.45),this.root.getWorldDirection(new THREE.Vector3()),1.55);this.openPortal('travel-exit',destination.clone().addScaledVector(UP,1.45),facing,1.55);this.travel={age:0,from,destination,arrival:destination.clone().addScaledVector(facing,.95),moved:false};this.lastDestination={...p};this.mode='teleporting';this.travelCooldown=6.4;return true;
 }
 tryAttack(){
  if(this.portals.filter(p=>p.kind==='attack').length>=3||this.portals.length>=10)return false;const robot=this.getRobot(),target=robot.aimPoint(this.root.position);
  const toward=robot.root.position.clone().sub(this.root.position);toward.y=0;toward.normalize();const side=new THREE.Vector3(-toward.z,0,toward.x);const candidates=[this.root.position.clone().add(new THREE.Vector3(0,1.8,0)).addScaledVector(side,(this.portals.filter(p=>p.kind==='attack').length-1)*3.1)];for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5])candidates.push(robot.root.position.clone().add(new THREE.Vector3(Math.sin(a)*11,12.5,Math.cos(a)*11)));
  for(const from of candidates){if(this.portals.some(p=>p.kind==='attack'&&p.position.distanceTo(from)<2.8))continue;const direction=target.clone().sub(from).normalize(),position=from.clone().addScaledVector(direction,1.5),hit=this.traceBolt(position,target);if(hit?.unit?.kind!=='robot'&&hit?.kind!=='missile')continue;const p=this.openPortal('attack',position,direction,1.45);if(p){this.castRemaining=RIFT_CAST_SECONDS;this.castKind='attack';this.mode='casting';this.attackCooldown=1.1;return true;}}
  return false;
 }
 openPlayerAttack(position,direction){
  const portal=this.openPortal('attack',position,direction,1.45);
  if(!portal)return;
  portal.playerAimed=true;this.castRemaining=RIFT_CAST_SECONDS;this.castKind='attack';
  return portal;
 }
 tryRescue(){
  if(this.pair&&this.pair.entry.expiresAt>this.time)return false;if(this.portals.length>8)return false;
  const threats=this.getThreats(),rescue=findPortalRescue(threats,this.getUnits(),{canRescue:u=>(this.unitCooldown.get(u.id)||0)<=this.time,trace:this.traceThreat});
  const unit=rescue?.unit||this.getUnits().find(u=>u.alive&&u.kind==='civilian'&&(this.unitCooldown.get(u.id)||0)<=this.time);if(!unit)return false;
  const e=unit.entity,from=e.root?e.root.position.clone():new THREE.Vector3(e.x,e.y,e.z),destination=choosePortalExit(unit,from,roadPortalPositions(),{isClear:this.isExitClear,threats});if(!destination)return false;
  const normal=this.getRobot().root.position.clone().sub(from).setY(0).normalize(),exitNormal=new THREE.Vector3(destination.x<0?-1:1,0,0),to=new THREE.Vector3(destination.x,destination.y+2.5,destination.z);
  if(normal.lengthSq()<.5)normal.set(0,0,1);const entry=this.openPortal('transport-entry',from.clone().addScaledVector(UP,2.5),normal,4.5),exit=this.openPortal('transport-exit',to,exitNormal,4.5);if(!entry||!exit)return false;
  entry.expiresAt=exit.expiresAt=this.time+12;this.pair={entry,exit};this.castRemaining=RIFT_CAST_SECONDS;this.castKind='rescue';this.rescueCooldown=14;this.onEvent('Rift Warden opened a large transport pair for allies and incoming projectiles.');return true;
 }
 transportUnits(){
  const pair=this.pair;if(!pair||pair.entry.expiresAt<=this.time){this.pair=null;return;}if(this.time-pair.entry.createdAt<.2)return;
  for(const u of this.getUnits()){if(!u.alive||!['tank','infantry','civilian'].includes(u.kind)||(this.unitCooldown.get(u.id)||0)>this.time)continue;const e=u.entity,from=e.root?e.root.position.clone():new THREE.Vector3(e.x,e.y,e.z);if(Math.hypot(from.x-pair.entry.position.x,from.z-pair.entry.position.z)>4.2||Math.abs(from.y-(pair.entry.position.y-2.5))>3)continue;
   const destination=[[0,0],[4,0],[-4,0],[0,4],[0,-4],[3,3],[-3,-3]].map(([x,z])=>({x:pair.exit.position.x+x,y:.08,z:pair.exit.position.z+z})).find(p=>this.isExitClear(p,u));if(!destination||this.onTeleport(u,destination,null)===false)continue;
   this.unitCooldown.set(u.id,this.time+15);this.rescues++;if(u.kind==='tank')this.tankRescues++;else if(u.kind==='civilian')this.civilianRescues++;else this.infantryRescues++;this.addTrace(u.kind,from,new THREE.Vector3(destination.x,destination.y,destination.z));this.lastRescue={unit:u.id,kind:u.kind,from:from.toArray(),to:[destination.x,destination.y,destination.z]};
  }
 }
 redirect(projectile,from,to){
  const pair=this.pair;if(this.enabled===false||!pair||this.time>=pair.entry.expiresAt||this.time<(pair.activeAt??pair.entry.createdAt+.2)||projectile.riftPair===pair.entry.id)return null;
  const p=pair.entry,a=from.clone().sub(p.position).dot(p.normal),b=to.clone().sub(p.position).dot(p.normal);if(a*b>0||Math.abs(a-b)<1e-9)return null;const t=a/(a-b);if(t<0||t>1)return null;const crossing=from.clone().lerp(to,t);if(crossing.distanceTo(p.position)>p.radius)return null;
  if(this.traceThreat(from,crossing,{owner:projectile.owner||'siege-walker'})?.t<.999)return null;
  const incoming=to.clone().sub(from).normalize(),rotation=new THREE.Quaternion().setFromUnitVectors(p.normal.clone().multiplyScalar(a>=0?-1:1),pair.exit.normal),direction=incoming.applyQuaternion(rotation),position=pair.exit.position.clone().addScaledVector(UP,pair.playerPlaced?0:pair.exit.radius*.65).addScaledVector(pair.exit.normal,1.2);projectile.riftPair=p.id;this.redirected++;this.addTrace('projectile',crossing,position,0);return{position,direction};
 }
 receiveEyeHit(){if(this.active)this.player.hurt.hit();}
 spawnBolt(from,target,power){
  if(this.bolts.length>=64)return;
  const dir=target.clone().sub(from).normalize();
  if(dir.lengthSq()<.5)return;
  sfx.play('riftBolt',{at:from});this.bolts.push({position:from,dir,power,life:2,age:0,sparkClock:0,seed:this.shots*2.399});
  this.shots++;this.emit(from,1,.3);
 }
 fireBolt(portal){
  const robot=this.getRobot();if(!portal.playerAimed&&!robot?.combatUnit?.alive)return;
  const target=portal.playerAimed?portal.position.clone().add(portal.normal):robot.aimPoint(portal.position);
  this.spawnBolt(portal.position.clone().addScaledVector(portal.normal,.22),target,8);
  if(portal.energy)this.portalEnergy.burst(portal.energy);
 }
 update(dt,time){
  if(this.enabled===false)return;
  this.castRemaining=Math.max(0,this.castRemaining-dt);this.time=time;const robot=this.getRobot(),alive=!!robot?.combatUnit?.alive;this.travelCooldown-=dt;this.attackCooldown-=dt;this.rescueCooldown=Math.max(0,this.rescueCooldown-dt);this.rescueScan-=dt;
  if(this.active)this.player.update(dt);
  else if(alive||this.getThreats().some(t=>t.kind==='plasma')){if(this.rescueScan<=0&&this.rescueCooldown<=0){this.tryRescue();this.rescueScan=.04;}if(alive&&!this.travel&&this.travelCooldown<=0)this.startTravel();if(alive&&!this.travel&&this.attackCooldown<=0){if(!this.tryAttack())this.attackCooldown=.5;}}
  if(this.travel){const t=this.travel;t.age+=dt;if(!t.moved&&t.age>=.22){this.root.position.copy(t.destination);this.addTrace('hero',t.from,t.arrival);t.moved=true;this.teleports++;this.emit(t.destination.clone().addScaledVector(UP,1.2),18,2);}
   if(t.moved)this.root.position.lerpVectors(t.destination,t.arrival,Math.min(1,(t.age-.22)/.25));this.root.scale.setScalar(t.age<.22?Math.max(.04,1-t.age/.22):Math.min(1,(t.age-.22)/.25));if(t.age>=.5){this.root.scale.setScalar(1);this.travel=null;this.mode='watching';this.attackCooldown=Math.min(this.attackCooldown,.25);}
  }
  if(!this.active){const target=robot?.root.position||new THREE.Vector3();this.root.rotation.y=Math.atan2(target.x-this.root.position.x,target.z-this.root.position.z);}
  const casting=this.castRemaining>0||this.travel!==null;for(const side of ['l','r']){this.nodes['upperarm_'+side].rotation.set(casting?-1.1:-.15,0,side==='l'?-.28:.28);this.nodes['forearm_'+side].rotation.x=casting?-.48:-.18;this.nodes['thigh_'+side].rotation.x=.025*Math.sin(time*2+(side==='l'?0:Math.PI));this.nodes['coat_'+side].rotation.x=.06*Math.sin(time*2.8);}
  if(this.travel)this.mode='teleporting';else this.mode=this.castRemaining>0?(this.castKind==='rescue'?'rescuing':'casting'):this.portals.some(p=>p.kind==='attack')?'portal-barrage':'watching';
  if(this.active){if(this.pair?.entry.expiresAt<=time)this.pair=null;}else this.transportUnits();
  this.discMaterial.uniforms.time.value=time;
  for(let i=this.portals.length-1;i>=0;i--){const p=this.portals[i],age=this.time-p.createdAt;const lifetime=p.expiresAt-p.createdAt;if(age>=lifetime-1e-9){if(p.energy)this.portalEnergy.remove(p.energy);this.scene.remove(p.group);p.ticks.dispose();this.closed.push({id:p.id,kind:p.kind,lifetime});this.closed=this.closed.slice(-12);this.portals.splice(i,1);continue;}const scale=THREE.MathUtils.smoothstep(age,0,.2)*(1-THREE.MathUtils.smoothstep(age,Math.max(.2,lifetime-.35),lifetime));p.group.scale.setScalar(p.radius*Math.max(.001,scale));p.spin.rotation.z=(p.kind.startsWith('rescue')?-1:1)*age*.9;
   if(p.kind==='attack'&&(p.playerAimed||alive)&&age>=.35){p.shotClock+=dt;while(p.shotClock>=SHOT_INTERVAL-1e-9){p.shotClock-=SHOT_INTERVAL;this.fireBolt(p);}}
   if(p.energy)this.portalEnergy.update(p.energy,dt,age);
  }
  for(let i=this.bolts.length-1;i>=0;i--){const b=this.bolts[i];b.life-=dt;b.age+=dt;const end=b.position.clone().addScaledVector(b.dir,BOLT_SPEED*dt),transit=this.redirect(b,b.position,end);if(transit){b.position.copy(transit.position);b.dir.copy(transit.direction);continue;}const hit=this.traceBolt(b.position,end);if(hit){b.position.set(hit.point.x,hit.point.y,hit.point.z);const damage=this.onBoltHit(hit,b.position,b.power)||0;this.damage+=damage;if(hit.unit?.kind==='robot')this.robotHits++;this.emit(b.position,4,1.2);b.life=0;}else{b.position.copy(end);b.sparkClock+=dt;if(b.sparkClock>=.05){b.sparkClock%=.05;this.emit(b.position,1,.35);const spark=this.sparks.at(-1);spark.life=spark.max=.28;spark.size=.12;spark.v.addScaledVector(b.dir,-3);}}if(b.life<=0)this.bolts.splice(i,1);}
  const spellProgress=this.castRemaining>0?1-this.castRemaining/RIFT_CAST_SECONDS:this.travel?Math.min(1,this.travel.age/.5):1;if(this.character){const airborne=this.active&&!this.player.grounded,clip=airborne?(this.player.vertical>0?'Jump':'Fall'):this.active&&this.player.walking?'Run':'Idle';this.character.update(clip,dt,{loop:!airborne});if(casting)this.spell.pose(this.root,this.character,spellProgress);}else if(casting){const a=spellProgress*Math.PI*2;for(const side of ['l','r']){this.nodes['upperarm_'+side].rotation.z+=(side==='l'?-1:1)*Math.cos(a)*.3;this.nodes['forearm_'+side].rotation.x-=Math.sin(a)*.4;}}if(this.active)this.player.hurt.applyPose();this.root.updateMatrixWorld(true);this.spell.update(dt,time,{root:this.root,nodes:this.nodes,character:this.character,active:casting,progress:spellProgress});this.renderEffects(dt);
 }
 renderEffects(dt){
  let n=0,g=0;for(const b of this.bolts){
   this.dummy.position.copy(b.position);this.dummy.quaternion.setFromUnitVectors(FORWARD,b.dir);this.dummy.scale.set(.18,.18,.72);this.dummy.updateMatrix();this.boltPool.setMatrixAt(n,this.dummy.matrix);
   this.dummy.scale.set(.34,.34,.9);this.dummy.updateMatrix();this.boltGlowPool.setMatrixAt(n++,this.dummy.matrix);
   const side=new THREE.Vector3().crossVectors(b.dir,Math.abs(b.dir.y)>.9?FORWARD:UP).normalize(),other=new THREE.Vector3().crossVectors(b.dir,side);
   for(let j=0;j<3;j++){const a=b.age*15+b.seed+j*Math.PI*2/3,twinkle=.35+.65*Math.pow(.5+.5*Math.sin(b.age*31+j*2+b.seed),3);this.dummy.position.copy(b.position).addScaledVector(side,Math.cos(a)*.29).addScaledVector(other,Math.sin(a)*.29).addScaledVector(b.dir,(j-1)*.32);this.dummy.rotation.set(a,a*.7,a*.4);this.dummy.scale.setScalar(.16*twinkle);this.dummy.updateMatrix();this.glintPool.setMatrixAt(g++,this.dummy.matrix);}
  }
  this.boltPool.count=this.boltGlowPool.count=n;this.glintPool.count=g;for(const pool of [this.boltPool,this.boltGlowPool,this.glintPool])pool.instanceMatrix.needsUpdate=true;
  n=0;for(let i=this.sparks.length-1;i>=0;i--){const p=this.sparks[i];p.life-=dt;if(p.life<=0){this.sparks.splice(i,1);continue;}p.p.addScaledVector(p.v,dt);this.dummy.position.copy(p.p);this.dummy.quaternion.identity();this.dummy.scale.setScalar((p.size||.06)*p.life/p.max);this.dummy.updateMatrix();this.sparkPool.setMatrixAt(n++,this.dummy.matrix);}this.sparkPool.count=n;this.sparkPool.instanceMatrix.needsUpdate=true;
  n=0;for(let i=this.traces.length-1;i>=0;i--){
   const t=this.traces[i],personal=t.kind==='hero',fx=PERSONAL_TELEPORT_TRACE;t.age+=dt;if(t.age>=t.duration+t.fade){this.traces.splice(i,1);continue;}
   t.head=Math.min(1,t.age/t.duration);const distance=Math.max(1,t.from.distanceTo(t.to)),tail=Math.max(0,t.head-Math.min(personal?.22:.14,(personal?fx.length:2.5)/distance)),a=this.tracePoint(t,tail),b=this.tracePoint(t,t.head),fade=Math.min(1,t.age/(personal?.025:.06))*Math.max(0,1-Math.max(0,t.age-t.duration)/t.fade),direction=b.clone().sub(a),length=Math.max(.001,direction.length()),radius=(personal?fx.radius:.025)*fade;
   this.dummy.position.copy(a).lerp(b,.5);this.dummy.quaternion.setFromUnitVectors(UP,length>.001?direction.normalize():UP);this.dummy.scale.set(radius,length,radius);this.dummy.updateMatrix();this.tracePool.setMatrixAt(n,this.dummy.matrix);
   // A hairline connection follows the head, so even a jump behind a facade is readable.
   const pathStart=personal?t.from:a,path=b.clone().sub(pathStart),pathLength=Math.max(.001,path.length()),pathRadius=(personal?fx.pathRadius:.065)*fade;
   this.dummy.position.copy(pathStart).lerp(b,.5);this.dummy.quaternion.setFromUnitVectors(UP,pathLength>.001?path.normalize():UP);this.dummy.scale.set(pathRadius,pathLength,pathRadius);this.dummy.updateMatrix();this.traceGlowPool.setMatrixAt(n++,this.dummy.matrix);
  }
  this.tracePool.count=this.traceGlowPool.count=n;this.tracePool.instanceMatrix.needsUpdate=this.traceGlowPool.instanceMatrix.needsUpdate=true;
 }
 diagnostics(){return{spell:this.spell.diagnostics(),casting:this.castRemaining>0||this.travel!==null,castRemaining:this.castRemaining,automaticAttackPortals:true,name:'Rift Warden',enabled:this.enabled!==false,mode:this.mode,position:this.root.position.toArray(),triangles:this.character?.triangles??this.spec.triangles,character:this.character?.diagnostics(),parts:this.spec.parts.length,shotsPerSecond:1/SHOT_INTERVAL,boltSpeed:BOLT_SPEED,tracesCreated:this.tracesCreated,traces:this.traces.map(t=>({kind:t.kind,from:t.from.toArray(),to:t.to.toArray(),progress:t.head,duration:t.duration,fade:t.fade})),attackPortals:this.portals.filter(p=>p.kind==='attack').length,energyCores:this.portals.filter(p=>p.energy).length,energyParticles:this.portals.filter(p=>p.energy).length*48,transportActive:!!this.pair,redirected:this.redirected,civilianRescues:this.civilianRescues,teleports:this.teleports,rescues:this.rescues,tankRescues:this.tankRescues,infantryRescues:this.infantryRescues,shots:this.shots,damage:this.damage,robotHits:this.robotHits,bolts:this.bolts.length,portalsOpened:this.portalsOpened,lastRescue:this.lastRescue,closed:this.closed.map(p=>({...p})),portals:this.portals.map(p=>({id:p.id,kind:p.kind,position:p.position.toArray(),createdAt:p.createdAt,expiresAt:p.expiresAt,age:this.time-p.createdAt,radius:p.radius}))};}
}
