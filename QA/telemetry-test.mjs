// Anonymous play data: event schema, opt-out, Do Not Track, batching and caps, mission lifecycle, feedback sending and retry.
// Pure logic from dist/feedback-core.js (TelemetryClient with a stub sender). Run: node QA/telemetry-test.mjs
import assert from 'node:assert/strict';
import {LIMITS,KEYS,EVENT_SCHEMA,TelemetryClient,sanitizeEvent} from '../dist/feedback-core.js';
const memory=()=>{const m={};return{getItem:k=>m[k]??null,setItem:(k,v)=>{m[k]=String(v);},removeItem:k=>{delete m[k];},m};};
function make(opts={}){
 const sent=[];let now=1_800_000_000_000,fail=false;
 const client=new TelemetryClient({endpoint:'https://example.test/exec',storage:memory(),nav:{},now:()=>now,random:()=>.5,build:'r235x',scene:'mission-1',
  send:(url,body,o)=>{if(fail)return Promise.reject(new Error('offline'));sent.push({url,body:JSON.parse(body),beacon:!!o?.beacon});return Promise.resolve(true);},...opts});
 return{client,sent,tick:ms=>{now+=ms;},setFail:v=>{fail=v;}};
}
const eventsOf=sent=>sent.filter(s=>s.body.type==='events').flatMap(s=>s.body.events);

// ---- off when there is no endpoint (public main) or the tester turned it off
{const {client,sent}=make({endpoint:''});assert.equal(client.configured,false);assert.equal(client.enabled,false);
 assert.equal(client.track('session_start',{viewport:'1x1'}),false);assert.equal(client.playerId,'','no id is made when nothing is collected');
 await client.flush();assert.equal(sent.length,0,'an empty endpoint sends nothing');
 assert.deepEqual(await client.sendFeedback({note:'hi'},client.snapshot()),{ok:false,reason:'off'});}
{const {client}=make();assert.equal(client.enabled,true);client.setPlayData(false);assert.equal(client.enabled,false,'the tester switch turns it off at once');
 assert.equal(client.track('roster_set',{heroes:['volt']}),false);client.setPlayData(true);assert.equal(client.enabled,true);}
{const {client}=make({nav:{doNotTrack:'1'}});assert.equal(client.browserOff,true);assert.equal(client.enabled,false,'Do Not Track is honored');}
{const {client}=make({nav:{globalPrivacyControl:true}});assert.equal(client.enabled,false,'Global Privacy Control is honored');}
{const {client}=make({nav:{doNotTrack:'0',globalPrivacyControl:false}});assert.equal(client.enabled,true);}

// ---- schema: only allowed events and keys, no personal data
{const {client,sent}=make();
 assert.equal(client.track('keylogger',{keys:'abc'}),false,'unknown event names are dropped');
 client.track('mission_start',{hero:'volt',difficulty:'recon',roster:['volt','violet'],level:'Mission 1',loadout:{hero:'volt',basics:['lightning-beam'],ultimate:'sky-strike',variants:{'lightning-beam':'crescendo'},passives:[]},
  email:'a@b.c',name:'Brady',ip:'1.2.3.4',nested:{deep:1},contact:'me'});
 client.track('session_start',{viewport:'1280x720',pixelRatio:1.5,userAgent:'UA',quality:'high',graphics:{antialias:true,x:'no'},cookie:'secret'});
 await client.flush();
 const ev=eventsOf(sent);assert.equal(ev.length,2);
 for(const e of ev)for(const k of Object.keys(e.d))assert(EVENT_SCHEMA[e.e].includes(k),`${e.e}.${k} is allowed by EVENT_SCHEMA`);
 assert.equal(ev[0].d.hero,'volt');assert.equal(ev[0].d.difficulty,'recon');assert.deepEqual(ev[0].d.loadout.basics,['lightning-beam']);
 assert.equal(JSON.stringify(sent).match(/a@b\.c|Brady|1\.2\.3\.4|secret/),null,'personal values never appear in what is sent');
 assert.deepEqual(sanitizeEvent('error',{message:'Failed https://h/x.js?v=1',extra:1}),{message:'Failed https://h/x.js'});
 assert.equal(sanitizeEvent('nope',{}),null);}

// ---- every sent batch carries ids and the build, nothing else identifying
{const {client,sent}=make();client.track('roster_set',{heroes:['volt','ninja']});await client.flush();
 const b=sent[0].body;assert.equal(b.type,'events');assert.equal(b.v,1);assert.equal(b.build,'r235x');assert.equal(b.scene,'mission-1');
 assert.match(b.playerId,/^[a-z0-9]{16}$/);assert.match(b.sessionId,/^[a-z0-9]{12}$/);assert.deepEqual(Object.keys(b).sort(),['build','events','playerId','scene','sessionId','type','v']);
 assert.equal(client.storage.getItem(KEYS.player),b.playerId,'the player id is kept for the next visit');
 const again=make({storage:client.storage}).client;assert.equal(again.playerId,b.playerId);assert.notEqual(again.sessionId,undefined);}

