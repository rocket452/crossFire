import * as THREE from './vendor/three.module.js';
// ASTRA MK-II: the Astra Ronin's purpose-built low-poly armour, hand-authored as faceted solids around the combat
// rig's joints (rest frame: facing +z, y up, model units; the sword arm is +x). Every piece is rigid on one joint, so
// the existing animation, IK, flight and wreck code drive it unchanged.
//
// Shape language: a few large, deliberate planes; one armour thickness; strong colour blocking.
//  - Head: a compact dark-navy kabuto with a jutting faceplate, two slanted red eyes, one bold gold V-crest and a
//    white flared neck guard.
//  - Torso: a broad white chest wedge with a keel, crimson yoke and a single gold chest V; a separate navy abdomen in
//    two bands; a crimson high collar; a crimson mantle across the shoulders where the cape hangs.
//  - Waist: navy pelvis, crimson sash with a gold buckle, a pointed crimson front fauld; white tassets on the hips.
//  - Shoulders: a large white pauldron shell swept up at its outer edge over a crimson sode plate edged in gold.
//  - Arms: navy upper arm and elbow, white tapered gauntlet with a crimson cuff, navy fist.
//  - Legs: white faceted thigh, a pointed crimson knee plate, an angular white shin guard (navy calf), crimson
//    ankle cuff, large white armoured feet with crimson toe caps and navy soles.
export const ASTRA_DESIGN=Object.freeze({
 // Painted in the SIEGE WALKER's scheme (the slot names keep the original lacquer roles): light gunmetal plates,
 // dark gunmetal second plates, orange trim and lights, slate undersuit.
 colors:{white:['#7d858b',0],silver:['#a0a7ad',0],crimson:['#3e454b',.05],gold:['#f0922a',.7],navy:['#22272c',0],black:['#15171d',0],eyes:['#ff6b17',1.15],jewel:['#ff7a1a',.6]},
});
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

// ---- solid builders (all return lists of triangles [a,b,c]; winding is fixed per piece afterwards)
// A ring of points at height y around (cx,cz) from a closed 2D outline [[x,z],...] (counter-clockwise from above).
const ring=(y,outline,cx=0,cz=0)=>outline.map(([x,z])=>V(cx+x,y,cz+z));
// Rings joined into a faceted solid; caps close the first and last ring.
function loft(rings,{start=true,end=true}={}){
 const f=[],n=rings[0].length;
 for(let r=0;r+1<rings.length;r++)for(let i=0;i<n;i++){const a=rings[r][i],b=rings[r][(i+1)%n],c=rings[r+1][(i+1)%n],d=rings[r+1][i];f.push([a,b,c],[a,c,d]);}
 const cap=points=>{const c=points.reduce((s,p)=>s.add(p),V()).multiplyScalar(1/points.length);for(let i=0;i<points.length;i++)f.push([c,points[i],points[(i+1)%points.length]]);};
 if(start)cap(rings[0]);if(end)cap(rings.at(-1));return f;
}
// A deformed box from its 8 corners: bottom 4 then top 4, each counter-clockwise.
function hexa(c){const [a,b,cc,d,e,g,h,k]=c,q=(p,r,s,t)=>[[p,r,s],[p,s,t]];return[...q(a,b,cc,d),...q(e,g,h,k),...q(a,b,g,e),...q(b,cc,h,g),...q(cc,d,k,h),...q(d,a,e,k)];}
// A flat polygon (convex, in order) extruded by `thick` along `normal`.
function slab(points,normal,thick){const n=normal.clone().normalize().multiplyScalar(thick/2),f=points.map(p=>p.clone().add(n)),b=points.map(p=>p.clone().sub(n)),out=[];
 for(let i=1;i+1<points.length;i++)out.push([f[0],f[i],f[i+1]],[b[0],b[i+1],b[i]]);
 for(let i=0;i<points.length;i++){const j=(i+1)%points.length;out.push([f[i],b[i],b[j]],[f[i],b[j],f[j]]);}return out;}
