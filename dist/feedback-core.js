// Feedback box and anonymous play data: all the logic that needs no DOM or WebGL, so Node can test it
// (QA/feedback-test.mjs, QA/telemetry-test.mjs). The panel is feedback.js; the shared singleton is telemetry.js.
// Nothing here sends names, emails or IP addresses. A contact is only included when a tester types one on purpose.

export const LIMITS=Object.freeze({
 note:2000,surveyText:600,contact:120,field:160,errors:5,errorChars:300,feedbackBytes:10000,
 batchEvents:50,batchBytes:20000,sessionEvents:500,errorEvents:10,retryQueue:20
});
export const COOLDOWN_MS=10000;
export const CATEGORIES=Object.freeze(['bug','balance','idea','other']);
export const RATINGS=Object.freeze(['up','down']);
export const KEYS=Object.freeze({optOut:'crossfire.playData',player:'crossfire.playerId',queue:'crossfire.feedbackQueue',notice:'crossfire.playData.notice',surveyDone:'crossfire.surveyDone'});
export const NOTICE_TEXT='Anonymous play data (hero, level, how far you get, performance) is collected to improve the game. No names or personal details.';
export const SENT_WITH_TEXT='Sent with your note: level, hero, loadout, difficulty, game state and browser. Contact details are only included if you add them.';

