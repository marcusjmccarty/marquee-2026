'use strict';
// A template keeps the browser's preload scanner from putting the full source
// metadata ahead of the first posters. Fetch in parallel, execute in order
// so each poster keeps the same ordinal ID used by the starter rows.
function loadFullCatalog(){
  const files=$('catalogFiles').content.querySelectorAll('script');
  return Promise.all(Array.from(files,file=>new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.async=false;
    script.fetchPriority='low';
    script.onload=resolve;
    script.onerror=()=>{
      if(file.getAttribute('src').startsWith('catalog/scores')){
        resolve();
        return;
      }
      reject(Error('Could not load '+file.getAttribute('src')));
    };
    script.src=file.getAttribute('src');
    document.head.append(script);
  })));
}
// Yield between batches on the main thread so menus, scrolling and star
// clicks remain responsive during a cold load. No worker or server required.
async function loadLegacy(){
    if(!window.CATALOG)await loadFullCatalog();
    if(window.CATALOG?.length!==front.parts||!window.AMERICAN_KEYS||!window.FILMS)throw Error('Missing catalog files');
    const batches=catalogBatches(window.FILMS,window.CATALOG,window.GENRES);
    let last=performance.now(),step;
    while(!(step=batches.next()).done){
      if(performance.now()-last<7)continue;
      if(window.scheduler?.yield)await window.scheduler.yield();
      else if('requestIdleCallback' in window||window.matchMedia)await new Promise(resolve=>setTimeout(resolve,0));
      last=performance.now();
    }
    const films=step.value;
    attachCatalog(films,films.filter(f=>window.AMERICAN_KEYS.has(f.key)),true);
    delete window.CATALOG;
    delete window.FILMS;
    if(Object.keys(window.CRITICS||{}).length!==front.critics){
      $('main').insertAdjacentHTML('beforebegin','<p class="offline">Some critic scores could not load. Reload to try again.</p>');
    }
    delete window.CRITICS;
    delete window.AMERICAN_KEYS;
}

// Each compressed packet is independently decodable. Files are hashed at
// build time, so browsers can reuse unchanged packets across site updates.
function unpackFilm(row){
  const [n,t,d,p,id,tmdb,pop,gross,votes,i,a,runtime,genre,r,m,rt,mcSlug,alt,original]=row;
  const key=original?original[0]:id||'tmdb:'+tmdb;
  return {n,t,d,p,id,tmdb,pop,gross,votes,i,a,runtime,genre,r,m,rt,mcSlug,alt,key,
    k:original?.[1],us:original?.[2],art:original?original[3]:!!(p||id),live:original?.[4],
    landscape:original?.[5],b:original?.[6],year:d.slice(0,4),soon:d>'2026-12-13',
    top:i?(i*votes+6.5*25000)/(votes+25000):0};
}
async function readPacket(name){
  const response=await fetch('catalog/fast/'+name,{cache:'force-cache',priority:'low'});
  if(!response.ok)throw Error('Unavailable packet '+name);
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  const rows=await new Response(stream).json();
  return rows.map(unpackFilm);
}
async function loadGroup(group){
  const parts=await Promise.all(front.packets[group].map(readPacket));
  return [].concat(...parts);
}
function combineGroups(american,other){
  // Each half is already ranked. Resolve ties in original catalog order.
  const all=american.concat(other).sort((a,b)=>byTop(a,b)||a.n-b.n);
  attachCatalog(all,american,true,true);
}
function unavailable(error){
  loadingFailed=true;
  if($('loading'))$('loading').textContent='Catalog unavailable';
  $('main').insertAdjacentHTML('beforebegin','<p class="offline">The full catalog could not load. <button class="reset" id="retry">Try again</button></p>');
  $('retry').onclick=()=>location.reload();
  console.error(error);
}
let worldDownload;
function requestWorld(){
  if(worldwide||loadingFailed)return Promise.resolve();
  if(!complete)return window.catalogReady.then(()=>complete?requestWorld():undefined);
  if(!worldDownload)worldDownload=loadGroup('other').then(rows=>combineGroups(usCatalog,rows))
    .catch(()=>loadLegacy()).catch(unavailable);
  return worldDownload;
}
window.catalogReady=(async()=>{
  if(location.protocol!=='file:'&&!window.CATALOG&&window.DecompressionStream&&window.fetch){
    try{
      if(scope==='all'){
        const [american,other]=await Promise.all([loadGroup('us'),loadGroup('other')]);
        combineGroups(american,other);
      }else{
        // Only the extra US openings need to join the American snapshot.
        // The worldwide packets still contain all non-US productions.
        const [american,openings]=await Promise.all([loadGroup('us'),loadGroup('market')]);
        const market=american.concat(openings).sort((a,b)=>byTop(a,b)||a.n-b.n);
        attachCatalog(market,american,false,true);
      }
      return;
    }catch(error){console.warn('Using the original catalog files.',error)}
  }
  await loadLegacy();
})().catch(unavailable);
