import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const r=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
assert.match(r('audio-options.js'),/data-bloom[\s\S]*bloomOption\.enabled\?' checked'/,'options menu has the bloom checkbox');
assert.match(r('audio-options.js'),/box\.onchange=\(\)=>bloomOption\.set\(box\.checked\)/);
const {AssetCityLighting}=await import('../dist/asset-city-lighting.js');
const {bloomOption}=await import('../dist/quality-presets.js?v=r378x');
const calls=[],previous={},world={};
let target=previous;
const lighting=Object.assign(Object.create(AssetCityLighting.prototype),{
 sky:{position:{copy(){}}},lights:[],bloom:{world,render(){calls.push('bloom')}},
 renderer:{getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},
  compileAsync(){calls.push(target);},render(){calls.push('direct');}}
});
for(const enabled of [false,true]){
 bloomOption.set(enabled);
 lighting.warmup({}, {});
 assert.equal(target,previous,'warmup restores the previous render target');
 lighting.render({}, {},0);
}
assert.deepEqual(calls,[previous,'direct',world,'bloom']);
assert.match(r('quality-presets.js'),/crossfire\.bloom/);
console.log('PASS bloom checkbox wired to the render pass and remembered');
