// Mission 2 — the Desert Badlands. Pure layout data (no THREE): every formation is built from axis-aligned sandstone strata and a few
// tilted ramp slabs, so the existing physics sections, wall-running, Solar Blink tops and the Dreadnoughts' flight avoidance all keep
// working. Solids are {kind:'stone', tone, type:'wall'|'slab', x, y (centre), z, sx, sy, sz, cap?, ramp?, pitch?, yaw?}.
//   - 'wall' strata are cliff faces: they can be wall-run and wall-jumped.
//   - A thin 'slab' cap tops every stratum: flat stone to land on and mantle onto.
//   - Ramps are slabs tilted RAMP_DEGREES with a stepped sandstone wedge beneath, so the climb up a mesa is a run, not a jump.
// Geography (north is -z; the city and the heroes are at the south end):
//   Near field  z -80..-215  open ground with low outcrops for cover, the Sentinel Mesa (west) and the East Mesa (east), each a terraced
//                            plateau with ramps; a twin arch near the road and a rock bridge from the East Mesa to the East Table.
//   Mid field   z -215..-340 isolated flat-topped buttes, the Great Arch, the Red Plateau (east) split by a narrow slot and a rock bridge.
//   Far field   z -340..-470 the West Range and the Mid Ridge walling the Mountain Valley, with tall buttes on the horizon.
export const RAMP_DEGREES=20;
export const BADLANDS_CRUISE=46; // Dreadnought cruise height; formations taller than cruise + 10 force a ship to steer round
const TAN=Math.tan(RAMP_DEGREES*Math.PI/180),SIN=Math.sin(RAMP_DEGREES*Math.PI/180),COS=Math.cos(RAMP_DEGREES*Math.PI/180);
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const rand=mulberry(4077);
const between=(a,b)=>a+(b-a)*rand();
// Sandstone strata: red at the base, orange through the body, tan on the caprock, with the odd band swapped.
const toneAt=y=>{const base=y<18?0:y<56?1:2;return rand()<.22?Math.max(0,Math.min(2,base+(rand()<.5?-1:1))):base;};

const out=[];
// One stratum: a cliff body with a thin walkable cap.
function layer(cx,cz,sx,sz,y0,h,tone=toneAt(y0+h/2)){
 const cap=Math.min(.5,h/3);
 out.push({kind:'stone',tone,type:'wall',x:cx,y:y0+(h-cap)/2,z:cz,sx,sy:h-cap,sz},
  {kind:'stone',tone,type:'slab',cap:true,x:cx,y:y0+h-cap/2,z:cz,sx,sy:cap,sz});
}
const rect=(minX,maxX,minZ,maxZ)=>({minX,maxX,minZ,maxZ,cx:(minX+maxX)/2,cz:(minZ+maxZ)/2,w:maxX-minX,d:maxZ-minZ});

// Flat-topped butte: a tall, weathered column with a broad caprock that overhangs a narrower neck; big ones get a buttress lobe.
function butte(x,z,w,d,h,{layers=5,lobe=w>=18,y0=0}={}){
 const weights=Array.from({length:layers},()=>between(.65,1.4)),sum=weights.reduce((a,b)=>a+b,0);
 let y=y0,wi=w,di=d,ox=0,oz=0;
 for(let i=0;i<layers;i++){
  const lh=(h-y0)*weights[i]/sum,last=i===layers-1;
  if(i>0){wi=last?Math.min(w,wi*1.3):wi*between(.76,.92);di=last?Math.min(d,di*1.3):di*between(.78,.93);ox+=between(-.05,.05)*w;oz+=between(-.05,.05)*d;}
  layer(x+ox,z+oz,wi,di,y,lh);
  if(lobe&&i<2){const s=rand()<.5?-1:1,t=rand()<.5?-1:1;layer(x+ox+s*wi*.36,z+oz+t*di*.3,wi*.5,di*.5,y,lh*(i?.7:.9));}
  y+=lh;
 }
}
// Low outcrop for cover: a broad bench with a smaller block on top.
function outcrop(x,z,w,d,h){layer(x,z,w,d,0,h*.55);layer(x+w*.06,z-d*.05,w*.62,d*.62,h*.55,h*.45);}

