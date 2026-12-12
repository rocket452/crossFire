// Every loadout combination maps its bound inputs to exactly the right abilities.
// Runs the real controls.js interception against a fake DOM, for every hero: every ordered pair of basics (and single basics) x every ultimate,
// then drives Volt's real Charged Orb stepper to prove Orb + Lightning Bolts fire independently from left and right click.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const handlers={},emitted=[];
class Ev{constructor(type,init={}){this.type=type;Object.assign(this,init);}}
globalThis.KeyboardEvent=class extends Ev{};globalThis.MouseEvent=class extends Ev{};
const sink={dispatchEvent:ev=>{emitted.push(ev);return true;}};
globalThis.window={addEventListener:(t,f)=>{handlers[t]=f;}};
globalThis.document={pointerLockElement:sink,body:sink,addEventListener(){}};
const {controls,LEGACY,legacyFor,DEFAULT_BINDINGS}=await import('../dist/controls.js');
const {ABILITIES,heroAbilities}=await import('../dist/loadout-catalog.js');
const raw=(type,init)=>{const e=Object.assign(new Ev(type),{target:{closest:()=>null},repeat:false,stopped:false,prevented:false,stopPropagation(){this.stopped=true;},preventDefault(){this.prevented=true;}},init);handlers[type](e);return e;};
const same=(a,b)=>a&&b&&(a.code?a.code===b.code:b.mouse===a.mouse&&!b.code);
const asLegacy=ev=>ev.code?{code:ev.code}:{mouse:ev.button};
let combos=0;
for(const hero of Object.keys(LEGACY)){
 const basics=heroAbilities(hero,'basic').map(a=>a.id),ults=heroAbilities(hero,'ultimate').map(a=>a.id);
 const pairs=[...basics.map(a=>[a]),...basics.flatMap(a=>basics.filter(b=>b!==a).map(b=>[a,b]))];
 for(const pair of pairs)for(const ult of ults){
  combos++;const ctx={hero,basics:pair,ultimate:ult},label=hero+' '+pair.join('+')+' / '+ult;
  controls.provider=()=>ctx;controls.reset();
  // the inputs of the equipped abilities never collide, whatever the combination
  const inputs=[...pair,ult].map(id=>legacyFor(ctx,id));assert(inputs.every(Boolean),label+': every equipped ability has an input');
  for(let i=0;i<inputs.length;i++)for(let j=i+1;j<inputs.length;j++)assert(!same(inputs[i],inputs[j]),label+': '+[...pair,ult][i]+' and '+[...pair,ult][j]+' share an input');
  // pressing each bound input emits exactly its slot's ability input, then releases it
  const slots=pair.filter(id=>id!=='shadow-strike').map((id,i)=>['mousedown','mouseup',{button:i===0?0:2},id]);
  if(pair.includes('shadow-strike'))slots.push(['keydown','keyup',{code:'ShiftLeft',key:'Shift'},'shadow-strike']);
  slots.push(['keydown','keyup',{code:'KeyC',key:'c'},ult]);
  for(const [down,up,init,id] of slots){
   if(!id)continue;emitted.length=0;
   const e=raw(down,init);assert(e.stopped&&e.prevented,label+': the raw bound input is swallowed');
   assert.equal(emitted.length,1,label+': one synthetic press for '+id);assert(emitted[0].__xf,'tagged so it is not intercepted again');
   assert(same(asLegacy(emitted[0]),legacyFor(ctx,id)),label+': bound input fires '+id);
   raw(up,init);assert.equal(emitted.length,2,label+': released');assert(same(asLegacy(emitted[1]),legacyFor(ctx,id)),label+': release matches');
  }
  // raw legacy inputs of every ability are swallowed so only the bound ones fire
  for(const l of Object.values(LEGACY[hero])){if(l.code){const e=raw('keydown',{code:l.code,key:l.key});if(![...Object.values(DEFAULT_BINDINGS)].includes(l.code))assert(e.stopped,label+': raw '+l.code+' swallowed');raw('keyup',{code:l.code,key:l.key});}}
  emitted.length=0;
 }
}
assert(combos>40,'checked '+combos+' combinations');
// The reported bug: Charged Orb primary + Lightning Bolts secondary used to send left click to both.
const ctx={hero:'volt',basics:['charged-orb','lightning-beam'],ultimate:'sky-strike'};controls.provider=()=>ctx;
emitted.length=0;raw('mousedown',{button:0});raw('mouseup',{button:0});raw('mousedown',{button:2});raw('mouseup',{button:2});
assert.deepEqual(emitted.map(e=>e.code||('mouse'+e.button)),['KeyJ','KeyJ','mouse0','mouse0'],'left click = orb (J), right click = bolts (left-click input)');
ctx.basics=['lightning-beam','charged-orb'];emitted.length=0;raw('mousedown',{button:0});raw('mouseup',{button:0});raw('mousedown',{button:2});raw('mouseup',{button:2});
assert.deepEqual(emitted.map(e=>e.code||('mouse'+e.button)),['mouse0','mouse0','KeyJ','KeyJ'],'swapped: left click = bolts, right click = orb');
ctx.basics=['charged-orb'];emitted.length=0;raw('mousedown',{button:0});assert.equal(emitted[0].button,0,'orb alone keeps the plain left click');
// Volt's real orb stepper: with both equipped only the orb trigger (J) starts the orb, never left click, and J never fires bolts.
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
const {CHARGED_ORB}=await import('../dist/charged-orb.js');
const body=/ stepChargedOrb\(dt,dialog\)\{[\s\S]*?\n \}\n fireChargedOrb/.exec(src)[0].replace(/\n fireChargedOrb$/,'').trim();
const step=new Function('CHARGED_ORB','return {'+body+'}')(CHARGED_ORB).stepChargedOrb;
const hero=(equipped,{keys=[],mouse=false})=>({keys:new Set(keys),orbShot:{cooldown:0,update(){},gather(){},cancelGather(){}},orbHold:null,orbDenied:false,heldFire:false,mouseFire:mouse,active:true,critical:{stunned:false},stunFlash:0,dash:{active:false},thunder:{holding:false},
 energy:{amount:100,spent:0,spend(n){this.amount-=n;this.spent+=n;return true;}},allows:id=>equipped.includes(id),feedback:{message(){}},character:null,massOrigin:()=>({}),liberation:{loadout:{is:()=>false,param:(a,k,d)=>d}},fireChargedOrb(){this.fired=true;}});
