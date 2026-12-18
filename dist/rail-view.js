import * as T from './vendor/three.module.js';
import {createPainter,posePainter} from './cyber-painter.js?v=paint-1';
import {createPaint} from './paint-path.js?v=paint-1';

export function createRailView(scene,sim,asset,anchor=null){
 const rider=new T.Group(),model=createPainter(asset),paint=createPaint(scene,sim);
 (anchor||scene).add(rider);rider.add(model.rig);
 const tip=new T.Vector3();
 let last=0;
 function draw(input){
  const dt=Math.min(.12,Math.max(0,sim.clock-last));last=sim.clock;
  if(!sim.clock)paint.reset();
  if(anchor){
   anchor.rotation.y=Math.PI-sim.yaw;
   rider.rotation.set(-sim.pitch,0,sim.roll,'YXZ');
  }else{
   rider.position.set(sim.x,sim.y,sim.z);
   rider.rotation.set(-sim.pitch,Math.PI-sim.yaw,sim.roll,'YXZ');
  }
  posePainter(model,sim,input,dt);
  model.nib.getWorldPosition(tip);
  paint.draw(dt,tip,input.rail);
 }
 return {...paint,rider,model,tip,draw};
}
