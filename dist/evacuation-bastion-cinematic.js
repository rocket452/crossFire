import * as THREE from './vendor/three.module.js';
import {RaiderEnergyEffects} from './raider-energy-effects.js?v=r378x';
import {sfx} from './sfx.js?v=feedback1';
const UP=new THREE.Vector3(0,1,0),FORWARD=new THREE.Vector3(0,0,1);
const smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);

// Presentation-only sequence. Gameplay simulation is suspended by battle.js while active.
export class EvacuationBastionCinematic {
 constructor({mission1=false,scene,camera,controls,viewport,transport,violet,rift,getPlayer,clearInput,isSelected,onComplete=()=>{}}){
  Object.assign(this,{scene,camera,controls,transport,violet,rift,getPlayer,clearInput,isSelected,onComplete});this.mission1=mission1;
  // Staging times are relative to touchdown. The transport owns the descent.
  this.config=mission1?{...transport.config.cinematic,stageDistance:42,heroWalkFromX:1,heroWalkFromZ:8,
   heroWalkStart:.85,heroWalkEnd:3.55,fireStart:4.15,fireEnd:6.45,shotInterval:.115,shotSpeed:35,shotRadius:.26,
   violetArrivalStart:4.34,violetArrivalEnd:4.85,shieldEnd:7.95,violetTurnAt:8,
   riftArrivalStart:8.05,riftArrivalEnd:9.15,riftLineAt:9.28,duration:12.9}:transport.config.cinematic;
  this.active=false;this.played=false;this.elapsed=0;this.guests=[];
  this.group=new THREE.Group();this.group.name='Bastion rescue cinematic';scene.add(this.group);
  this.shield=violet.shield.clone(true);this.shield.traverse(n=>{if(n.isMesh)n.material=n.material.clone();});this.shieldMaterial=this.shield.children[0].material;this.group.add(this.shield);
  this.effects=new RaiderEnergyEffects(this.group);this.geometry=new THREE.IcosahedronGeometry(1,1);this.material=new THREE.MeshBasicMaterial({color:'#ff414b',toneMapped:false});this.bolts=[];
  this.portal=new THREE.Group();this.group.add(this.portal);const portalMat=new THREE.MeshBasicMaterial({color:'#9dffbf',transparent:true,opacity:.9,depthWrite:false,toneMapped:false});
  for(const radius of[1.8,2.1])this.portal.add(new THREE.Mesh(new THREE.TorusGeometry(radius,.08,5,64),portalMat));
  this.portalDisc=new THREE.Mesh(new THREE.CircleGeometry(1.8,48),new THREE.MeshBasicMaterial({color:'#165b56',transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false}));this.portal.add(this.portalDisc);
  this.portalSparks=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.055,0),portalMat,48);this.portalSparks.frustumCulled=false;this.portal.add(this.portalSparks);this.dummy=new THREE.Object3D();
  this.dialog=document.createElement('dialog');this.dialog.className='evac-cinematic';this.dialog.setAttribute('aria-label','Bastion arrival cinematic');this.dialog.innerHTML='<div class="cinematic-top"><span>BASTION // REINFORCEMENTS</span><span class="skip-hint">Press <kbd>Enter</kbd> to skip</span><button type="button" data-skip aria-label="Skip cinematic and resume playing (Enter)">Skip ›</button></div><div class="cinematic-caption" role="status" aria-live="polite"><b></b><p></p></div>';viewport.append(this.dialog);this.speaker=this.dialog.querySelector('b');this.line=this.dialog.querySelector('p');this.dialog.querySelector('[data-skip]').onclick=()=>this.finish();this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.finish();});
  window.addEventListener('keydown',e=>{if(!this.active)return;e.preventDefault();e.stopImmediatePropagation();if(['Escape','Space','Enter'].includes(e.code))this.finish();},true);this.group.visible=false;
 }
 snapshot(h){return{h,enabled:h.enabled,position:h.root.position.clone(),rotation:h.root.quaternion.clone(),scale:h.root.scale.clone(),visible:h.root.visible,vfx:h.vfx?.visible,visualRotation:h.visual?.quaternion.clone()};}
 start(origin){
  if(this.active||this.played)return false;this.played=this.active=true;this.elapsed=0;this.shots=0;this.impacts=0;this.lastImpact=-Infinity;this.shotClock=0;this.clearInput();this.subject=this.getPlayer();this.subjectState=this.snapshot(this.subject);this.helpers=[this.snapshot(this.violet),this.snapshot(this.rift)];this.guests=this.helpers.filter(s=>s.enabled===false).map(s=>s.h);
  this.savedCamera={position:this.camera.position.clone(),quaternion:this.camera.quaternion.clone(),up:this.camera.up.clone(),fov:this.camera.fov,near:this.camera.near,enabled:this.controls.enabled,target:this.controls.target.clone()};
  this.clearInput();this.controls.enabled=false;this.transport.combatPaused=true;this.origin=origin.clone();this.stage=origin.clone().add(new THREE.Vector3(0,0,this.config.stageDistance));
  if(this.subject!==this.violet&&this.subject!==this.rift){
   if(this.subject.vfx)this.subject.vfx.visible=false;this.subject.root.visible=false;this.subjectEnd=this.stage.clone().add(new THREE.Vector3(this.mission1?1:2,0,2));this.subjectStart=this.stage.clone().add(new THREE.Vector3(this.config.heroWalkFromX??-22,0,this.config.heroWalkFromZ??-3));this.subject.root.position.copy(this.subjectStart);this.faceSubject(Math.atan2(this.subjectEnd.x-this.subjectStart.x,this.subjectEnd.z-this.subjectStart.z));this.subject.visual?.quaternion.identity();
  }
  for(const h of[this.violet,this.rift]){if(h.enabled===false)h.setEnabled(true);h.root.visible=false;if(h.vfx)h.vfx.visible=false;}
  this.group.visible=true;this.shield.visible=false;this.portal.visible=false;this.camera.up.copy(UP);this.camera.fov=54;this.camera.near=.1;this.camera.updateProjectionMatrix();
  this.savedScroll=window.scrollY;document.getElementById('viewport').scrollIntoView({block:'start'});this.dialog.showModal();document.querySelector('.viewer').classList.add('is-evac-cinematic');if(document.pointerLockElement)document.exitPointerLock();this.caption('','');this.update(0);return true;
 }
 faceSubject(y){this.subject.root.rotation.set(0,y,0);this.subject.visual?.quaternion.identity();}
 // Mission 1 tracks the hero down the centre lane, then turns them toward the arriving ally.
 walkSubject(dt,t){const s=this.subject;if(s===this.violet||s===this.rift)return;const c=this.config,from=c.heroWalkStart??2.4,to=c.heroWalkEnd??5.4,k=THREE.MathUtils.clamp((t-from)/(to-from),0,1),walking=t>=from&&k<1;
  s.root.visible=t>=from;s.root.position.lerpVectors(this.subjectStart,this.subjectEnd,k);
  const heading=Math.atan2(this.subjectEnd.x-this.subjectStart.x,this.subjectEnd.z-this.subjectStart.z),fwd=Math.atan2(this.origin.x-this.subjectEnd.x,this.origin.z-this.subjectEnd.z),turn=smooth(0,.6,t-to);
  this.faceSubject(k<1?heading:heading+Math.atan2(Math.sin(fwd-heading),Math.cos(fwd-heading))*turn);
  if(this.mission1&&t>c.riftArrivalStart){
   const turnToRift=smooth(c.riftArrivalStart,c.riftArrivalEnd,t);
   this.faceSubject(fwd+turnToRift*(Math.atan2(-c.stageHalfWidth-1,.4)-fwd));
  }
  const clips=s.character?.clips,name=walking?(this.mission1&&clips?.has('Walk')?'Walk':clips?.has('Run')?'Run':clips?.has('Walk')?'Walk':'Idle'):'Idle';s.character?.update(name,dt);}
 caption(name,text){this.dialog.querySelector('.cinematic-caption').hidden=!text;if(this.line.textContent===text)return;this.speaker.textContent=name;this.line.textContent=text;this.dialog.querySelector('.cinematic-caption').hidden=!text;}
 tone(hz,end,duration=.12){if(this.getPlayer()?.preferences?.sound===false)return;const feedback=this.getPlayer()?.feedback||this.getPlayer()?.shurikenEffects,audio=feedback?.audio;if(audio?.state!=='running')return;const oscillator=audio.createOscillator(),gain=audio.createGain();oscillator.type='triangle';oscillator.frequency.setValueAtTime(hz,audio.currentTime);oscillator.frequency.exponentialRampToValueAtTime(end,audio.currentTime+duration);gain.gain.setValueAtTime(.035,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);oscillator.connect(gain);gain.connect(audio.destination);oscillator.start();oscillator.stop(audio.currentTime+duration);oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};}
 update(dt){
  if(!this.active)return;
  if(this.mission1&&this.transport.phase==='drop'){this.frameCamera();return;}
  const previous=this.elapsed;this.elapsed+=dt;const t=this.elapsed,c=this.config,v=this.violet,r=this.rift,b=this.transport.adapter.boss;
  this.walkSubject(dt,t);
  const shieldCenter=this.stage.clone().add(new THREE.Vector3(0,this.mission1?3.45:5,this.mission1?-5:-7));const facing=UP.clone().set(0,0,-1);
  const arrival=smooth(c.violetArrivalStart,c.violetArrivalEnd,t);
  const blocking=t>=c.violetArrivalEnd&&t<(c.shieldEnd??6.7);
  v.root.visible=t>=c.violetArrivalStart;
  if(this.mission1){
   const left=1-arrival,turn=smooth(7.95,8.65,t);
   v.root.position.copy(this.stage).add(new THREE.Vector3(12*left-1.25*turn,2.25+8*left*left-1.3*turn,-2.35+left*3+1.3*turn));
   v.root.rotation.set(0,Math.PI+1.05*left-2.92*turn,0);
   v.velocity.set(-30*left,-24*left,0);
  }else{
   v.root.position.copy(this.stage).add(new THREE.Vector3(24*(1-arrival),3.4+18*(1-arrival),-4));
   v.root.rotation.set(0,t<(c.violetTurnAt??6.2)?Math.PI:Math.atan2(2-v.root.position.x+this.stage.x,2-v.root.position.z+this.stage.z),0);
   v.velocity.set(t<c.violetArrivalEnd?-24:0,t<c.violetArrivalEnd?-18:0,0);
  }
  v.flightPose.step(dt,v.velocity,v.root.rotation.y,{raised:blocking,blocking});v.flightPose.applyVisual(v.root,v.visual,t);v.pose(t);if(v.character)v.flightPose.applyCharacter(v.character,v.nodes,dt,-.25);v.root.updateMatrixWorld(true);
  this.shield.visible=blocking;this.shield.position.copy(shieldCenter);this.shield.quaternion.setFromUnitVectors(FORWARD,facing);this.shield.scale.setScalar(this.mission1?
    .87*smooth(c.violetArrivalEnd-.06,c.violetArrivalEnd+.09,t)*(1-smooth(7.65,c.shieldEnd,t)):
    1.35*smooth(c.violetArrivalEnd-.1,c.violetArrivalEnd+.15,t));this.shieldMaterial.uniforms.time.value=t;this.shieldMaterial.uniforms.risk.value=0;this.shieldMaterial.uniforms.hit.value=Math.max(0,1-(t-(this.lastImpact??-1))*5);
  if(Number.isFinite(this.lastImpact)&&blocking){this.shield.position.x+=Math.sin(t*85)*.1*Math.max(0,1-(t-this.lastImpact)*4);this.shield.position.y+=Math.cos(t*71)*.06*Math.max(0,1-(t-this.lastImpact)*4);}
  const fired=t>=c.fireStart&&t<c.fireEnd;
  const shotState={...b.state,phase:fired?'barrage':t<c.fireStart?'windup':'reset',patterns:['gatling'],elapsed:t,duration:c.fireStart};
  const aim=this.mission1?this.stage.clone().add(new THREE.Vector3(1,1.3,2)):shieldCenter;
  b.model.art.aimPoint=aim.clone();b.model.animate(dt,t,aim,false,shotState,false);b.sync();
  if(previous<1.1&&t>=1.1){this.tone(90,260,.8);sfx.play('doorOpen',{volume:1.2,rate:.6,priority:true});}
  if(previous<c.violetArrivalEnd&&t>=c.violetArrivalEnd)sfx.play('forceField',{volume:1.3,rate:.8,priority:true});
  if(fired){
   this.shotClock+=dt;
   while(this.shotClock>=c.shotInterval){
    this.shotClock-=c.shotInterval;
    if(!this.mission1)sfx.play('laserSmall',{volume:1.1,rate:.8});
    for(const gun of b.model.art.guns){
     const from=b.model.art.muzzle(this.shots,gun.module);
     const target=aim.clone().add(new THREE.Vector3(Math.sin(this.shots*2.4)*2,Math.cos(this.shots*3.1)*1.6,0));
     // Intersect the shot toward the player with the shield plane.
     if(this.mission1)target.lerp(from,(aim.z-shieldCenter.z)/(aim.z-from.z));
     const dir=target.clone().sub(from).normalize(),mesh=new THREE.Mesh(this.geometry,this.material);
     mesh.position.copy(from);mesh.scale.setScalar(c.shotRadius);
     if(this.mission1){mesh.quaternion.setFromUnitVectors(FORWARD,dir);mesh.scale.z*=3.4;}
     this.group.add(mesh);this.bolts.push({mesh,dir,radius:c.shotRadius,target});
     b.model.art.shot(this.shots++,gun.module);
    }
    if(!this.mission1)this.tone(150,65,.07);
   }
  }
  for(let i=this.bolts.length-1;i>=0;i--){
   const p=this.bolts[i],distance=p.mesh.position.distanceTo(p.target);
   if(distance>c.shotSpeed*dt){p.mesh.position.addScaledVector(p.dir,c.shotSpeed*dt);continue;}
   if(this.mission1&&!blocking){
    this.group.remove(p.mesh);this.bolts.splice(i,1);continue;
   }
   this.effects.impact(p.target,p.dir,this.mission1 ? .55 : 1);
   if(this.mission1)this.shieldMaterial.uniforms.impact.value.set((shieldCenter.x-p.target.x)/.87,(p.target.y-shieldCenter.y)/.87);
   sfx.play('impactMetal',{volume:.7,rate:1.3});this.lastImpact=t;this.impacts++;
   this.group.remove(p.mesh);this.bolts.splice(i,1);
  }
  this.effects.update(dt,this.bolts);
  const portalProgress=smooth(c.riftArrivalStart,c.riftArrivalStart+.45,t),portalClose=1-smooth(c.riftArrivalEnd+.6,c.riftArrivalEnd+1.2,t);this.portal.visible=t>=c.riftArrivalStart&&portalClose>0;this.portal.position.copy(this.stage).add(new THREE.Vector3(-c.stageHalfWidth,2,1));this.portal.scale.setScalar(Math.max(.001,portalProgress*portalClose));this.portal.children[0].rotation.z=t;this.portal.children[1].rotation.z=-t*.7;
  for(let i=0;i<48;i++){const a=i/48*Math.PI*2+t*.6;this.dummy.position.set(Math.cos(a)*(1.9+.12*Math.sin(t*12+i)),Math.sin(a)*2,.06);this.dummy.scale.setScalar(.7+.5*Math.sin(t*7+i)**2);this.dummy.updateMatrix();this.portalSparks.setMatrixAt(i,this.dummy.matrix);}this.portalSparks.instanceMatrix.needsUpdate=true;
  const rift=smooth(c.riftArrivalStart+.4,c.riftArrivalEnd,t);r.root.visible=rift>0;r.root.position.copy(this.stage).add(new THREE.Vector3(-c.stageHalfWidth,0,1+rift*1.4));r.root.scale.setScalar(this.mission1?1:Math.max(.01,rift));r.root.rotation.y=this.mission1?Math.atan2(1+c.stageHalfWidth,-.4):Math.atan2(2+c.stageHalfWidth,2);r.character?.update(rift<1?'Walk':'Idle',dt);if(r.character&&t<c.riftArrivalEnd+.2&&rift>0)r.spell.pose(r.root,r.character,Math.min(1,rift));r.spell.update(dt,t,{root:r.root,nodes:r.nodes,character:r.character,active:rift>0&&t<c.riftArrivalEnd+.2,progress:rift});r.renderEffects(dt);
  if(previous<c.riftArrivalStart&&t>=c.riftArrivalStart){
   if(this.mission1)sfx.play('riftOpen',{at:this.portal.position});else this.tone(220,700,.45);
  }
  if(t>=c.riftLineAt)this.caption('RIFT WARDEN',this.mission1?"We've got your back. We'll take down Bastion together.":"You're not fighting alone. We'll help you bring him down.");else this.caption('','');
  this.frameCamera();if(t>=c.duration)this.finish();
 }
 frameCamera(){if(!this.active)return;const t=this.elapsed,c=this.camera,cfg=this.config,o=this.origin,s=this.stage;let position,target;
  if(this.mission1){
   if(this.transport.phase==='drop'||t<cfg.heroWalkStart){
    const height=this.transport.adapter.boss.root.position.y-o.y;
    position=o.clone().add(new THREE.Vector3(3,14,64));
    target=o.clone().add(new THREE.Vector3(0,18+height,0));
   }else if(t<4.55){
    position=this.subject.root.position.clone().add(new THREE.Vector3(-2.2,1.85,6.8));
    target=s.clone().add(new THREE.Vector3(0,5.2,-9));
   }else if(t<7.95){
    position=s.clone().add(new THREE.Vector3(6.1,2.4,8.7));
    target=s.clone().add(new THREE.Vector3(0,3,-2.5));
   }else{
    position=s.clone().add(new THREE.Vector3(2.7,2.05,9.1-1.25*smooth(8,12,t)));
    target=s.clone().add(new THREE.Vector3(-1,1.45,1.6));
   }
  }else if(t<(cfg.cameraWideEnd??2.4)){position=o.clone().add(new THREE.Vector3(42,28,65));target=o.clone().add(new THREE.Vector3(0,18,5));}
  else if(t<(cfg.cameraFinalAt??6.7)){position=s.clone().add(new THREE.Vector3(10,6,13));target=s.clone().add(new THREE.Vector3(0,6,-7));}
  else{position=s.clone().add(new THREE.Vector3(1,4.5,13));target=s.clone().add(new THREE.Vector3(-.5,2.8,-1));}
  c.position.copy(position);c.up.copy(UP);c.lookAt(target);const rect=this.dialog.parentElement.getBoundingClientRect(),top=Math.max(0,rect.top);Object.assign(this.dialog.style,{left:rect.left+'px',top:top+'px',width:rect.width+'px',height:Math.min(rect.bottom-top,innerHeight-top)+'px'});
 }
 // After the cinematic the Bastion turns to face the player's hero (same yaw convention as the reinforcement's cargoYaw).
 faceBastionToPlayer(){const b=this.transport.adapter?.boss,p=this.getPlayer()?.root?.position;if(!b||!p)return;const dx=p.x-b.root.position.x,dz=p.z-b.root.position.z;if(dx*dx+dz*dz<1)return;b.root.rotation.y=Math.atan2(dx,dz);b.model?.sync?.();b.sync?.();}
 restoreSubject(){const s=this.subjectState;if(!s)return;s.h.root.position.copy(s.position);s.h.root.quaternion.copy(s.rotation);s.h.root.scale.copy(s.scale);s.h.root.visible=s.visible;if(s.visualRotation)s.h.visual.quaternion.copy(s.visualRotation);if(s.h.vfx)s.h.vfx.visible=s.vfx;this.subjectState=null;}
 finish(cancel=false){
  if(!this.active)return;
  if(!cancel&&this.mission1&&this.transport.phase==='drop'){
   this.transport.update(this.transport.config.dropSeconds-this.transport.elapsed+.001);
  }
  this.active=false;this.clearInput();this.controls.enabled=this.savedCamera.enabled;this.controls.target.copy(this.savedCamera.target);const c=this.camera,s=this.savedCamera;c.position.copy(s.position);c.quaternion.copy(s.quaternion);c.up.copy(s.up);c.fov=s.fov;c.near=s.near;c.updateProjectionMatrix();this.transport.combatPaused=false;
  for(const {h,vfx,position,rotation,scale,visible,enabled}of this.helpers){if(cancel){h.root.position.copy(position);h.root.quaternion.copy(rotation);h.root.scale.copy(scale);h.root.visible=visible;if(enabled===false)h.setEnabled(false);if(h.vfx)h.vfx.visible=vfx;}else{h.root.visible=true;h.root.scale.setScalar(1);h.root.position.copy(this.stage).add(h===this.violet?new THREE.Vector3(0,3.4,-4):new THREE.Vector3(-this.config.stageHalfWidth,0,2.4));h.velocity?.set(0,0,0);if(h.vfx)h.vfx.visible=true;}}
  this.restoreSubject();
  if(!cancel)this.faceBastionToPlayer();
  if(this.mission1)this.transport.adapter.boss.model.art.aimPoint=null;
  if(!cancel){this.rift.travel=null;this.rift.castRemaining=0;}this.rift.spell.reset();this.clearEffects();if(this.dialog.open)this.dialog.close();document.querySelector('.viewer').classList.remove('is-evac-cinematic');window.scrollTo(0,this.savedScroll);if(!cancel)this.onComplete();
 }
 clearEffects(){for(const p of this.bolts)this.group.remove(p.mesh);this.bolts=[];this.effects.reset();this.group.visible=false;for(const gun of this.transport.adapter.boss.model.art.guns)gun.flash.visible=false;}
 reset(){this.finish(true);for(const h of this.guests)if(!this.isSelected(h))h.setEnabled(false);this.guests=[];this.played=false;this.elapsed=0;this.clearEffects();}
 diagnostics(){return{active:this.active,played:this.played,elapsed:this.elapsed,shots:this.shots||0,shieldImpacts:this.impacts||0,dialogue:this.line.textContent,subject:this.subject?.root.name,guests:this.guests.map(h=>h.root.name)};}
}
