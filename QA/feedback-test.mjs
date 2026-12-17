// Feedback box logic: payload builder, cleaning limits, cooldown, retry queue, console-error capture and frame-rate sampler.
// Pure logic from dist/feedback-core.js, so it runs in plain Node. Run: node QA/feedback-test.mjs
import assert from 'node:assert/strict';
import {LIMITS,COOLDOWN_MS,CATEGORIES,RATINGS,KEYS,clip,num,stripQuery,cleanLoadout,readableLoadout,sanitizeContext,cleanEnv,
 buildFeedbackPayload,SURVEY_QUESTIONS,cleanSurveyAnswers,buildSurveyPayload,Cooldown,ErrorBuffer,installErrorCapture,FpsSampler,RetryQueue,buildTag,makeId} from '../dist/feedback-core.js';
const memory=()=>{const m={};return{getItem:k=>m[k]??null,setItem:(k,v)=>{m[k]=String(v);},removeItem:k=>{delete m[k];},m};};

// ---- clip / num / stripQuery
assert.equal(clip('  hello\u0000 world\u0007  ',50),'hello world','control characters are removed and the text is trimmed');
assert.equal(clip('a\nb\tc',50),'a b c','single-line fields flatten newlines');
assert.equal(clip('a\nb',50,{multiline:true}),'a\nb','notes keep their line breaks');
assert.equal(clip('x'.repeat(500),40).length,40);
assert.equal(clip(null,10),'');assert.equal(clip(undefined,10),'');
assert.equal(num('12.345',1),12.3);assert.equal(num(null),null);assert.equal(num(''),null);assert.equal(num('abc'),null);assert.equal(num(Infinity),null);
assert.equal(stripQuery('Failed https://x.test/city.glb?v=3&token=abc (404)'),'Failed https://x.test/city.glb (404)','query strings are dropped');

// ---- loadout
const loadout={hero:'ninja',basics:['kunai','slash'],ultimate:'laser-star',variants:{kunai:'deep-quiver',slash:'classic-slash'},passives:['smoke-and-mirrors']};
assert.equal(readableLoadout(loadout),'kunai (deep-quiver) + slash (classic-slash) | ult laser-star | passive smoke-and-mirrors');
assert.equal(readableLoadout(null),'');
assert.equal(cleanLoadout(null),null,'a hero without a loadout records null');
assert.deepEqual(cleanLoadout({...loadout,secret:'x',basics:['a','b','c','d','e','f']}).basics,['a','b','c','d'],'at most four basics, unknown keys dropped');
assert.equal('secret' in cleanLoadout({...loadout,secret:'x'}),false);

// ---- context
const ctx=sanitizeContext({scene:'mission-2',level:'Mission 2 — Dreadnought Fleet',hero:{id:'volt',name:'Volt Rush'},roster:['volt','violet','rift'],loadout,difficulty:'overrun',
 health:{hp:80.4,max:120,shield:5},stats:{kills:31,damageDealt:9000.7,damageTaken:240},missionSeconds:187.6,points:4200,unlocked:{variants:5,passives:2},unlockAll:true,email:'x@y.z'});
assert.equal(ctx.heroId,'volt');assert.equal(ctx.heroName,'Volt Rush');assert.equal(ctx.difficulty,'overrun');assert.equal(ctx.scene,'mission-2');
assert.equal(ctx.hp,80);assert.equal(ctx.maxHp,120);assert.equal(ctx.kills,31);assert.equal(ctx.missionSeconds,188);assert.equal(ctx.points,4200);
assert.equal(ctx.unlockedVariants,5);assert.equal(ctx.unlockedPassives,2);assert.equal(ctx.unlockAll,true);
assert.equal('email' in ctx,false,'unknown keys never pass through');
const empty=sanitizeContext(undefined);
assert.equal(empty.heroId,'');assert.equal(empty.loadout,null);assert.equal(empty.hp,null);assert.equal(empty.unlockAll,null,'missing values do not throw');

