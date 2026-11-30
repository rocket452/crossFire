import * as THREE from './vendor/three.module.js';

// The digital layer of Kage's slash. Everything is built from things a screen is made of: grid-snapped pixel blocks that
// pop in along the cut and flicker out in steps, falling data columns, glitching hex/binary glyphs that face the camera,
// and a bright scan bar riding the blade. All of it lives in the slash's local space (it rides with Kage) and is pooled.
export const KAGE_SLASH_DIGITAL=Object.freeze({
 grid:.16,steps:30,
 blocks:{pool:420,perStep:[2,3],rows:[0],rowGap:.2,life:[.28,.7],sizes:[.11,.17,.26],headBand:.07},
 rain:{pool:110,perStep:1.2,life:[.35,.7],speed:[3,7],width:.035,height:[.4,1.5]},
 glyphs:{pool:46,perStep:.8,life:[.25,.6],size:[.3,.5]},
 colors:['#3fe6ff','#3fe6ff','#ff2440','#8a5cff','#e9ffff']
});
const hash=n=>{const x=Math.sin(n*12.9898+4.1414)*43758.5453;return x-Math.floor(x);};
const range=([a,b],r)=>a+(b-a)*r;
const GLYPHS=['0','1','F','7','A','#','<','>'];

function glyphTexture(){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,256,128);ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 54px monospace';
 GLYPHS.forEach((g,i)=>ctx.fillText(g,(i%4)*64+32,Math.floor(i/4)*64+34));
 const texture=new THREE.CanvasTexture(canvas);texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;return texture;
}

