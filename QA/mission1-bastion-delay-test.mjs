import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>null};
const {Mission1Battle,MISSION1}=await import('../dist/mission1-battle.js');
assert.equal(MISSION1.bastionDelay,6);
const lines=[];let step=null;
const m=Object.assign(Object.create(Mission1Battle.prototype),{
 options:{hasBastion:true,bastionDefeated:()=>false},onEvent:()=>{},result:null,bastionReleased:false,bastionIn:0,reportIn:0,
 bruisers:{update(){}},reinforcements:{update(){},members:[]},flightDrones:[],reinforcementDrones:[],ronin:{spawned:false},skitters:[],
 getTargets:()=>[],firstAlive:()=>false,secondAlive:()=>false,secondSpawned:true,flow:{step:()=>{const e=step;step=null;return e;}},
 showDialogue:t=>lines.push(t),stepDialogue(){}});
Object.defineProperty(m,'started',{value:true});
step='complete';m.update(1/30,0);
assert.ok(!m.bastionReleased&&!lines.length,'second force down: no Bastion yet');
let t=1/30;while(!m.bastionReleased&&t<10){m.update(1/30,t);t+=1/30;}
assert.ok(m.bastionReleased,'Bastion called in');assert.ok(Math.abs(t-6)<.1,'after 6 s ('+t.toFixed(2)+')');
assert.equal(lines.length,1);assert.match(lines[0],/Bastion/);assert.equal(m.result,null,'mission continues');
for(let i=0;i<300;i++)m.update(1/30,t);assert.equal(lines.length,1,'announced once');
console.log('PASS Mission 1: Bastion dropship called in 6 s after the second force falls');
