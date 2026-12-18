import {GLTFLoader} from './vendor/GLTFLoader.js';
import {createRailView} from './rail-view.js?v=merge-3';
import * as T from './vendor/three.module.js';
import {RailMotion} from './rail-motion.js';

const sim=new RailMotion(),scene=new T.Scene(),cam=new T.PerspectiveCamera(68,1,.08,500);
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));
document.body.appendChild(renderer.domElement);
function resize(){
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
 renderer.setSize(innerWidth,innerHeight);
}
resize();addEventListener('resize',resize);
scene.background=new T.Color(0xc6d7df);scene.fog=new T.Fog(0xc6d7df,80,260);
const light=new T.DirectionalLight(0xffffff,2);light.position.set(4,10,6);
scene.add(light,new T.HemisphereLight(0xffffff,0xa2aabc,1.6));
const cube=new T.BoxGeometry(),materials=new Map();
function box(parent,color,x,y,z,w,h,d){
 if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color}));
 const m=new T.Mesh(cube,materials.get(color));m.scale.set(w,h,d);m.position.set(x,y,z);parent.add(m);return m;
}
const ground=box(scene,0x71818d,0,-.06,0,600,.1,600);
const grid=new T.GridHelper(600,150,0x415059,0x536673);scene.add(grid);
// Open gates are targets, with no invisible course walls.
for(const [x,y,z] of [[0,1,-28],[0,5,-61],[0,2,-98],[14,1,-136],[38,4,-161],[74,1,-165],[101,6,-142],[108,1,-109]]){
 const gate=new T.Group();scene.add(gate);gate.position.set(x,0,z);
 gate.rotation.y=z===-165?-Math.PI/2:z===-142?-.8:z===-161?-.65:0;
 for(const s of [-1,1]){
  box(gate,0x334453,s*5,(y+4)/2,0,.32,y+4,.32);
  box(gate,0xffbf31,s*4.3,y,0,1.7,.28,.34);
 }
 box(gate,0xffbf31,0,y+4,0,10.3,.28,.34);
}
const shadow=new T.Mesh(new T.CircleGeometry(.55,20),new T.MeshBasicMaterial({color:0x111820,transparent:true,opacity:.48}));
shadow.rotation.x=-Math.PI/2;scene.add(shadow);
const keys=new Set(),held=(...codes)=>codes.some(c=>keys.has(c)),el=id=>document.getElementById(id);
let cameraYaw=0,previous=performance.now(),started=false;
addEventListener('keydown',e=>{
 if(['ArrowUp','ArrowDown','Space','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
 if(e.repeat)return;
 keys.add(e.code);
 if(e.code==='KeyR'){sim.reset();cameraYaw=0;started=false;}
 if(e.code==='KeyH')el('help').hidden=!el('help').hidden;
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());
el('hint').textContent='Loading Cyber Painter…';
const asset=await new GLTFLoader().loadAsync('city-assets/licensed-characters/painter.glb?v=paint-1').catch(error=>{
 document.getElementById('hint').textContent='Cyber Painter requires the private painter.glb model.';
 throw error;
});
const {draw}=createRailView(scene,sim,asset);
previous=performance.now();
function frame(now){
 const dt=Math.min(.1,(now-previous)/1000);previous=now;
 const input={rail:held('ShiftLeft','ShiftRight'),push:held('KeyW'),brake:held('KeyS'),
  turn:+held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),slope:+held('ArrowUp')-held('ArrowDown'),
  lean:+held('KeyE')-held('KeyQ'),jump:held('Space'),crouch:held('KeyC')};
 if(input.rail||input.push)started=true;
 sim.update(dt,input);
 const {x,y,z,yaw,mode,speed,bank}=sim;
 draw(input);
 shadow.position.set(x,.012,z);ground.position.set(x,-.06,z);
 grid.position.set(Math.round(x/4)*4,0,Math.round(z/4)*4);
 cameraYaw+=Math.atan2(Math.sin(yaw-cameraYaw),Math.cos(yaw-cameraYaw))*(1-Math.exp(-10*dt));
 const s=Math.sin(cameraYaw),c=Math.cos(cameraYaw),back=6+Math.abs(speed)*.074;
 cam.position.set(x-s*back+c*2.1,y+4.4,z+c*back+s*2.1);
 cam.lookAt(x+s*4+c*1.7,y+1.05+sim.pitch*2,z-c*4+s*1.7);
 el('state').textContent=mode==='rail'?'GRIND':mode.toUpperCase();
 el('stats').textContent=Math.round(speed*3.6)+' km/h   ·   '+Math.max(0,y-.16).toFixed(1)+' m high';
 el('mark').style.left=(50+Math.max(-1,Math.min(1,bank))*48)+'%';
 el('balance').textContent=mode==='rail'&&Math.abs(bank)>.18?(bank>0?'Lean right (E)':'Lean left (Q)'):'Balance';
 el('hint').textContent=sim.notice||(!started?'Hold Shift + W to start':mode==='air'&&sim.vy<0&&!sim.cast&&!sim.tumbled?'Catch with Shift':speed<0?'Rolling back':'');
 renderer.render(scene,cam);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
