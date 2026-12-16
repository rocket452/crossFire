// Mission 4 lift-off: the synthesized rocket roar starts with the launch, respects mute, and stops on request.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');const root=path.join(__dirname,'..','dist');
const server=http.createServer((q,r)=>{if(q.url.startsWith('/__t')){r.setHeader('content-type','text/html');return r.end('<!doctype html><body>');}
 fs.readFile(path.join(root,decodeURIComponent(q.url.split('?')[0])),(e,d)=>{if(e){r.statusCode=404;return r.end();}r.setHeader('content-type','text/javascript');r.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(0,r));const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}),page=await browser.newPage();const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/__t');
 const out=await page.evaluate(async()=>{
  const {sfx}=await import('/sfx.js?v=rocket-1');sfx.unlock();await new Promise(r=>setTimeout(r,300));
  const res={ready:sfx.ready};sfx.setWorldMuted(true);res.muted=sfx.rocketLaunch();sfx.setWorldMuted(false);
  const h=sfx.rocketLaunch({duration:12.6,ignition:4.2});res.handle=!!h;res.voices=sfx.voices.size;h.stop();
  return res;});
 console.log(JSON.stringify(out));assert(out.ready&&out.handle&&out.muted===null&&out.voices>=1);assert.deepEqual(errs,[]);
 await browser.close();server.close();console.log('PASS rocket lift-off sound starts, stops and honors the title mute');
})().catch(e=>{console.error(e);process.exit(1);});
