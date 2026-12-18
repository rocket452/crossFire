// segmentBlocked (dist/combat-collision.js) must agree with !!traceImpact(..., {ground:false}) for every segment: same
// sections, same box test, only an early exit. Random city-like sections in the real SectionQueryGrid, including hidden,
// collision-disabled, rotated and detached (moved) pieces, short and long segments, and radii past the grid padding.
import assert from 'node:assert/strict';
const {traceImpact,segmentBlocked}=await import('../dist/combat-collision.js');
const {SectionQueryGrid}=await import('../dist/section-query-grid.js');
let seed=11;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const quat=a=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
let agree=0,blocked=0,candidates=0;
for(let world=0;world<12;world++){
 const grid=new SectionQueryGrid(),sections=[];sections.querySegment=(a,b,r,impact,stop)=>grid.query(a,b,r,impact,stop);
 for(let i=0;i<900;i++){
  const size=[1+rand()*6,.3+rand()*3,1+rand()*6],c={size,body:{position:{x:rand()*240-120,y:rand()*30,z:rand()*240-120},quaternion:quat(rand()<.5?0:rand()*6.28)}};
  grid.add(c);sections.push(c);
 }
 for(const c of sections){
  const r=rand();if(r<.04)c.hidden=true;else if(r<.08)c.collisionDisabled=true;
  else if(r<.12){grid.release(c);c.body.position={x:c.body.position.x+rand()*30-15,y:Math.max(0,c.body.position.y-rand()*20),z:c.body.position.z+rand()*30-15};}
 }
 for(let k=0;k<2500;k++){
  const from={x:rand()*260-130,y:rand()*25,z:rand()*260-130},len=rand()<.5?rand()*8:rand()*220,a=rand()*6.28,
   to={x:from.x+Math.cos(a)*len,y:Math.max(0,from.y+(rand()-.5)*len*.3),z:from.z+Math.sin(a)*len},radius=[0,.1,1.8,3,6.5][Math.floor(rand()*5)];
  if(rand()<.03){to.x=from.x;to.z=from.z;}
  const expected=!!traceImpact(from,to,{sections,ground:false,radius});
  assert.equal(segmentBlocked(from,to,sections,radius),expected,'world '+world+' segment '+k);
  // The plain array form too.
  if(k%25===0)assert.equal(segmentBlocked(from,to,[...sections],radius),expected);
  agree++;if(expected)blocked++;
 }
 candidates+=grid.candidates;
}
console.log('PASS segmentBlocked matches traceImpact on',agree,'segments ('+blocked+' blocked)');