// Ramp climbing onto a level whose rectangle is `r` (top at yTop) from `yBottom` below it, running out from the `side` edge.
// `at` is the offset along that edge from the rectangle's centre. Returns the ramp footprint for validation.
export const RAMPS=[];
// Ramps were removed (heroes passed straight through them): mesas are climbed with mobility, so this builds nothing.
function ramp(){return null;}

// Terraced mesa: stacked levels (each with its own rectangle and rise) joined by ramps. level.ramp = {side, at, width} climbs onto that level.
function mesa(levels){
 let y=0,prev=null;
 levels.forEach((lv,i)=>{
  const r=rect(...lv.rect);
  layer(r.cx,r.cz,r.w,r.d,y,lv.rise,lv.tone);
  // A broken ledge (visual and collidable) softens the cliff line.
  if(lv.bench)layer(...lv.bench(r,y));
  if(lv.ramp)ramp(r,lv.ramp.side,lv.ramp.at||0,lv.ramp.width||9,y+lv.rise,y,lv.tone??toneAt(y+lv.rise/2));
  y+=lv.rise;prev=r;
 });
}

// Mountain range: a continuous ridge of stepped strata along z; the `dir` side of xIn is the massif, xIn itself is the (vertical) valley face.
function range(xIn,dir,z0,z1,H,depth,{layers=6,segment=[44,76],y0=0}={}){
 let z=z0;
 while(z<z1-1){
  const len=Math.min(z1-z,between(...segment)),segH=H*between(.62,1),weights=Array.from({length:layers},()=>between(.7,1.3)),sum=weights.reduce((a,b)=>a+b,0);
  let y=y0;
  for(let i=0;i<layers;i++){
   const lh=segH*weights[i]/sum,w=depth*(1-.15*i)*between(.92,1),pad=1.5,zi=i*between(.5,2.6);
   void zi; // (the old per-layer taper cut V-shaped slits, up to 14 m wide, in the valley face at every segment joint: a wall runner lost his grip there)
   const minZ=Math.max(z0,z-pad),maxZ=Math.min(z1,z+len+pad);
   layer(xIn+dir*w/2,(minZ+maxZ)/2,w,maxZ-minZ,y,lh);y+=lh;
  }
  z+=len;
 }
}

// Great arch: two stout stratified piers carrying a thick lintel with a tall run-under opening.
function arch(x,z,gap,h,{pier=12,depth=16,lintel=8,overhang=2}={}){
 const px=gap/2+pier/2;
 for(const s of [-1,1]){const a=h*between(.5,.6);layer(x+s*px,z,pier,depth,0,a);layer(x+s*px+s*.4,z+between(-.8,.8),pier*.86,depth*.9,a,h-a);}
 const span=gap+2*pier+overhang*2,a=lintel*.55;
 layer(x,z,span,depth*.8,h,a);layer(x+between(-1,1),z,span*.88,depth*.72,h+a,lintel-a);
}
// Rock bridge: a stone span with an open passage beneath, lying along x (or z when `alongZ`).
function bridge(a,b,c,top,width,thick,alongZ=false){
 const len=Math.abs(b-a),mid=(a+b)/2;
 if(alongZ)layer(c,mid,width,len,top-thick,thick);else layer(mid,c,len,width,top-thick,thick);
}

