import * as THREE from './vendor/three.module.js';

// The point on the map wall furthest from `from` (straight along an axis), used as the fixed heading for the Bastion drop.
export function furthestWall(from,b){const walls=[{d:from.x-b.minX,x:b.minX,z:from.z},{d:b.maxX-from.x,x:b.maxX,z:from.z},{d:from.z-b.minZ,x:from.x,z:b.minZ},{d:b.maxZ-from.z,x:from.x,z:b.maxZ}],w=walls.reduce((m,c)=>c.d>m.d?c:m);return {x:w.x,z:w.z};}

// One transport per Walker defeat. Cargo is visual only until safely on the ground.
export class EvacuationBastionReinforcement {
 // getFacingTarget(landingSpot) (optional): a world position to face. The dropship then flies in nose-first towards it and keeps
 // turning to it while it hovers and drops, so the Bastion lands facing it (pass a fixed point and it never re-aims). Without it the approach is the fixed one.
 constructor(scene,adapter,config,{getWalker,getGroundHeight,canDeploy=()=>true,onEvent=()=>{},onLanding=()=>{},getFacingTarget=null}){
  Object.assign(this,{adapter,config,getWalker,getGroundHeight,canDeploy,onEvent,onLanding,getFacingTarget});
  this.root=new THREE.Group();this.root.name='Bastion heavy dropship';scene.add(this.root);
  const box=new THREE.BoxGeometry(1,1,1),materials={hull:new THREE.MeshStandardMaterial({color:'#303d3f',roughness:.65,metalness:.55}),plate:new THREE.MeshStandardMaterial({color:'#738377',roughness:.6,metalness:.4}),dark:new THREE.MeshStandardMaterial({color:'#172226',roughness:.5,metalness:.7}),light:new THREE.MeshBasicMaterial({color:'#7df6ef',toneMapped:false}),engine:new THREE.MeshBasicMaterial({color:'#65dcff',transparent:true,opacity:.6,depthWrite:false,toneMapped:false})};
  const part=(size,p,mat)=>{const m=new THREE.Mesh(box,materials[mat]);m.scale.fromArray(size);m.position.fromArray(p);this.root.add(m);return m;};
  // Open belly between two armored carrier booms; forty-metre cargo clears the hull.
  part([30,7,58],[0,0,0],'hull');part([22,4,12],[0,-3,-30],'dark');part([20,3,9],[0,-3,-36],'plate');part([14,2,1],[0,-2,-41],'light');
  for(const side of[-1,1]){part([9,13,66],[side*23,-3,2],'hull');part([10,2,48],[side*23,4,1],'plate');part([21,3,27],[side*35,-1,5],'plate');part([6,8,19],[side*42,-3,13],'dark');part([5,1,19],[side*43,-7,13],'light');part([6,9,9],[side*23,-4,36],'dark');part([5,6,1],[side*23,-4,41],'light');part([2,11,12],[side*23,9,25],'plate');}
  this.clamps=[];this.engines=[];
  for(const side of[-1,1])for(const z of[-15,18]){this.clamps.push(part([3,14,4],[side*16,-11,z],'dark'));part([7,3,9],[side*33,-4,z],'dark');const flame=new THREE.Mesh(new THREE.ConeGeometry(3,17,8),materials.engine);flame.position.set(side*33,-14,z);flame.rotation.z=Math.PI;this.root.add(flame);this.engines.push(flame);}
  this.addNeonLights(box);
  this.marker=new THREE.Mesh(new THREE.RingGeometry(17,18,64),new THREE.MeshBasicMaterial({color:'#ffbf66',transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide}));this.marker.rotation.x=-Math.PI/2;scene.add(this.marker);this.reset();
 }
 addNeonLights(box){
  const cyan=[],magenta=[],warning=[];
  for(const side of [-1,1]){
   // Segmented rails on the outer booms, visible above and below the ship.
   for(const z of [-22,-11,0,11,22]){
    cyan.push([[side*27.56,.6,z],[.14,.55,8.5]]);
    cyan.push([[side*24.6,-9.56,z],[.55,.15,7.5]]);
    cyan.push([[side*13.1,3.57,z],[.3,.16,8.5]]);
   }
   for(const z of [-15,18]){
    for(const x of [30.7,35.3]){
     cyan.push([[side*x,-5.59,z],[.28,.18,6.5]]);
    }
   }
   // Nose perimeter and wing-end lights frame the existing carrier outline.
   cyan.push([[side*23,-.85,-31.08],[5.7,.42,.2]]);
   cyan.push([[side*14.8,-1.9,-29.07],[.45,2.5,.17]]);
   for(const z of [7,13,19]){
    magenta.push([[side*45.06,-3,z],[.16,2.2,1.1]]);
   }
   magenta.push([[side*21.6,14.56,25],[1,.16,6.7]]);
   magenta.push([[side*10.7,3.59,-26],[2.9,.19,.36]]);
   warning.push([[side*19.5,-9.65,-28],[.8,.20,2]]);
   warning.push([[side*19.5,-9.65,31],[.8,.20,2]]);
  }
  const dummy=new THREE.Object3D();
  const add=(name,fixtures,color,intensity)=>{
   const material=new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(intensity)});
   const mesh=new THREE.InstancedMesh(box,material,fixtures.length);
   mesh.name=name;
   fixtures.forEach(([position,size],i)=>{
    dummy.position.fromArray(position);
    dummy.scale.fromArray(size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
   });
   mesh.instanceMatrix.needsUpdate=true;
   this.root.add(mesh);
   return material;
  };
  add('Cyan carrier and thruster rails',cyan,'#42d9ff',2.8);
  add('Magenta wing beacons',magenta,'#ff3b9d',2.3);
  this.dropBeacon=add('Cargo release beacons',warning,'#ff6b85',1.1);
  this.beaconColor=new THREE.Color('#ff6b85');
 }
 reset(){this.combatPaused=false;this.phase='waiting';this.elapsed=0;this.clock=0;this.adapter.reset(false);this.root.visible=false;this.marker.visible=false;this.destination=new THREE.Vector3();this.heading=new THREE.Vector3(0,0,-1);this.yaw=0;this.cargoYaw=0;this.adapter.boss.root.rotation.y=0;}
 // Unit flat direction from the landing spot to the facing target, or null.
 facingDirection(){const p=this.getFacingTarget?.(this.destination);if(!p)return null;const h=new THREE.Vector3(p.x-this.destination.x,0,p.z-this.destination.z);return h.lengthSq()>1?h.normalize():null;}
 // Ship nose is local -z, the Bastion's front is local +z.
 face(h,dt=0){const ship=Math.atan2(-h.x,-h.z),k=dt?1-Math.exp(-2.5*dt):1;this.yaw+=Math.atan2(Math.sin(ship-this.yaw),Math.cos(ship-this.yaw))*k;this.cargoYaw=this.yaw+Math.PI;}
 transition(phase){this.phase=phase;this.elapsed=0;}
 update(dt){
  this.clock+=dt;const c=this.config,b=this.adapter.boss;
  if(this.phase==='waiting'){const walker=this.getWalker();if(!walker.dead||!this.canDeploy())return;this.destination.copy(walker.root.position);this.destination.y=this.getGroundHeight(this.destination.x,this.destination.z);const h=this.facingDirection();if(h){this.heading.copy(h);this.face(h);}this.transition('wreck');this.onEvent('Heavy transport inbound · Bastion reinforcement detected.');}
  this.elapsed+=dt;const d=this.destination,t=this.elapsed;
  if(this.phase==='wreck'&&t>=c.wreckDelay){this.transition('approach');this.root.visible=true;b.root.visible=true;this.marker.visible=true;}
  if(this.phase==='approach'||this.phase==='hover'||this.phase==='drop'){
   const a=this.phase==='approach'?THREE.MathUtils.clamp(this.elapsed/c.approachSeconds,0,1):1;
   if(this.getFacingTarget&&this.phase!=='approach'){const h=this.facingDirection();if(h)this.face(h,dt);}
   const back=c.approachDistance*(1-a)**2;
   this.root.position.set(d.x-this.heading.x*back,d.y+c.cruiseHeight+(c.approachHeight-c.cruiseHeight)*(1-a),d.z-this.heading.z*back);this.root.rotation.set(0,this.yaw,Math.sin(this.clock*1.3)*.008,'YXZ');
   b.root.position.copy(d);b.root.position.x=this.root.position.x;b.root.position.z=this.root.position.z;if(this.getFacingTarget)b.root.rotation.y=this.cargoYaw;b.root.position.y+=this.phase==='drop'?c.cargoHeight*(1-Math.min(1,this.elapsed/c.dropSeconds)**2):c.cargoHeight+(this.root.position.y-d.y-c.cruiseHeight);b.model.sync();
   this.marker.position.copy(d).y+=.15;this.marker.material.opacity=.25+.25*(.5+.5*Math.sin(this.clock*6));
   for(const [i,clamp]of this.clamps.entries())clamp.position.x=(i<2?-1:1)*(16+(this.phase==='drop'?Math.min(1,this.elapsed/.6)*7:0));
   if(this.phase==='approach'&&this.elapsed>=c.approachSeconds)this.transition('hover');
   else if(this.phase==='hover'&&this.elapsed>=c.hoverSeconds){this.transition('drop');this.onEvent('Bastion deploying · clear the landing zone.');}
   else if(this.phase==='drop'&&this.elapsed>=c.dropSeconds){this.adapter.reset(true);b.root.position.copy(d);if(this.getFacingTarget)b.root.rotation.y=this.cargoYaw;b.model.sync();b.sync();this.marker.visible=false;this.transition('departure');this.onLanding(d.clone());this.onEvent('Bastion deployed · engage the new threat.');}
  }
  if(this.phase==='departure'){const a=Math.min(1,this.elapsed/c.departureSeconds),ahead=c.approachDistance*a*a,nose=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));this.root.position.set(d.x+nose.x*ahead,d.y+c.cruiseHeight+(c.departureHeight-c.cruiseHeight)*a,d.z+nose.z*ahead);if(a===1){this.root.visible=false;this.transition('deployed');}}
  for(const e of this.engines)e.scale.setScalar(1+Math.sin(this.clock*24)*.08);
  if(this.root.visible){
   const releasing=this.phase==='hover'||this.phase==='drop';
   const intensity=releasing?1.1+1.9*(.5+.5*Math.sin(this.clock*12))**2:1.1;
   this.dropBeacon.color.copy(this.beaconColor).multiplyScalar(intensity);
  }
  if(!this.combatPaused)this.adapter.update(dt);
 }
 afterHeroes(dt){if(!this.combatPaused)this.adapter.afterHeroes(dt);}
 diagnostics(){return{phase:this.phase,elapsed:this.elapsed,destination:this.destination.toArray(),shipVisible:this.root.visible,active:this.adapter.enabled,bossAlive:this.adapter.boss.combatUnit.alive};}
}
