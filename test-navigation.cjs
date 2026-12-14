'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const scripts=new Map();
function launch(values={},columns=5){
  const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://local.test/',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,d=w.document,q=x=>d.querySelector(x),qq=x=>[...d.querySelectorAll(x)];
  const errors=[];
  w.addEventListener('error',e=>errors.push(e.message));
  Object.assign(w.localStorage,values);
  w.scrollTo=(x,y)=>{w.scrollY=y};
  const proto=w.HTMLElement.prototype;
  proto.scrollIntoView=()=>{};
  proto.getBoundingClientRect=function(){
    if(this.id==='bar')return {top:0,bottom:60};
    if(this.matches('article,.collection')){
      const i=[...this.parentNode.children].indexOf(this);
      const top=80+Math.floor(i/columns)*300-w.scrollY;
      return {top,bottom:top+285};
    }
    return {top:0,bottom:0};
  };
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const sequence=[...d.querySelectorAll('script[src]')];
  sequence.splice(sequence.findIndex(s=>s.getAttribute("src").startsWith("finish.js")),0,...q('#catalogFiles').content.querySelectorAll('script'));
  for(const s of sequence){
    const path=s.getAttribute('src').split('?')[0];
    if(!scripts.has(path))scripts.set(path,new vm.Script(fs.readFileSync(path,'utf8')));
    scripts.get(path).runInContext(dom.getInternalVMContext());
  }
  const click=x=>{assert(q(x),x);q(x).click()};
  const set=(x,v)=>{q(x).value=v;q(x).dispatchEvent(new w.Event('change',{bubbles:true}))};
  const close=()=>{w.dispatchEvent(new w.Event('pagehide'));const state={...w.localStorage};w.close();assert.deepEqual(errors,[]);return state};
  return {w,q,qq,click,set,close};
}
const first=launch();
first.click('#more button');
first.click('#settings');first.click('[data-scope="all"]');
assert.equal(first.q('#apply').textContent,'Show 67,267 films');
first.click('#more button');first.click('#more button');
first.w.scrollTo(0,4937);
const anchor=first.q('.film:nth-child(81) .title').textContent;
const storage=first.close();
const all=JSON.parse(storage['marquee26-browsing-v1']);
assert.equal(all.pages.find(([k])=>k==='all:all')[1].shown,135);
const id=all.pages.find(([k])=>k==='all:all')[1].anchor;
assert(id);
const flags=global.window={};
require('./films.js');
for(const part of fs.readdirSync('catalog').filter(n=>/^films\d+\.js$/.test(n)).sort())require('./catalog/'+part);
const catalog=require('./merge.js')(flags.FILMS,flags.CATALOG,flags.GENRES);
const top=catalog.sort((a,b)=>b.top-a.top||b.votes-a.votes).slice(0,140).map(f=>f.key);
assert.equal(top[80],id);
storage['marquee26-watch']=JSON.stringify(top.slice(0,65));
storage['marquee26-seen']=JSON.stringify(top);
storage['marquee26-ranking']=JSON.stringify([top[1],top[3],top[0]]);
storage['marquee26-lists']=JSON.stringify(['A','B'].map(name=>({id:name,name,items:top.map((key,i)=>({key,review:name+' '+i,rating:8}))})));
const b=launch(storage,4);
assert.equal(b.q('.film:nth-child(81) .title').textContent,anchor);
assert.equal(b.w.scrollY,6137,'anchor is preserved after reflow');
assert.equal(b.q('#targetList').textContent,'A');
b.click('#watched');assert.equal(b.w.scrollY,0);
b.set('#order','date');b.click('#more button');b.click('#more button');b.w.scrollTo(0,5654);
const watched=b.q('.film:nth-child(73) .title').textContent;
b.click('#watch');b.set('#order','alpha');b.w.scrollTo(0,1343);
b.click('#listToggle');b.click('#lists');b.click('[data-list="A"]');b.w.scrollTo(0,3265);
b.click('#listToggle');b.click('[data-target="B"]');assert.equal(b.w.scrollY,0);
b.w.scrollTo(0,2500);
b.click('#watched');assert.equal(b.w.scrollY,5654);
assert.equal(b.q('#order').value,'date');
assert.equal(b.q('.film:nth-child(73) .title').textContent,watched);
// Unlike Back, clicking a filter uses the current sort. The old position in
// A–Z must not be used for a date-ordered Watchlist.
b.click('#watch');assert.equal(b.w.scrollY,0);assert.equal(b.q('#order').value,'date');
b.w.scrollTo(0,1343);b.click('#watched');assert.equal(b.w.scrollY,5654);
b.click('#watch');assert.equal(b.w.scrollY,1343);

