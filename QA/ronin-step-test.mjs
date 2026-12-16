import assert from 'node:assert/strict';
import {sfx} from '../dist/sfx.js?v=rocket-1';
import {AstraRonin} from '../dist/astra-ronin.js';
// One footfall per planted foot: two per gait cycle (2*PI of walkPhase), none while standing, and a reset restarts cleanly.
const played=[];sfx.play=(name,opts)=>{played.push([name,opts?.at]);return true;};
const ronin={walkPhase:0,dead:false,dying:false,root:{visible:true,position:{x:1,y:0,z:2}}};
const step=()=>AstraRonin.prototype.footsteps.call(ronin);
step();assert.equal(played.length,0,'standing still is silent');
for(let phase=0;phase<=Math.PI*6;phase+=.05){ronin.walkPhase=phase;step();}
assert.equal(played.length,6,'three gait cycles: six footfalls');
assert.ok(played.every(([n,at])=>n==='roninStep'&&at.x===1));
const before=played.length;for(let i=0;i<20;i++)step();assert.equal(played.length,before,'standing again is silent');
ronin.walkPhase=0;step();ronin.walkPhase=Math.PI;step();assert.equal(played.length,before+1,'a reset restarts the gait');
ronin.dying=true;ronin.walkPhase=Math.PI*3;step();assert.equal(played.length,before+1,'no steps while dying');
console.log('PASS Astra Ronin footsteps');
