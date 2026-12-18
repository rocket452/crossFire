import * as THREE from './vendor/three.module.js';
import {slashVertex,slashFragment} from './kage-attacks.js?v=merge-4';
// The dash leaves the same cut as the slash, but long and thin: layered ribbons that use the slash's glitch shader
// (white-hot edge, cyan body, violet halo, torn red/cyan slices) stretched straight along the path he ran. It follows
// the dash's code tear, opening with it and fading as it stitches shut.
const LAYERS=[['#7b5cff',.42,.9,1.1,0],['#46d6ff',.28,1.6,1.4,0],['#f2ffff',.1,2.2,2,1],['#ff2440',.22,.9,1.3,0],['#35f0ff',.22,.9,1.3,0]];
const hash=n=>{const x=Math.sin(n*127.1)*43758.5453;return x-Math.floor(x);};
export class KageDashCut {
 constructor(scene,segments=24){
  this.segments=segments;this.group=new THREE.Group();this.group.name='Kage dash cut';this.group.visible=false;scene.add(this.group);
  this.layers=LAYERS.map(([color,width,gain,tail,rim])=>{
   // Three rows per step (bottom edge, bright centre line, top edge) so the white-hot edge runs along the middle of the cut.
   const uvs=[],indices=[],positions=new Float32Array((segments+1)*3*3);
   for(let i=0;i<=segments;i++){const t=i/segments;uvs.push(t,0,t,1,t,0);if(i>0){const j=i*3;indices.push(j-3,j-2,j,j-2,j+1,j,j-2,j-1,j+1,j-1,j+2,j+1);}}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(positions,3));g.setAttribute('arcUv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);
   const mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:{color:{value:new THREE.Color(color)},sweep:{value:1.02},fade:{value:0},tail:{value:tail},rim:{value:rim},uStep:{value:0}},
    vertexShader:slashVertex,fragmentShader:slashFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false}));
   mesh.frustumCulled=false;mesh.renderOrder=6;this.group.add(mesh);return{mesh,width,gain,positions};
  });
  this.up=new THREE.Vector3();this.axis=new THREE.Vector3();this.side=new THREE.Vector3();this.p=new THREE.Vector3();
 }
 hide(){this.group.visible=false;}
 // a to b is the cut; open is the tear's 0..1 openness; time drives the glitch steps.
 set(a,b,open,time){
  if(open<=.01){this.group.visible=false;return;}
  this.group.visible=true;const p=this.p,step=Math.floor(time*24),phase=Math.floor(time*30);
  // Build a blade plane perpendicular to the dash, including vertical strikes.
  const axis=this.axis.subVectors(b,a).normalize(),up=this.up.set(0,1,0);
  if(Math.abs(axis.y)>.96)up.set(1,0,0);
  const side=this.side.crossVectors(axis,up).normalize();
  up.crossVectors(side,axis);
  for(const [n,layer] of this.layers.entries()){
   const u=layer.mesh.material.uniforms,w=layer.width*(.35+.65*open);
   // The red and cyan layers flicker like the slash's torn slices.
   const flicker=n>=3?(hash(phase+n*9)<.78?1.2:.25):1;
   u.fade.value=open*layer.gain*flicker;u.uStep.value=step;
   const pos=layer.positions;
   for(let i=0;i<=this.segments;i++){const t=i/this.segments,taper=Math.sin(Math.PI*Math.min(1,t*.9+.05))*.85+.15;p.lerpVectors(a,b,t);
    const roll=.72*Math.sin(t*5.4+open*1.4);
    const r=w*taper*(1+.68*Math.pow(Math.max(0,1-Math.abs(t-open)*6),2));
    const x=r*(up.x+side.x*roll),y=r*(up.y+side.y*roll),z=r*(up.z+side.z*roll);
    if(n>=3)p.addScaledVector(side,(n===3?1:-1)*.13*open*taper);
    pos[i*9]=p.x-x;pos[i*9+1]=p.y-y;pos[i*9+2]=p.z-z;
    pos[i*9+3]=p.x;pos[i*9+4]=p.y;pos[i*9+5]=p.z;
    pos[i*9+6]=p.x+x;pos[i*9+7]=p.y+y;pos[i*9+8]=p.z+z;}
   layer.mesh.geometry.attributes.position.needsUpdate=true;
  }
 }
}