b.click('#all');assert.equal(b.w.scrollY,6137);assert.equal(b.q('#order').value,'top');
b.set('#year','2026');b.set('#genre','Drama');b.set('#order','gross');b.click('#more button');b.w.scrollTo(0,4913);
b.click('#listToggle');b.click('#lists');b.click('[data-list="A"]');assert.equal(b.w.scrollY,3265);
b.click('#listToggle');b.click('[data-target="B"]');assert.equal(b.w.scrollY,2500);
b.click('#myLists');assert.equal(b.q('#year').value,'2026');assert.equal(b.q('#genre').value,'Drama');assert.equal(b.q('#order').value,'gross');
assert.equal(b.w.scrollY,4913);
b.w.dispatchEvent(new b.w.PopStateEvent('popstate',{state:{filmView:'watched'}}));
assert.equal(b.w.scrollY,5654);assert.equal(b.q('#order').value,'date');
b.w.dispatchEvent(new b.w.PopStateEvent('popstate',{state:{filmView:'all'}}));
assert.equal(b.w.scrollY,4913);
b.click('#listToggle');b.click('#lists');b.click('[data-list="imported-picks"]');
assert.equal(b.qq('.title').length,3);
b.click('[data-edit-list]');b.click('#deleteList');b.click('#confirmDelete');
b.click('[data-list="B"]');assert.equal(b.q('#main .tileRating').textContent,'8/10');
b.click('[data-layout=line]');b.click('#main .editReview');b.q('#notes').value='Test\nsaved';
b.w.dispatchEvent(new b.w.StorageEvent('storage',{key:'marquee26-watch'}));
assert(b.q('#detail').open);
assert.equal(b.q('#notes').value,'Test\nsaved');
b.click('#saveEntry');
const c=launch(b.close(),4);
assert.equal(c.q('#targetList').textContent,'B');assert.equal(c.q('.listHead h2').textContent,'B');
assert.equal(c.w.scrollY,2500);
assert.equal(c.q('.reviewScore').textContent,'8/10');
assert.equal(c.q('#main .reviewText').textContent,'Test\nsaved');assert(!c.q('#detail').open);
c.click('#listToggle');c.click('#lists');assert.equal(c.qq('[data-list]').length,2);
assert(c.q('#main.stacked'));assert(!c.q('#layouts').hidden);
c.click('[data-layout=tile]');assert(!c.q('#main.stacked'));
c.click('#all');assert.equal(c.w.scrollY,6137);assert.equal(c.q('#genre').value,'');
c.click('#watched');assert.equal(c.w.scrollY,0);assert.equal(c.q('#order').value,'manual');
c.click('#settings');assert.equal(c.q('[data-scope="all"]').getAttribute('aria-pressed'),'true');
c.click('#close');c.click('#all');c.click('#clear');
c.click('#unseen');c.set('#rated','i');c.q('#search').value='test';c.set('#order','alpha');
c.click('#watched');assert.equal(c.q('#search').value,'test');assert(c.q('#unseen').parentElement.hidden);
c.click('#watched');assert.equal(c.q('#search').value,'test');assert.equal(c.q('#rated').value,'i');assert(c.q('#unseen').checked);
c.click('#clear');assert.equal(c.q('#search').value,'test');c.set('#search','');c.w.update();c.click('#listToggle');c.click('#newTarget');
c.q('#listName').value='2026 favorites';c.click('#listForm .primary');
assert.equal(c.q('#targetList').textContent,'2026 favorites');assert.equal(c.q('#all').getAttribute('aria-pressed'),'true');
c.click('.star');c.click('#unlisted');assert.equal(c.qq('.film').length,15);assert.equal(c.q('.film .star').getAttribute('aria-pressed'),'false');
c.click('#unlisted');assert.equal(c.q('.film .star').getAttribute('aria-pressed'),'true');
const again=launch(c.close());
assert.equal(again.q('#targetList').textContent,'2026 favorites');
assert.equal(again.q('.film .star').getAttribute('aria-pressed'),'true');
again.close();
// A single view preference follows menu changes. Each saved collection keeps
// its own order through navigation, undo, filtering and a full reload.
const initial=top.slice(0,6);
const u=launch({'marquee26-watch':JSON.stringify(initial),'marquee26-seen':JSON.stringify(initial)});
const keys=ctx=>ctx.qq('.film').map(el=>el.querySelector('.title').textContent);
const move=(ctx,i,to)=>{
  ctx.click('.film:nth-child('+i+') .position');
  ctx.q('#place').value=String(to);ctx.click('#change .primary');
};
const original=keys(u).slice(0,6);
assert(!u.q('footer,#starHint,#sources,#back'));
u.click('[data-layout=line]');u.click('#watch');assert(u.q('#main.stacked'));
assert.equal(u.q('#order').value,'manual');
assert.deepEqual(keys(u),original);
const watchPoster=u.q('.film img');
move(u,1,3);
const watchOrder=[original[1],original[2],original[0],...original.slice(3)];
assert.deepEqual(keys(u),watchOrder);
assert.equal(u.q('.film:nth-child(3) img'),watchPoster);
u.click('.film:nth-child(2) .save');u.click('#toast button');
assert.deepEqual(keys(u),watchOrder);
u.click('[data-layout=tile]');assert(!u.q('#main.stacked'));
assert.equal(u.q('.film .position').textContent,'1');assert.deepEqual(keys(u),watchOrder);
u.click('#watched');assert(!u.q('#main.stacked'));
assert.deepEqual(keys(u),original);
u.click('.film:nth-child(2) .seen');u.click('#toast button');
assert.deepEqual(keys(u),original);
u.set('#order','alpha');
const alphabetical=keys(u);
move(u,3,1);const watchedOrder=[alphabetical[2],alphabetical[0],alphabetical[1],...alphabetical.slice(3)];
assert.deepEqual(keys(u),watchedOrder);
assert.equal(u.q('#order').value,'manual');
u.click('#watch');assert.deepEqual(keys(u),watchOrder);assert(!u.q('#main.stacked'));
u.q('#search').value='godfather';u.w.update();
assert.equal(keys(u).length,2);
move(u,2,1);u.q('#search').value='';u.w.update();
const filtered=watchOrder.slice(),indices=filtered.map((t,i)=>t.includes('Godfather')?i:-1).filter(i=>i>=0);
[filtered[indices[0]],filtered[indices[1]]]=[filtered[indices[1]],filtered[indices[0]]];
assert.deepEqual(keys(u),filtered);
assert.deepEqual(u.qq('.position').map(x=>x.textContent),['1','2','3','4','5','6']);
const v=launch(u.close());assert.deepEqual(keys(v),filtered);assert(!v.q('#main.stacked'));
// Exercise the same pointer listeners used by a mouse or a touch handle.
function dragFilm(ctx,source,target,kind){
  const w=ctx.w,d=w.document,main=ctx.q('#main'),dest=ctx.q('.film:nth-child('+target+')');
  main.setPointerCapture=()=>{};d.elementFromPoint=()=>dest;
  const from=ctx.q('.film:nth-child('+source+') '+(kind==='touch'?'.position':'.art'));
  for(const [type,x] of [['pointerdown',10],['pointermove',230],['pointerup',230]]){
    const ev=new w.MouseEvent(type,{bubbles:true,clientX:x,clientY:210,button:0});
    Object.assign(ev,{isPrimary:true,pointerId:1,pointerType:kind});
    from.dispatchEvent(ev);
  }
  assert(!ctx.q('.ghost,.moving,.target'));
}
dragFilm(v,1,2,'mouse');assert.deepEqual(keys(v),[filtered[1],filtered[0],...filtered.slice(2)]);
dragFilm(v,2,1,'mouse');assert.deepEqual(keys(v),filtered);
v.click('[data-layout=line]');v.click('#watched');assert.deepEqual(keys(v),watchedOrder);assert(v.q('#main.stacked'));
dragFilm(v,2,1,'touch');assert.deepEqual(keys(v),[watchedOrder[1],watchedOrder[0],...watchedOrder.slice(2)]);
v.click('#all');assert(v.q('#main.stacked'));assert.equal(v.q('#order').value,'top');
v.close();
// Selecting a different rating source should keep the existing poster in place.
const multi=launch({'marquee26-lists':JSON.stringify([
  {id:'one',name:'First',items:[{key:top[0],rating:7.5,review:''}]},
  {id:'two',name:'Second',items:[{key:top[0],rating:9,review:''}]}
]),'marquee26-layout':'"tile"'});
const badge=()=>multi.q('#main .tileRating')?.textContent;
assert.equal(badge(),'7.5/10');
const img=multi.q('.film img');
multi.click('#listToggle');multi.click('[data-target="two"]');
assert.equal(badge(),'9/10');assert.equal(multi.q('.film img'),img);
multi.click('.film .open');
assert.deepEqual(multi.qq('#inside .reviewScore').map(n=>n.textContent),['9/10','7.5/10']);
multi.click('#inside .editReview');multi.set('#rating','8.5');multi.click('#saveEntry');
assert.equal(badge(),'8.5/10');
multi.click('#myLists');assert.equal(badge(),'8.5/10');
multi.click('.film .open');multi.click('#inside .editReview');multi.click('#clearRating');multi.click('#saveEntry');
assert(!badge());
multi.click('#all');assert.equal(badge(),'7.5/10');multi.close();
console.log('Deep browsing, individual tabs, list switching, reflow, browser navigation, migration and full reload OK');
