'use strict';
// A template keeps the browser's preload scanner from putting 9 MB of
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
window.catalogReady=(async()=>{
  try{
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
    attachCatalog(step.value);
    delete window.CATALOG;
    delete window.FILMS;
    if(Object.keys(window.CRITICS||{}).length!==front.critics){
      $('main').insertAdjacentHTML('beforebegin','<p class="offline">Some critic scores could not load. Reload to try again.</p>');
    }
    delete window.CRITICS;
    delete window.AMERICAN_KEYS;
  }catch(error){
    loadingFailed=true;
    if($('loading'))$('loading').textContent='Catalog unavailable';
    $('main').insertAdjacentHTML('beforebegin','<p class="offline">The full catalog could not load. <button class="reset" id="retry">Try again</button></p>');
    $('retry').onclick=()=>location.reload();
    console.error(error);
  }
})();