// ---- payload
const env={build:'r235x',playerId:'p1',sessionId:'s1',sessionSeconds:321.7,fps:{avg:58.84,min:21.19},errors:['one?v=1','two'],userAgent:'UA',viewport:'1280x720',pixelRatio:1.5,quality:'high',graphics:{antialias:true,reflections:false,junk:'x'}};
const p=buildFeedbackPayload({id:'n1',note:'  The dash feels great.\nBut the boss is brutal.  ',category:'balance',rating:'up',contact:'tester@example.com',context:{...ctx,hero:{id:'volt',name:'Volt Rush'}},env,now:Date.UTC(2026,11,11,12,0,0)});
assert.equal(p.type,'feedback');assert.equal(p.time,'2026-12-11T12:00:00.000Z');assert.equal(p.note,'The dash feels great.\nBut the boss is brutal.');
assert.equal(p.category,'balance');assert.equal(p.rating,'up');assert.equal(p.contact,'tester@example.com');
for(const k of ['scene','level','heroId','heroName','difficulty','loadout','loadoutText','hp','kills','points','unlockAll','build','playerId','sessionId','fpsAvg','fpsMin','errors','userAgent','viewport','graphics'])assert(k in p,'payload has '+k);
assert.equal(p.heroId,'volt');assert.equal(p.difficulty,'overrun');assert.equal(p.loadoutText,readableLoadout(p.loadout));
assert.deepEqual(p.errors,['one','two'],'errors lose their query strings');assert.equal(p.fpsAvg,58.8);assert.equal(p.sessionSeconds,322);assert.deepEqual(p.graphics,{antialias:true,reflections:false},'only boolean graphics flags');
assert.equal(buildFeedbackPayload({note:'   '}),null,'an empty note is ignored');assert.equal(buildFeedbackPayload({}),null);
const optional=buildFeedbackPayload({note:'hi',category:'nonsense',rating:'five',contact:undefined});
assert.equal(optional.category,'');assert.equal(optional.rating,'');assert.equal(optional.contact,'','rating, category and contact are all optional');
assert(CATEGORIES.includes('bug')&&CATEGORIES.includes('balance')&&CATEGORIES.includes('idea')&&CATEGORIES.includes('other'));assert.deepEqual([...RATINGS],['up','down']);
const long=buildFeedbackPayload({note:'x'.repeat(5000),contact:'c'.repeat(500),context:{level:'l'.repeat(500)},env:{userAgent:'u'.repeat(900),errors:Array(20).fill('e'.repeat(900))}});
assert.equal(long.note.length,LIMITS.note);assert.equal(long.contact.length,LIMITS.contact);assert.equal(long.level.length,80);assert.equal(long.userAgent.length,220);
assert.equal(long.errors.length,LIMITS.errors);assert(long.errors.every(e=>e.length<=LIMITS.errorChars),'errors are capped at 5 entries of 300 characters');
assert(JSON.stringify(long).length<LIMITS.feedbackBytes,'a worst-case payload stays under 10 KB');
assert.equal(cleanEnv(undefined).sessionSeconds,null);

// ---- cooldown
let t=1000;const cd=new Cooldown(COOLDOWN_MS,()=>t);
assert.equal(cd.ready(),true);cd.mark();assert.equal(cd.ready(),false);assert.equal(cd.remaining(),10);
t+=9999;assert.equal(cd.ready(),false);t+=1;assert.equal(cd.ready(),true,'ready again after ten seconds');

// ---- retry queue
const store=memory(),q=new RetryQueue(store);
assert.deepEqual(q.all(),[]);
q.add({id:'a',note:'one'});q.add({id:'b',note:'two'});q.add({id:'a',note:'one edited'});
assert.deepEqual(q.all().map(x=>x.id+':'+x.note),['b:two','a:one edited'],'the same id replaces its earlier entry');
q.remove('b');assert.deepEqual(q.all().map(x=>x.id),['a']);
for(let i=0;i<30;i++)q.add({id:'n'+i,note:'x'});
assert.equal(q.all().length,LIMITS.retryQueue,'the queue keeps only the newest entries');assert.equal(q.all().at(-1).id,'n29');
store.setItem(KEYS.queue,'{not json');assert.deepEqual(q.all(),[],'a damaged queue reads as empty');
q.add({id:'huge',note:'x'.repeat(20000)});assert(!q.all().some(x=>x.id==='huge'),'oversized notes are not queued');

// ---- console-error buffer and capture
const buf=new ErrorBuffer();
for(let i=0;i<8;i++)buf.push('error '+i+' https://x/y.js?v=1');
assert.equal(buf.list().length,LIMITS.errors);assert.equal(buf.list()[0],'error 3 https://x/y.js','keeps the newest five, query strings removed');
assert.equal(buf.push('error 7 https://x/y.js'),'','a repeat of the last error is skipped');
const listeners={},seen=[],fake={addEventListener:(n,f)=>{listeners[n]=f;},console:{error:(...a)=>seen.push(a)}};
const cap=new ErrorBuffer(),got=[];
assert.equal(installErrorCapture(fake,cap,m=>got.push(m)),true);assert.equal(installErrorCapture(fake,cap),false,'installed only once');
fake.console.error(new Error('The district could not load'),'extra');
assert.equal(seen.length,1,'console.error still reaches the original');assert.equal(got[0],'Error: The district could not load extra');
listeners.error({message:'boom',filename:'http://h/dist/battle.js?v=stock-1',lineno:42});assert.equal(got[1],'boom (battle.js:42)');
listeners.unhandledrejection({reason:new Error('nope')});assert.equal(got[2],'Unhandled rejection: Error: nope');
assert.equal(installErrorCapture(null,cap),false);

// ---- frame-rate sampler
const f=new FpsSampler(300);assert.equal(f.stats(),null,'no stats before enough frames');
for(let i=0;i<200;i++)f.frame(i*16.667);
let s=f.stats();assert(Math.abs(s.avg-60)<.5,'about 60 fps average');assert(Math.abs(s.min-60)<.5);
f.frame(200*16.667+100);s=f.stats();assert(s.min<12,'one 100 ms frame drops the minimum to under 12 fps');assert(s.avg<60);
f.frame(200*16.667+100+5000);const n=f.n;f.frame(200*16.667+100+5000+16);assert.equal(f.n,n+1,'a gap over a second (hidden tab) is ignored');
f.reset();f.frame(1e6);assert.equal(f.n,n+1,'reset skips the first frame after a pause');