// ---- opting out removes the stored id and the pending queue
{const {client,sent}=make({random:Math.random});client.track('roster_set',{heroes:['volt']});const id=client.playerId;assert(id);
 client.setPlayData(false);assert.equal(client.storage.getItem(KEYS.player),null,'the stored player id is removed');assert.equal(client.queue.length,0,'queued events are discarded');
 await client.flush();assert.equal(sent.length,0);assert.equal(client.playerId,'');
 client.setPlayData(true);assert.notEqual(client.playerId,id,'turning it back on starts a fresh anonymous id');}

// ---- batching and caps
{const {client,sent}=make();
 for(let i=0;i<120;i++)client.track('roster_set',{heroes:['volt']});
 await client.flush();const sizes=sent.map(s=>s.body.events.length);
 assert.deepEqual(sizes,[50,50,20],'at most 50 events per batch');
 for(const s of sent)assert(JSON.stringify(s.body).length<LIMITS.batchBytes+2000,'a batch stays near 20 KB');}
{const {client,sent}=make();
 for(let i=0;i<600;i++)client.track('mission_progress',{seconds:i,hp:1});
 await client.flush();assert.equal(eventsOf(sent).length,LIMITS.sessionEvents,'500 events per session at most');assert.equal(client.dropped,100);}
{const {client,sent}=make();
 for(let i=0;i<40;i++)client.track('mission_start',{level:'L'.repeat(150),hero:'h'.repeat(150),roster:Array(8).fill('r'.repeat(40)),
  loadout:{hero:'x',basics:Array(4).fill('b'.repeat(40)),variants:Object.fromEntries(Array.from({length:8},(_,k)=>['k'.repeat(30)+k,'v'.repeat(40)]))}});
 await client.flush();assert(sent.length>1,'large events split into more than one batch');
 for(const s of sent)assert(JSON.stringify(s.body).length<LIMITS.batchBytes+1500);assert.equal(eventsOf(sent).length,40,'nothing is lost by the split');}

// ---- errors: de-duplicated and capped at 10 per session
{const {client,sent}=make();
 assert.equal(client.track('error',{message:'same'}),true);assert.equal(client.track('error',{message:'same'}),false,'a repeat is skipped');
 for(let i=0;i<30;i++)client.track('error',{message:'distinct '+i});
 await client.flush();assert.equal(eventsOf(sent).filter(e=>e.e==='error').length,LIMITS.errorEvents,'at most ten error events');}

// ---- mission lifecycle
{const {client,sent,tick}=make();
 client.context=()=>({scene:'mission-1',hero:{id:'volt'},difficulty:'frontline',health:{hp:90,max:120},stats:{kills:7,damageTaken:30},missionSeconds:61});
 assert.equal(client.progressTick(),false,'no progress events outside a mission');
 client.startMission({hero:'volt',difficulty:'frontline'});client.progressTick();
 client.track('hero_down',{seconds:70,kills:9,difficulty:'frontline',hero:'volt'});
 assert.equal(client.endMission('defeat',{seconds:72,kills:9,damageDealt:5000,damageTaken:240,score:3100,grade:'C',points:775,hero:'volt',difficulty:'frontline'}),true);
 assert.equal(client.endMission('quit',{}),false,'a mission ends only once');
 await client.flush();const names=eventsOf(sent).map(e=>e.e);
 assert.deepEqual(names,['mission_start','mission_progress','hero_down','mission_end']);
 const end=eventsOf(sent).find(e=>e.e==='mission_end').d;assert.equal(end.outcome,'defeat');assert.equal(end.grade,'C');assert.equal(end.points,775);
 const prog=eventsOf(sent).find(e=>e.e==='mission_progress').d;assert.equal(prog.hp,90);assert.equal(prog.kills,7);assert.equal(prog.seconds,61);}
{const {client,sent,tick}=make();client.context=()=>({hero:{id:'ninja'},difficulty:'overrun',missionSeconds:33});
 client.startMission({hero:'ninja'});tick(120000);
 await client.pageHide();const ev=eventsOf(sent);
 assert.deepEqual(ev.map(e=>e.e),['mission_start','left_mid_mission','session_end']);assert.equal(ev[1].d.seconds,33);assert.equal(ev[1].d.hero,'ninja');assert.equal(ev[2].d.seconds,120);
 assert.equal(sent.at(-1).beacon,true,'the page-hide flush uses a beacon');
 assert.equal(await client.pageHide(),0,'session_end is sent once');}
{const {client,sent}=make();client.track('roster_set',{heroes:['volt']});
 const p=client.flush({beacon:true});assert.equal(sent.length,1,'every batch is started before flush() returns');await p;}

// ---- failed sends are dropped, not retried forever, and never throw
{const {client,sent,setFail}=make();setFail(true);client.track('roster_set',{heroes:['volt']});const n=await client.flush();assert.equal(n,1);assert.equal(client.dropped,1);assert.equal(client.queue.length,0);assert.equal(sent.length,0);}
{const {client}=make({send:()=>{throw new Error('sync boom');}});client.track('roster_set',{heroes:['volt']});await client.flush();assert.equal(client.dropped,1,'a throwing sender is contained');}