// A tapered bar from a to b (width w0 -> w1, thickness t), flat across `normal`.
function bar(a,b,w0,w1,t,normal){const dir=b.clone().sub(a).normalize(),side=V().crossVectors(dir,normal).normalize();
 return slab([a.clone().addScaledVector(side,-w0/2),b.clone().addScaledVector(side,-w1/2),b.clone().addScaledVector(side,w1/2),a.clone().addScaledVector(side,w0/2)],normal,t);}
// Regular n-gon outline (radius rx, rz), first vertex at `phase` rad from +z.
const ngon=(n,rx,rz=rx,phase=0)=>Array.from({length:n},(_,i)=>{const a=phase+i/n*Math.PI*2;return[Math.sin(a)*rx,Math.cos(a)*rz];});
// Torso-style outline: front keel k, front f, half-width w, back b (b < 0).
const chestOutline=(w,f,k,b)=>[[0,k],[.58*w,f],[w,.3*f],[.94*w,.55*b],[.5*w,b],[0,1.04*b],[-.5*w,b],[-.94*w,.55*b],[-w,.3*f],[-.58*w,f]];
// Shin/forearm style outline: a hexagon with a front keel.
const guardOutline=(w,f,k,b)=>[[0,k],[w*.8,f],[w,f*.1],[w*.7,b],[-w*.7,b],[-w,f*.1],[-w*.8,f]];

