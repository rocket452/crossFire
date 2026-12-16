import * as THREE from './vendor/three.module.js';
// Procedural desert stone for the Mission 2 spires, mesas and sandstone ruins. A seamless canvas texture of layered
// strata, grain, pitting and hairline cracks is projected in world space (triplanar), so every box, whatever its size or
// instance scale, shows stone of the same density with strata that run level around the structure. No image assets.
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
export function desertStoneTexture({size=256,seed=11,contrast=1}={}){
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const g=canvas.getContext('2d'),rand=rng(seed);
 g.fillStyle='#bdbdbd';g.fillRect(0,0,size,size);
 // Strata: horizontal bands of uneven height and tone.
 for(let y=0;y<size;){const h=6+Math.floor(rand()*22),v=Math.floor(176+(rand()-.5)*60*contrast);g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(0,y,size,h);
  g.fillStyle=`rgba(0,0,0,${.16+rand()*.12})`;g.fillRect(0,y,size,1+Math.floor(rand()*2));y+=h;}
 // Grain and pitting (wrapped so the tile is seamless).
 const dot=(x,y,r,fill)=>{g.fillStyle=fill;for(const ox of [-size,0,size])for(const oy of [-size,0,size]){g.beginPath();g.arc(x+ox,y+oy,r,0,6.2832);g.fill();}};
 for(let i=0;i<2600;i++){const v=rand()<.5?0:255;dot(rand()*size,rand()*size,.4+rand()*1.1,`rgba(${v},${v},${v},${.05+rand()*.09})`);}
 for(let i=0;i<70;i++)dot(rand()*size,rand()*size,1.2+rand()*2.6,`rgba(0,0,0,${.14+rand()*.16})`);
 // Cracks: short jagged hairlines, mostly vertical.
 g.lineWidth=1;for(let i=0;i<16;i++){let x=rand()*size,y=rand()*size;g.strokeStyle=`rgba(40,28,18,${.35+rand()*.3})`;g.beginPath();g.moveTo(x,y);
  for(let k=0;k<5+Math.floor(rand()*5);k++){x+=(rand()-.5)*6;y+=3+rand()*8;g.lineTo(x,y);}g.stroke();}
 const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}
