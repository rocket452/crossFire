import assert from 'node:assert/strict';
import {DestructionWorld} from '../dist/destruction.js';
import {traceImpact} from '../dist/combat-collision.js';
const world=new DestructionWorld();let seed=233;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let i=0;i<5000;i++)world.addChunk({building:'test',floor:Math.floor(i/100),type:'wall',x:(i%50)*8-200,y:Math.floor(i/2500)*12+3,z:(Math.floor(i/50)%50)*8-200,yaw:random()*6.28,size:[2.5,2.72,.32]});
function compare(count){for(let i=0;i<count;i++){const a={x:random()*440-220,y:random()*30,z:random()*440-220},b={x:random()*440-220,y:random()*30,z:random()*440-220},radius=random()*20,options={ground:false,radius},fast=traceImpact(a,b,{...options,sections:world.chunks}),slow=traceImpact(a,b,{...options,sections:[...world.chunks]});assert.equal(fast?.section,slow?.section);assert.equal(fast?.t,slow?.t);}}
compare(200);const moved=world.chunks[0];world.detach(moved,{x:moved.x,y:0,z:moved.z},1,true);moved.body.position.set(250,3,250);world.freeze(moved);assert.equal(traceImpact({x:250,y:3,z:245},{x:250,y:3,z:255},{ground:false,sections:world.chunks})?.section,moved);compare(100);world.chunks[50].collisionDisabled=true;world.chunks[60].hidden=true;compare(100);world.reset();world.chunks[60].hidden=false;compare(100);const before=world.queryGrid.candidates;for(let i=0;i<100;i++)world.queryGrid.query({x:1,y:1,z:1},{x:3,y:2,z:3},.5);assert((world.queryGrid.candidates-before)/100<100);console.log('PASS 500 seeded exact-hit comparisons, arbitrary rotation/radius, moved and settled debris outside original bounds, disabled/hidden pieces, reset and >98% local candidate reduction');

// A padded candidate is still needed by traversal, even when a point shot misses.
const a={x:0,y:3,z:0},b={x:0,y:3,z:1};
const padded=world.chunks.querySegment(a,b,0),shots=world.chunks.querySegment(a,b,0,true);
assert(shots.length>0&&shots.length<padded.length);
assert.deepEqual(world.chunks.querySegment(a,b,0),padded);
assert.deepEqual(new Set(shots).size,shots.length);