// ---- near field ------------------------------------------------------------------------------------------------------------
// Low outcrops for cover around the open ground in front of the city.
outcrop(-52,-84,18,12,6);outcrop(50,-82,16,14,7);outcrop(-34,-138,14,12,5.5);outcrop(28,-140,16,12,6.5);outcrop(-60,-232,16,12,8);outcrop(78,-224,18,14,7);
// Sentinel Mesa (west): a terraced plateau 28 m high. A ramp climbs from the south to the first terrace, a second climbs from the east to
// the second, and the crown (a further 8 m) is a wall-run or a jump from the second terrace.
mesa([
 {rect:[-150,-84,-158,-108],rise:10,tone:0,ramp:{side:'S',at:17,width:10}},
 {rect:[-148,-114,-154,-112],rise:10,tone:1,ramp:{side:'E',at:2,width:9}},
 {rect:[-146,-128,-150,-132],rise:8,tone:2}
]);
// East Mesa: 31 m tall with the longest ramps; its second terrace bridges east to the East Table.
mesa([
 {rect:[70,148,-206,-152],rise:11,tone:0,ramp:{side:'S',at:2,width:10}},
 {rect:[104,142,-200,-158],rise:11,tone:1,ramp:{side:'W',at:-6,width:9}},
 {rect:[124,142,-200,-176],rise:9,tone:2}
]);
// East Table: a free-standing flat-topped block, reached over the rock bridge (or a jump from the Mesa's terrace).
layer(166,-178,24,24,0,11,0);layer(166,-178,24,24,11,11,1);layer(166,-178,20,20,22,5,2);
bridge(140,158,-179,22,8,3);
// Twin arch beside the road: run through, wall-run the piers, land on the lintel.
arch(62,-106,14,18,{pier:7,depth:9,lintel:6,overhang:1});

// ---- mid field -------------------------------------------------------------------------------------------------------------
// Isolated flat-topped buttes: tall enough to out-range the fleet's cruise height; a few have a natural shelf and ramp, the rest need mobility.
butte(-25,-199,16,14,58);
{ // a butte with a ramped shelf: the climb takes you to a 12 m terrace
 layer(46,-204,26,22,0,12,0);butte(46,-204,14,12,44,{y0:12,layers:4});
 ramp(rect(33,59,-215,-193),'S',-4,8,12,0,0);
}
butte(134,-228,14,14,72);
butte(62,-336,20,18,92,{layers:6});
butte(130,-352,16,14,66);
// Great Arch: a monumental opening on the west side of the arena; its lintel is a 42 m crown.
arch(-62,-190,24,34,{pier:12,depth:16,lintel:8});
// Red Plateau (east): a broad plateau cut N-S by a narrow slot ravine; the west half is a terraced arena reached by a ramp, the east half only
// over the rock bridge across the slot, by a wall-run, or by flight.
mesa([
 {rect:[106,140,-336,-262],rise:16,tone:0,ramp:{side:'S',at:-8,width:10}},
 {rect:[108,138,-334,-302],rise:14,tone:1,ramp:{side:'S',at:0,width:9}}
]);
layer(163,-299,26,74,0,16,0);layer(165,-310,20,50,16,12,1);
bridge(138,152,-285,16,8,3);

// ---- far field -------------------------------------------------------------------------------------------------------------
// The Mountain Valley: two massifs walling a straight corridor (floor x -120..-64) that opens to the arena at z -250.
range(-120,-1,-462,-250,150,58,{layers:6});
// Mid Ridge: the valley's east wall, with terraced shelves facing the arena and a ramp up to the first.
mesa([
 {rect:[-64,-16,-380,-240],rise:12,tone:0,ramp:{side:'S',at:4,width:10}},
 {rect:[-64,-30,-376,-286],rise:14,tone:1,ramp:{side:'S',at:4,width:9}}
]);
range(-64,1,-462,-380,120,40,{layers:6});range(-64,1,-376,-286,118,32,{layers:5,y0:26});range(-64,1,-286,-242,130,30,{layers:5,y0:12});
// The two Mid Ridge ranges leave a 4 m slit in the valley face at z -380: fill it so the face runs unbroken.
layer(-60,-378,8,8,0,73,toneAt(36));
// Horizon buttes behind the fleet's start.
butte(-34,-438,22,20,102,{layers:6,lobe:false});butte(104,-440,20,18,80,{layers:5});butte(160,-420,16,14,60);

