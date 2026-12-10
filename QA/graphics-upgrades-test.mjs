import assert from 'node:assert/strict';
// Graphics upgrade switches (dist/graphics-upgrades.js): on by default, persistence, Options rows and the shadow settings.
// The browser wiring (MSAA samples, environment map, shadow map size/box) is checked by QA/mission-perf-profile.cjs --gfx on|off.
const store=new Map([['crossfire.graphics',JSON.stringify({reflections:false,bogus:true})]]);
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const root=new URL('../dist/',import.meta.url).href;
const {graphicsUpgrades,GRAPHICS_UPGRADES,graphicsUpgradesHtml,shadowSettings,SHARP_SHADOWS}=await import(root+'graphics-upgrades.js');
const {PRESETS}=await import(root+'quality-presets.js');

assert.equal(GRAPHICS_UPGRADES.length,3);
assert.equal(graphicsUpgrades.antialias,true,'switches not saved default to on');
assert.equal(graphicsUpgrades.sharpShadows,true);
assert.equal(graphicsUpgrades.reflections,false,'a saved off is kept');
assert.equal('bogus' in graphicsUpgrades,false);
const heard=[];const off=graphicsUpgrades.onChange((id,on)=>heard.push(id+':'+on));
graphicsUpgrades.set('reflections',true);graphicsUpgrades.set('nope',true);off();
assert.deepEqual(heard,['reflections:true']);assert.equal(JSON.parse(store.get('crossfire.graphics')).reflections,true);
assert.equal((graphicsUpgradesHtml().match(/data-gfx=/g)||[]).length,3);

// Sharper shadows: at least a 2048 map over at most a 90 m half-size box; off restores the preset exactly.
for(const p of Object.values(PRESETS)){
 graphicsUpgrades.set('sharpShadows',true);
 const on=shadowSettings(p);assert.equal(on.mapSize,Math.max(p.shadowMapSize,SHARP_SHADOWS.mapSize));assert.equal(on.distance,Math.min(p.shadowDistance,SHARP_SHADOWS.halfSize));
 graphicsUpgrades.set('sharpShadows',false);
 assert.deepEqual(shadowSettings(p),{mapSize:p.shadowMapSize,distance:p.shadowDistance});
}
const high=PRESETS.high;graphicsUpgrades.set('sharpShadows',true);
const texel=s=>2*s.distance/s.mapSize;
assert.ok(texel(shadowSettings(high))*2.6<=texel({mapSize:high.shadowMapSize,distance:high.shadowDistance})+1e-9,'about 2.7x sharper on High');
console.log('graphics-upgrades-test: ok');
