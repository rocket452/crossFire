import * as THREE from './vendor/three.module.js';
import {HumanoidCharacter} from './humanoid-character.js?v=r214x';
// Display cases for the hero picker: each hero stands in an idle pose on a lit pedestal inside a glass case.
// One shared WebGL renderer draws every case and copies the frame into each card's 2D canvas, so the picker costs a single
// context. Rendering stops whenever the picker is closed or hidden. Models are the private runtime GLBs (loaded at runtime only).
const MODELS={volt:{files:['volt-armored.glb?v=1'],variant:'volt'},ninja:{files:['kage-model.glb?v=1','kage-cyber.glb?v=456'],variant:'ninja'},lux:{files:['luxmancer.glb?v=416'],variant:'north'}};
const W=360,H=420,FRAME_MS=1000/40;
const cache=new Map();
function loadModel(id){
 const spec=MODELS[id];if(!spec)return Promise.resolve(null);
 if(!cache.has(id)){
  cache.set(id,(async()=>{const {GLTFLoader}=await import('./vendor/GLTFLoader.js');const loader=new GLTFLoader();for(const file of spec.files){try{return await loader.loadAsync('city-assets/licensed-characters/'+file);}catch{}}return null;})().catch(()=>null));}
 return cache.get(id);
}
function glowTexture(){
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64);
 grad.addColorStop(0,'rgba(255,255,255,1)');grad.addColorStop(.35,'rgba(255,255,255,.35)');grad.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=grad;g.fillRect(0,0,128,128);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
