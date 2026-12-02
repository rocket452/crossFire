import assert from 'node:assert/strict';
const {ModelOptions,MODEL_CHOICES}=await import('../dist/model-options.js');
const store=()=>{const m=new Map();return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),dump:()=>[...m.values()]};};
const s=store(),o=new ModelOptions(s);
for(const [id,e] of Object.entries(MODEL_CHOICES)){assert.ok(e.choices.some(c=>c[0]===e.fallback),id+' fallback is one of its choices');assert.ok(['hero','enemy'].includes(e.kind)&&['live','reload'].includes(e.apply),id+' kind/apply');}
assert.equal(o.get('ronin'),'textured','enemy defaults to its fallback');assert.equal(o.get('nobody'),undefined);
const seen=[];o.onChange(e=>seen.push(e));
assert.equal(o.set('ronin','original'),true);assert.equal(o.get('ronin'),'original');assert.deepEqual(seen,[{id:'ronin',value:'original',apply:'live'}]);
assert.equal(o.set('ronin','bogus'),false,'unknown choice rejected');assert.equal(o.get('ronin'),'original');
assert.equal(new ModelOptions(s).get('ronin'),'original','choice persists');
o.override('ninja','frog');assert.equal(o.get('ninja'),'frog','URL override wins');assert.equal(new ModelOptions(s).get('ninja'),'textured','override is not saved');
o.override('ninja','nope');assert.equal(o.get('ninja'),'frog','invalid override ignored');
o.markLoaded();assert.deepEqual(o.pendingReload(),[]);
o.set('volt','classic');assert.deepEqual(o.pendingReload(),['volt'],'hero look changes wait for a reload');o.set('ronin','vanguard');assert.deepEqual(o.pendingReload(),['volt'],'live choices never need a reload');
o.set('volt','armored');assert.deepEqual(o.pendingReload(),[],'back to the loaded value clears it');
assert.equal(new ModelOptions({getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}}).get('volt'),'armored','blocked storage still works');
console.log('PASS model options: defaults, validation, persistence, URL override, live vs reload');