const both=['charged-orb','lightning-beam'];
let h=hero(both,{mouse:true});step.call(h,1/60,false);assert(!h.orbHold&&!h.fired,'both equipped: left-click input does not start the orb');
h=hero(both,{keys:['j']});step.call(h,1/60,false);assert(h.orbHold,'both equipped: the orb trigger starts the orb');
h=hero(['charged-orb'],{mouse:true});step.call(h,1/60,false);assert(h.orbHold,'orb alone: left click starts the orb');
// Snap Orb variant with Lightning Bolts also equipped: the instant orb must fire from the orb trigger, not turn into bolts.
{const snapHero=opts=>{const x=hero(both,opts);x.liberation.loadout={is:(a,v)=>a==='charged-orb'&&v==='snap-orb',param:(a,k,d)=>({cost:25,speed:420,cooldown:.4})[k]??d};x.fireChargedOrb=function(spent,from,o){this.fired={spent,o};this.orbShot.cooldown=o.cooldown;};return x;};
 let sh=snapHero({keys:['j']});step.call(sh,1/60,false);assert(sh.fired&&sh.fired.spent===25&&sh.fired.o.speed===420&&sh.energy.amount===75,'Snap Orb + Lightning Bolts: the orb trigger fires the instant orb');
 sh=snapHero({mouse:true});step.call(sh,1/60,false);assert(!sh.fired,'Snap Orb + Lightning Bolts: the left-click input stays with the bolts');}
assert(/&&this\.allows\('lightning-beam'\)/.test(src.split('const primaryHeld')[1].slice(0,200)),'the bolt stream needs Lightning Bolts equipped and is driven by the left-click input only');
console.log('attack controls: '+combos+' combinations map correctly');
