// The page-wide feedback and anonymous play-data client (logic in feedback-core.js, setup in source/FEEDBACK.md).
// Other modules import `telemetry` and call telemetry.track(...), startMission(...), endMission(...). Every call is a quiet
// no-op while FEEDBACK_ENDPOINT is empty (public main) or the tester has turned play data off, and none of it can throw into the game.
import {FEEDBACK_ENDPOINT} from './feedback-config.js?v=r236x';
import {TelemetryClient,FpsSampler,buildTag,installErrorCapture} from './feedback-core.js?v=r236x';

const win=typeof window!=='undefined'?window:null;
const safe=f=>{try{return f();}catch{return null;}};
const random=()=>{try{return win.crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;}catch{return Math.random();}};
// text/plain is a CORS-safelisted type, so neither call triggers a preflight request (Apps Script does not answer one).
function send(url,body,{beacon=false}={}){
 if(beacon&&win.navigator.sendBeacon){try{if(win.navigator.sendBeacon(url,new Blob([body],{type:'text/plain;charset=UTF-8'})))return true;}catch{}}
 return win.fetch(url,{method:'POST',mode:'no-cors',keepalive:true,headers:{'Content-Type':'text/plain;charset=UTF-8'},body}).then(()=>true);
}
export const telemetry=new TelemetryClient({
 endpoint:win?FEEDBACK_ENDPOINT:'',
 storage:win?safe(()=>win.localStorage):null,
 nav:win?{doNotTrack:win.navigator?.doNotTrack??win.doNotTrack,globalPrivacyControl:win.navigator?.globalPrivacyControl}:{},
 send:win?send:()=>true,random,
 build:win?buildTag([...win.document.scripts].map(s=>s.src)):'',
 scene:win?(new URLSearchParams(win.location.search).get('scene')||'mission-1'):''
});

// Error capture, the frame-rate window, flush timers and session_start. Called once from initFeedback() (feedback.js).
export function startTelemetry(){
 const t=telemetry;
 if(!win||t.started||!t.configured)return false;
 t.started=true;
 installErrorCapture(win,t.errors,message=>t.track('error',{message}));
 t.fps=new FpsSampler();
 const tick=now=>{t.fps.frame(now);win.requestAnimationFrame(tick);};
 win.requestAnimationFrame(tick);
 win.addEventListener('pagehide',()=>{t.pageHide();});
 win.document.addEventListener('visibilitychange',()=>{if(win.document.visibilityState==='hidden')t.flush({beacon:true});else t.fps.reset();});
 win.setInterval(()=>{t.flush();},30000);
 win.setInterval(()=>{t.progressTick();},60000);
 t.track('session_start',t.env());
 t.retryPending();
 return true;
}
