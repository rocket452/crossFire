const url=new URL(location.href);
if(url.searchParams.get('scene')==='bastion'){url.searchParams.set('scene','testing');url.searchParams.set('enemy','bastion');history.replaceState(null,'',url);}
if(url.searchParams.get('scene')==='shuriken'){url.searchParams.set('scene','testing');history.replaceState(null,'',url);}
if(url.searchParams.get('scene')==='practice'){url.searchParams.set('scene','testing');url.searchParams.set('practice','1');history.replaceState(null,'',url);}
await import('./battle.js?v=gatling-windup-1');