export function designAstra(R,config=ASTRA_DESIGN){
 const C=config.colors,tris=[];
 // A piece: its faces are wound outward from its own centre; colour is a pair or fn(centroid, normal) -> pair.
 const piece=(joint,faces,color)=>{
  const centre=V();let count=0;for(const f of faces)for(const p of f){centre.add(p);count++;}centre.multiplyScalar(1/count);
  const e1=V(),e2=V(),n=V(),c=V();
  for(const f of faces){let p=[f[0].clone(),f[1].clone(),f[2].clone()];n.crossVectors(e1.subVectors(p[1],p[0]),e2.subVectors(p[2],p[0]));if(n.lengthSq()<1e-12)continue;
   c.copy(p[0]).add(p[1]).add(p[2]).divideScalar(3);if(n.dot(c.clone().sub(centre))<0){p=[p[0],p[2],p[1]];n.negate();}n.normalize();
   const [hex,glow]=typeof color==='function'?color(c,n):color;tris.push({joint,p,hex,glow});}
 };
 const H=R.head,T=R.torso,P=R.hips;
 // ================= HEAD
 {const cx=H.x,cz=H.z+.02,y0=H.y-.3,first=tris.length;
  piece('head',loft([ring(y0,ngon(8,.6,.62,Math.PI/8),cx,cz),ring(y0+.62,ngon(8,.74,.74,Math.PI/8),cx,cz),ring(y0+1.08,ngon(8,.6,.64,Math.PI/8),cx,cz),ring(y0+1.34,ngon(8,.26,.44,Math.PI/8),cx,cz-.04)]),C.navy);
  // Faceplate: a jutting dark mask with a pointed chin.
  const fz=cz+.6;piece('head',hexa([V(cx-.2,y0-.12,fz-.32),V(cx+.2,y0-.12,fz-.32),V(cx+.16,y0-.06,fz+.14),V(cx-.16,y0-.06,fz+.14),
   V(cx-.5,y0+.78,fz-.2),V(cx+.5,y0+.78,fz-.2),V(cx+.42,y0+.7,fz+.22),V(cx-.42,y0+.7,fz+.22)]),C.black);
  // Eyes: two slanted red slits.
  for(const s of [-1,1])piece('head',bar(V(cx+s*.07,y0+.44,fz+.18),V(cx+s*.42,y0+.57,fz+.12),.15,.09,.07,V(0,.15,1)),C.eyes);
  // Brow band (white) across the helmet front, and the crest root jewel.
  piece('head',hexa([V(cx-.62,y0+.74,cz+.42),V(cx+.62,y0+.74,cz+.42),V(cx+.5,y0+.74,cz+.78),V(cx-.5,y0+.74,cz+.78),V(cx-.6,y0+.92,cz+.38),V(cx+.6,y0+.92,cz+.38),V(cx+.46,y0+.92,cz+.7),V(cx-.46,y0+.92,cz+.7)]),C.white);
  piece('head',slab([V(cx,y0+.72,cz+.82),V(cx+.15,y0+.9,cz+.8),V(cx,y0+1.1,cz+.74),V(cx-.15,y0+.9,cz+.8)],V(0,0,1),.12),C.jewel);
  // The V-crest: one bold gold chevron, thick enough to read from across the city.
  for(const s of [-1,1])piece('head',bar(V(cx+s*.06,y0+.9,cz+.8),V(cx+s*1.2,y0+2.25,cz+.42),.36,.08,.13,V(0,.3,1).normalize()),C.gold);
  // Fukigaeshi: two white flaps turned out at the helmet's front corners.
  for(const sgn of [-1,1])piece('head',slab([V(cx+sgn*.56,y0+.2,cz+.42),V(cx+sgn*.66,y0+.86,cz+.4),V(cx+sgn*1.0,y0+.78,cz+.16),V(cx+sgn*.92,y0+.12,cz+.2)],V(sgn*.5,0,1).normalize(),.1),C.white);
  // Neck guard: three white plates flaring out and down around the back.
  for(const a of [-1.15,0,1.15]){const d=V(Math.sin(a+Math.PI),0,Math.cos(a+Math.PI)),side=V(d.z,0,-d.x),top=V(cx,y0+.42,cz).addScaledVector(d,.66),bottom=V(cx,y0-.18,cz).addScaledVector(d,1.02);
   piece('head',slab([top.clone().addScaledVector(side,-.4),top.clone().addScaledVector(side,.4),bottom.clone().addScaledVector(side,.5),bottom.clone().addScaledVector(side,-.5)],d.clone().multiplyScalar(-1).setY(.55),.1),C.white);}
  const pivot=V(cx,y0,cz);for(let i=first;i<tris.length;i++)for(const p of tris[i].p)p.sub(pivot).multiplyScalar(1.15).add(pivot);
 }
 // ================= TORSO
 {const y=T.y,cz=T.z;
  // Chest wedge: narrow over the abdomen, broad at the pectorals, closing in under the collar. White, crimson yoke.
  const rings=[ring(y+.5,chestOutline(1.05,.66,.8,-.58),0,cz),ring(y+1.32,chestOutline(1.5,.92,1.12,-.74),0,cz),ring(y+1.98,chestOutline(1.42,.84,.96,-.7),0,cz),ring(y+2.28,chestOutline(.98,.52,.56,-.56),0,cz)];
  piece('torso',loft(rings),(c,n)=>c.y>y+2.02&&n.z>-.2?C.crimson:C.white);
  // Gold chest V just proud of the chest.
  for(const s of [-1,1])piece('torso',bar(V(s*1.05,y+1.92,cz+.86),V(s*.05,y+1.02,cz+1.08),.16,.13,.06,V(0,.12,1).normalize()),C.gold);
  // Abdomen: two navy bands, clearly set in from the chest.
  piece('torso',loft([ring(y-.2,chestOutline(.8,.48,.56,-.46),0,cz),ring(y+.18,chestOutline(.86,.52,.6,-.48),0,cz)]),C.navy);
  piece('torso',loft([ring(y+.22,chestOutline(.9,.55,.64,-.5),0,cz),ring(y+.55,chestOutline(.98,.6,.7,-.54),0,cz)]),C.navy);
  // Crimson high collar: back and two side wings standing up round the neck.
  piece('torso',hexa([V(-.82,y+2.2,cz-.62),V(.82,y+2.2,cz-.62),V(.82,y+2.2,cz-.42),V(-.82,y+2.2,cz-.42),V(-1.0,y+2.78,cz-.86),V(1.0,y+2.78,cz-.86),V(1.0,y+2.78,cz-.68),V(-1.0,y+2.78,cz-.68)]),C.crimson);
  for(const s of [-1,1])piece('torso',hexa([V(s*.74,y+2.2,cz-.5),V(s*.92,y+2.2,cz-.5),V(s*.92,y+2.2,cz+.32),V(s*.74,y+2.2,cz+.32),V(s*.96,y+2.66,cz-.6),V(s*1.14,y+2.66,cz-.6),V(s*1.1,y+2.56,cz+.12),V(s*.92,y+2.56,cz+.12)]),C.crimson);
  // Crimson mantle across the shoulders and upper back; the cape hangs from its lower edge.
  piece('torso',hexa([V(-1.5,y+1.6,cz-.78),V(1.5,y+1.6,cz-.78),V(1.5,y+1.6,cz-.6),V(-1.5,y+1.6,cz-.6),V(-1.32,y+2.3,cz-.78),V(1.32,y+2.3,cz-.78),V(1.32,y+2.3,cz-.48),V(-1.32,y+2.3,cz-.48)]),C.crimson);
 }
 // ================= WAIST
 {const y=P.y,cz=P.z;
  piece('hips',loft([ring(y-.42,chestOutline(.9,.5,.58,-.5),0,cz),ring(y+.25,chestOutline(.96,.56,.64,-.54),0,cz),ring(y+.62,chestOutline(.86,.52,.6,-.5),0,cz)]),C.navy);
  // Crimson sash with a gold buckle.
  piece('hips',loft([ring(y+.3,chestOutline(1.02,.62,.7,-.6),0,cz),ring(y+.58,chestOutline(1.0,.6,.68,-.58),0,cz)]),C.crimson);
  piece('hips',slab([V(-.2,y+.28,cz+.73),V(.2,y+.28,cz+.73),V(.24,y+.6,cz+.71),V(-.24,y+.6,cz+.71)],V(0,0,1),.1),C.gold);
  // Front fauld: a pointed crimson apron; a navy one behind (under the cape).
  piece('hips',slab([V(-.5,y+.26,cz+.66),V(.5,y+.26,cz+.66),V(.34,y-.92,cz+.74),V(0,y-1.2,cz+.76),V(-.34,y-.92,cz+.74)],V(0,.05,1),.12),C.crimson);
  piece('hips',slab([V(-.62,y+.26,cz-.6),V(.62,y+.26,cz-.6),V(.4,y-.82,cz-.68),V(-.4,y-.82,cz-.68)],V(0,0,-1),.12),C.navy);
 }
 // ================= SIDES
 for(const [side,s] of [['left',-1],['right',1]]){
  const L=side+'-';
  // Tassets: a large white plate on each hip, angled out, with a crimson lower band.
  {const k=R[L+'skirt'],x=k.x+s*.42,top=k.y+.42,bot=k.y-1.0;
   piece(L+'skirt',hexa([V(x+s*.0,bot,k.z-.62),V(x+s*.0,bot,k.z+.62),V(x+s*.14,bot,k.z+.62),V(x+s*.14,bot,k.z-.62),V(x-s*.34,top,k.z-.5),V(x-s*.34,top,k.z+.5),V(x-s*.2,top,k.z+.5),V(x-s*.2,top,k.z-.5)].map(p=>p.clone())),(c)=>c.y<bot+.32?C.crimson:C.white);}
  // Pauldron: three large plates. A white shell whose top slopes out and sweeps up at the outer edge, a silver lame
  // under it, and a crimson sode hanging on the outside, edged in gold.
  {const a=R[L+'upper-arm'],cz=a.z,ix=a.x-s*.42,ox=a.x+s*1.02,X=v=>v;
   const shell=hexa([V(ix,a.y-.02,cz-.78),V(ix,a.y-.02,cz+.82),V(ox+s*.1,a.y-.3,cz+.86),V(ox+s*.1,a.y-.3,cz-.82),
    V(ix+s*.06,a.y+.5,cz-.66),V(ix+s*.06,a.y+.5,cz+.7),V(ox,a.y+.86,cz+.6),V(ox,a.y+.86,cz-.56)].map(X));
   piece(L+'upper-arm',shell,C.white);
   piece(L+'upper-arm',hexa([V(ix+s*.2,a.y-.5,cz-.66),V(ix+s*.2,a.y-.5,cz+.7),V(ox+s*.2,a.y-.72,cz+.72),V(ox+s*.2,a.y-.72,cz-.68),
    V(ix+s*.12,a.y-.02,cz-.7),V(ix+s*.12,a.y-.02,cz+.74),V(ox+s*.12,a.y-.28,cz+.78),V(ox+s*.12,a.y-.28,cz-.74)]),C.silver);
   const sx=ox+s*.26;piece(L+'upper-arm',slab([V(sx,a.y-.26,cz-.72),V(sx,a.y-.26,cz+.76),V(sx+s*.22,a.y-1.3,cz+.66),V(sx+s*.22,a.y-1.3,cz-.62)],V(s,-.18,0),.13),C.crimson);
   piece(L+'upper-arm',bar(V(sx+s*.24,a.y-1.32,cz-.62),V(sx+s*.24,a.y-1.32,cz+.66),.15,.15,.15,V(s,-.18,0)),C.gold);
   // Upper arm: navy hex column under the shell.
   piece(L+'upper-arm',loft([ring(R[L+'lower-arm'].y+.18,ngon(6,.34,.34),a.x,cz),ring(a.y-.1,ngon(6,.4,.4),a.x,cz)]),C.navy);}
  // Elbow and gauntlet.
  {const e=R[L+'lower-arm'],w=R[L+'wrist'],len=e.y-w.y;
   piece(L+'lower-arm',loft([ring(e.y-.3,ngon(8,.33,.33,Math.PI/8),e.x,e.z),ring(e.y,ngon(8,.42,.42,Math.PI/8),e.x,e.z),ring(e.y+.3,ngon(8,.33,.33,Math.PI/8),e.x,e.z)]),C.navy);
   const g=(k,r)=>ring(e.y-.2-k*(len-.25),guardOutline(r,r*.9,r*1.15,-r*.85).map(([x,z])=>[x*s,z]),e.x+s*.04,e.z);
   piece(L+'lower-arm',loft([g(0,.42),g(.45,.54),g(.86,.44)]),(c,n)=>n.x*s<-.55?C.silver:C.white);
   piece(L+'lower-arm',loft([ring(w.y+.36,ngon(7,.49,.49),e.x+s*.04,e.z),ring(w.y+.14,ngon(7,.47,.47),e.x+s*.04,e.z)]),C.crimson);}
  {const h=R[L+'hand'];piece(L+'hand',hexa([V(h.x-.26,h.y-.55,h.z-.26),V(h.x+.26,h.y-.55,h.z-.26),V(h.x+.26,h.y-.55,h.z+.32),V(h.x-.26,h.y-.55,h.z+.32),V(h.x-.24,h.y+.02,h.z-.24),V(h.x+.24,h.y+.02,h.z-.24),V(h.x+.24,h.y+.02,h.z+.26),V(h.x-.24,h.y+.02,h.z+.26)]),C.navy);}
  // Thigh.
  {const t=R[L+'upper-leg'],k=R[L+'lower-leg'],len=t.y-k.y,o=(f,w)=>guardOutline(w,w*.95,w*1.12,-w*.9);
   piece(L+'upper-leg',loft([ring(t.y-.05,o(0,.68),t.x,t.z),ring(t.y-len*.45,o(0,.76),t.x,t.z+.02),ring(k.y+.32,o(0,.58),t.x,t.z)]),(c,n)=>n.z<-.45?C.navy:C.white);}
  // Knee plate, shin guard, ankle cuff.
  {const k=R[L+'lower-leg'],a=R[L+'ankle'],len=k.y-a.y;
   piece(L+'lower-leg',hexa([V(k.x-.34,k.y-.42,k.z+.34),V(k.x+.34,k.y-.42,k.z+.34),V(k.x+.22,k.y-.36,k.z+.86),V(k.x-.22,k.y-.36,k.z+.86),V(k.x-.36,k.y+.34,k.z+.3),V(k.x+.36,k.y+.34,k.z+.3),V(k.x+.12,k.y+.52,k.z+.78),V(k.x-.12,k.y+.52,k.z+.78)]),C.crimson);
   piece(L+'lower-leg',bar(V(k.x,k.y-.4,k.z+.9),V(k.x,k.y+.5,k.z+.82),.14,.06,.06,V(0,.1,1).normalize()),C.gold);
   const sh=(f,w,kk,b)=>guardOutline(w,f,kk,b);
   piece(L+'lower-leg',loft([ring(k.y-.3,sh(.66,.72,.86,-.54),k.x,k.z),ring(k.y-len*.42,sh(.68,.7,.84,-.6),k.x,k.z),ring(a.y+.28,sh(.48,.5,.6,-.44),k.x,k.z)]),(c,n)=>n.z<-.4?C.navy:C.white);
   piece(L+'lower-leg',loft([ring(a.y+.32,ngon(7,.54,.54),k.x,k.z),ring(a.y+.08,ngon(7,.52,.52),k.x,k.z)]),C.crimson);}
  // Foot: a long armoured wedge (white over a navy sole) with a crimson toe cap.
  {const f=R[L+'foot'],x=f.x;
   piece(L+'foot',hexa([V(x-.44,0,f.z-.62),V(x+.44,0,f.z-.62),V(x+.5,0,f.z+.78),V(x-.5,0,f.z+.78),V(x-.38,f.y+.1,f.z-.5),V(x+.38,f.y+.1,f.z-.5),V(x+.44,.62,f.z+.62),V(x-.44,.62,f.z+.62)]),(c,n)=>n.y<-.7?C.navy:C.white);
   piece(L+'foot',hexa([V(x-.5,0,f.z+.78),V(x+.5,0,f.z+.78),V(x+.38,0,f.z+1.62),V(x-.38,0,f.z+1.62),V(x-.44,.62,f.z+.74),V(x+.44,.62,f.z+.74),V(x+.3,.34,f.z+1.56),V(x-.3,.34,f.z+1.56)]),(c,n)=>n.y<-.7?C.navy:C.crimson);}
 }
 return tris;
}

