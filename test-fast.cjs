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
  assert.match(url,/^catalog\/fast\/(us|other)-[\da-f]+\.bin$/);
  requests.push(url);
  return new Response(fs.readFileSync(url));
}});
const click=s=>{const el=d.querySelector(s);assert(el,s);el.click()};
for(const el of d.querySelectorAll('script[src]'))run(fs.readFileSync(el.getAttribute('src').split('?')[0],'utf8'));
(async()=>{
  const poster=d.querySelector('.film img');
  await w.catalogReady;
  assert.equal(run('complete'),true);assert.equal(run('worldwide'),false);
  assert.equal(run('byKey.size'),31564);
  assert.equal(d.querySelector('.film img'),poster);
  assert(!requests.some(url=>url.includes('/other-')));
  assert.equal(run('calendar.find(f=>f?.id==="tt0111161").m'),82);
  assert.equal(run('usCatalog.some(f=>f.t==="Ne Zha 2")'),false);
  run("$('search').value='the';update();$('search').value='the matrix';update()");
  assert.equal(d.querySelector('.title').textContent,'The Matrix');
  const result=run('results.map(f=>f.n).join()');
  run('lastSearch=null;update()');assert.equal(run('results.map(f=>f.n).join()'),result);
  click('#clear');assert.equal(d.querySelector('#search').value,'the matrix');run("$('search').value='';update()");click('#settings');click('[data-scope=all]');
  await Promise.all([w.requestWorld(),w.requestWorld()]);
  assert.equal(run('byKey.size'),67267);assert.equal(run('worldwide'),true);
  assert.equal(requests.length,new Set(requests).size);
  assert.equal(d.querySelector('#status').textContent,'67,267 films');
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