// ---------------------------------------------------------------- cleaning
const CONTROL=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
export function clip(value,max,{multiline=false}={}){
 if(value===null||value===undefined)return '';
 let s=String(value).replace(CONTROL,'');
 if(!multiline)s=s.replace(/[\r\n\t]+/g,' ');
 return s.trim().slice(0,max);
}
export const num=(v,digits=0)=>{if(v===null||v===undefined||v==='')return null;const n=+v;if(!Number.isFinite(n))return null;const k=10**digits;return Math.round(n*k)/k;};
// Console messages can hold URLs with query strings (cache tags, tokens): drop them.
export const stripQuery=text=>String(text??'').replace(/\?[^\s)"'\]]*/g,'');
const list=(v,count,len)=>Array.isArray(v)?v.slice(0,count).map(x=>clip(x,len)).filter(Boolean):[];
export function cleanFlags(flags){
 const out={};if(!flags||typeof flags!=='object')return out;
 for(const [k,v] of Object.entries(flags).slice(0,16))if(typeof v==='boolean')out[clip(k,30)]=v;
 return out;
}
export function cleanLoadout(l){
 if(!l||typeof l!=='object')return null;
 const out={hero:clip(l.hero,24),basics:list(l.basics,4,40),ultimate:clip(l.ultimate,40),passives:list(l.passives,4,40),variants:{}};
 if(l.variants&&typeof l.variants==='object')for(const [k,v] of Object.entries(l.variants).slice(0,8))out.variants[clip(k,40)]=clip(v,40);
 return out;
}
const named=(id,variants)=>variants&&variants[id]?`${id} (${variants[id]})`:String(id);
// "kunai (deep-quiver) + slash | ult laser-star | passive smoke-and-mirrors"
export function readableLoadout(l){
 if(!l||typeof l!=='object')return '';
 const parts=[];
 if(Array.isArray(l.basics)&&l.basics.length)parts.push(l.basics.map(a=>named(a,l.variants)).join(' + '));
 if(l.ultimate)parts.push('ult '+named(l.ultimate,l.variants));
 if(Array.isArray(l.passives)&&l.passives.length)parts.push('passive '+l.passives.join(', '));
 return clip(parts.join(' | '),LIMITS.field*2);
}
// The game-side snapshot (battle.js provides it) reduced to flat, bounded fields.
export function sanitizeContext(raw){
 const r=raw&&typeof raw==='object'?raw:{},hero=r.hero&&typeof r.hero==='object'?r.hero:{},health=r.health||{},stats=r.stats||{},un=r.unlocked||{};
 return{
  scene:clip(r.scene,40),level:clip(r.level,80),district:clip(r.district,60),
  heroId:clip(hero.id,24),heroName:clip(hero.name,60),roster:list(r.roster,6,24),
  loadout:cleanLoadout(r.loadout),difficulty:clip(r.difficulty,24),
  hp:num(health.hp),maxHp:num(health.max),shield:num(health.shield),
  kills:num(stats.kills),damageDealt:num(stats.damageDealt),damageTaken:num(stats.damageTaken),
  missionSeconds:num(r.missionSeconds),points:num(r.points),
  unlockedVariants:num(un.variants),unlockedPassives:num(un.passives),
  unlockAll:typeof r.unlockAll==='boolean'?r.unlockAll:null
 };
}
export function cleanErrors(errors){return Array.isArray(errors)?errors.slice(-LIMITS.errors).map(e=>clip(stripQuery(e),LIMITS.errorChars)).filter(Boolean):[];}
export function cleanEnv(e){
 const env=e&&typeof e==='object'?e:{},fps=env.fps||{};
 return{
  build:clip(env.build,40),playerId:clip(env.playerId,64),sessionId:clip(env.sessionId,64),
  sessionSeconds:num(env.sessionSeconds),fpsAvg:num(fps.avg,1),fpsMin:num(fps.min,1),
  errors:cleanErrors(env.errors),userAgent:clip(env.userAgent,220),viewport:clip(env.viewport,24),
  pixelRatio:num(env.pixelRatio,2),quality:clip(env.quality,24),graphics:cleanFlags(env.graphics)
 };
}
export function buildFeedbackPayload({id,note,category,rating,contact,context,env,now=Date.now()}={}){
 const text=clip(note,LIMITS.note,{multiline:true});
 if(!text)return null;
 const c=sanitizeContext(context),payload={
  type:'feedback',v:1,id:clip(id,40),time:new Date(now).toISOString(),
  category:CATEGORIES.includes(category)?category:'',rating:RATINGS.includes(rating)?rating:'',
  note:text,contact:clip(contact,LIMITS.contact),...c,loadoutText:readableLoadout(c.loadout),...cleanEnv(env)
 };
 if(JSON.stringify(payload).length>LIMITS.feedbackBytes){payload.errors=[];payload.graphics={};}
 return payload;
}

// ---------------------------------------------------------------- end-of-game survey
// Shown on the "thanks for playing" screen after the final mission is won (final-thanks.js). The first question is the one thing the
// tester would change. `dynamic:'heroes'` options are supplied by the game when the screen opens. Answers are keyed by `id`; the Sheet's
// Survey tab has one column per id (source/feedback/Code.gs), so renaming an id means renaming its column.
const opts=pairs=>pairs.map(([id,label])=>({id,label}));
export const SURVEY_QUESTIONS=Object.freeze([
 {id:'change',type:'text',label:'If you could change one thing, what would it be?',placeholder:'The one thing that would make the biggest difference'},
 {id:'fun',type:'scale',label:'How fun was it overall?',low:'Not fun',high:'Loved it'},
 {id:'difficulty',type:'choice',label:'How was the difficulty?',options:opts([['too-easy','Too easy'],['just-right','About right'],['too-hard','Too hard']])},
 {id:'favoriteMission',type:'choice',label:'Favorite mission?',options:opts([['mission-1','1 · City Battle'],['mission-2','2 · Dreadnought Fleet'],['mission-3','3 · Inferno'],['mission-4','4 · Last Lift']])},
 {id:'favoriteHero',type:'choice',label:'Favorite hero?',dynamic:'heroes'},
 {id:'clarity',type:'choice',label:'Did you always know what to do?',options:opts([['yes','Yes'],['mostly','Mostly'],['no','Not really']])},
 {id:'performance',type:'choice',label:'How did it run on your device?',options:opts([['smooth','Smooth'],['some-stutter','Some stutter'],['choppy','Choppy']])},
 {id:'replay',type:'choice',label:'Would you play more?',options:opts([['definitely','Definitely'],['maybe','Maybe'],['no','Probably not']])},
 {id:'best',type:'text',label:'What was the best moment?',placeholder:'A fight, a hero, a surprise'}
]);
const HERO_ID=/^[a-z0-9-]{1,24}$/;
// Only known questions and valid answers survive: scale 1 to 5, choices from their list (heroes: a short id), text clipped.
export function cleanSurveyAnswers(raw){
 const out={},src=raw&&typeof raw==='object'?raw:{};
 for(const q of SURVEY_QUESTIONS){
  const v=src[q.id];if(v===undefined||v===null||v==='')continue;
  if(q.type==='scale'){const n=Math.round(+v);if(n>=1&&n<=5)out[q.id]=n;}
  else if(q.type==='choice'){const s=String(v);if(q.options?q.options.some(o=>o.id===s):HERO_ID.test(s))out[q.id]=s;}
  else{const s=clip(v,LIMITS.surveyText,{multiline:true});if(s)out[q.id]=s;}
 }
 return out;
}
// Same game state and browser details as a feedback note, plus the answers. null when nothing was answered.
export function buildSurveyPayload({id,answers,contact,context,env,now=Date.now()}={}){
 const a=cleanSurveyAnswers(answers);if(!Object.keys(a).length)return null;
 const c=sanitizeContext(context),payload={
  type:'survey',v:1,id:clip(id,40),time:new Date(now).toISOString(),answers:a,contact:clip(contact,LIMITS.contact),
  ...c,loadoutText:readableLoadout(c.loadout),...cleanEnv(env)
 };
 if(JSON.stringify(payload).length>LIMITS.feedbackBytes){payload.errors=[];payload.graphics={};}
 return payload;
}

// ---------------------------------------------------------------- events
// The only events and keys that may leave the browser. Anything else is dropped, so personal data cannot slip in.
export const EVENT_SCHEMA=Object.freeze({
 session_start:['viewport','pixelRatio','userAgent','quality','graphics'],
 roster_set:['heroes'],
 difficulty_set:['difficulty'],
 mission_start:['hero','loadout','difficulty','roster','level','district'],
 mission_progress:['seconds','hp','maxHp','kills','damageTaken','fpsAvg','fpsMin'],
 hero_down:['seconds','kills','difficulty','hero','source'],
 mission_end:['outcome','seconds','kills','damageDealt','damageTaken','score','grade','points','hero','difficulty'],
 left_mid_mission:['seconds','hero','difficulty'],
 error:['message'],
 session_end:['seconds']
});
function cleanValue(key,v){
 if(key==='loadout')return cleanLoadout(v);
 if(key==='graphics')return cleanFlags(v);
 if(key==='message')return clip(stripQuery(v),LIMITS.errorChars);
 if(Array.isArray(v))return list(v,8,40);
 if(typeof v==='number')return num(v,2);
 if(typeof v==='boolean')return v;
 if(v===null||v===undefined)return null;
 return clip(v,LIMITS.field);
}
export function sanitizeEvent(name,data){
 const allowed=EVENT_SCHEMA[name];if(!allowed)return null;
 const src=data&&typeof data==='object'?data:{},d={};
 for(const key of allowed)if(key in src)d[key]=cleanValue(key,src[key]);
 return d;
}

// ---------------------------------------------------------------- small helpers
export function makeId(random=Math.random,length=12){return Array.from({length},()=>Math.floor(random()*36).toString(36)).join('');}
// The build is the game-entry.js cache tag in index.html, which changes with every retag.
export function buildTag(sources){for(const s of sources||[]){const m=/game-entry\.js\?v=([\w.-]+)/.exec(String(s||''));if(m)return m[1];}return '';}
export class Cooldown{
 constructor(ms=COOLDOWN_MS,now=()=>Date.now()){this.ms=ms;this.now=now;this.at=-Infinity;}
 ready(){return this.now()-this.at>=this.ms;}
 remaining(){return Math.max(0,Math.ceil((this.ms-(this.now()-this.at))/1000));}
 mark(){this.at=this.now();}
}
export class ErrorBuffer{
 constructor(){this.items=[];}
 push(text){
  const m=clip(stripQuery(text),LIMITS.errorChars);
  if(!m||this.items[this.items.length-1]===m)return '';
  this.items.push(m);if(this.items.length>LIMITS.errors)this.items.shift();return m;
 }
 list(){return[...this.items];}
}
const argText=a=>{try{return a instanceof Error?`${a.name}: ${a.message}`:typeof a==='string'?a:String(a);}catch{return '[unprintable]';}};
const fileName=f=>String(f||'').split('?')[0].split('/').pop();
// Last few console errors, kept in memory. Installed once, before the game boots, so load failures are caught too.
export function installErrorCapture(win,buffer,onError=()=>{}){
 if(!win||win.__crossfireErrorCapture)return false;
 win.__crossfireErrorCapture=true;
 const add=text=>{try{const m=buffer.push(text);if(m)onError(m);}catch{}};
 win.addEventListener('error',e=>add(`${e.message||'Error'}${e.filename?` (${fileName(e.filename)}:${e.lineno||0})`:''}`));
 win.addEventListener('unhandledrejection',e=>add('Unhandled rejection: '+argText(e.reason)));
 const con=win.console;
 if(con&&typeof con.error==='function'){const original=con.error.bind(con);con.error=(...args)=>{add(args.map(argText).join(' '));original(...args);};}
 return true;
}
// Rolling frame-time window: the average and lowest frame rate over roughly the last five seconds. Fixed buffer, no per-frame allocation.
export class FpsSampler{
 constructor(size=300){this.d=new Float32Array(size);this.n=0;this.i=0;this.last=0;}
 frame(now){
  if(this.last){const dt=now-this.last;if(dt>0&&dt<1000){this.d[this.i]=dt;this.i=(this.i+1)%this.d.length;if(this.n<this.d.length)this.n++;}}
  this.last=now;
 }
 reset(){this.last=0;}
 stats(){
  if(this.n<10)return null;
  let sum=0,max=0;for(let k=0;k<this.n;k++){const v=this.d[k];sum+=v;if(v>max)max=v;}
  return{avg:1000*this.n/sum,min:1000/max};
 }
}
// Notes that could not be sent yet. Stored as a small JSON list; the oldest are dropped first.
export class RetryQueue{
 constructor(storage,key=KEYS.queue,cap=LIMITS.retryQueue){this.storage=storage;this.key=key;this.cap=cap;}
 all(){try{const v=JSON.parse(this.storage?.getItem(this.key)||'[]');return Array.isArray(v)?v:[];}catch{return [];}}
 save(items){try{this.storage?.setItem(this.key,JSON.stringify(items.slice(-this.cap)));}catch{}}
 add(payload){if(!payload||JSON.stringify(payload).length>LIMITS.feedbackBytes)return;this.save([...this.all().filter(x=>!payload.id||x.id!==payload.id),payload]);}
 remove(id){if(id)this.save(this.all().filter(x=>x.id!==id));}
}

// ---------------------------------------------------------------- the client
// One per page. `send(url,body,{beacon})` is injected (fetch / sendBeacon in the browser, a stub in tests).
export class TelemetryClient{
 constructor({endpoint='',storage=null,nav={},send=()=>true,now=()=>Date.now(),random=Math.random,build='',scene=''}={}){
  Object.assign(this,{endpoint,storage,nav,send,now,random,build,scene});
  this.queue=[];this.accepted=0;this.dropped=0;this.errorEvents=0;this.seenErrors=new Set();
  this.startedAt=now();this.sessionId=makeId(random,12);this._player='';this.mission=null;this.ended=false;this.started=false;
  this.errors=new ErrorBuffer();this.fps=null;this.retry=new RetryQueue(storage);
  this.context=()=>({});this.envProvider=()=>({});this.hooks={onOpen(){},onClose(){}};
 }
 // battle.js registers the game-state snapshot, and what to do while the box is open (pause, release the pointer).
 setContext(fn){if(typeof fn==='function')this.context=fn;}
 setHooks(h){if(h&&typeof h==='object')Object.assign(this.hooks,h);}
 get configured(){return !!this.endpoint;}
 get browserOff(){const n=this.nav||{};return n.doNotTrack==='1'||n.doNotTrack==='yes'||n.globalPrivacyControl===true;}
 get userOff(){try{return this.storage?.getItem(KEYS.optOut)==='off';}catch{return !!this._memoryOff;}}
 get enabled(){return this.configured&&!this.userOff&&!this.browserOff;}
 setPlayData(on){
  this._memoryOff=!on;
  try{this.storage?.setItem(KEYS.optOut,on?'on':'off');if(!on)this.storage?.removeItem(KEYS.player);}catch{}
  if(!on){this.queue.length=0;this._player='';}
 }
 get playerId(){
  if(!this.enabled)return '';
  if(this._player)return this._player;
  try{this._player=this.storage?.getItem(KEYS.player)||'';}catch{}
  if(!this._player){this._player=makeId(this.random,16);try{this.storage?.setItem(KEYS.player,this._player);}catch{}}
  return this._player;
 }
 safeContext(){try{return this.context()||{};}catch{return {};}}
 // What a feedback note or event batch carries about the browser and session. Ids are left out when play data is off.
 env(){
  let extra={};try{extra=this.envProvider()||{};}catch{}
  const ids=this.enabled?{playerId:this.playerId,sessionId:this.sessionId}:{};
  return{...extra,build:this.build,...ids,sessionSeconds:(this.now()-this.startedAt)/1000,fps:this.fps?.stats()||{},errors:this.errors.list()};
 }
 snapshot(){return{context:this.safeContext(),env:this.env()};}

 track(name,data){
  if(!this.enabled)return false;
  const d=sanitizeEvent(name,data);if(!d)return false;
  if(name==='error'){
   if(this.errorEvents>=LIMITS.errorEvents||this.seenErrors.has(d.message))return false;
   this.seenErrors.add(d.message);this.errorEvents++;
  }
  if(this.accepted>=LIMITS.sessionEvents){this.dropped++;return false;}
  this.accepted++;this.queue.push({t:new Date(this.now()).toISOString(),e:name,d});
  return true;
 }
 takeBatch(){
  const out=[];let bytes=0;
  while(this.queue.length&&out.length<LIMITS.batchEvents){
   const size=JSON.stringify(this.queue[0]).length;
   if(out.length&&bytes+size>LIMITS.batchBytes)break;
   bytes+=size;out.push(this.queue.shift());
  }
  return out;
 }
 // Every send is started before this returns, so a pagehide flush with {beacon:true} gets all its batches out.
 flush({beacon=false}={}){
  if(!this.enabled||!this.queue.length)return Promise.resolve(0);
  const jobs=[];let count=0;
  while(this.queue.length){
   const batch=this.takeBatch();count+=batch.length;
   const body=JSON.stringify({type:'events',v:1,playerId:this.playerId,sessionId:this.sessionId,build:clip(this.build,40),scene:clip(this.scene,40),events:batch});
   try{jobs.push(Promise.resolve(this.send(this.endpoint,body,{beacon})).catch(()=>{this.dropped+=batch.length;}));}catch{this.dropped+=batch.length;}
  }
  return Promise.all(jobs).then(()=>count);
 }

 startMission(data){this.mission={startedAt:this.now()};return this.track('mission_start',data);}
 endMission(outcome,data){
  if(!this.mission)return false;
  this.mission=null;
  const ok=this.track('mission_end',{...data,outcome});this.flush();return ok;
 }
 progressTick(){
  if(!this.mission||!this.enabled)return false;
  const c=sanitizeContext(this.safeContext()),f=this.fps?.stats()||{};
  return this.track('mission_progress',{seconds:c.missionSeconds,hp:c.hp,maxHp:c.maxHp,kills:c.kills,damageTaken:c.damageTaken,fpsAvg:f.avg,fpsMin:f.min});
 }
 pageHide(){
  if(this.ended)return Promise.resolve(0);
  this.ended=true;
  if(this.mission){const c=sanitizeContext(this.safeContext());this.mission=null;this.track('left_mid_mission',{seconds:c.missionSeconds,hero:c.heroId,difficulty:c.difficulty});}
  this.track('session_end',{seconds:(this.now()-this.startedAt)/1000});
  return this.flush({beacon:true});
 }

 // Feedback notes and survey answers. The context and env come from snapshot(), taken when the box or screen was opened.
 // A failed send is kept in the retry queue and resent on a later visit (de-duplicated by id here and in the Sheet script).
 async deliver(payload){
  if(!payload)return{ok:false,reason:'empty'};
  if(!this.configured)return{ok:false,reason:'off'};
  try{await this.send(this.endpoint,JSON.stringify(payload),{beacon:false});}
  catch{this.retry.add(payload);return{ok:false,reason:'network'};}
  this.retry.remove(payload.id);this.retryPending();
  return{ok:true,payload};
 }
 sendFeedback(input,snapshot){return this.deliver(buildFeedbackPayload({...input,context:snapshot?.context,env:snapshot?.env,now:this.now()}));}
 sendSurvey(input,snapshot){return this.deliver(buildSurveyPayload({...input,context:snapshot?.context,env:snapshot?.env,now:this.now()}));}
 // Resend notes that failed earlier, one at a time, stopping at the first failure.
 async retryPending(){
  if(!this.configured)return 0;
  let sent=0;
  for(const item of this.retry.all()){
   try{await this.send(this.endpoint,JSON.stringify(item),{beacon:false});this.retry.remove(item.id);sent++;}catch{break;}
  }
  return sent;
 }
}