// A MeshStandardMaterial tinted `color` whose albedo is multiplied by the triplanar stone texture. `metersPerTile`
// sets the texture scale in world metres. Meant for axis-aligned instanced boxes (normals follow the world axes).
export function desertStoneMaterial(color,texture,{metersPerTile=7,strength=1,roughness=1}={}){
 const material=new THREE.MeshStandardMaterial({color,roughness,flatShading:true});
 if(!texture)return material;
 material.onBeforeCompile=shader=>{
  shader.uniforms.stoneMap={value:texture};shader.uniforms.stoneScale={value:1/metersPerTile};shader.uniforms.stoneStrength={value:strength};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vStoneP;varying vec3 vStoneN;')
   .replace('#include <project_vertex>',`#include <project_vertex>
   vec4 stoneW=vec4(transformed,1.0);
   #ifdef USE_INSTANCING
   stoneW=instanceMatrix*stoneW;
   #endif
   stoneW=modelMatrix*stoneW;vStoneP=stoneW.xyz;vStoneN=normalize(mat3(modelMatrix)*objectNormal);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D stoneMap;uniform float stoneScale;uniform float stoneStrength;varying vec3 vStoneP;varying vec3 vStoneN;')
   .replace('#include <map_fragment>',`#include <map_fragment>
   {vec3 w=pow(abs(vStoneN),vec3(4.0));w/=(w.x+w.y+w.z+1e-4);
    float sx=texture2D(stoneMap,vStoneP.zy*stoneScale).r,sy=texture2D(stoneMap,vStoneP.xz*stoneScale*1.3+0.37).r,sz=texture2D(stoneMap,vStoneP.xy*stoneScale).r;
    float stone=sx*w.x+sy*w.y+sz*w.z;
    // Wind-scoured base: slightly darker and dustier near the ground.
    float dust=smoothstep(0.0,5.0,vStoneP.y);
    diffuseColor.rgb*=mix(1.0,stone*1.15+0.08,stoneStrength)*mix(0.82,1.0,dust);}`);
 };
 material.customProgramCacheKey=()=>'desert-stone-'+metersPerTile;
 return material;
}

// Bake the playable map once. Broad planes stay on the collision box. Only the
// corners weather away, with shallow horizontal cuts between harder rock beds.
export function sandstoneMesh(solids){
 const positions=[],colors=[],uv=[],sides=[],decks=[];
 const bases=['#a44c38','#b75837','#bd6942'].map(c=>new THREE.Color(c));
 const rim=new THREE.Color('#ffd394'),sand=new THREE.Color('#e5a86a');
 const vertex=(p,c,u,v)=>{
  colors.push(c.r,c.g,c.b);uv.push(u,v);
  return positions.push(...p)/3-1;
 };
 for(let k=0;k<solids.length;k++){
  const s=solids[k];
  if(s.cap)continue; // Each interior wall is immediately followed by its flat roof.
  const floor=s.y-s.sy/2,top=floor+s.sy+(s.border?0:solids[k+1].sy);
  const rand=rng(413+k),base=bases[s.tone].clone().multiplyScalar(.92+rand()*.16);
  // Border colliders overlap by a metre to avoid seams during wall runs.
  const halfX=s.sx/2-(s.border&&s.sx>s.sz?.5:0);
  const halfZ=s.sz/2-(s.border&&s.sz>s.sx?.5:0);
  let dip=null;
  const ring=(y,inset=0)=>{
   const x=halfX-inset,z=halfZ-inset;
   const cut=()=>Math.min(x,z,s.border?1:1.35)*(.32+rand()*.68);
   return [[-x+cut(),-z],[x-cut(),-z],[x,-z+cut()],[x,z-cut()],
    [x-cut(),z],[-x+cut(),z],[-x,z-cut()],[-x,-z+cut()]].map(([a,b],i)=>[s.x+a,y+(dip?dip[Math.floor((i+1)/2)%4]:0),s.z+b]);
  };
  function lid(points,color,up){
   const first=positions.length/3;
   for(const p of points)vertex(p,color,p[0]/19,p[2]/19);
   for(let j=1;j<7;j++)decks.push(first,first+j+(up?1:0),first+j+(up?0:1));
  }
  let prev=ring(floor);
  if(floor>0)lid(prev,base.clone().multiplyScalar(.54),false);
  const course=(y,inset,lower,upper)=>{
   const next=ring(y,inset);
   for(let i=0;i<8;i++){
    const j=(i+1)%8,axis=i%4<2?0:2;
    const put=(p,c)=>vertex(p,c,p[axis]/21,p[1]/15);
    const a=put(prev[i],lower),b=put(next[i],upper),c=put(next[j],upper),d=put(prev[j],lower);
    sides.push(a,b,c,a,c,d);
   }
   prev=next;
  };
  let low=base.clone().multiplyScalar(.56);
  for(let y=floor+3+rand()*5;y<top-3;y+=5+rand()*6){
   dip=Array.from({length:4},()=>2.5*rand()-1.25);
   const high=base.clone().lerp(sand,.12+rand()*.46);
   course(y,0,low,high);
   low=base.clone().multiplyScalar(.5+rand()*.28);
   course(y+.18,.14,high,low);
   course(y+.45,0,low,base);
   dip=null;
  }
  if(!s.border){
   course(top-1.1,0,low,base.clone().lerp(sand,.55));
   course(top-.82,.13,base,low);
   course(top-.55,0,sand,rim);
  }
  course(top-.16,0,s.border?low:sand,rim);
  course(top,.16,rim,sand);
  lid(prev,sand,true);
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geo.setIndex(sides.concat(decks));geo.computeVertexNormals();
 geo.addGroup(0,sides.length,0);geo.addGroup(sides.length,decks.length,1);
 const material=map=>new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:1,flatShading:true});
 const mesh=new THREE.Mesh(geo,[material(mesaTexture(false)),material(mesaTexture(true))]);
 mesh.name='Mission 2 sandstone';mesh.castShadow=mesh.receiveShadow=true;
 return mesh;
}

// Periodic wind-scoured seams and mineral streaks. One texture lookup per fragment.
function mesaTexture(deck){
 const n=256,bytes=new Uint8Array(n*n*4),rand=rng(243);
 for(let x=0;x<n;x++){
  const u=x*Math.PI*2/n;
  const warp=.28*Math.sin(u)+.16*Math.sin(3*u)+.05*Math.sin(9*u);
  for(let y=0;y<n;y++){
   const v=y*Math.PI*2/n,t=v+warp*.32+.04*Math.sin(4*u+2*v);
   const grain=(rand()-.5)*23;
   const seam=Math.pow(Math.abs(Math.cos(6*t+.26*Math.sin(8*t))),26);
   const streak=Math.sin(13*u+Math.sin(v)+Math.sin(3*u))+Math.sin(29*u+v+Math.sin(7*u));
   const value=deck?228+8*Math.sin(3*u+4*v+Math.cos(5*v))+grain:
    216+grain+10*Math.sin(8*t)+7*Math.cos(27*t)+3*streak-27*seam;
   const i=(y*n+x)*4;
   bytes[i]=bytes[i+1]=bytes[i+2]=Math.min(255,value);bytes[i+3]=255;
  }
 }
 // Branching fractures, broken in places by lighter grains of sand.
 for(let i=0;i<(deck?14:29);i++){
  let x=rand()*n,y=rand()*n;
  const dx=(rand()-.5)*1.3,dy=deck?rand()-.5:1,len=12+rand()*63;
  for(let j=0;j<len;j++){
   x+=dx+(rand()-.5)*1.55;y+=dy;
   const k=4*((Math.floor(y+n)%n)*n+Math.floor(x+n)%n);
   const value=bytes[k]*(1-Math.sin(Math.PI*j/len)*(.12+rand()*.32));
   bytes[k]=bytes[k+1]=bytes[k+2]=value;
  }
 }
 const texture=new THREE.DataTexture(bytes,n,n);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;
 texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.generateMipmaps=texture.needsUpdate=true;
 return texture;
}
