import assert from 'node:assert/strict';
import {DestructionWorld} from '../dist/destruction.js';
// Power hits (Solar Cannon) launch building pieces outward and upward; ordinary hits keep the gentle tumble. No extra bodies are created either way.
const fire=(power,source)=>{const w=new DestructionWorld(),cs=[];for(let i=0;i<12;i++)cs.push(w.addChunk({type:'wall',building:'B',floor:0,x:(i%4)*2.5-4,y:12,z:Math.floor(i/4)*2.5-2,size:[2.5,2.72,.32]}));
 w.impact({x:0,y:10,z:8},power,16,cs[5],{player:true,source});for(let i=0;i<6;i++)w.step(1/60);
 const all=[...w.dynamic,...w.falling],speeds=all.map(c=>Math.hypot(c.body.velocity.x,c.body.velocity.y,c.body.velocity.z));return{n:all.length,max:Math.max(0,...speeds),up:Math.max(0,...all.map(c=>c.body.velocity.y))};};
const big=fire(90,'solar-cannon'),small=fire(8,'siege-walker');
assert(big.n>0);assert(big.max>14,'power hit launches pieces fast: '+big.max.toFixed(1));assert(big.up>5,'and upward: '+big.up.toFixed(1));assert(small.max<9,'ordinary hits stay gentle: '+small.max.toFixed(1));
console.log('PASS debris launch: power hit '+big.max.toFixed(1)+' m/s (up '+big.up.toFixed(1)+') vs ordinary '+small.max.toFixed(1)+' m/s; '+big.n+' bodies');
