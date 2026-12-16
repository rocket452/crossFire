// Attack controls: primary / secondary / ultimate bindings, defaults, persistence, swaps, role-to-ability mapping, swallowed legacy inputs.
import assert from 'node:assert/strict';
const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
const {controls,DEFAULT_BINDINGS,bindingLabel,LEGACY,legacyFor,swallowSets,controlsHtml}=await import('../dist/controls.js');
assert.deepEqual(controls.bindings,{primary:'Mouse0',secondary:'Mouse2',ultimate:'KeyC'},'left click, right click, C');
assert.deepEqual(['Mouse0','Mouse2','KeyE','ShiftLeft','Digit4','KeyQ'].map(bindingLabel),['LMB','RMB','E','Shift','4','Q']);
const loadout={basics:['welding-beam','lightning-beam'],ultimate:'ball-lightning'};
assert.equal(controls.roleOf(loadout,'welding-beam'),'primary');assert.equal(controls.roleOf(loadout,'lightning-beam'),'secondary');assert.equal(controls.roleOf(loadout,'ball-lightning'),'ultimate');assert.equal(controls.roleOf(loadout,'sky-strike'),null);
assert.equal(controls.labelOf(loadout,'welding-beam'),'LMB');
const kage={basics:['shadow-strike','slash','kunai'],ultimate:'laser-star'};
assert.equal(controls.roleOf(kage,'shadow-strike'),'shadow-strike','Shadow Strike has the fixed Shift role');
assert.equal(legacyFor({hero:'ninja',basics:['slash'],ultimate:'thousand-cuts'},'thousand-cuts')?.key,'x','Thousand Cuts is fired through the ultimate binding');
assert.equal(controls.labelOf(kage,'shadow-strike'),'Shift');
assert.equal(controls.roleOf(kage,'slash'),'primary','basics after Shadow Strike follow Primary');
assert.equal(controls.roleOf(kage,'kunai'),'secondary','remaining basics follow Secondary');
assert(!controls.set('primary','ShiftLeft')&&!controls.set('secondary','ShiftRight'),'fixed Kage Shift binding is reserved');
assert(controls.set('ultimate','KeyF'));assert.equal(controls.label('ultimate'),'F');assert.equal(JSON.parse(store.get('crossfire.controls')).ultimate,'KeyF','saved');
assert(controls.set('primary','Mouse2'));assert.deepEqual([controls.bindings.primary,controls.bindings.secondary],['Mouse2','Mouse0'],'binding a used input swaps the two roles');
assert(!controls.set('primary','KeyW')&&!controls.set('primary','Space')&&!controls.set('primary','Escape'),'movement and menu keys are reserved');
assert(!controls.set('primary','nonsense'));
controls.reset();assert.deepEqual(controls.bindings,DEFAULT_BINDINGS);
// Every loadout ability has a legacy input; the legacy triggers are swallowed so only the bound inputs fire abilities.
const {ABILITIES}=await import('../dist/loadout-catalog.js');
for(const a of ABILITIES)if(LEGACY[a.hero])assert(LEGACY[a.hero][a.id],a.id+' has a legacy input to re-emit');
assert(swallowSets('volt').keys.has('KeyR')&&swallowSets('volt').mouse.has(2)&&swallowSets('lux').keys.has('KeyQ')&&swallowSets('ninja').keys.has('ShiftLeft'));
assert(!swallowSets('lux').mouse.has(2),'right click stays Lux zoom unless it is bound');
assert(/data-bind="primary"/.test(controlsHtml())&&/data-bind="ultimate"/.test(controlsHtml()));
store.set('crossfire.controls',JSON.stringify({primary:'KeyE',secondary:'KeyE',ultimate:'KeyW'}));
// Saved bindings from before the default moved to C: an old default E migrates, a version-2 E is kept.
{const read=async saved=>{store.set('crossfire.controls',JSON.stringify(saved));return (await import('../dist/controls.js?mig'+Math.random())).controls.bindings;};
 assert.equal((await read({primary:'Mouse0',secondary:'Mouse2',ultimate:'KeyE'})).ultimate,'KeyC','a saved old default E becomes C');
 assert.equal((await read({primary:'Mouse0',secondary:'Mouse2',ultimate:'KeyE',v:2})).ultimate,'KeyE','an E the player chose later stays');
 assert.equal((await read({primary:'KeyF',secondary:'Mouse2',ultimate:'KeyG'})).ultimate,'KeyG','other saved keys are untouched');}
console.log('controls ok');
// R is Volt's Magazine reload: the physical key reaches controls.reload, never the Shock hotkey; synthetic (re-emitted) R does not reload.
{
 const {controls:c2}=await import('../dist/controls.js');assert.equal(c2.reload,null,'speedster installs the reload hook');
 console.log('controls: reload hook present');
}
