// Run the optimized HTTP loader with local compressed responses, verifying
// every film field and ordinal against the source catalog, including scores.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://local.test/',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window,d=w.document,requests=[];
const run=source=>vm.runInContext(source,dom.getInternalVMContext());
w.scrollTo=()=>{};
w.HTMLElement.prototype.scrollIntoView=()=>{};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false};
Object.assign(w,{Response,DecompressionStream,fetch:async url=>{
  assert.match(url,/^catalog\/fast\/(us|other|market)-[\da-f]+\.bin$/);
  requests.push(url);
  return new Response(fs.readFileSync(url));
}});
const click=s=>{const el=d.querySelector(s);assert(el,s);el.click()};
// Simulate a cache hit on the extra starter rows before the app executes.
// The UI test exercises the opposite order.
const scripts=[...d.querySelectorAll('script[src]')];
run(d.querySelector('head script:not([src])').textContent);
assert.equal(requests.length,3);
assert.equal(w.earlyCatalog.size,3);
assert(scripts[1].hasAttribute('async'));
for(const el of [scripts[1],scripts[0],...scripts.slice(2)])run(fs.readFileSync(el.getAttribute('src').split('?')[0],'utf8'));
assert.equal(w.earlyFilms,undefined);
assert.equal(w.earlyCatalog,undefined);
(async()=>{
  assert.equal(run('complete'),false);
  const early=run('[marketCatalog,usCatalog,allCatalog].map(rows=>rows.map(f=>f.key))');
  assert(early.every(rows=>rows.length===120));
  run('render(false,{y:750,shown:100,anchor:results[50].key})');
  assert.equal(run('pendingPage'),null);
  assert.equal(run('shown'),100);
  assert.equal(d.querySelectorAll('.film').length,100);
  const poster=d.querySelector('.film img');
  const lastEarly=d.querySelector('.film:last-child img');
  await w.catalogReady;
  assert.equal(run('complete'),true);
  // A late download must leave the full catalog and current posters alone.
  run(fs.readFileSync('catalog/next.js','utf8'));
  assert.equal(run('results.length'),33195);
  assert.equal(d.querySelector('.film:last-child img'),lastEarly);
  assert.deepEqual(early[0],run('marketCatalog.slice(0,120).map(f=>f.key)'));
  assert.deepEqual(early[1],run('usCatalog.slice(0,120).map(f=>f.key)'));assert.equal(run('worldwide'),false);
  assert.equal(run('byKey.size'),33195);
  assert.equal(d.querySelector('.film img'),poster);
  assert(!requests.some(url=>url.includes('/other-')));
  assert.equal(run('calendar.find(f=>f?.id==="tt0111161").m'),82);
  assert.equal(run('usCatalog.some(f=>f.t==="Ne Zha 2")'),false);
  assert.equal(run('usCatalog.length'),31564);
  assert.equal(run('marketCatalog.filter(f=>f.opening).length'),9705);
  assert.equal(run("marketCatalog.find(f=>f.id==='tt4357198').opening"),'2026-02-20');
  assert.equal(run("usCatalog.some(f=>f.id==='tt4357198')"),false);
  for(const query of ['How to Make a Killing','How to Make a Killing (2026)','tt4357198','https://www.imdb.com/title/tt4357198/']){
    run("$('search').value="+JSON.stringify(query)+";update()");
    assert.equal(run('results[0]?.id'),'tt4357198',query);
  }
  run("$('search').value='tt435719';update();$('search').value='tt4357198';update()");
  assert.equal(run('results[0]?.id'),'tt4357198');
  run("$('kind').value='calendar';$('year').value='2026';$('months').value='2';update()");
  assert.equal(run('results[0].id'),'tt4357198');
  assert.equal(d.querySelector('time').dateTime,'2026-02-20');
  run("clear();update()");
  for(const order of ['gross','pop','date','latest','i','r','m','alpha']){
    run("clear();$('genre').value='Action';$('order').value="+JSON.stringify(order)+";update()");
    assert.equal(run('results.map(f=>f.n).join()'),run("charts().sorted("+JSON.stringify(order)+").filter(f=>f.genre?.split(', ').includes('Action')).map(f=>f.n).join()"),order);
  }
  run("clear();$('order').value='top';update()");
  // All optimized orders must agree with a full sort including ties.
  for(const order of ['alpha','i','m','r','date','latest','gross','pop','top']){
    const expected=run("marketCatalog.slice().sort((a,b)=>compare('"+order+"',true)(a,b)||a.n-b.n)");
    assert.equal(run("charts().sorted('"+order+"').map(f=>f.n).join()"),expected.map(f=>f.n).join(),order);
    const popular=new Set(run("charts().sorted('pop').slice(0,100)"));
    run("$('popular').value='100';$('order').value='"+order+"';update()");
    assert.equal(run("results.map(f=>f.n).join()"),expected.filter(f=>popular.has(f)).map(f=>f.n).join(),order+' limited');
  }
  run("clear();$('genre').value='Drama';$('order').value='date';$('popular').value='100';update()");
  for(const query of ['th','the','the god','the go','the','the godfather']){
    run("$('search').value="+JSON.stringify(query)+";update()");
    const cached=run('results.map(f=>f.n).join()');
    run('lastSearch=null;update()');
    assert.equal(run('results.map(f=>f.n).join()'),cached,query);
  }
  run("clear();$('order').value='top';update()");

  run("$('year').value='2026';$('months').value='2';$('order').value='date';update()");
  assert(run("results.some(f=>f.id==='tt4357198')&&results.every(f=>(f.opening||f.d).startsWith('2026-02'))"));
  run("$('search').value='Fight Club';update()");
  assert(d.querySelector('[data-search-world]'));click('[data-search-world]');
  await w.requestWorld();
  assert.equal(run('results[0]?.id'),'tt0137523');
  click('#watch');click('#watch');
  assert.equal(run('acrossAll()'),true);assert.equal(run('results[0]?.id'),'tt0137523');
  assert.equal(run('scope'),'us');run("$('search').value='';update()");
  assert.equal(run('results.length'),33195);
  assert.equal(run("results.filter(f=>f.id==='tt4357198').length"),1);
  run("$('search').value='the';update();$('search').value='the matrix';update()");
  assert.equal(d.querySelector('.title').textContent,'The Matrix');
  const result=run('results.map(f=>f.n).join()');
  run('lastSearch=null;update()');assert.equal(run('results.map(f=>f.n).join()'),result);
  click('#clear');assert.equal(d.querySelector('#search').value,'the matrix');run("$('search').value='';update()");click('#settings');click('[data-scope=all]');
  await Promise.all([w.requestWorld(),w.requestWorld()]);
  assert.equal(run('byKey.size'),67267);
  assert.deepEqual(early[2],run('allCatalog.slice(0,120).map(f=>f.key)'));assert.equal(run('worldwide'),true);
  assert.equal(requests.length,new Set(requests).size);
  assert.equal(d.querySelector('#apply').textContent,'Show 67,267 films');
  assert.equal(run('results.length'),67267);
  global.window={};
  for(const s of d.querySelector('#catalogFiles').content.querySelectorAll('script'))require('./'+s.getAttribute('src').split('?')[0]);
  const source=require('./merge.js')(window.FILMS,window.CATALOG,window.GENRES),actual=run('calendar');
  const usKeys=new Set(run('usCatalog.map(f=>f.key)'));
  for(const f of source){
    const row=actual[f.n];
    for(const k in f)assert.equal(row[k]??null,f[k]??null,'Mismatch in '+f.t+' '+k);
    assert.equal(usKeys.has(row.key),window.AMERICAN_KEYS.has(f.key),f.t);
  }
  const sorted=source.slice().sort((a,b)=>b.top-a.top||b.votes-a.votes||b.pop-a.pop);
  assert.equal(run('allCatalog.map(f=>f.n).join()')===sorted.map(f=>f.n).join(),true);
  assert.equal(run('usCatalog.map(f=>f.n).join()')===sorted.filter(f=>window.AMERICAN_KEYS.has(f.key)).map(f=>f.n).join(),true);
  run("$('year').value='2025';$('order').value='gross';update()");
  assert.equal(d.querySelector('.title').textContent,'Ne Zha 2');
  click('.seen');click('#settings');click('[data-scope=us]');click('#watched');
  assert.equal(d.querySelector('.title').textContent,'Ne Zha 2');
  console.log('Compressed data matches all '+actual.length+' source records and original sort order. Deferred worldwide expansion OK.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
