import * as T from './vendor/three.module.js';
const cube=new T.BoxGeometry(),materials=new Map();
function box(parent,color,x,y,z,w,h,d){
 if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color}));
 const m=new T.Mesh(cube,materials.get(color));m.scale.set(w,h,d);m.position.set(x,y,z);parent.add(m);return m;
}

export function createRailView(scene,sim){
const rider=new T.Group(),body=new T.Group();scene.add(rider);rider.add(body);
box(body,0xf69230,0,1.18,0,.54,.75,.36);
box(body,0x1e303b,0,1.79,0,.38,.4,.4);
const legs=[],arms=[];
for(const s of [-1,1]){
 legs.push(box(rider,0x223541,s*.13,.47,s*.22,.18,.76,.18));
 box(rider,0x121922,s*.13,.085,s*.22,.2,.16,.52);
 arms.push(box(body,0xf69230,s*.55,1.38,0,.69,.14,.18));
}
// The same segments drive the grind constraint and the visible track.
const track=new T.InstancedMesh(cube,new T.MeshStandardMaterial(),640);
track.frustumCulled=false;track.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(track);
const dummy=new T.Object3D(),paint=new T.Color();
function rails(){
 let n=0;
 for(const t of sim.tracks)for(let j=1;j<t.points.length&&n<track.instanceMatrix.count;j++){
  const a=t.points[j-1],b=t.points[j];
  dummy.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
  dummy.rotation.set(b.pitch,-b.yaw,0,'YXZ');
  dummy.scale.set(.77,.23,.84);dummy.updateMatrix();
  track.setMatrixAt(n,dummy.matrix);
  const ahead=sim.track===t&&j>t.index;
  track.setColorAt(n++,paint.set(ahead?0x50eeff:0x144767));
 }
 track.count=n;track.instanceMatrix.needsUpdate=true;
 if(track.instanceColor)track.instanceColor.needsUpdate=true;
}
track.count=0;
function draw(input){
 const {x,y,z,yaw,mode,speed,bank}=sim;
 const fall=mode==='wipeout',bend=input.crouch ? .34 : 0;
 rider.position.set(x,y,z);rider.rotation.set(sim.pitch,-yaw,fall?1.48:-sim.roll,'YXZ');
 body.position.y=-bend;body.rotation.x=-.09-bend*.54;
 for(let j=0;j<2;j++){
  legs[j].scale.y=.76-bend;legs[j].position.y=.47-bend/2;
  arms[j].rotation.z=(j?1:-1)*(-.4+Math.abs(bank));
 }
 rails();
}
return {rider,track,draw};
}
