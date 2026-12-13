import assert from 'node:assert/strict';
const mem={};
globalThis.localStorage={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v);},removeItem:k=>{delete mem[k];}};
// Node without location: debug unavailable, real rules.
let store=await import('../dist/loadout-store.js?a');
assert.equal(store.debugAvailable(),false);assert.equal(store.debugUnlocked(),false);assert.equal(store.debugInvincible(),false);
// Browser-like: defaults.
globalThis.location={search:''};
store=await import('../dist/loadout-store.js?b');
assert.equal(store.debugAvailable(),true);
assert.deepEqual({...store.debugSettings()},{unlockAll:true,invincible:false,shootWhileMoving:true});
assert.equal(store.debugUnlocked(),true);assert.equal(store.debugInvincible(),false);
store.setDebug('invincible',true);assert.equal(store.debugInvincible(),true);
store.setDebug('unlockAll',false);assert.equal(store.debugUnlocked(),false);
assert.equal(store.debugSettings().invincible,true,'settings persist');
store.setDebug('shootWhileMoving',false);assert.equal(store.debugShootWhileMoving(),true,'Volt always moves while shooting, even with the old planted setting saved');
// Release mode disables everything.
// Debug mode is always on (DEBUG_ALWAYS): the release flags no longer switch it off.
globalThis.location={search:'?release=1'};mem['crossfire.release']='1';
assert.equal(store.DEBUG_ALWAYS,true);assert.equal(store.debugAvailable(),true);assert.equal(store.debugInvincible(),true);assert.equal(store.debugUnlocked(),false);
console.log('debug-options-test passed');