// ---- feedback: send, fail, retry, de-duplicate by id
{const {client,sent,setFail}=make();client.context=()=>({scene:'mission-3',hero:{id:'lux',name:'Luxmancer'},difficulty:'zero-hour',loadout:{hero:'lux',basics:['sunlance','comet'],ultimate:'sunfall'}});
 const snap=client.snapshot();
 setFail(true);let r=await client.sendFeedback({id:'n1',note:'Boss beam is too long',category:'bug',rating:'down'},snap);
 assert.deepEqual({ok:r.ok,reason:r.reason},{ok:false,reason:'network'});assert.equal(client.retry.all().length,1,'a failed note is queued');
 r=await client.sendFeedback({id:'n1',note:'Boss beam is too long (edited)',category:'bug'},snap);assert.equal(client.retry.all().length,1,'resending the same note replaces its queue entry');
 setFail(false);r=await client.sendFeedback({id:'n1',note:'Boss beam is too long (edited)',category:'bug'},snap);assert.equal(r.ok,true);
 assert.equal(client.retry.all().length,0,'success clears the queue entry');
 const fb=sent.map(s=>s.body).filter(b=>b.type==='feedback');assert.equal(fb.length,1);
 assert.equal(fb[0].heroId,'lux');assert.equal(fb[0].difficulty,'zero-hour');assert.equal(fb[0].scene,'mission-3');assert.match(fb[0].loadoutText,/sunlance/);
 assert.equal(sent[0].beacon,false);}
{const {client,sent,setFail}=make();setFail(true);await client.sendFeedback({id:'a',note:'first'},client.snapshot());await client.sendFeedback({id:'b',note:'second'},client.snapshot());
 assert.equal(client.retry.all().length,2);setFail(false);assert.equal(await client.retryPending(),2);assert.equal(client.retry.all().length,0);
 assert.deepEqual(sent.map(s=>s.body.note),['first','second'],'queued notes are resent in order');}
{const {client}=make();assert.deepEqual(await client.sendFeedback({id:'x',note:'   '},client.snapshot()),{ok:false,reason:'empty'});}

// ---- survey: sent like a note, queued and resent when it fails, recorded once, ids only while play data is on
{const {client,sent,setFail}=make();client.context=()=>({scene:'mission-3',hero:{id:'volt',name:'Volt Rush'},difficulty:'overrun'});const snap=client.snapshot();
 setFail(true);let r=await client.sendSurvey({id:'sv1',answers:{change:'Lava is too hard to read',fun:4}},snap);
 assert.deepEqual({ok:r.ok,reason:r.reason},{ok:false,reason:'network'});assert.equal(client.retry.all().length,1,'a failed survey is queued');assert.equal(client.retry.all()[0].type,'survey');
 r=await client.sendSurvey({id:'sv1',answers:{change:'Lava is too hard to read',fun:4}},snap);assert.equal(client.retry.all().length,1,'resending replaces the queue entry');
 setFail(false);assert.equal(await client.retryPending(),1,'the queued survey is resent later');assert.equal(client.retry.all().length,0);
 r=await client.sendSurvey({id:'sv2',answers:{fun:5}},snap);assert.equal(r.ok,true);
 const sv=sent.map(s=>s.body).filter(b=>b.type==='survey');assert.deepEqual(sv.map(b=>b.id),['sv1','sv2']);
 assert.equal(sv[0].heroId,'volt');assert.equal(sv[0].answers.fun,4);assert.match(sv[0].playerId,/^[a-z0-9]{16}$/);assert.equal(sv[0].scene,'mission-3');}
{const {client,sent}=make();client.setPlayData(false);const r=await client.sendSurvey({id:'sv3',answers:{fun:2}},client.snapshot());
 assert.equal(r.ok,true,'a survey the tester chose to send still goes when play data is off');
 const b=sent.map(s=>s.body).find(x=>x.type==='survey');assert.equal(b.playerId,'');assert.equal(b.sessionId,'','but it carries no ids');}
{const {client}=make({endpoint:''});assert.deepEqual(await client.sendSurvey({id:'x',answers:{fun:3}},client.snapshot()),{ok:false,reason:'off'});}
{const {client}=make();assert.deepEqual(await client.sendSurvey({id:'x',answers:{}},client.snapshot()),{ok:false,reason:'empty'});}

// ---- feedback from someone who turned play data off carries no ids
{const {client,sent}=make();client.setPlayData(false);await client.sendFeedback({id:'z',note:'works for me',contact:'me@example.com'},client.snapshot());
 const b=sent[0].body;assert.equal(b.playerId,'');assert.equal(b.sessionId,'','no ids when play data is off');assert.equal(b.contact,'me@example.com','a contact typed on purpose is still sent');}
{const {client,sent}=make({nav:{doNotTrack:'1'}});await client.sendFeedback({id:'z',note:'dnt'},client.snapshot());assert.equal(sent[0].body.playerId,'','Do Not Track also removes the ids from feedback');}

console.log('PASS Telemetry: schema whitelist, opt-out, Do Not Track, batching and caps, mission lifecycle, feedback retry');
