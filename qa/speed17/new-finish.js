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
function unpackFilm(row,compact=false){
  let [n,t,d,p,id,tmdb,pop,gross,votes,i,a,runtime,genre,r,m,rt,mcSlug,alt,original,alpha]=row;
  if(compact){
    const date=String(d);
    d=date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6);
    if(p&&!p.startsWith('https://'))p+='.jpg';
    if(typeof id==='number')id='tt'+String(id).padStart(7,'0');
    if(typeof runtime==='number')runtime+=' min';
  }
  const key=original?original[0]:id||'tmdb:'+tmdb;
  return {n,t,d,p,id,alpha,tmdb,pop,gross,votes,i,a,runtime,genre,r,m,rt,mcSlug,alt,key,
    k:original?.[1],us:original?.[2],art:original?original[3]:!!(p||id),live:original?.[4],
    landscape:original?.[5],b:original?.[6],year:d.slice(0,4),soon:d>'2026-12-13',
    top:i?(i*votes+6.5*25000)/(votes+25000):0};
}
async function readPacket(name){
  const pending=warmPackets.get(name)||startPacket(name);
  warmPackets.delete(name);
  const response=await pending;
  if(!response.ok)throw Error('Unavailable packet '+name);
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  const rows=await new Response(stream).json();
  const films=rows.version===2?rows.films:rows;
  const compact=rows.version===2;
  for(let i=0;i<films.length;i++)films[i]=unpackFilm(films[i],compact);
  if(rows.version===2)films.sort((a,b)=>byTop(a,b)||a.n-b.n);
  return films;
}
async function loadGroup(group){
  let parts=await Promise.all(front.packets[group].map(readPacket));
  while(parts.length>1){
    const next=[];
    for(let i=0;i<parts.length;i+=2)next.push(parts[i+1]?mergeRanked(parts[i],parts[i+1]):parts[i]);
    parts=next;
  }
  return parts[0]||[];
}
function mergeRanked(a,b){
  const merged=new Array(a.length+b.length);
  let i=0,j=0,n=0;
  while(i<a.length&&j<b.length){
    const first=byTop(a[i],b[j])||a[i].n-b[j].n;
    merged[n++]=first<=0?a[i++]:b[j++];
  }
  while(i<a.length)merged[n++]=a[i++];
  while(j<b.length)merged[n++]=b[j++];
  return merged;
}
function combineGroups(american,other){
  // Each half is already ranked. Resolve ties in original catalog order.
  const all=mergeRanked(american,other);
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
        const market=mergeRanked(american,openings);
        attachCatalog(market,american,false,true);
      }
      return;
    }catch(error){console.warn('Using the original catalog files.',error)}
  }
  await loadLegacy();
})().catch(unavailable);
