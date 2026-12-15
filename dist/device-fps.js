// Opt-in with ?fpsTest=1. This measures the browser running the game.
// Keep frame times on the device. Never send them to analytics.
export class DeviceSample {
 constructor(warmup=5000,duration=30000){
  this.warmup=warmup;this.duration=duration;
  this.last=null;this.ms=0;this.frames=[];this.result=null;
  this.low=Infinity;this.high=0;
 }
 frame(now,active,ratio){
  if(this.result)return;
  const last=this.last;
  this.last=active?now:null;
  if(!active||last===null||now<=last)return;
  const dt=now-last;
  if(this.warmup>0){this.warmup-=dt;return;}
  this.frames.push(dt);this.ms+=dt;
  this.low=Math.min(this.low,ratio);this.high=Math.max(this.high,ratio);
  if(this.ms<this.duration)return;
  const sorted=this.frames.sort((a,b)=>a-b);
  const percentile=fraction=>sorted[Math.ceil(sorted.length*fraction)-1];
  this.result={fps:1000*sorted.length/this.ms,p95:percentile(.95),p99:percentile(.99),
   frames:sorted.length,seconds:this.ms/1000,minRatio:this.low,maxRatio:this.high};
 }
}
export function measureDevice(viewer,renderer){
 const test=new DeviceSample(),label=document.createElement('output');
 label.setAttribute('aria-live','off');
 label.style.cssText='pointer-events:none;position:absolute;z-index:45;left:50%;transform:translateX(-50%);top:max(6px,env(safe-area-inset-top));padding:5px 9px;border-radius:5px;background:#061321e8;color:#9ff;font:bold 12px monospace;white-space:nowrap';
 viewer.append(label);
 const interrupt=()=>{test.last=null;};
 document.addEventListener('visibilitychange',interrupt);
 let next=0;
 return (now,active)=>{
  if(test.result)return;
  test.frame(now,active&&!document.hidden,renderer.getPixelRatio());
  if(test.result){
   document.removeEventListener('visibilitychange',interrupt);
   const r=test.result;
   const canvas=renderer.domElement;
   label.textContent=r.fps.toFixed(1)+' FPS · p95 '+r.p95.toFixed(1)+' ms · p99 '+r.p99.toFixed(1)+' ms · '+canvas.width+'×'+canvas.height+' · '+r.minRatio.toFixed(2)+'–'+r.maxRatio.toFixed(2)+'×';
   console.info('Device frame sample',r);
  }else if(active&&now>=next){
   next=now+250;
   label.textContent=test.warmup>0?'FPS test · warming up':'FPS test · '+Math.ceil((test.duration-test.ms)/1000)+' s left';
  }
 };
}
