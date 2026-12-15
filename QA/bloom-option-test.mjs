import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const r=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
assert.match(r('audio-options.js'),/data-bloom[\s\S]*bloomOption\.enabled\?' checked'/,'options menu has the bloom checkbox');
assert.match(r('audio-options.js'),/box\.onchange=\(\)=>bloomOption\.set\(box\.checked\)/);
assert.match(r('asset-city-lighting.js'),/this\.bloom&&bloomOption\.enabled&&!\(perfTradeoffs\.bloom&&getQuality\(\)==='low'\)\) this\.bloom\.render/,'bloom pass is skipped when disabled');
assert.match(r('quality-presets.js'),/crossfire\.bloom/);
console.log('PASS bloom checkbox wired to the render pass and remembered');
