// Decode the complete original pack, including the missing-private-file path,
// in a real browser without requiring any licensed assets.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dist=path.resolve(__dirname,'../dist');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const file=new URL(route.request().url()).pathname;
   if(file==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
   if(file.startsWith('/audio/'))return route.fulfill({status:404,body:''});
   return route.fulfill({path:path.join(dist,file)});
  });
  await page.goto('http://audio.test/');
  const result=await page.evaluate(async()=>{
   const {arcadeSounds,attackFallbacks}=await import('/arcade-sounds.js');
   const {Sfx,SFX_FILES}=await import('/sfx.js');
   const sound=new Sfx({maxVoices:3});sound.unlock();await sound.ctx.resume();
   const keys=[...Object.keys(arcadeSounds),...Object.keys(attackFallbacks)];
   const clips=new Set();
   for(const name of keys){
    if(!arcadeSounds[name]&&!SFX_FILES[name])throw Error('Unregistered fallback '+name);
    const buf=await sound.clip(name,0);
    if(!buf||buf.duration<.1||buf.duration>2.1)throw Error('Bad clip '+name);
    clips.add(buf);
    const data=buf.getChannelData(0);
    let peak=0,energy=0;
    for(const x of data){peak=Math.max(peak,Math.abs(x));energy+=x*x;}
    if(!(peak<1&&energy/data.length>.0005))throw Error('Clipped or silent '+name+' '+peak);
   }
   for(const name of ['vampireDive','vampireMist','forceBeam','sunfall','titanBeam'])sound.play(name);
   await new Promise(r=>setTimeout(r,0));
   if(sound.voices.size!==3)throw Error('Concurrent starts escaped the cap');
   sound.play('missileAlarm',{priority:true});
   await new Promise(r=>setTimeout(r,0));
   if(sound.voices.size!==3||![...sound.voices].some(v=>v.priority))throw Error('Warning did not replace an ordinary effect');
   sound.setMuted(true);if(sound.play('joyWave'))throw Error('Muted');
   const pending=new Sfx();pending.ctx=sound.ctx;pending.out=sound.out;
   pending.play('vampireDive');pending.setMuted(true);pending.setMuted(false);
   await pending.clip('vampireDive',0);
   if(pending.voices.size)throw Error('Late audio after menu mute');
   await sound.ctx.close();return {names:keys.length,files:clips.size};
  });
  assert.deepEqual(errors,[]);
  assert.equal(result.files,fs.readdirSync(path.join(dist,'sfx/arcade')).filter(f=>f.endsWith('.mp3')).length);
  console.log('PASS audio decoding, levels, missing recordings, voice cap, warning priority, menu mute',result);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
