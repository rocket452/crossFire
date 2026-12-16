import {embeddedMission,setMenuMusicStopper} from './mission-handoff.js?v=music-stop-1';
const url=new URL(location.href);
// Feedback box and anonymous play data. Started first (and not awaited) so console errors during loading are captured; does nothing while FEEDBACK_ENDPOINT is empty.
import('./feedback.js?v=r374x').then(m=>m.initFeedback()).catch(error=>console.warn('Feedback unavailable',error));
if(url.searchParams.get('scene')==='bastion'){url.searchParams.set('scene','testing');url.searchParams.set('enemy','bastion');history.replaceState(null,'',url);}
if(url.searchParams.get('scene')==='shuriken'){url.searchParams.set('scene','testing');history.replaceState(null,'',url);}
if(url.searchParams.get('scene')==='practice'){url.searchParams.set('scene','testing');url.searchParams.set('practice','1');history.replaceState(null,'',url);}
// The menu score begins with the page, before the battle bundle is even fetched, so the title screen never opens silent.
// Scenes that open straight into a mission (convoy, testing arena, mission 2/3) keep their own audio and start no menu score.
const {menuMusic}=await import('./menu-music.js?v=r374x');
const {MissionMusic}=await import('./mission-music.js?v=r374x');
setMenuMusicStopper(fade=>{menuMusic.stop(fade);MissionMusic.stopMenu(fade);});
const scene=url.searchParams.get('scene')||'mission-1',practice=url.searchParams.has('practice');
// Quitting a mission returns to the title in silence; the theme only starts on a fresh visit.
let quietTitle=false;try{quietTitle=sessionStorage.getItem('crossfire.quietTitle')==='1';sessionStorage.removeItem('crossfire.quietTitle');}catch{}
menuMusic.hold(quietTitle);
if(!embeddedMission()&&!quietTitle&&(scene==='mission-1'||scene==='wave-defense'||practice))menuMusic.start();
await import('./battle.js?v=mission2-missile-navigation-1');
menuMusic.hold(false);