export class HeroShowcase{
 static allowed(){try{return /[?&]showcase=1/.test(location.search)||!matchMedia('(pointer: coarse)').matches;}catch{return true;}}
 constructor(){this.cases=new Map();this.running=false;this.last=0;this.frame=0;this.renderer=null;this.glow=null;this.token=0;}
 ensureRenderer(){
  if(this.renderer)return true;
  // Phones: a second WebGL context next to the game's own can make the browser refuse or drop the main one, so the cases stay
  // off on touch devices unless ?showcase=1 asks for them.
  if(!HeroShowcase.allowed())return false;
  try{this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'low-power'});}catch{return false;}
  this.renderer.setPixelRatio(1);this.renderer.setSize(W,H,false);this.renderer.setClearColor(0x000000,0);this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15;this.glow=glowTexture();return true;
 }
 // canvases: Map of hero id -> {canvas, color}
 mount(entries){
  this.unmount();if(!this.ensureRenderer())return;const token=++this.token;
  for(const {id,canvas,color} of entries){canvas.width=W;canvas.height=H;const c=this.buildCase(id,canvas,color);this.cases.set(id,c);
   loadModel(id).then(gltf=>{if(token!==this.token||!gltf)return;this.placeHero(c,gltf,id);});}
  this.running=true;this.last=0;this.loop=this.loop.bind(this);this.frame=requestAnimationFrame(this.loop);
 }
 unmount(){this.token++;this.running=false;cancelAnimationFrame(this.frame);for(const c of this.cases.values())this.disposeCase(c);this.cases.clear();}
 // Release the GL context completely: the game's own renderer must be the only live context once the picker is gone.
 dispose(){this.unmount();if(this.renderer){this.renderer.dispose();this.renderer.forceContextLoss?.();this.renderer=null;}this.glow?.dispose?.();this.glow=null;}
 buildCase(id,canvas,color){
  const tint=new THREE.Color(color),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(30,W/H,.1,50);camera.position.set(0,1.3,4.9);camera.lookAt(0,.98,0);
  scene.fog=new THREE.Fog(0x050a12,7,14);
  const stage=new THREE.Group();scene.add(stage);
  // Pedestal: dark plinth, bright rim ring, glowing top disc.
  const plinth=new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.2,.32,48),new THREE.MeshStandardMaterial({color:0x0b121c,metalness:.85,roughness:.28}));plinth.position.y=-.16;stage.add(plinth);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.06,.025,12,64),new THREE.MeshBasicMaterial({color:tint}));ring.rotation.x=Math.PI/2;stage.add(ring);
  const top=new THREE.Mesh(new THREE.CircleGeometry(1.0,48),new THREE.MeshBasicMaterial({map:this.glow,color:tint,transparent:true,opacity:.75,depthWrite:false,blending:THREE.AdditiveBlending}));top.rotation.x=-Math.PI/2;top.position.y=.012;stage.add(top);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.4,1.5,.12,48),new THREE.MeshStandardMaterial({color:0x05080e,metalness:.9,roughness:.35}));base.position.y=-.38;stage.add(base);
  // Glass case: edge frame plus faint panes and an additive light cone.
  const cw=1.5,ch=2.9,box=new THREE.BoxGeometry(cw*2,ch,cw*2);
  const frame=new THREE.LineSegments(new THREE.EdgesGeometry(box),new THREE.LineBasicMaterial({color:tint,transparent:true,opacity:.55}));frame.position.y=ch/2;stage.add(frame);
  const glass=new THREE.Mesh(box,new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.06,side:THREE.BackSide,depthWrite:false,blending:THREE.AdditiveBlending}));glass.position.y=ch/2;stage.add(glass);
  const cone=new THREE.Mesh(new THREE.ConeGeometry(1.3,ch,32,1,true),new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.09,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));cone.position.y=ch/2;cone.rotation.x=Math.PI;stage.add(cone);
  // Dust motes drifting up through the beam.
  const N=36,pos=new Float32Array(N*3),seed=[];for(let i=0;i<N;i++){const a=Math.random()*6.283,r=Math.random()*1.1;seed.push({a,r,y:Math.random()*ch,s:.08+Math.random()*.18});pos[i*3]=Math.cos(a)*r;pos[i*3+1]=seed[i].y;pos[i*3+2]=Math.sin(a)*r;}
  const mg=new THREE.BufferGeometry();mg.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const motes=new THREE.Points(mg,new THREE.PointsMaterial({map:this.glow,color:tint,size:.14,transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending}));stage.add(motes);
  // Lights: warm key from above, tinted rim from behind, cool fill.
  scene.add(new THREE.HemisphereLight(0x9fb7d8,0x05080e,.55));
  const key=new THREE.SpotLight(0xffffff,90,12,.7,.6,1.6);key.position.set(1.2,5.2,3);key.target.position.set(0,1.1,0);scene.add(key,key.target);
  const rim=new THREE.PointLight(tint,26,9,1.8);rim.position.set(-2.2,2.2,-2.4);scene.add(rim);
  const rim2=new THREE.PointLight(tint,12,8,1.8);rim2.position.set(2.4,1.2,-1.8);scene.add(rim2);
  return {id,canvas,ctx:canvas.getContext('2d'),scene,camera,stage,motes,seed,ch,hero:null,spin:0,t:Math.random()*10,geoms:[box]};
 }
 placeHero(c,gltf,id){
  const character=new HumanoidCharacter(gltf,{variant:MODELS[id].variant,height:1.86});
  const group=new THREE.Group();group.add(character.root);c.stage.add(group);c.hero=group;c.character=character;
  character.update('Idle',0);c.ready=performance.now();
 }
 disposeCase(c){c.scene.traverse(o=>{o.geometry?.dispose?.();const m=o.material;if(m)(Array.isArray(m)?m:[m]).forEach(x=>x.dispose?.());});}
 loop(now){
  if(!this.running)return;this.frame=requestAnimationFrame(this.loop);
  if(document.hidden||now-this.last<FRAME_MS)return;
  const dt=Math.min(.1,(now-(this.last||now))/1000);this.last=now;
  for(const c of this.cases.values()){
   if(!c.canvas.isConnected)continue;c.t+=dt;
   if(c.character){c.character.update('Idle',dt);const fade=Math.min(1,(now-c.ready)/600);c.hero.position.y=(1-fade)*-.35;c.hero.scale.setScalar(.92+.08*fade);
    // Gentle turntable sway, so the idle reads from both sides without turning away from the viewer.
    c.hero.rotation.y=Math.sin(c.t*.45)*.55;}
   c.stage.rotation.y=0;
   const p=c.motes.geometry.attributes.position;for(let i=0;i<c.seed.length;i++){const s=c.seed[i];s.y+=s.s*dt;if(s.y>c.ch)s.y=0;s.a+=dt*.2;p.array[i*3]=Math.cos(s.a)*s.r;p.array[i*3+1]=s.y;p.array[i*3+2]=Math.sin(s.a)*s.r;}p.needsUpdate=true;
   this.renderer.render(c.scene,c.camera);c.ctx.clearRect(0,0,W,H);c.ctx.drawImage(this.renderer.domElement,0,0,W,H);
  }
 }
}
