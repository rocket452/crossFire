const url=new URL(location.href);
if(url.searchParams.get('scene')==='bastion'){url.searchParams.set('scene','testing');url.searchParams.set('enemy','bastion');history.replaceState(null,'',url);}
if(url.searchParams.get('scene')==='shuriken'){url.searchParams.set('scene','testing');history.replaceState(null,'',url);}
if(url.searchParams.get('scene')==='practice'){url.searchParams.set('scene','testing');url.searchParams.set('practice','1');history.replaceState(null,'',url);}
// The menu score begins with the page, before the battle bundle is even fetched, so the title screen never opens silent.
// Scenes that open straight into a mission (convoy, testing arena, mission 2/3) keep their own audio and start no menu score.
const {menuMusic}=await import('./menu-music.js?v=r190x');
const scene=url.searchParams.get('scene')||'mission-1',practice=url.searchParams.has('practice');
if(scene==='mission-1'||scene==='evacuation'||scene==='wave-defense'||scene==='city-liberation'||scene==='city-liberation-loadout'||practice)menuMusic.start();
await import('./battle.js?v=title-sound-5');
