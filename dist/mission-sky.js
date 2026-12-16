import * as THREE from './vendor/three.module.js';
// Painted dusk skybox for the missions: deep blue overhead, a magenta glow low in the west, stars, a moon and banks of
// lit cloud. It is drawn once into a canvas at load (upper hemisphere, rows = elevation 0..90 degrees, columns = azimuth)
// and the dome shader only samples it, so a frame costs one texture read per sky pixel, like the plain gradient it
// replaces. The bottom row is the fog colour, so the backdrop silhouettes still fade into the horizon without a seam.
export const MISSION_SKY=Object.freeze({
 width:1024,height:384,
 zenith:'#11143a',upper:'#252c63',lower:'#56689f',
 sunsetAzimuth:Math.atan2(-.5,-.8),   // matches the city lighting's low magenta glow
 moon:Object.freeze({azimuth:Math.atan2(.55,.7),elevation:.52,radius:9}),
 stars:340,clouds:150,seed:41
});
// Direction -> sky texture coordinate (u: azimuth, v: elevation, both 0..1). Shared by the shader and the tests.
export function skyUv(x,y,z){
 const len=Math.hypot(x,y,z)||1,elevation=Math.asin(Math.min(1,Math.max(0,y/len)));
 return {u:Math.atan2(z,x)/(Math.PI*2)+.5,v:elevation/(Math.PI/2)};
}
// Paint onto any 2D context (canvas top = zenith, bottom = horizon).
export function paintSky(ctx,horizon,{width:W,height:H,...S}=MISSION_SKY){
 const rand=mulberry(S.seed??MISSION_SKY.seed),cfg={...MISSION_SKY,...S};
 const col=a=>((a/(Math.PI*2)+.5)%1+1)%1*W,row=e=>H*(1-e/(Math.PI/2));
 const g=ctx.createLinearGradient(0,0,0,H);
 g.addColorStop(0,cfg.zenith);g.addColorStop(.45,cfg.upper);g.addColorStop(.86,cfg.lower);g.addColorStop(1,horizon);
 ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const wrap=(x,draw)=>{for(const dx of[-W,0,W])draw(x+dx);};
 // Sunset glow: a wide soft ellipse low in the west.
 const sx=col(cfg.sunsetAzimuth);
 wrap(sx,x=>{ctx.save();ctx.translate(x,H);ctx.scale(3.2,1);const r=ctx.createRadialGradient(0,0,0,0,0,H*.55);
  r.addColorStop(0,'rgba(196,96,150,.55)');r.addColorStop(.5,'rgba(140,70,140,.22)');r.addColorStop(1,'rgba(120,60,130,0)');
  ctx.fillStyle=r;ctx.fillRect(-H*.6,-H*.6,H*1.2,H*.6);ctx.restore();});
 // Stars, thinning towards the horizon haze.
 for(let i=0;i<cfg.stars;i++){const e=Math.PI/2*(.25+.6*Math.sqrt(rand())),x=rand()*W,y=row(e),a=(.25+rand()*.7)*Math.min(1,(e-.35)/.6);
  if(a<=0)continue;ctx.fillStyle=`rgba(230,236,255,${a.toFixed(3)})`;const s=rand()<.08?1.6:1;ctx.fillRect(x,y,s*(1/Math.max(.25,Math.cos(e))),s);}
 // Moon with a halo (stretched horizontally by 1/cos(elevation) so it is round on the dome).
 const m=cfg.moon,mx=col(m.azimuth),my=row(m.elevation),stretch=1/Math.cos(m.elevation);
 wrap(mx,x=>{ctx.save();ctx.translate(x,my);ctx.scale(stretch,1);
  const halo=ctx.createRadialGradient(0,0,m.radius*.8,0,0,m.radius*5);halo.addColorStop(0,'rgba(200,215,255,.35)');halo.addColorStop(1,'rgba(200,215,255,0)');
  ctx.fillStyle=halo;ctx.beginPath();ctx.arc(0,0,m.radius*5,0,Math.PI*2);ctx.fill();
  const disc=ctx.createRadialGradient(-m.radius*.3,-m.radius*.3,0,0,0,m.radius);disc.addColorStop(0,'#fbfaf0');disc.addColorStop(1,'#d9dcea');
  ctx.fillStyle=disc;ctx.beginPath();ctx.arc(0,0,m.radius,0,Math.PI*2);ctx.fill();ctx.restore();});
 // Cloud banks: soft stretched blobs, warm on the sunset side and cool elsewhere.
 for(let i=0;i<cfg.clouds;i++){
  const e=.06+Math.pow(rand(),1.6)*.62,az=rand()*Math.PI*2-Math.PI,x=col(az),y=row(e),w=(40+rand()*120)/Math.max(.3,Math.cos(e)),h=6+rand()*16;
  const warm=Math.max(0,Math.cos(az-cfg.sunsetAzimuth))*(1-e/.8);
  const [cr,cg,cb]=cfg.cloud||[105,112,165],r=Math.round(cr+warm*110),gg=Math.round(cg+warm*10),b=Math.round(cb+warm*5),a=(.22+rand()*.3)*(e<.12?e/.12:1);
  wrap(x,cx=>{ctx.save();ctx.translate(cx,y);ctx.scale(w/h,1);const blob=ctx.createRadialGradient(0,0,0,0,0,h);
   blob.addColorStop(0,`rgba(${r},${gg},${b},${a.toFixed(3)})`);blob.addColorStop(1,`rgba(${r},${gg},${b},0)`);
   ctx.fillStyle=blob;ctx.fillRect(-h,-h,h*2,h*2);ctx.restore();});
 }
}
// The dome material: a drop-in replacement for the city lighting's gradient sky.
export function missionSkyMaterial(horizon,palette={}){
 const canvas=document.createElement('canvas');canvas.width=MISSION_SKY.width;canvas.height=MISSION_SKY.height;
 paintSky(canvas.getContext('2d'),'#'+horizon.getHexString(),{...MISSION_SKY,...palette});
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=THREE.RepeatWrapping;
 map.generateMipmaps=false;map.minFilter=THREE.LinearFilter; // no mip seam where the azimuth wraps
 return new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,depthTest:false,
  uniforms:{map:{value:map},horizon:{value:horizon}},
  vertexShader:`varying vec3 ray; void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader:`varying vec3 ray; uniform sampler2D map; uniform vec3 horizon; void main(){
   vec3 d=normalize(ray);
   vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,0.,1.))/1.5707963);
   vec3 sky=texture2D(map,uv).rgb;
   gl_FragColor=vec4(mix(horizon,sky,smoothstep(0.,.05,d.y)),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 });
}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
