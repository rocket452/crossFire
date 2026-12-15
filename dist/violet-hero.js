import {sfx} from './sfx.js?v=r346x';
import {VioletOrbEffects} from './violet-orb-effects.js?v=violet-charge-380';
import * as THREE from './vendor/three.module.js';
import {BarrierCapacitor,VIOLET_BEAM,VIOLET_OVERLOAD,VIOLET_ORB,VIOLET_SHIELD_CHARGE_RATE,violetOrbPower} from './hero-powers.js?v=428';
import {violetBeamEffect} from './hero-power-effects.js?v=powers-48';
import {ShieldShake,SHIELD_FORWARD_OFFSET} from './shield-shake.js?v=arsenal-12';
import {advanceVioletFlight,VIOLET_TUNING} from './violet-flight.js?v=387';
import {RescuePolicy,interceptPoint} from './hero-defense.js?v=evacuation-57';

import {VioletFlightPose} from './violet-flight-pose.js?v=393';
import {HumanoidCharacter} from './humanoid-character.js?v=r346x';
export class VioletHero {
 constructor(scene,gltf,spec,{characterModel=null,getRobot,traceOrb,onOrbHit,onPowerHit=()=>0,redirect=()=>null,onEvent=()=>{},buildings=[],getMissileTarget=()=>null,claimMissile=()=>{}}){
  Object.assign(this,{onPowerHit,redirect,scene,spec,getRobot,traceOrb,onOrbHit,onEvent,buildings,getMissileTarget,claimMissile});this.policy=new RescuePolicy();this.shieldShake=new ShieldShake();
  const hasArmor=!!characterModel?.scene.userData.character?.preserveMaterials;
  this.root=new THREE.Group();this.root.name='Violet Sentinel';scene.add(this.root);this.nodes={};this.meshes={};gltf.scene.updateMatrixWorld(true);
  for(const p of spec.parts){const source=gltf.scene.getObjectByName(p.name);if(!source?.isMesh)throw Error('Missing hero mesh '+p.name);const pivot=new THREE.Vector3(...p.pivot),geometry=source.geometry.clone().applyMatrix4(source.matrixWorld);geometry.translate(-pivot.x,-pivot.y,-pivot.z);const material=source.material.clone();if(['sigil','eyes'].includes(p.name)){material.emissive=new THREE.Color('#b84bff');material.emissiveIntensity=3;}const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;mesh.receiveShadow=true;if(hasArmor||characterModel&&!['eyes','sigil','cape_top','cape_mid','cape_tail'].includes(p.name))mesh.visible=false;const node=new THREE.Group();node.add(mesh);const parent=p.parent?this.nodes[p.parent]:this.root,parentPivot=p.parent?new THREE.Vector3(...spec.parts.find(q=>q.name===p.parent).pivot):new THREE.Vector3();node.position.copy(pivot).sub(parentPivot);parent.add(node);this.nodes[p.name]=node;this.meshes[p.name]=mesh;}
  this.character=characterModel?new HumanoidCharacter(characterModel,{variant:'violet',height:spec.height}):null;if(this.character)this.root.add(this.character.root);
  this.flightPose=new VioletFlightPose();this.visual=new THREE.Group();this.visual.name='Violet flight presentation';this.visual.position.y=1.5;this.root.add(this.visual);this.visual.add(this.nodes.pelvis);this.nodes.pelvis.position.y-=1.5;if(this.character){this.visual.add(this.character.root);this.character.root.position.y=-1.5;}
  this.orbs=[];this.particles=[];this.vfx=new THREE.Group();scene.add(this.vfx);this.dummy=new THREE.Object3D();this.temp=new THREE.Vector3();this.goal=new THREE.Vector3();this.velocity=new THREE.Vector3();this.zAxis=new THREE.Vector3(0,0,1);
  this.coreMat=new THREE.MeshBasicMaterial({color:'#f5dcff',toneMapped:false});this.forceMat=new THREE.MeshBasicMaterial({color:'#ad40ff',transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});this.ico=new THREE.IcosahedronGeometry(1,1);
  const size=64,data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.hypot((x-32)/32,(y-32)/32),i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(255*Math.pow(Math.max(0,1-r),2));}const texture=new THREE.DataTexture(data,size,size);texture.needsUpdate=true;this.glowMat=new THREE.SpriteMaterial({map:texture,color:'#ac35ff',transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
  this.chargeOrb=this.makeOrb();this.vfx.add(this.chargeOrb);this.aura=new THREE.Sprite(this.glowMat.clone());this.aura.material.opacity=.22;this.aura.scale.setScalar(4.8);this.vfx.add(this.aura);
  this.sparkPool=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),this.forceMat,180);this.sparkPool.frustumCulled=false;this.sparkPool.count=0;this.vfx.add(this.sparkPool);
  this.shield=new THREE.Group();this.vfx.add(this.shield);this.shieldMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,uniforms:{time:{value:0},stress:{value:0},risk:{value:0},impact:{value:new THREE.Vector2()},hit:{value:0}},vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:`varying vec2 p;uniform float time;uniform float stress;uniform float risk;uniform vec2 impact;uniform float hit;void main(){float r=length(p)/5.8;vec2 s=vec2(1.732,1.0);vec2 a=mod(p*1.3,s)-s*.5;vec2 b=mod(p*1.3-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;float edge=max(abs(g.x)*.866+abs(g.y)*.5,abs(g.y));float grid=smoothstep(.42,.49,edge);float rim=pow(smoothstep(.70,1.0,r),2.0);float d=length(p-impact);float ripple=pow(.5+.5*sin(d*9.0-time*13.0),8.0)*exp(-d*.4)*hit;vec3 color=mix(vec3(.30,.035,.70),vec3(.95,.45,1.0),clamp(grid*.65+rim+ripple+stress*.15,0.0,1.0));color=mix(color,vec3(1.0,.16,.32),risk*(.6+.4*sin(time*(10.0+risk*22.0))));gl_FragColor=vec4(color,.15+grid*.22+rim*.50+ripple*.25+stress*.06);}`});this.shieldMesh=new THREE.Mesh(new THREE.CircleGeometry(5.8,64),this.shieldMaterial);this.shield.add(this.shieldMesh);
  for(const r of [5.3,5.8]){const rim=new THREE.Mesh(new THREE.TorusGeometry(r,.07,5,64),this.forceMat);rim.position.z=.015;this.shield.add(rim);}
  this.contact=new THREE.Sprite(this.glowMat);this.contact.scale.setScalar(6.5);this.vfx.add(this.contact);this.light=new THREE.PointLight('#ac4cff',0,18,2);this.vfx.add(this.light);
  this.overloadBurst=new THREE.Group();this.vfx.add(this.overloadBurst);this.overloadRing=new THREE.Mesh(new THREE.TorusGeometry(1,.045,4,40),new THREE.MeshBasicMaterial({color:'#ff8bbd',transparent:true,opacity:0,depthWrite:false,toneMapped:false}));this.overloadShell=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshBasicMaterial({color:'#edb0ff',wireframe:true,transparent:true,opacity:0,depthWrite:false,toneMapped:false}));this.overloadBurst.add(this.overloadRing,this.overloadShell);this.overloadBurst.visible=false;this.overloadAge=Infinity;this.orbEffects=new VioletOrbEffects(this.vfx);this.capacitor=new BarrierCapacitor();this.powerEffect=violetBeamEffect(scene);this.powerDamage=0;this.reset();
 }
 makeOrb(){const group=new THREE.Group(),body=new THREE.Mesh(this.ico,this.forceMat),core=new THREE.Mesh(this.ico,this.coreMat),halo=new THREE.Sprite(this.glowMat);body.scale.setScalar(.70);core.scale.setScalar(.25);halo.scale.setScalar(4.8);group.add(body,core,halo);return group;}
 reset(){this.orbEffects.reset();this.capacitor.reset();this.overloadAge=Infinity;this.overloadBurst.visible=false;this.shieldMaterial.uniforms.risk.value=0;this.aura.material.color.set('#ac35ff');this.aura.material.opacity=.22;this.powerEffect.clear();this.powerDamage=0;this.flightPose.reset();this.visual.quaternion.identity();this.visual.position.y=1.5;this.shieldShake.reset();this.character?.reset();for(const o of this.orbs)this.vfx.remove(o.mesh);this.orbs=[];this.defenseCharge=0;this.defenseShots=0;this.defenseTarget=null;this.particles=[];this.root.position.set(-12,30,4);this.root.rotation.set(0,0,0);for(const n of Object.values(this.nodes))n.rotation.set(0,0,0);this.nodes.head.position.set(0,.70,0);this.velocity.set(0,0,0);this.policy.reset();this.threat=null;this.mode='patrol';this.shieldEnergy=3000;this.shieldDeploy=0;this.shieldNormal=new THREE.Vector3(0,0,1);this.shield.visible=false;this.contact.visible=false;this.chargeOrb.visible=false;this.attackCooldown=1.1;this.chargeTime=0;this.charging=false;this.shots=0;this.robotHits=0;this.buildingHits=0;this.damage=0;this.blockedDamage=0;this.blocks=0;this.shieldBreaks=0;this.hitGlow=0;this.trailTimer=0;this.lastAttackBlocked=null;this.rescues=0;this.sparkPool.count=0;this.light.intensity=0;this.aura.position.copy(this.root.position).add(new THREE.Vector3(0,1.5,0));this.root.updateMatrixWorld(true);}
 setEnabled(enabled){this.enabled=!!enabled;this.reset();this.root.visible=this.vfx.visible=this.enabled;}
 receiveEyeHit(){if(this.active)this.player.hurt.hit();}
 receiveThreat(payload){
  if(this.active)return;
  const self=payload?.targetUnit?.entity===this;
  if(this.enabled===false||this.capacitor.overloadRemaining>0||(!self&&this.capacitor.remaining>0)){this.threat=null;return;}
  if(!payload||!['charging','firing'].includes(payload.state.phase)||!payload.targetUnit?.alive||(!self&&!['helicopter','civilian'].includes(payload.targetUnit.kind))){this.threat=null;return;}
  if(!self&&!this.policy.decide(payload.attackId,payload.targetUnit.kind)){this.threat=null;return;}
  if(self&&this.capacitor.remaining>0){this.capacitor.cancel();this.powerEffect.clear();}
  this.threat={self,from:payload.from.clone(),direction:payload.direction.clone(),target:{...payload.aimTarget},unit:payload.targetUnit,attackId:payload.attackId};
 }

 safeGoal(p){for(const b of this.buildings)if(Math.abs(p.x-b.x)<6.2&&Math.abs(p.z-b.z)<6.2)p.y=Math.max(p.y,b.floors*3+1.4);p.y=Math.max(7,p.y);return p;}
 update(dt,time){
  if(this.enabled===false)return;
  if(this.active){this.player.update(dt,time);return;}
  this.updateOverloadEffect(dt);if(this.capacitor.overloadRemaining>0)this.capacitor.step(dt);const recovering=this.capacitor.overloadRemaining>0;if(recovering){this.threat=null;this.charging=false;this.chargeTime=this.defenseCharge=0;this.mode='overloaded';}else if(this.mode==='overloaded')this.mode='patrol';
  const targetRobot=this.getRobot();
  if(this.capacitor.remaining>0){if(targetRobot?.combatUnit?.alive){this.updatePowerBeam(dt,time,targetRobot);return;}this.capacitor.cancel();this.powerEffect.clear();this.mode='patrol';}
  if(this.capacitor.ready&&!this.isShielding()&&!this.threat&&targetRobot?.combatUnit?.alive){const from=this.root.position.clone().add(new THREE.Vector3(0,1.5,0)),target=targetRobot.aimPoint(from),hit=this.traceOrb(from,target);if(from.distanceToSquared(target)<=VIOLET_BEAM.range**2&&hit?.unit===targetRobot.combatUnit&&this.capacitor.start()){this.charging=false;this.chargeTime=0;this.defenseCharge=0;this.threat=null;this.velocity.set(0,0,0);this.onEvent('Violet gathers absorbed barrier energy — force beam charging!');this.updatePowerBeam(dt,time,targetRobot);return;}}
  const shake=this.shieldShake.step(dt);const robot=this.getRobot(),alive=!!robot?.combatUnit?.alive;this.hitGlow=Math.max(0,this.hitGlow-dt*2.3);
  this.attackCooldown=Math.max(0,this.attackCooldown-dt);this.defenseTarget=recovering?null:this.getMissileTarget(this.root.position);if(this.defenseTarget){this.charging=false;this.chargeTime=0;}
  if(this.threat&&alive&&this.shieldEnergy>0){
   if(this.threat.self){this.goal.copy(this.root.position);this.velocity.multiplyScalar(Math.exp(-18*dt));this.mode='blocking';}
   else{const goal=interceptPoint(this.threat.from,this.threat.direction,this.threat.target);this.goal.set(goal.x,goal.y,goal.z);this.safeGoal(this.goal);this.mode=this.root.position.distanceTo(this.goal)<(this.mode==='blocking'?3.3:2.2)?'blocking':'intercepting';}
   this.charging=false;this.chargeTime=0;
  }else if(this.defenseTarget){
   this.mode='defending';this.goal.copy(this.defenseTarget.position).add(new THREE.Vector3(0,3,4));this.safeGoal(this.goal);this.shieldEnergy=Math.min(3000,this.shieldEnergy+250*dt);
  }else{
   if(this.mode==='defending')this.mode='patrol';
   if(this.mode==='blocking'||this.mode==='intercepting')this.mode='patrol';
   const a=time*.10+2.8,c=this.patrolCenter||{x:0,z:0};this.goal.set(c.x+Math.cos(a)*18,31+Math.sin(time*.55)*1.5,c.z+Math.sin(a)*18);this.safeGoal(this.goal);
   this.shieldEnergy=Math.min(3000,this.shieldEnergy+250*dt);
  }
  const destination=this.goal.clone();if(this.mode==='intercepting'&&this.root.position.distanceTo(this.goal)>10)destination.y=Math.max(destination.y,29);
  const speed=this.mode==='intercepting'?VIOLET_TUNING.rescueSpeed:this.mode==='blocking'?VIOLET_TUNING.barrierSpeed:this.mode==='defending'?VIOLET_TUNING.defenseSpeed:VIOLET_TUNING.patrolSpeed;
  advanceVioletFlight(this.root.position,this.velocity,destination,dt,{speed,rescue:this.mode==='intercepting'||this.mode==='blocking'});
  const facing=this.threat?this.threat.from:this.defenseTarget?this.defenseTarget.position:robot?robot.root.position.clone().add(new THREE.Vector3(0,14,0)):new THREE.Vector3();
  const yaw=Math.atan2(facing.x-this.root.position.x,facing.z-this.root.position.z);this.root.rotation.set(0,yaw,0,'YXZ');
  const deployTarget=this.mode==='blocking'?1:0;this.shieldDeploy=THREE.MathUtils.damp(this.shieldDeploy,deployTarget,deployTarget?10:14,dt);this.shield.visible=this.shieldDeploy>.015;
  const raised=this.mode==='blocking'||this.shield.visible||this.charging||(!!this.defenseTarget&&this.attackCooldown<=0),lookPitch=THREE.MathUtils.clamp(-Math.atan2(facing.y-this.root.position.y-2.3,Math.hypot(facing.x-this.root.position.x,facing.z-this.root.position.z)),-.6,.8);
  this.flightPose.step(dt,this.velocity,yaw,{raised,blocking:this.mode==='blocking'});this.flightPose.applyVisual(this.root,this.visual,time);this.pose(time);if(this.character)this.flightPose.applyCharacter(this.character,this.nodes,dt,lookPitch);else this.nodes.head.rotation.x=-this.flightPose.pitch*.78+lookPitch*(1-this.flightPose.flight);
  this.root.updateMatrixWorld(true);
  const center=this.root.position.clone().add(new THREE.Vector3(0,1.5,0));this.aura.position.copy(center);this.aura.scale.setScalar(4.8+this.capacitor.amount/VIOLET_BEAM.required*3);
  if(this.shield.visible&&this.threat){
   const facing=this.threat.from.clone().sub(center).normalize(),right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),facing).normalize(),up=new THREE.Vector3().crossVectors(facing,right).normalize();this.shield.position.copy(center).addScaledVector(facing,SHIELD_FORWARD_OFFSET).addScaledVector(right,shake.x).addScaledVector(up,shake.y);this.shield.quaternion.setFromUnitVectors(this.zAxis,facing).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(shake.pitch,shake.yaw,shake.roll)));this.shieldNormal.copy(this.zAxis).applyQuaternion(this.shield.quaternion).normalize();this.shield.scale.setScalar(this.shieldDeploy);this.shield.updateMatrixWorld(true);
  }
  this.aura.material.color.set(this.capacitor.overloadProgress>0?'#ff78ad':'#ac35ff');this.aura.material.opacity=.22+this.capacitor.overloadProgress*.12;this.shieldMaterial.uniforms.risk.value=this.capacitor.overloadProgress;this.shieldMaterial.uniforms.time.value=time;this.shieldMaterial.uniforms.stress.value=1-this.shieldEnergy/3000;this.shieldMaterial.uniforms.hit.value=this.hitGlow;this.contact.visible=this.hitGlow>0&&this.shield.visible;
  const shielding=this.isShielding();if(shielding){this.charging=false;this.chargeTime=0;this.defenseCharge=0;this.attackCooldown=Math.max(this.attackCooldown,VIOLET_TUNING.shieldRecovery);}
  if(!shielding&&!this.defenseTarget&&this.mode==='patrol'&&alive){
   if(!this.charging&&this.attackCooldown<=0){this.charging=true;this.chargeTime=0;}
   if(this.charging){this.mode='charging';this.chargeTime+=dt;}
  }else if(!shielding&&this.mode==='charging'&&alive){this.chargeTime+=dt;}
  if(this.charging&&alive&&!shielding){
   const origin=this.poseOrbCharge(time,this.chargeTime/VIOLET_TUNING.normalCharge);
   if(this.chargeTime>=VIOLET_TUNING.normalCharge){this.launch(origin,robot.aimPoint(origin));this.chargeOrb.visible=false;this.charging=false;this.chargeTime=0;this.mode='patrol';this.attackCooldown=VIOLET_TUNING.normalCooldown;}
  }else this.chargeOrb.visible=false;
  if(!alive){this.charging=false;this.chargeOrb.visible=false;this.threat=null;if(!this.defenseTarget)this.mode='patrol';}
  if(this.defenseTarget&&!shielding&&this.attackCooldown<=0){
   this.defenseCharge+=dt;
   const origin=this.poseOrbCharge(time,this.defenseCharge/VIOLET_TUNING.defenseCharge);
   if(this.defenseCharge>=VIOLET_TUNING.defenseCharge){this.launch(origin,this.defenseTarget.position,this.defenseTarget);this.chargeOrb.visible=false;this.claimMissile(this.defenseTarget);this.defenseShots++;this.defenseCharge=0;this.attackCooldown=VIOLET_TUNING.defenseCooldown;}
  }else this.defenseCharge=0;
  this.advanceOrbs(dt,time,alive);
  this.trailTimer-=dt;if(this.trailTimer<=0){this.emit(center,2,.5);this.trailTimer=.07;}
  this.renderParticles(dt);
  this.light.position.copy(this.shield.visible?this.shield.position: this.chargeOrb.visible?this.chargeOrb.position:center);this.light.intensity=this.shield.visible?25+this.hitGlow*65:this.charging?15+this.chargeTime*15:5;
 }
 updatePowerBeam(dt,time,robot,aim=null){
  this.aura.material.color.set('#ac35ff');this.aura.material.opacity=.22;const wasCharging=this.capacitor.phase==='charging',damageSeconds=this.capacitor.step(dt),charging=this.capacitor.phase==='charging',progress=this.capacitor.chargeProgress;
  if(wasCharging&&!charging){sfx.play('forceBeam',{at:this.root.position});this.onEvent('Violet releases the force beam!');}
  this.mode=charging?'force-charge':'force-beam';this.velocity.set(0,0,0);this.shield.visible=false;this.shieldDeploy=0;this.contact.visible=false;this.chargeOrb.visible=false;this.charging=false;this.defenseTarget=null;
  const target=aim||robot.aimPoint(this.root.position),yaw=Math.atan2(target.x-this.root.position.x,target.z-this.root.position.z);this.root.rotation.set(0,yaw,0);
  this.flightPose.step(dt,this.velocity,yaw,{raised:true});this.flightPose.applyVisual(this.root,this.visual,time);if(charging)this.visual.rotateX(-.10*Math.sin(progress*Math.PI));this.pose(time);this.root.updateMatrixWorld(true);
  if(charging)this.posePowerCharge(time,progress);
  else for(const side of['l','r']){const aim=this.nodes.chest.worldToLocal(target.clone()).sub(this.nodes['upperarm_'+side].position).normalize();this.nodes['upperarm_'+side].quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),aim);this.nodes['forearm_'+side].rotation.set(0,0,0);}
  this.root.updateMatrixWorld(true);if(this.character)this.flightPose.applyCharacter(this.character,this.nodes,dt);
  if(charging&&this.character){const reach=THREE.MathUtils.smoothstep(progress,.55,1);for(const[side,sign]of[['L',-1],['R',1]]){const hand=this.root.localToWorld(new THREE.Vector3(sign*(.34-.12*progress),1.55+.25*reach+Math.sin(time*15+sign)*.025*progress,.45+.65*reach));this.character.arm(side,hand);}}
  const left=this.character?this.character.hand('L'):this.nodes.forearm_l.getWorldPosition(new THREE.Vector3());
  const right=this.character?this.character.hand('R'):this.nodes.forearm_r.getWorldPosition(new THREE.Vector3());
  const hands=left.add(right).multiplyScalar(.5),forward=target.clone().sub(hands).normalize();
  const from=hands.clone().addScaledVector(forward,VIOLET_BEAM.originOffset);
  const far=from.clone().addScaledVector(forward,Math.min(VIOLET_BEAM.range,Math.max(0,target.clone().sub(from).dot(forward))));
  const nearHit=this.traceOrb(hands,from),hit=nearHit||this.traceOrb(from,far);
  const end=hit?new THREE.Vector3().copy(hit.point):far;
  if(nearHit)from.copy(hands);
  if(hit&&damageSeconds>0)this.powerDamage+=this.onPowerHit(hit,end,VIOLET_BEAM.damagePerSecond*damageSeconds)||0;
  this.powerEffect.update({phase:charging?'charging':'firing',charge:charging?progress:1},from,end.clone().sub(from).normalize(),end,time);this.aura.position.copy(this.root.position).y+=1.5;this.aura.scale.setScalar(7.5);this.light.intensity=0;
  this.advanceOrbs(dt,time,!!aim||robot.combatUnit.alive);if(!charging)this.emit(end,2,3);this.renderParticles(dt);
  if(this.capacitor.remaining===0){this.powerEffect.clear();this.mode='patrol';this.attackCooldown=VIOLET_TUNING.normalCooldown;}
 }
 poseOrbCharge(time,progress){
  const draw=THREE.MathUtils.smoothstep(progress,0,.2);
  const release=THREE.MathUtils.smoothstep(progress,.78,1);
  let left,right;
  if(this.character){
   for(const [side,sign] of [['L',-1],['R',1]]){
    const posed=this.visual.localToWorld(new THREE.Vector3(sign*(.16+.04*release),.23,.48+.26*release));
    this.character.arm(side,this.character.hand(side).lerp(posed,draw));
   }
   left=this.character.hand('L');
   right=this.character.hand('R');
  }else{
   this.posePowerCharge(time,draw*release);
   left=this.nodes.forearm_l.localToWorld(new THREE.Vector3(0,-.47,.05));
   right=this.nodes.forearm_r.localToWorld(new THREE.Vector3(0,-.47,.05));
  }
  const origin=left.add(right).multiplyScalar(.5);
  this.chargeOrb.visible=true;
  this.chargeOrb.position.copy(origin);
  this.chargeOrb.scale.setScalar(.2+Math.min(1,progress)*1.15);
  this.chargeOrb.rotation.set(time*2,time*3,0);
  return origin;
 }
 posePowerCharge(time,progress){
  const reach=THREE.MathUtils.smoothstep(progress,.55,1),tremor=Math.sin(time*(12+progress*16))*.018*progress;
  this.nodes.chest.rotation.x=-.10*Math.sin(progress*Math.PI)+tremor;
  for(const[side,sign]of[['l',-1],['r',1]]){this.nodes['upperarm_'+side].rotation.set(-.85-.65*reach+tremor,sign*.18*(1-reach),sign*(.45-.25*reach));this.nodes['forearm_'+side].rotation.set(-1.25*(1-reach)-.12,0,0);this.nodes['thigh_'+side].rotation.x=(side==='l'?-.28:.12)*Math.sin(progress*Math.PI);this.nodes['shin_'+side].rotation.x=.20+.20*Math.sin(progress*Math.PI);}
  this.nodes.cape_mid.rotation.x+=Math.sin(time*13)*.08*progress;this.nodes.cape_tail.rotation.z+=Math.sin(time*16)*.12*progress;
 }
 pose(time){this.flightPose.pose(this.nodes,time);}
 isShielding(){return this.mode==='blocking'||this.shield.visible||this.shieldDeploy>.015;}
 launch(from,target,missile=null,charge=1){if(this.capacitor.overloadRemaining>0||this.capacitor.remaining>0||this.isShielding()||this.attackCooldown>0)return false;const mesh=this.makeOrb();mesh.position.copy(from);mesh.scale.setScalar(THREE.MathUtils.lerp(.62,1,charge));this.vfx.add(mesh);const power=missile?{damage:VIOLET_ORB.interceptDamage,radius:VIOLET_ORB.interceptRadius}:violetOrbPower(charge);sfx.play('forceOrb',{at:from,rate:1.2-.25*charge});this.orbs.push({mesh,power,manual:!!this.active,targetMissile:missile,direction:target.clone().sub(from).normalize(),life:5,trail:0});this.shots++;return true;}
 advanceOrbs(dt,time,alive){
  this.orbEffects.update(dt);
  for(let i=this.orbs.length-1;i>=0;i--){const o=this.orbs[i];o.life-=dt;if((!alive&&!o.targetMissile)||(o.targetMissile&&!o.targetMissile.alive))o.life=0;
   const robot=this.getRobot();if(!o.manual&&!o.riftRedirected&&(alive||o.targetMissile?.alive)){const desired=(o.targetMissile?o.targetMissile.position.clone():robot.aimPoint(o.mesh.position)).sub(o.mesh.position).normalize();o.direction.lerp(desired,1-Math.exp(-2*dt)).normalize();}
   const from=o.mesh.position.clone(),end=from.clone().addScaledVector(o.direction,42*dt),transit=this.redirect(o,o.mesh.position,end);if(transit){o.mesh.position.copy(transit.position);o.direction.copy(transit.direction);o.targetMissile=null;o.riftRedirected=true;continue;}const hit=o.life>0?this.traceOrb(o.mesh.position,end):null;
   if(hit){const point=new THREE.Vector3(hit.point.x,hit.point.y,hit.point.z);o.mesh.position.copy(point);const amount=this.onOrbHit(hit,point,o.power)||0;this.damage+=amount;if(hit.unit?.kind==='robot')this.robotHits++;if(hit.kind==='building')this.buildingHits++;this.orbEffects.trail(o,from,point,dt);this.orbEffects.impact(point,o.direction,o.power.radius);this.emit(point,Math.round(12+o.power.radius*3),o.power.radius);o.life=0;}
   else{if(o.life>0)this.orbEffects.trail(o,from,end,dt);o.mesh.position.copy(end);}
   o.mesh.rotation.set(time*4,time*3,0);
   if(o.life<=0){this.vfx.remove(o.mesh);this.orbs.splice(i,1);}
  }
  this.orbEffects.render(time);
 }
 emit(point,count,spread=1){for(let i=0;i<count;i++){if(this.particles.length>=180)this.particles.shift();const a=i*2.399+this.shots;this.particles.push({p:point.clone(),v:new THREE.Vector3(Math.cos(a)*spread,(Math.sin(a*1.7)*.7+.25)*spread,Math.sin(a)*spread),life:.3+(i%7)*.055,max:.65,size:.045+(i%4)*.035});}}
 renderParticles(dt){let count=0;for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.life-=dt;if(p.life<=0){this.particles.splice(i,1);continue;}p.p.addScaledVector(p.v,dt);this.dummy.position.copy(p.p);this.dummy.scale.setScalar(p.size*p.life/p.max);this.dummy.updateMatrix();this.sparkPool.setMatrixAt(count++,this.dummy.matrix);}this.sparkPool.count=count;this.sparkPool.instanceMatrix.needsUpdate=true;}
 barriers(){if(this.capacitor.overloadRemaining>0||this.mode!=='blocking'||!this.shield.visible||this.shieldEnergy<=0||this.shieldDeploy<.2)return[];return[{id:'violet-barrier',active:true,center:this.shield.position,normal:this.shieldNormal,radius:5.8*this.shieldDeploy,strength:this.shieldEnergy,onHit:(point,power)=>this.absorb(point,power)}];}
 absorb(point,power){if(this.capacitor.remaining>0||this.capacitor.overloadRemaining>0||this.enabled===false||!Number.isFinite(power)||power<=0)return;power=Math.min(power,this.shieldEnergy);const overloaded=this.capacitor.absorb(power*VIOLET_SHIELD_CHARGE_RATE);this.shieldMaterial.uniforms.risk.value=this.capacitor.overloadProgress;this.shieldShake.kick(power*(1+this.capacitor.overloadProgress));this.shieldEnergy=Math.max(0,this.shieldEnergy-power);this.blockedDamage+=power;this.blocks++;this.hitGlow=1;const p=new THREE.Vector3(point.x,point.y,point.z);this.contact.position.copy(p).addScaledVector(this.shieldNormal,.04);const local=this.shield.worldToLocal(p.clone());this.shieldMaterial.uniforms.impact.value.set(local.x,local.y);this.emit(p,5,1.6);
  if(this.lastAttackBlocked!==this.threat?.attackId){this.lastAttackBlocked=this.threat?.attackId;this.rescues++;this.onEvent('Violet Sentinel intercepting the beam.');}
  if(overloaded){this.triggerOverload();return;}
  if(this.shieldEnergy===0){this.shieldBreaks++;this.threat=null;this.mode='patrol';this.emit(p,45,6);this.onEvent('Violet barrier overloaded.');}
 }
 triggerOverload(){this.shieldBreaks++;this.threat=this.defenseTarget=null;this.mode='overloaded';this.shieldEnergy=0;this.shield.visible=this.contact.visible=this.chargeOrb.visible=false;this.shieldDeploy=0;this.charging=false;this.chargeTime=this.defenseCharge=0;this.attackCooldown=Math.max(this.attackCooldown,VIOLET_OVERLOAD.recoverySeconds);this.powerEffect.clear();this.overloadAge=0;this.overloadBurst.position.copy(this.root.position).addScaledVector(this.shieldNormal,.5);this.overloadBurst.position.y+=1.5;this.receiveEyeHit();this.overloadBurst.quaternion.copy(this.shield.quaternion);this.overloadBurst.scale.setScalar(1);this.overloadBurst.visible=true;this.overloadRing.material.opacity=.9;this.overloadShell.material.opacity=.6;this.emit(this.overloadBurst.position,55,8);this.onEvent('Violet capacitor overloaded — stored ultimate discharged!');}
 updateOverloadEffect(dt){this.overloadAge+=dt;this.overloadBurst.visible=this.overloadAge<VIOLET_OVERLOAD.burstSeconds;if(!this.overloadBurst.visible)return;const t=this.overloadAge/VIOLET_OVERLOAD.burstSeconds;this.overloadBurst.scale.setScalar(1+t*8);this.overloadRing.material.opacity=(1-t)*.9;this.overloadShell.material.opacity=(1-t)*.5;}
 diagnostics(){return{orbEffects:this.orbEffects.diagnostics(),powerBeam:{...this.capacitor.diagnostics(),damage:this.powerDamage,effect:this.powerEffect.diagnostics()},name:'Violet Sentinel',active:!!this.active,enabled:this.enabled!==false,mode:this.mode,animation:this.flightPose.diagnostics(),velocity:this.velocity.toArray(),speed:this.velocity.length(),shielding:this.isShielding(),attackCooldown:this.attackCooldown,defenseCharge:this.defenseCharge,tuning:VIOLET_TUNING,defenseTarget:this.defenseTarget?.id||null,defenseShots:this.defenseShots,position:this.root.position.toArray(),triangles:this.character?.triangles??this.spec.triangles,character:this.character?.diagnostics(),parts:this.spec.parts.length,charging:this.charging,chargeSeconds:this.chargeTime,shots:this.shots,orbs:this.orbs.length,robotHits:this.robotHits,buildingHits:this.buildingHits,damage:this.damage,responses:this.policy.responses,opportunities:this.policy.opportunities,rescues:this.rescues,blocks:this.blocks,blockedDamage:this.blockedDamage,shieldBreaks:this.shieldBreaks,shieldVisible:this.shield.visible,shieldCenter:this.shield.position.toArray(),shieldNormal:this.shieldNormal.toArray(),shieldRadius:5.8*this.shieldDeploy,shieldOffset:SHIELD_FORWARD_OFFSET,shieldShake:{strength:this.shieldShake.strength,impacts:this.shieldShake.impacts,offset:{...this.shieldShake.offset}},shieldEnergy:this.shieldEnergy,selfDefending:!!this.threat?.self,defending:this.threat?.unit?.id||null};}
}
