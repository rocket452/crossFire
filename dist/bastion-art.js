import {DroneTracks} from './drone-tracks.js?v=tracked-drones-64';
import * as THREE from './vendor/three.module.js';
import {sfx} from './sfx.js?v=sfx-pyro-finale-1';
// Original low-poly mechanical dressing. Shared geometry/materials; gameplay owns the stable climbable volumes.
export class BastionArt {
 constructor(model){
  this.model=model;this.config=model.config;this.gunSpin=0;this.spinSpeed=0;this.recoil=0;this.shots=0;
  const shape=new THREE.Shape();const b=.09;shape.moveTo(-.5+b,-.5);shape.lineTo(.5-b,-.5);shape.lineTo(.5,-.5+b);shape.lineTo(.5,.5-b);shape.lineTo(.5-b,.5);shape.lineTo(-.5+b,.5);shape.lineTo(-.5,.5-b);shape.lineTo(-.5,-.5+b);shape.closePath();
  this.armourGeometry=new THREE.ExtrudeGeometry(shape,{depth:.82,bevelEnabled:true,bevelSize:.07,bevelThickness:.09,bevelSegments:1,steps:1,curveSegments:1});this.armourGeometry.translate(0,0,-.41);this.armourGeometry.scale(.5/.57,.5/.57,1);
  this.cylinder=new THREE.CylinderGeometry(1,1,1,10,1);this.ring=new THREE.TorusGeometry(1,.11,4,16);this.sphere=new THREE.IcosahedronGeometry(1,1);
  this.materials={armour:new THREE.MeshStandardMaterial({color:'#526e60',metalness:.28,roughness:.68}),light:new THREE.MeshStandardMaterial({color:'#9ba6a2',metalness:.32,roughness:.5}),dark:new THREE.MeshStandardMaterial({color:'#26303a',metalness:.22,roughness:.67}),gold:new THREE.MeshStandardMaterial({color:'#6f8674',metalness:.3,roughness:.45}),energy:new THREE.MeshStandardMaterial({color:'#adffbd',emissive:'#42d477',emissiveIntensity:2.5}),cool:new THREE.MeshStandardMaterial({color:'#8cf3b7',emissive:'#24bd79',emissiveIntensity:1.2})};
  this.cyberpunk=model.config.appearance==='cyberpunk';
  if(this.cyberpunk){
   const palette={armour:'#283b57',light:'#aebcd1',dark:'#101828',gold:'#566888',energy:'#ff3e9d',cool:'#65ecff'};
   for(const [id,color]of Object.entries(palette))this.materials[id].color.set(color);
   this.materials.energy.emissive.set('#ff2188');
   this.materials.cool.emissive.set('#2bdfff');
  }
  for(const part of model.parts){part.section.mesh.geometry=this.armourGeometry;part.material.color.set(part.id==='head'||part.id.includes('leg')||part.id.includes('upper-arm')||part.id.includes('forearm-body')||part.id.includes('shoulder')?'#77847f':part.id==='hip'?'#38483f':'#303945');part.material.metalness=.25;}
  if(this.cyberpunk){
   for(const part of model.parts){
    part.material.color.copy(this.materials[part.id.includes('shoulder')?'armour':'dark'].color);
   }
  }
  const torso=model.torso,head=model.head;
  for(const side of[-1,1]){
   this.box(torso,[side*3.2,4.1,3.96],[5.7,3.7,.65],'armour').rotation.z=side*-.06;
   this.box(torso,[side*3.8,-4.2,3.96],[4.5,2.9,.55],'armour');this.box(torso,[side*5.65,-.5,4],[1.1,6.2,.4],'light');
   for(let i=0;i<4;i++)this.box(torso,[side*(1.4+i*.28),4,4.4],[.1,1.65,.08],'gold');
   const shoulder=model.arms[side<0?0:1],elbow=model.elbows[side<0?0:1],forearm=model.forearms[side<0?0:1];this.forearms=model.forearms;
   this.box(shoulder,[side*.2,2.25,0],[7.2,1,8.9],'light');this.box(shoulder,[side*.25,.1,4.5],[6.3,3.6,.35],'armour');this.disc(shoulder,[side*2.1,-.2,0],1.9,.45,'dark','x');this.disc(shoulder,[side*2.36,-.2,0],1.25,.22,'gold','x');
   // Separate upper armour, exposed elbow axle, forearm casing and wrist cuff.
   this.box(shoulder,[0,-3.8,4.12],[3.5,4.8,.42],'light');this.box(shoulder,[0,-3.7,-4.12],[3.45,4.5,.35],'dark');this.trim(shoulder,[side*1.45,-3.5,4.39],[.16,3.2,.06],'cool');
   this.disc(elbow,[side*2.25,0,0],1.55,.55,'dark','x');this.disc(elbow,[side*2.57,0,0],1.1,.2,'gold','x');this.disc(elbow,[side*2.7,0,0],.5,.15,'light','x');this.box(elbow,[0,0,4.01],[3.1,1.5,.25],'dark');for(let j=0;j<3;j++)this.trim(elbow,[(j-1)*.6,0,4.17],[.22,.65,.08],'gold');
   this.box(forearm,[0,-2.75,4.34],[3.8,4.9,.45],'light');this.box(forearm,[0,-2.7,-4.34],[3.8,4.7,.4],'dark');this.box(forearm,[0,-.3,0],[4.65,.7,8.7],'light');this.box(forearm,[0,-5.45,0],[4.7,.7,8.8],'dark');for(let j=0;j<3;j++){this.trim(forearm,[0,-1.6-j*.7,4.61],[2.8,.2,.1],'dark');this.box(forearm,[(j-1)*1.1,-6.65,4.52],[.8,.8,.3],'light');}
   const wristCollar=this.disc(forearm,[0,-6.6,0],2.4,.5,'gold');wristCollar.scale.z=4.2;
   const leg=model.legs[side<0?0:1];this.box(leg,[0,1.4,4.75],[4.8,7.2,.4],'light');this.box(leg,[0,-4.5,0],[5.5,1.3,9.6],'dark');this.box(leg,[0,3.9,0],[5.4,1.1,9.5],'armour');this.box(leg,[side*1.7,1.4,5],[.2,5.2,.08],'cool');

  }
  this.box(torso,[0,-5.8,4.08],[2.3,1.3,.2],'gold');for(let i=0;i<5;i++)this.box(torso,[0,(i-2)*1.6,-4.08],[1.5,.6,.2],'light');
  this.helmet();this.heavyArmour();this.tracks=new DroneTracks(model.root,{armor:this.materials.armour,dark:this.materials.dark});this.tracks.root.name='Bastion twin tread base';this.tracks.root.scale.set(7,12,7);this.tracks.root.position.y=-.96;for(const leg of model.legs)leg.traverse(n=>{if(n.isMesh)n.visible=false;});for(const p of model.parts)if(p.node===model.chassis||model.feet.includes(p.node))p.section.mesh.visible=false;
  if(this.cyberpunk)this.dressCyberpunkFrame();
 }
 dressCyberpunkFrame(){
  const {head,torso,arms,forearms}=this.model;
  for(const [i,side]of [-1,1].entries()){
   // Split visor and beveled cheek plates follow the tracking head.
   this.box(head,[side*1.78,-.24,4],[3.4,1.1,.28],'dark').rotation.z=side*.13;
   this.trim(head,[side*1.77,-.21,4.18],[2.85,.33,.09],'energy').rotation.z=side*.13;
   this.box(head,[side*3.16,.83,3.25],[1.75,.7,1.8],'light').rotation.z=side*.2;
   this.trim(torso,[side*5.75,2.5,4.42],[.23,4.1,.1],'cool').rotation.z=side*.12;
   this.trim(torso,[side*3.7,-3.5,4.34],[2.8,.19,.1],'cool').rotation.z=side*.35;
   this.box(arms[i],[side*.52,1.9,4.58],[5.9,.65,.24],'light').rotation.z=side*.12;
   for(let j=0;j<3;j++){
    this.trim(arms[i],[side*(1.37+j*.48),.12,4.73],[.22,1.04,.1],'cool').rotation.z=-.38;
    this.trim(forearms[i],[side*1.45,-2.12-j*.87,4.68],[.24,.49,.12],'cool');
   }
   // Mount the lights to the planted tread housing as the upper body turns.
   const tread=this.tracks.root;
   this.box(tread,[side*1.38,1.14,0],[.16,.24,1.9],'armour');
   for(const z of[-.6,0,.6])this.trim(tread,[side*1.47,1.15,z],[.035,.055,.37],'cool');
   this.box(tread,[side*.56,.97,1.22],[.36,.15,.12],'dark');
   this.trim(tread,[side*.56,.97,1.29],[.29,.042,.025],'energy');
  }
 }
 helmet(){const h=this.model.head;
  this.box(h,[0,.7,0],[8,1.2,7.4],'armour');
  this.box(h,[0,-.35,3.55],[6.3,1.6,.55],'dark');
  for(const side of[-1,1]){this.box(h,[side*3.35,-.5,2.7],[1.35,2.9,2],'light').rotation.z=side*.18;this.trim(h,[side*1.55,-.2,3.9],[2.2,.28,.12],'cool');this.disc(h,[side*3.8,-.3,-.3],.9,.35,'dark','x');}
  this.box(h,[0,-1.25,3.3],[4.8,.65,.7],'armour');this.trim(h,[0,-.15,3.98],[.35,.75,.12],'cool');
  this.box(h,[-2.3,1.7,-1.8],[.3,2.1,.4],'dark');this.box(h,[2.3,1.25,-1.8],[1.2,.65,1.4],'armour');
 }
 box(parent,p,size,material){const m=new THREE.Mesh(this.armourGeometry,this.materials[material]);m.position.fromArray(p);m.scale.fromArray(size);m.castShadow=m.receiveShadow=true;m.userData.bastionArmour=true;parent.add(m);return m;}
 trim(parent,p,size,material='dark'){this.trimGeometry??=new THREE.BoxGeometry(1,1,1);const m=new THREE.Mesh(this.trimGeometry,this.materials[material]);m.position.fromArray(p);m.scale.fromArray(size);m.castShadow=m.receiveShadow=true;m.userData.bastionArmour=true;parent.add(m);return m;}
 heavyArmour(){const m=this.model,t=m.torso;this.pistons=[];this.ventDoors=[];this.armHydraulics=[];
  const collar=this.disc(m.root,[0,19.4,0],7.25,1.2,'dark');collar.scale.z=4.15;const rim=this.disc(m.root,[0,20,0],7.4,.3,'gold');rim.scale.z=4.25;
  // A broad, layered chest and skirt leave every exposed-core plate unobstructed.
  for(const side of[-1,1]){this.box(t,[side*6.8,2.1,3.98],[2.8,8.2,.6],'light').rotation.z=side*-.035;this.box(t,[side*5.6,-6.8,3.95],[3.8,3.5,.7],'light');this.box(t,[side*6.4,5.7,1.1],[2.9,1.4,6.3],'armour');
   this.box(t,[side*4.7,8,-3.4],[3.1,6.4,3.1],'dark');this.box(t,[side*4.7,11.7,-3.4],[3.5,1.5,3.5],'armour');for(let j=0;j<6;j++){this.trim(t,[side*4.7,6+j*.65,-4.86],[2,.24,.12],'light');this.trim(t,[side*4.7,6+j*.65,-4.96],[1.4,.07,.04],'energy');}
   const door=new THREE.Group();door.position.set(side*4.7,10.8,-5.1);t.add(door);this.box(door,[0,.3,0],[2.2,1.6,.2],'armour');this.ventDoors.push(door);
   const shoulder=m.arms[side<0?0:1];this.box(shoulder,[side*2.7,0,1],[1.2,3.6,7.5],'dark');for(let j=0;j<4;j++)this.trim(shoulder,[side*.1,1-j*.5,-4.48],[4,.22,.13],'light');this.box(shoulder,[side*.2,1.1,4.55],[4.7,.55,.2],'gold');
   this.disc(t,[side*3.3,4.1,4.48],1.15,.22,'gold','z');this.disc(t,[side*3.3,4.1,4.66],.91,.2,'dark','z');for(let k=0;k<4;k++){const a=k*Math.PI/2;this.disc(t,[side*3.3+Math.cos(a)*.48,4.1+Math.sin(a)*.48,4.79],.19,.09,'light','z');}
   const leg=m.legs[side<0?0:1];this.box(leg,[0,2.7,5],[4.1,2.8,.45],'armour');this.box(leg,[0,1,-4.75],[4.8,8.2,.45],'dark');for(const flank of[-1,1]){this.disc(leg,[flank*2.7,0,0],.27,8.4,'light');this.disc(leg,[flank*2.7,3.5,0],.5,2.2,'dark');this.disc(leg,[flank*2.7,-4.1,0],.6,.6,'gold');}this.box(leg,[0,-2.5,5],[2.4,1.25,.15],'dark');for(let j=0;j<5;j++)this.trim(leg,[(j-2)*.36,-2.5,5.1],[.16,1.02,.06],'gold').rotation.z=-.5;
   const rod=this.disc(t,[side*6.8,-5.7,1],.23,3.4,'light');const sleeve=this.disc(t,[side*6.8,-4.4,1],.45,1.5,'dark');rod.userData.bastionArmour=sleeve.userData.bastionArmour=false;this.pistons.push(rod);
  }
  for(let i=0;i<2;i++){const side=i===0?-1:1;for(const z of[-2.8,2.8]){const barrel=this.disc(m.arms[i],[0,0,0],.36,1,'dark'),rod=this.disc(m.arms[i],[0,0,0],.18,1,'light');barrel.userData.bastionArmour=rod.userData.bastionArmour=false;this.armHydraulics.push({arm:m.arms[i],elbow:m.elbows[i],start:new THREE.Vector3(side*2.05,-2.2,z),end:new THREE.Vector3(side*2.1,-.4,z),barrel,rod});}}
  for(const side of[-1,1])this.trim(t,[side*.3,4.1,4.48],[.13,.9,.08],'gold').rotation.z=side*.6;this.trim(t,[0,3.15,4.5],[.7,.1,.07],'light');
  // Recess the sensor head in a protective armoured collar, rather than a mobile neck.
  this.box(t,[0,6.5,2.55],[8.2,1.05,2.5],'dark');for(const side of[-1,1])this.box(t,[side*4.1,9.1,.3],[1.4,3.4,7.3],'armour');this.trim(m.head,[0,-.7,3.23],[3.5,.18,.08],'energy');
 }
 disc(parent,p,radius,length,material,axis='y'){const m=new THREE.Mesh(this.cylinder,this.materials[material]);m.position.fromArray(p);m.scale.set(radius,length,radius);if(axis==='x')m.rotation.z=Math.PI/2;if(axis==='z')m.rotation.x=Math.PI/2;m.castShadow=true;m.userData.bastionArmour=true;parent.add(m);return m;}
 dressModules(){const m=this.model,g=this.config.gatling;for(let i=0;i<m.launchers.length;i++){const node=m.launchers[i];if(i===this.config.rain.module){this.buildArtillery(node);continue;}if(i===this.config.beamWalls.module){this.buildWallEmitter(node);continue;}if(i===g.gunModule||i===g.secondGunModule){const section=m.parts.find(p=>p.node===node).section;section.mesh.scale.set(3.8,4.6,2);section.mesh.position.z=-1.9;this.buildGun(node,i);continue;}this.box(node,[0,0,0],[2.6,3,2.7],'light');const sign=this.config.launchers.positions[i][2]>0?1:-1;this.trim(node,[0,0,sign*1.39],[2.1,2.45,.08],'dark');for(let j=0;j<4;j++){const x=(j%2-.5)*.95,y=(Math.floor(j/2)-.5)*1.1;this.disc(node,[x,y,sign*1.49],.34,.15,'gold','z');this.disc(node,[x,y,sign*1.59],.23,.08,'energy','z');}this.box(node,[0,1.55,0],[1.6,.25,2.5],'gold');}}
 buildArtillery(node){
  node.name='Bastion independent shoulder siege mortar';
  // Inboard pylon bolts to the fixed shoulder bridge, with clearance above the arm.
  this.box(node,[-2.7,-3.2,-.5],[1.8,4.8,3.6],'dark');this.box(node,[-1.15,-1.6,-.5],[4.6,.7,3.8],'light');
  // Fixed shoulder saddle and trunnions, with a separate recoiling barrel cradle.
  this.box(node,[0,-1.2,-.8],[5.8,1.5,5.4],'dark');this.box(node,[0,-.25,-.6],[5,1,4.6],'armour');
  for(const side of[-1,1]){this.box(node,[side*2.2,.8,-.3],[.8,3.5,3.9],'light');this.disc(node,[side*2.7,1,-.2],1.2,.45,'dark','x');this.disc(node,[side*2.96,1,-.2],.65,.16,'gold','x');}
  this.artilleryPivot=new THREE.Group();this.artilleryPivot.name='Mortar recoil cradle';node.add(this.artilleryPivot);
  this.box(this.artilleryPivot,[0,0,.8],[3.8,3.5,4.5],'armour');this.box(this.artilleryPivot,[0,0,-1.4],[3.3,3,1.2],'dark');
  this.disc(this.artilleryPivot,[0,0,4.4],1.32,6.4,'dark','z');
  for(const z of[2.3,5.4,7.4]){this.disc(this.artilleryPivot,[0,0,z],1.65,.55,'light','z');this.disc(this.artilleryPivot,[0,0,z+.31],1.38,.12,'gold','z');}
  for(const side of[-1,1]){this.box(this.artilleryPivot,[side*1.42,0,3.7],[.65,2.6,5.3],'armour');this.disc(this.artilleryPivot,[side*1.9,-.75,2.1],.21,5.3,'light','z');this.disc(this.artilleryPivot,[side*1.9,-.75,.5],.36,2.7,'dark','z');for(let j=0;j<6;j++)this.trim(this.artilleryPivot,[side*1.8,.8,1.3+j*.6],[.22,1.2,.2],'gold');}
  this.disc(this.artilleryPivot,[0,0,7.8],1.48,.65,'armour','z');this.disc(this.artilleryPivot,[0,0,8.18],1.15,.12,'dark','z');
  this.artilleryGlow=this.materials.cool.clone();const bore=this.disc(this.artilleryPivot,[0,0,8.27],.85,.08,'cool','z');bore.material=this.artilleryGlow;const target=this.trim(node,[0,-.25,2.76],[1.4,.8,.14],'cool');target.material=this.artilleryGlow;
  if(this.cyberpunk)for(const side of[-1,1]){
   const strip=this.trim(this.artilleryPivot,[side*1.79,0,4.1],[.09,.23,3.6],'cool');
   strip.material=this.artilleryGlow;
  }
  this.artilleryTip=new THREE.Object3D();this.artilleryTip.position.z=8.5;this.artilleryPivot.add(this.artilleryTip);this.artilleryPivot.rotation.x=-Math.PI/2;this.artilleryRecoil=0;this.weaponVolumes??=[];this.weaponVolumes.push({module:this.config.rain.module,node:this.artilleryPivot,center:[0,0,3.4],size:[4.3,3.6,10.4]},{module:this.config.rain.module,node,center:[-2.7,-3.2,-.5],size:[1.8,4.8,3.6]});
 }
 buildWallEmitter(node){
  node.name='Bastion dorsal laser wall array';
  this.box(node,[0,0,0],[7.8,9.5,4.6],'dark');this.box(node,[0,-4.3,-.25],[8.8,1.3,5],'armour');this.box(node,[0,4.3,-.25],[8.8,1.3,5],'light');
  this.wallRails=[];this.wallGlow=this.materials.energy.clone();
  for(const side of[-1,1]){const rail=new THREE.Group();rail.name='Laser rail '+side;rail.position.set(side*2.7,0,-.7);node.add(rail);this.wallRails.push(rail);this.weaponVolumes.push({module:this.config.beamWalls.module,node:rail,center:[0,1.2,0],size:[2.6,14,3.6]});this.box(rail,[0,1,0],[2.2,12.5,3.2],'armour');this.box(rail,[0,6.7,0],[2.6,1.3,3.6],'light');for(let j=0;j<7;j++){this.trim(rail,[0,-3+j*1.4,-1.68],[1.7,.55,.22],'gold');const strip=this.trim(rail,[0,-3+j*1.4,-1.85],[1.35,.22,.12],'energy');strip.material=this.wallGlow;}this.disc(rail,[0,7.45,0],.8,.22,'dark');const lens=this.disc(rail,[0,7.6,0],.6,.12,'energy');lens.material=this.wallGlow;}
  this.disc(node,[0,.5,-2.5],2.2,.6,'gold','z');this.disc(node,[0,.5,-2.87],1.85,.2,'dark','z');const reactor=this.disc(node,[0,.5,-3.02],1.4,.12,'energy','z');reactor.material=this.wallGlow;
  for(const x of[-.9,0,.9])this.trim(node,[x,-2.6,-2.55],[.3,2,.2],'light');
  if(this.cyberpunk)for(const side of[-1,1]){
   this.trim(node,[side*3.9,0,-2.31],[.18,7.8,.14],'cool');
  }
  this.wallTip=new THREE.Object3D();this.wallTip.position.set(0,8.3,0);node.add(this.wallTip);
 }
 wallMuzzle(){this.model.root.updateMatrixWorld(true);return this.wallTip.getWorldPosition(new THREE.Vector3());}
 artilleryMuzzle(){this.model.root.updateMatrixWorld(true);return this.artilleryTip.getWorldPosition(new THREE.Vector3());}
 artilleryShot(){this.artilleryRecoil=.7;}
 buildGun(node,module){const g=this.config.gatling;this.gunPivot=new THREE.Group();this.gunPivot.position.set(0,0,-1);node.add(this.gunPivot);this.box(this.gunPivot,[0,0,.6],[3.5,3.7,3.5],'dark');this.disc(this.gunPivot,[0,0,1.6],1.83,.45,'armour','z');
  this.disc(this.gunPivot,[-2.05,0,.4],1.65,.95,'light','x');this.disc(this.gunPivot,[-2.6,0,.4],1.12,.12,'dark','x');for(let j=0;j<5;j++)this.trim(this.gunPivot,[-1.95,-.8+j*.38,1.4],[.65,.26,.38],'gold');
  this.rotor=new THREE.Group();this.gunPivot.add(this.rotor);this.muzzles=[];const tip=3.45+g.barrelLength/2;
  for(let i=0;i<g.barrels;i++){const a=i/g.barrels*Math.PI*2,x=Math.cos(a)*g.barrelRadius,y=Math.sin(a)*g.barrelRadius;this.disc(this.rotor,[x,y,3.45],.34,g.barrelLength,'light','z');this.disc(this.rotor,[x,y,tip],.4,.26,'dark','z');this.disc(this.rotor,[x,y,tip+.16],.24,.08,'energy','z');const muzzle=new THREE.Object3D();muzzle.position.set(x,y,tip+.28);this.rotor.add(muzzle);this.muzzles.push(muzzle);}
  this.disc(this.rotor,[0,0,tip-.9],1.65,.38,'armour','z');this.disc(this.rotor,[0,0,2.2],1.65,.38,'gold','z');this.disc(this.rotor,[0,0,3.8],.35,4.4,'dark','z');
  if(this.cyberpunk){
   for(const side of[-1,1])this.trim(this.gunPivot,[side*1.81,1.2,.7],[.1,.2,2.2],'cool');
   this.disc(this.rotor,[0,0,tip-.66],1.19,.08,'cool','z');
  }
  this.flash=new THREE.Mesh(this.sphere,new THREE.MeshBasicMaterial({color:this.cyberpunk?new THREE.Color('#93efff').multiplyScalar(2):'#fff3b4',transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending}));this.flash.visible=false;this.flash.scale.set(.7,.7,1.8);this.gunPivot.add(this.flash);this.flashAge=1;this.gunPivot.scale.setScalar(g.visualScale);this.guns??=[];this.guns.push({module,pivot:this.gunPivot,rotor:this.rotor,muzzles:this.muzzles,flash:this.flash,recoil:0,flashAge:1,...this.buildChargeCore(this.rotor,tip+.34)});
 }
 // A charge core and ring sit in the open centre of the rotating barrel cluster,
 // just ahead of its muzzle face. They grow with actual spin-up time, not a timer
 // that can be skipped when the close-range pulse is bypassed.
 buildChargeCore(rotor,z){
  const coreMaterial=new THREE.MeshBasicMaterial({color:new THREE.Color(this.cyberpunk?'#a5f3ff':'#ffe0a0').multiplyScalar(this.cyberpunk?2.2:1.8),transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const ringMaterial=new THREE.MeshBasicMaterial({color:this.cyberpunk?'#65ecff':'#ff7657',transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const chargeCore=new THREE.Mesh(this.sphere,coreMaterial),chargeRing=new THREE.Mesh(this.ring,ringMaterial);
  chargeCore.name='Gatling energy buildup';chargeRing.name='Gatling energy ring';chargeCore.userData.bastionEffect=chargeRing.userData.bastionEffect=true;chargeCore.position.z=chargeRing.position.z=z;chargeCore.visible=chargeRing.visible=false;chargeCore.renderOrder=chargeRing.renderOrder=6;rotor.add(chargeCore,chargeRing);
  return{chargeCore,chargeRing,charge:0};
 }
 updateChargeCores(dt,time,state,gatling,firing,spinup,dead,stunned){
  const seconds=Math.max(.01,this.config.gatling.spinupSeconds);
  for(const gun of this.guns){
   const destroyed=state?.launchers?.[gun.module]?.destroyed,charging=gatling&&!dead&&!stunned&&!destroyed&&(firing||spinup);
   gun.charge=charging?Math.min(1,gun.charge+dt/seconds):Math.max(0,gun.charge-dt*2.5);
   const visible=gun.charge>.015&&!dead&&!destroyed,pulse=1+Math.sin(time*18+gun.module)*.08*gun.charge;
   gun.chargeCore.visible=gun.chargeRing.visible=visible;
   gun.chargeCore.scale.setScalar((.16+gun.charge*.52)*pulse);gun.chargeRing.scale.setScalar(.42+gun.charge*.82);
   gun.chargeCore.material.opacity=.3+gun.charge*.7;gun.chargeRing.material.opacity=.04+gun.charge*.3;gun.chargeRing.rotation.z=time*(1.2+gun.charge*2.4);
  }
 }
 gun(module=this.config.gatling.gunModule){return this.guns.find(g=>g.module===module);}
 muzzle(index=0,module=this.config.gatling.gunModule){this.model.root.updateMatrixWorld(true);const g=this.gun(module);return g.muzzles[index%g.muzzles.length].getWorldPosition(new THREE.Vector3());}
 gunDirection(module=this.config.gatling.gunModule){return new THREE.Vector3(0,0,1).transformDirection(this.gun(module).pivot.matrixWorld);}
 shot(index,module=this.config.gatling.gunModule){const g=this.gun(module);if(index%2===0)sfx.play('gatlingShot',{at:this.muzzle(index,module),volume:1.2});g.recoil=this.config.animation.recoilDistance;g.flashAge=0;g.flash.position.copy(g.muzzles[index%g.muzzles.length].position).applyMatrix4(g.rotor.matrix);if(module===this.config.gatling.gunModule){this.recoil=g.recoil;this.flashAge=0;}this.shots++;}
 update(dt,time,player,state,stunned=false){const c=this.config,a=c.animation,g=c.gatling,dead=state?.phase==='defeated',rainPose=state?.patterns.includes('skyfall')&&['windup','pulse','barrage'].includes(state.phase),gatling=state?.patterns.includes('gatling'),windup=state?.barrageWindup??g.spinupSeconds,gunsReady=this.guns.some(gun=>!state.launchers[gun.module].destroyed),firing=state?.phase==='barrage'&&gatling&&!stunned&&state.elapsed>=windup&&gunsReady,spinup=gatling&&!stunned&&((['pulse','windup'].includes(state?.phase)&&state.elapsed>state.duration-g.spinupSeconds)||(state?.phase==='barrage'&&state.elapsed<windup))&&gunsReady,brace=firing||spinup?1:0,blend=1-Math.exp(-a.poseResponse*dt),m=this.model;this.firing=firing;this.spinup=spinup;this.updateChargeCores(dt,time,state,gatling,firing,spinup,dead,stunned);
  this.spinSpeed=THREE.MathUtils.lerp(this.spinSpeed,brace?a.barrelSpin:0,1-Math.exp(-a.spinResponse*dt));this.gunSpin+=this.spinSpeed*dt;this.rotor.rotation.z=this.gunSpin;this.recoil*=Math.exp(-a.recoilRecovery*dt);this.rotor.position.z=-this.recoil;this.flashAge+=dt;this.flash.visible=firing&&this.flashAge<a.flashSeconds;this.flash.scale.setScalar(.8+Math.sin(time*70)**2*.4);
  m.arms[1].rotation.x=THREE.MathUtils.lerp(m.arms[1].rotation.x,0,blend);this.gunPivot.position.z=-1;for(let i=0;i<2;i++){const side=i===0?-1:1;m.arms[i].rotation.z=THREE.MathUtils.lerp(m.arms[i].rotation.z,side*(.025+brace*a.armBrace+(dead?.14:0)),blend);m.elbows[i].rotation.x=THREE.MathUtils.lerp(m.elbows[i].rotation.x,dead?.14:rainPose?-.08:brace*a.elbowBrace,blend);this.forearms[i].rotation.x=THREE.MathUtils.lerp(this.forearms[i].rotation.x,(dead?.18:brace*a.forearmBend),blend);}
  const load=dead?.8:stunned?.28:brace*a.braceDrop;m.torso.position.y=THREE.MathUtils.lerp(m.torso.position.y,6.88-load+Math.sin(time*.65)*a.idleBob,blend);m.torso.rotation.x=THREE.MathUtils.lerp(m.torso.rotation.x,dead?.035:stunned?.018:brace*.009,blend);for(const rod of this.pistons){rod.scale.y=3.4-load*.8;rod.position.y=-5.7-load*.25;}for(const door of this.ventDoors)door.rotation.x=THREE.MathUtils.lerp(door.rotation.x,brace?-.22:0,blend);this.materials.energy.emissiveIntensity=dead?.05:state?.phase==='windup'?2+Math.sin(time*7)**2:brace?3:1.5;this.materials.cool.emissiveIntensity=dead?.05:this.cyberpunk?1.45:.9;this.tracks.root.rotation.y=-m.root.rotation.y;this.tracks.update(0,0);
  const headLocal=m.root.worldToLocal(new THREE.Vector3().copy(player)),headYaw=dead?0:THREE.MathUtils.clamp(Math.atan2(headLocal.x,headLocal.z),-a.headTurn,a.headTurn);m.head.rotation.y=THREE.MathUtils.lerp(m.head.rotation.y,headYaw,1-Math.exp(-a.headResponse*dt));const headPitch=THREE.MathUtils.clamp(-Math.atan2(headLocal.y-m.root.worldToLocal(m.head.getWorldPosition(new THREE.Vector3())).y,Math.hypot(headLocal.x,headLocal.z)),-.18,.28);m.head.rotation.x=THREE.MathUtils.lerp(m.head.rotation.x,dead?.28:stunned?.13:headPitch,1-Math.exp(-a.headResponse*dt));
  m.root.updateMatrixWorld(true);if(this.aimPoint){const target=this.gunPivot.parent.worldToLocal(this.aimPoint.clone()).sub(this.gunPivot.position),yaw=THREE.MathUtils.clamp(Math.atan2(target.x,target.z),-g.yawLimit,g.yawLimit),pitch=THREE.MathUtils.clamp(-Math.atan2(target.y,Math.hypot(target.x,target.z)),-g.pitchLimit,g.pitchLimit),aimBlend=1-Math.exp(-g.aimResponse*dt);this.gunPivot.rotation.y=THREE.MathUtils.lerp(this.gunPivot.rotation.y,yaw,aimBlend);this.gunPivot.rotation.x=THREE.MathUtils.lerp(this.gunPivot.rotation.x,pitch,aimBlend);}
  for(const gun of this.guns){if(gun.module===g.gunModule){gun.flash.visible=this.flash.visible&&!state.launchers[gun.module].destroyed;continue;}
   gun.rotor.rotation.z=this.gunSpin;gun.recoil*=Math.exp(-a.recoilRecovery*dt);gun.rotor.position.z=-gun.recoil;gun.flashAge+=dt;gun.flash.visible=firing&&!state.launchers[gun.module].destroyed&&gun.flashAge<a.flashSeconds;gun.flash.scale.copy(this.flash.scale);
   if(this.aimPoint){const target=gun.pivot.parent.worldToLocal(this.aimPoint.clone()).sub(gun.pivot.position),blend=1-Math.exp(-g.aimResponse*dt);gun.pivot.rotation.y=THREE.MathUtils.lerp(gun.pivot.rotation.y,THREE.MathUtils.clamp(Math.atan2(target.x,target.z),-g.yawLimit,g.yawLimit),blend);gun.pivot.rotation.x=THREE.MathUtils.lerp(gun.pivot.rotation.x,THREE.MathUtils.clamp(-Math.atan2(target.y,Math.hypot(target.x,target.z)),-g.pitchLimit,g.pitchLimit),blend);}
  }
  if(m.deck){const pitch=dead?.075:stunned?.035:brace*.018;m.deck.rotation.x=THREE.MathUtils.lerp(m.deck.rotation.x,pitch,1-Math.exp(-1.5*dt));}
  for(let i=0;i<2;i++){m.couplers[i].rotation.y=THREE.MathUtils.lerp(m.couplers[i].rotation.y,(i?1:-1)*(brace?.08:.025),blend);}
  const up=new THREE.Vector3(0,1,0).applyQuaternion(this.artilleryPivot.parent.getWorldQuaternion(new THREE.Quaternion()).invert());this.artilleryPivot.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),up);this.artilleryRecoil*=Math.exp(-5*dt);this.artilleryPivot.position.y=-this.artilleryRecoil;
  const wallCharging=!dead&&!stunned&&state?.phase==='barrage'&&state.patterns.includes('beam-wall')&&!state.launchers[c.beamWalls.module].destroyed&&state.elapsed<c.beamWalls.chargeSeconds;
  this.wallGlow.emissiveIntensity=dead?.05:wallCharging?3+Math.sin(time*18)**2*4:1.3;
  this.artilleryGlow.emissiveIntensity=dead?.05:rainPose&&!stunned?2+Math.sin(time*12)**2*2:.8;
  for(const [i,rail]of this.wallRails.entries())rail.rotation.z=THREE.MathUtils.lerp(rail.rotation.z,wallCharging?(i?-.12:.12):0,blend);
  this.updateArmHydraulics();
  for(const p of m.plates){const open=p.index===state?.coreIndex&&state.exposed&&!stunned;for(const [i,door]of p.doors.entries())door.position.x=THREE.MathUtils.lerp(door.position.x,(i===0?-1:1)*(open?a.plateOpen:.72),blend);if(p.core.visible)p.core.rotation.z=time*.6;}
 }
 updateArmHydraulics(){const m=this.model;m.root.updateMatrixWorld(true);for(const p of this.armHydraulics){const end=p.arm.worldToLocal(p.elbow.localToWorld(p.end.clone())),delta=end.clone().sub(p.start),length=delta.length(),direction=delta.normalize(),rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction);p.barrel.position.copy(p.start).addScaledVector(direction,length*.28);p.barrel.quaternion.copy(rotation);p.barrel.scale.set(.36,length*.56,.36);p.rod.position.copy(p.start).addScaledVector(direction,length*.76);p.rod.quaternion.copy(rotation);p.rod.scale.set(.18,length*.48,.18);}}
 reset(){this.wallGlow.emissiveIntensity=1.3;this.artilleryGlow.emissiveIntensity=.8;for(const rail of this.wallRails)rail.rotation.z=0;for(const g of this.guns){g.charge=0;g.chargeCore.visible=g.chargeRing.visible=false;g.recoil=0;g.flashAge=1;g.flash.visible=false;g.rotor.rotation.set(0,0,0);g.rotor.position.z=0;g.pivot.rotation.set(0,0,0);}this.artilleryRecoil=0;this.artilleryPivot.position.y=0;for(const n of this.model.couplers)n.rotation.set(0,0,0);this.tracks.reset();this.tracks.root.rotation.y=0;this.gunSpin=this.spinSpeed=this.recoil=this.shots=0;this.firing=this.spinup=false;this.flashAge=1;this.flash.visible=false;this.rotor.rotation.set(0,0,0);this.rotor.position.z=0;this.gunPivot.rotation.set(0,0,0);this.gunPivot.position.z=-1;this.aimPoint=null;this.materials.energy.emissiveIntensity=2.5;this.materials.cool.emissiveIntensity=1.2;this.model.torso.position.y=6.88;this.model.torso.rotation.x=0;for(const rod of this.pistons){rod.scale.y=3.4;rod.position.y=-5.7;}for(const door of this.ventDoors)door.rotation.x=0;this.model.head.rotation.set(0,0,0);for(const n of[...this.forearms,...this.model.elbows])n.rotation.set(0,0,0);this.updateArmHydraulics();for(const p of this.model.plates)for(const[i,d]of p.doors.entries())d.position.x=(i===0?-1:1)*.72;}
 batch(){const parents=[];this.model.root.traverse(o=>{if(o.children?.length)parents.push(o);});for(const parent of parents){const groups=new Map();for(const child of parent.children){if(!child.userData.bastionArmour)continue;const key=child.geometry.uuid+child.material.uuid;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(child);}for(const items of groups.values()){if(items.length<2)continue;const mesh=new THREE.InstancedMesh(items[0].geometry,items[0].material,items.length);mesh.name='Bastion batched armour';mesh.visible=items.some(item=>item.visible);mesh.castShadow=mesh.receiveShadow=true;items.forEach((item,i)=>{item.updateMatrix();mesh.setMatrixAt(i,item.matrix);parent.remove(item);});parent.add(mesh);}}
  this.measure();}
 measure(){let triangles=0,meshes=0;this.model.root.traverse(o=>{if(o.isMesh&&!o.material?.wireframe&&!o.userData.actorSilhouette){meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);}});this.stats={meshes,triangles};}
 diagnostics(){return{...this.stats,tracks:this.tracks.diagnostics(),armSegments:5,elbows:this.model.elbows.map(n=>n.rotation.x),hydraulicStruts:this.armHydraulics.length,guns:this.guns.length,barrels:this.muzzles.length,spin:this.spinSpeed,rotation:this.gunSpin,shots:this.shots,recoil:this.recoil,gunYaw:this.gunPivot.rotation.y,gunPitch:this.gunPivot.rotation.x,firing:!!this.firing,spinningUp:!!this.spinup,gunCharge:this.guns.map(g=>g.charge),chargeCores:this.guns.filter(g=>g.chargeCore.visible).length};}
}