export class KageSlashDigital {
 constructor(parent,config=KAGE_SLASH_DIGITAL){
  this.config=config;this.group=new THREE.Group();this.group.name='Kage digital slash';parent.add(this.group);
  const add=(geometry,material,count)=>{const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.frustumCulled=false;mesh.count=0;mesh.renderOrder=7;this.group.add(mesh);return mesh;};
  const basic=extra=>new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,...extra});
  this.blockMesh=add(new THREE.BoxGeometry(1,1,1),basic({}),config.blocks.pool);
  this.rainMesh=add(new THREE.BoxGeometry(1,1,1),basic({}),config.rain.pool);
  // Glyph quads: one atlas texture, each instance picks a cell.
  this.glyphIds=new THREE.InstancedBufferAttribute(new Float32Array(config.glyphs.pool),1);
  const quad=new THREE.PlaneGeometry(1,1);quad.setAttribute('aGlyph',this.glyphIds);
  this.glyphMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide,
   uniforms:{map:{value:glyphTexture()},alpha:{value:1}},
   vertexShader:`attribute float aGlyph;varying vec2 vUv;varying vec3 vColor;void main(){vUv=(uv+vec2(mod(aGlyph,4.),1.-floor(aGlyph/4.)-0.))/vec2(4.,2.);vColor=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform sampler2D map;uniform float alpha;varying vec2 vUv;varying vec3 vColor;void main(){float a=texture2D(map,vUv).r;if(a<.35)discard;gl_FragColor=vec4(vColor*a*alpha,1.);}`});
  this.glyphMesh=add(quad,this.glyphMaterial,config.glyphs.pool);
  this.glyphMesh.setColorAt(0,new THREE.Color());
  this.palette=config.colors.map(c=>new THREE.Color(c));
  this.dummy=new THREE.Object3D();this.color=new THREE.Color();this.q=new THREE.Quaternion();this.wq=new THREE.Quaternion();
  this.reset();
 }
 reset(){this.blocks=[];this.rain=[];this.glyphs=[];this.lastHead=0;this.lastProgress=1;this.carry={rain:0,glyph:0};this.live=false;this.blockMesh.count=this.rainMesh.count=this.glyphMesh.count=0;}
 clear(){if(this.live)this.reset();}
 pick(i){return this.palette[i%this.palette.length];}
 // Position on the crescent in the slash's local space (matches the ribbon: x=sin a r, y=.32 x, z=cos a r).
 arcPoint(fraction,radius,offset=0){const a=THREE.MathUtils.lerp(-1,1,fraction),r=radius+offset;return new THREE.Vector3(Math.sin(a)*r,.32*Math.sin(a)*r,Math.cos(a)*r);}
 snap(p){const g=this.config.grid;p.x=Math.round(p.x/g)*g;p.y=Math.round(p.y/g)*g;p.z=Math.round(p.z/g)*g;return p;}
 spawn(from,to,radius,step){
  const B=this.config.blocks,steps=Math.max(1,Math.ceil((to-from)*52));
  for(let s=0;s<steps;s++){
   const f=from+(to-from)*(s+.5)/steps;
   for(let n=0,count=Math.round(range(B.perStep,Math.random()));n<count;n++){
    if(this.blocks.length>=B.pool)this.blocks.shift();
    // Chunks of code break off the lips of the tear (the lips are +-0.86 m high at the middle of the cut).
    const side=Math.random()<.5?-1:1,p=this.snap(this.arcPoint(f,radius,(Math.random()-.5)*.4));
    p.y+=side*Math.sin(Math.PI*f)*.86+(Math.random()-.5)*.25;
    const near=Math.abs(f-to)<B.headBand,life=range(B.life,Math.random());
    this.blocks.push({p,size:B.sizes[Math.floor(Math.random()*B.sizes.length)]*(near?1.25:1),life,max:life,seed:Math.random()*100,color:near&&Math.random()<.7?this.palette[4]:this.pick(Math.floor(Math.random()*5)),flicker:.18+Math.random()*.3,drift:new THREE.Vector3((Math.random()-.5)*.6,(Math.random()-.3)*.9,(Math.random()-.5)*.6)});
   }
   if(Math.random()<this.config.rain.perStep/3){
    if(this.rain.length>=this.config.rain.pool)this.rain.shift();
    const R=this.config.rain,life=range(R.life,Math.random()),p=this.snap(this.arcPoint(f,radius,(Math.random()-.5)*.5));p.y+=Math.sin(Math.PI*f)*.86*(Math.random()<.5?1:-1)*Math.random();
    this.rain.push({p,h:range(R.height,Math.random()),speed:range(R.speed,Math.random()),life,max:life,color:Math.random()<.6?this.palette[0]:this.palette[4],seed:Math.random()*100});
   }
   if(Math.random()<this.config.glyphs.perStep/3){
    const G=this.config.glyphs;if(this.glyphs.length>=G.pool)this.glyphs.shift();
    const life=range(G.life,Math.random());
    // Digits spill out of the tear toward the viewer's side.
    this.glyphs.push({p:this.arcPoint(f,radius,-.2-Math.random()*.9).add(new THREE.Vector3((Math.random()-.5)*.3,(Math.random()-.5)*1.4*Math.sin(Math.PI*f),0)),size:range(G.size,Math.random()),life,max:life,seed:Math.random()*100,color:Math.random()<.5?this.palette[0]:Math.random()<.5?this.palette[2]:this.palette[4]});
   }
  }
 }
 // head: how far the blade has swept (0..1); fade: the slash's overall opacity; camera/parent give the billboard facing.
 update(dt,{head=0,progress=0,fade=1,time=0,radius=3,camera=null,active=false}={}){
  const B=this.config.blocks,step=Math.floor(time*this.config.steps);
  if(progress<this.lastProgress-1e-6){this.blocks.length=this.rain.length=this.glyphs.length=0;this.lastHead=0;}
  this.lastProgress=progress;
  if(active&&head>this.lastHead+1e-4){this.spawn(Math.max(0,this.lastHead),Math.min(1,head),radius,step);this.lastHead=Math.min(1,head);this.live=true;}
  // Blocks: flicker in steps, jitter sideways in steps, shrink away at the end of their life.
  let n=0;
  this.blocks=this.blocks.filter(b=>(b.life-=dt)>0);
  for(const b of this.blocks){
   const t=b.life/b.max;if(hash(step*1.3+b.seed)<b.flicker)continue;
   const j=Math.floor(hash(step*2.1+b.seed)*3)-1,age=1-t;
   this.dummy.position.copy(b.p).addScaledVector(b.drift,Math.floor(age*6)/6).add(new THREE.Vector3(j*this.config.grid,0,j*this.config.grid*.5));
   this.dummy.quaternion.identity();const s=b.size*(t<.3?t/.3:1);this.dummy.scale.set(s,s,s);this.dummy.updateMatrix();
   this.blockMesh.setMatrixAt(n,this.dummy.matrix);this.blockMesh.setColorAt(n,this.color.copy(b.color).multiplyScalar(.45+.55*Math.min(1,t*2)*fade));n++;
  }
  this.blockMesh.count=n;this.blockMesh.instanceMatrix.needsUpdate=true;if(this.blockMesh.instanceColor)this.blockMesh.instanceColor.needsUpdate=true;
  // Data columns fall in stepped jumps.
  n=0;this.rain=this.rain.filter(r=>(r.life-=dt)>0);
  const Rr=this.config.rain;
  for(const r of this.rain){
   const t=r.life/r.max,age=1-t,drop=Math.floor(age*8)/8*r.speed*r.max;
   this.dummy.position.set(r.p.x,r.p.y-drop-r.h*.5,r.p.z);this.dummy.quaternion.identity();this.dummy.scale.set(Rr.width,r.h*(.4+.6*t),Rr.width);this.dummy.updateMatrix();
   this.rainMesh.setMatrixAt(n,this.dummy.matrix);this.rainMesh.setColorAt(n,this.color.copy(r.color).multiplyScalar(.35+.65*t*fade));n++;
  }
  this.rainMesh.count=n;this.rainMesh.instanceMatrix.needsUpdate=true;if(this.rainMesh.instanceColor)this.rainMesh.instanceColor.needsUpdate=true;
  // Glyphs face the camera and swap symbol every few frames.
  n=0;this.glyphs=this.glyphs.filter(g=>(g.life-=dt)>0);
  if(camera){this.group.parent.getWorldQuaternion(this.wq).invert();this.q.copy(this.wq).multiply(camera.quaternion);}
  for(const g of this.glyphs){
   const t=g.life/g.max;if(hash(step*.9+g.seed)<.2)continue;
   this.dummy.position.copy(g.p);this.dummy.quaternion.copy(this.q);const s=g.size*(t<.25?t/.25:1);this.dummy.scale.set(s,s,s);this.dummy.updateMatrix();
   this.glyphMesh.setMatrixAt(n,this.dummy.matrix);this.glyphMesh.setColorAt(n,this.color.copy(g.color).multiplyScalar(.5+.5*t));
   this.glyphIds.setX(n,Math.floor(hash(Math.floor(time*12)+g.seed*3)*GLYPHS.length));n++;
  }
  this.glyphMesh.count=n;this.glyphMesh.instanceMatrix.needsUpdate=true;if(this.glyphMesh.instanceColor)this.glyphMesh.instanceColor.needsUpdate=true;this.glyphIds.needsUpdate=true;
  this.live=this.blocks.length+this.rain.length+this.glyphs.length>0||active;
 }
 diagnostics(){return{blocks:this.blocks.length,rain:this.rain.length,glyphs:this.glyphs.length};}
}