// ---- end-of-game survey: the one thing to change comes first; only known questions and valid answers get through
assert.equal(SURVEY_QUESTIONS[0].id,'change','the "one thing you would change" question is first');
assert.match(SURVEY_QUESTIONS[0].label,/change one thing/);assert.equal(SURVEY_QUESTIONS[0].type,'text');
assert.equal(new Set(SURVEY_QUESTIONS.map(q=>q.id)).size,SURVEY_QUESTIONS.length,'question ids are unique (each is a Sheet column)');
assert.deepEqual(SURVEY_QUESTIONS.map(q=>q.id),['change','fun','difficulty','favoriteMission','favoriteHero','clarity','performance','replay','best']);
for(const q of SURVEY_QUESTIONS)if(q.type==='choice'&&!q.dynamic)assert(q.options.length>=2&&q.options.every(o=>o.id&&o.label),q.id+' has options');
assert.deepEqual(cleanSurveyAnswers({change:'  Shorter dash cooldown\u0000 ',fun:'5',difficulty:'too-hard',favoriteMission:'mission-3',favoriteHero:'ninja',clarity:'mostly',performance:'smooth',replay:'definitely',best:'The volcano'}),
 {change:'Shorter dash cooldown',fun:5,difficulty:'too-hard',favoriteMission:'mission-3',favoriteHero:'ninja',clarity:'mostly',performance:'smooth',replay:'definitely',best:'The volcano'});
assert.deepEqual(cleanSurveyAnswers({fun:9,difficulty:'impossible',favoriteMission:'mission-9',favoriteHero:'<script>',clarity:'',unknown:'x',best:'   '}),{},'out-of-range, unknown, blank and script-like answers are dropped');
assert.deepEqual(cleanSurveyAnswers({fun:0}),{});assert.deepEqual(cleanSurveyAnswers({fun:1.4}),{fun:1});assert.deepEqual(cleanSurveyAnswers(null),{});assert.deepEqual(cleanSurveyAnswers('x'),{});
assert.equal(cleanSurveyAnswers({change:'x'.repeat(5000)}).change.length,LIMITS.surveyText,'free text is capped');
assert.equal(cleanSurveyAnswers({change:'a\nb'}).change,'a\nb','free text keeps its line breaks');
{const ctx={scene:'mission-3',level:'Mission 3 — Inferno',hero:{id:'ninja',name:'Kage'},difficulty:'frontline',loadout:{hero:'ninja',basics:['kunai'],ultimate:'laser-star'},stats:{kills:41,damageDealt:9000,damageTaken:70},missionSeconds:512.4,points:8100};
 const env={build:'r235x',playerId:'p'.repeat(16),sessionId:'s1',sessionSeconds:900,fps:{avg:58.26,min:31},errors:['TypeError: x'],userAgent:'UA',viewport:'1100x760'};
 const payload=buildSurveyPayload({id:'sv1',answers:{change:'More health pickups',fun:4},contact:' me@example.test ',context:ctx,env,now:1_800_000_000_000});
 assert.equal(payload.type,'survey');assert.equal(payload.id,'sv1');assert.equal(payload.time,'2027-01-15T08:00:00.000Z');
 assert.deepEqual(payload.answers,{change:'More health pickups',fun:4});assert.equal(payload.contact,'me@example.test');
 assert.equal(payload.heroId,'ninja');assert.equal(payload.difficulty,'frontline');assert.equal(payload.kills,41);assert.equal(payload.missionSeconds,512,"seconds are rounded like the rest of the payload");
 assert.match(payload.loadoutText,/kunai/);assert.equal(payload.fpsAvg,58.3);assert.equal(payload.build,'r235x');assert.equal(payload.playerId,'p'.repeat(16));
 assert(JSON.stringify(payload).length<LIMITS.feedbackBytes);
 assert.equal(buildSurveyPayload({id:'x',answers:{},context:ctx,env}),null,'nothing answered, nothing to send');
 assert.equal(buildSurveyPayload({id:'x',answers:{fun:99,best:'  '}}),null,'only invalid answers, nothing to send');
 const bare=buildSurveyPayload({id:'x',answers:{fun:3}});assert.equal(bare.heroId,'');assert.equal(bare.playerId,'');assert.equal(bare.contact,'','a missing context and env still build a valid payload');}

// ---- build tag and ids
assert.equal(buildTag(['http://h/x.js','http://h/game-entry.js?v=stock-1']),'abc123');   // any tag: this must not depend on the current release tagassert.equal(buildTag([]),'');assert.equal(buildTag(undefined),'');
const ids=new Set(Array.from({length:50},()=>makeId()));assert.equal(ids.size,50);assert.match(makeId(),/^[a-z0-9]{12}$/);

console.log('PASS Feedback logic: payload fields and limits, optional extras, survey answers, cooldown, retry queue, error capture, frame-rate sampler');