// ---- Katana (in the Ronin sword node's frame: the blade runs along +z from the guard to the tip at z = tipZ, its
// cutting edge faces +x). A long, slightly curved dark blade with a gold edge, a gold tsuba and habaki, a crimson
// grip and a gold pommel. The gold edge glows a little; there is no plasma sheath, so the silhouette stays clean.
export function katanaGeometry({tipZ=6.15,width=.46,thick=.13,sori=.32,colors=ASTRA_DESIGN.colors,steel=['#262c3b',0],edgeGlow=.9}={}){
 const tris=[],add=(faces,[hex,glow])=>{const centre=V();let k=0;for(const f of faces)for(const p of f){centre.add(p);k++;}centre.multiplyScalar(1/k);const e1=V(),e2=V(),n=V(),c=V();
  for(const f of faces){let p=f.map(v=>v.clone());n.crossVectors(e1.subVectors(p[1],p[0]),e2.subVectors(p[2],p[0]));if(n.lengthSq()<1e-12)continue;c.copy(p[0]).add(p[1]).add(p[2]).divideScalar(3);if(n.dot(c.sub(centre))<0)p=[p[0],p[2],p[1]];tris.push({p,hex,glow});}};
 const base=1.12,len=tipZ-base,bend=t=>-sori*t*t;
 // Blade: wedge cross-section (flat spine at -x, edge at +x), five stations, the last one the kissaki point.
 const station=(t,w)=>{const z=base+t*len,x=bend(t);return[V(x-w*.5,thick/2,z),V(x+w*.5,0,z),V(x-w*.5,-thick/2,z)];};
 const rings=[0,.3,.6,.86].map((t,i)=>station(t,width*(1-.16*t))),tip=V(bend(1)+width*.18,0,tipZ);
 const blade=[];for(let r=0;r+1<rings.length;r++)for(let i=0;i<3;i++){const a=rings[r][i],b=rings[r][(i+1)%3],c=rings[r+1][(i+1)%3],d=rings[r+1][i];blade.push([a,b,c],[a,c,d]);}
 for(let i=0;i<3;i++)blade.push([rings.at(-1)[i],rings.at(-1)[(i+1)%3],tip]);blade.push([rings[0][0],rings[0][1],rings[0][2]]);
 add(blade,steel);
 // Gold edge: a thin strip along the cutting edge, slightly proud of it.
 const edge=[];const pts=[0,.3,.6,.86].map(t=>V(bend(t)+width*(1-.16*t)*.5+.03,0,base+t*len)),eTip=V(tip.x+.02,0,tipZ+.02);
 for(let i=0;i+1<pts.length;i++){const a=pts[i],b=pts[i+1],h=.035;edge.push([a.clone().setY(h),b.clone().setY(h),b.clone().setY(-h)],[a.clone().setY(h),b.clone().setY(-h),a.clone().setY(-h)],
  [a.clone().setY(h),a.clone().add(V(-.06,0,0)),b.clone().add(V(-.06,0,0))],[a.clone().setY(h),b.clone().add(V(-.06,0,0)),b.clone().setY(h)],
  [a.clone().setY(-h),b.clone().add(V(-.06,0,0)),a.clone().add(V(-.06,0,0))],[a.clone().setY(-h),b.clone().setY(-h),b.clone().add(V(-.06,0,0))]);}
 const last=pts.at(-1);edge.push([last.clone().setY(.035),eTip,last.clone().setY(-.035)],[last.clone().setY(.035),last.clone().add(V(-.06,0,0)),eTip],[last.clone().setY(-.035),eTip,last.clone().add(V(-.06,0,0))]);
 add(edge,[colors.gold[0],edgeGlow]);
 // Habaki collar, tsuba (an octagon), crimson grip (a hexagonal column) and a gold pommel.
 const ringZ=(z,r,n=8,rx=r)=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2+Math.PI/n;return V(Math.cos(a)*rx,Math.sin(a)*r,z);});
 const tube=(r0,r1,closed=true)=>{const f=[],n=r0.length;for(let i=0;i<n;i++){const j=(i+1)%n;f.push([r0[i],r0[j],r1[j]],[r0[i],r1[j],r1[i]]);}
  if(closed){const c0=r0.reduce((s,p)=>s.add(p),V()).multiplyScalar(1/n),c1=r1.reduce((s,p)=>s.add(p),V()).multiplyScalar(1/n);for(let i=0;i<n;i++){const j=(i+1)%n;f.push([c0,r0[j],r0[i]],[c1,r1[i],r1[j]]);}}return f;};
 add(tube(ringZ(base-.18,.11,6,.28),ringZ(base+.06,.1,6,.27)),colors.gold);
 add(tube(ringZ(.84,.5,8),ringZ(.96,.5,8)),colors.gold);
 add(tube(ringZ(-.62,.17,6),ringZ(.84,.19,6)),colors.crimson);
 add(tube(ringZ(-.78,.2,6),ringZ(-.6,.22,6)),colors.gold);
 const pos=[],col=[],glow=[],c=new THREE.Color();
 for(const t of tris){c.set(t.hex);for(const v of t.p){pos.push(v.x,v.y,v.z);col.push(c.r,c.g,c.b);glow.push(t.glow);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('glow',new THREE.Float32BufferAttribute(glow,1));g.computeVertexNormals();return g;
}
