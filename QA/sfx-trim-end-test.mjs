// sfx.play({trimEnd}) cuts a clip that many seconds early with a short fade (Siege Walker beam charge-up: 0.5 s sooner).
import assert from 'node:assert/strict';
import {sfx as s} from '../dist/sfx.js';
const calls=[],ctx={currentTime:10,state:'running'};
Object.assign(s,{ctx,voices:new Set(),maxVoices:99,enabled:true,muted:false,worldMuted:false,epoch:0,last:new Map(),jitter:()=>.5});
s.spatial=()=>({gain:1,pan:0});s.clip=async()=>({duration:4});s.room=()=>true;
s.start=()=>({src:{stop:t=>calls.push(['stop',t])},g:{gain:{setValueAtTime:(v,t)=>calls.push(['set',t]),linearRampToValueAtTime:(v,t)=>calls.push(['ramp',t])}}});
s.play('walkerBeamCharge',{trimEnd:.5,priority:true});await new Promise(r=>setTimeout(r,20));
assert.deepEqual(calls.find(c=>c[0]==='stop'),['stop',13.5],'a 4 s clip stops at 3.5 s');
assert(calls.some(c=>c[0]==='ramp'&&c[1]===13.5),'with a fade');
calls.length=0;s.last.clear();s.play('walkerBeamCharge',{priority:true});await new Promise(r=>setTimeout(r,20));
assert(!calls.some(c=>c[0]==='stop'),'no trim: the clip plays out');
console.log('PASS sfx trimEnd cuts the clip early');