export const BADLANDS=Object.freeze(out.map(Object.freeze));
export const BADLANDS_RAMPS=Object.freeze(RAMPS);

// A handful of simple but very large formations, varied in size and shape, built to be fought across: stepped terraces that can be bounded up,
// sheer towers to wall-run, stepping pillars, a bridge and an arch, with summits at the Dreadnoughts' hover height (cruise 46) so a hero
// standing on top can reach a hull. The skyscraper-like towers (the Great Butte, the twin towers and the pillars) are 30% taller and wider than first built; the Dreadnoughts steer around the ones above cruise + 10 (56 m), so they stand clear of the ships' engage lines.
const simple=[];
function slab(cx,cz,sx,sz,y0,h,tone){const cap=.5;simple.push({kind:'stone',tone,type:'wall',x:cx,y:y0+(h-cap)/2,z:cz,sx,sy:h-cap,sz},{kind:'stone',tone,type:'slab',cap:true,x:cx,y:y0+h-cap/2,z:cz,sx,sy:cap,sz});}
// West Stair Mesa: eight 5 m terraces stepping up toward the north, so it can be bounded up tier by tier to a 40 m crown.
for(let i=0;i<8;i++)slab(-95+Math.sin(i)*2,-170-i*2,64-i*5,46-i*4,i*5,5,i<3?0:i<6?1:2);
// East Great Butte: a sheer 60 m tower to wall-run, with a 20 m pedestal beside it and three stepping pillars leading up to the pedestal.
slab(122,-185,52,44,0,60,0);slab(88,-185,22,20,0,20,1);
slab(60,-168,8,8,0,8,1);slab(66,-156,8,8,0,13,1);slab(76,-166,8,8,0,18,1);
// Twin towers joined by a high bridge with open ground beneath it.
slab(-162,-250,26,26,0,52,1);slab(-122,-250,26,26,0,60,2);slab(-142,-250,14,16,44,5,1);
// Flanking pillars at the road, tall (twice as wide as first built: 32 / 26 / 26 m square; the road between them stays clear).
slab(-30,-236,32,32,0,62,0);slab(32,-244,26,26,0,52,1);slab(-30,-120,26,26,0,68,2);
// East arch: two 30 m piers with a broad lintel over a 22 m opening.
slab(128,-150,10,14,0,30,1);slab(172,-150,10,14,0,30,1);slab(150,-150,54,14,30,8,2);
// East L-ridge: a long 30 m wall with an elbow and a 14 m raised step on the corner.
slab(165,-290,20,70,0,30,0);slab(132,-318,46,20,0,30,0);slab(165,-318,16,16,30,14,2);
// Low cover along the approach: a long bench and a wedge of low blocks.
slab(54,-108,50,10,0,12,0);slab(-50,-100,14,22,0,9,1);slab(-34,-92,12,12,0,15,1);
// A broken shoulder on the Great Butte. Leave most of the north face clear for a direct ascent.
slab(89,-205,14,20,0,30,0);
slab(106,-218,20,22,0,43,1);
// West saddle: a lower firing ledge facing the valley and a high spine to break line of sight.
// The outer faces run uninterrupted from ground to summit.
slab(-53,-287,20,26,0,43,1);
slab(-36,-296,14,36,0,51,0);
slab(-36,-269,14,18,0,24,2);
// Fork between the central and east ships. A short crossing above a clear ground-level escape route.
slab(55,-277,20,22,0,46,0);
slab(59,-319,18,26,0,39,1);
slab(57,-297,12,18,34,5,2);
// Northern interception point between the eastern approaches, with a sheltered lower landing.
slab(122,-363,26,24,0,48,0);
slab(101,-367,16,16,0,32,1);
export const BADLANDS_SIMPLE=Object.freeze(simple.map(Object.freeze));
