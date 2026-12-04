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
