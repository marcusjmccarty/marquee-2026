'use strict';
const $=id=>document.getElementById(id);
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>!/[&\x80-\uffff]/.test(s)?s.toLowerCase().replace(/[^a-z0-9]/g,''):s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^\p{L}\p{N}]/gu,'');
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const expanded={i:'IMDb',r:'Rotten Tomatoes',m:'Metacritic'};
const format=(f,k)=>f[k]==null?'—':k==='i'?f.i.toFixed(1):k==='r'?f.r+'%':String(f.m);
const badge=(f,k)=>k==='i'?'<b class="imdb">IMDb</b>':k==='r'?icon(f.r!=null&&f.r<60?'splat':'tomato'):'<b class="mc">m</b>';

// Keep alternate artwork separate from the calendar snapshot.
const extraArt={'Rayavalasa':'https://feeds.abplive.com/onecms/images/uploaded-images/2026/04/05/9388bbb7f6126176db3aec324ab786101775372845245313_original.jpg?height=675&impolicy=abp_cdn&imwidth=1200'};
// These are real catalog rows, including their final ordinal IDs. The
// first screen and its controls work while the larger files are in flight.
const front=window.FRONT;
const columnsAtLoad=innerWidth<=620?2:innerWidth<=760?3:innerWidth<=980?4:5;
const posterWidth=navigator.connection?.saveData?'w185':'w342';
// Mount three rows for first paint, with a fourth row on phones. All 15
// starter records remain searchable immediately, regardless of screen size.
const firstBatch=Math.max(8,columnsAtLoad*3);
let complete=false,worldwide=false,calendar=[],pendingPage=null,loadingFailed=false;
for(const film of front.films)calendar[film.n]=film;
const get=(k,def)=>{try{return JSON.parse(localStorage.getItem('marquee26-'+k))??def}catch{return def}};
// Keep existing watchlists on the same origin.
const put=(k,v)=>{
  try{localStorage.setItem('marquee26-'+k,JSON.stringify(v));return true}
  catch{return false}
};
let byKey=new Map(front.films.map(f=>[f.key,f]));
const readList=k=>{
  const list=get(k,[]);
  return Array.isArray(list)?[...new Set(list.filter(key=>typeof key==='string'))]:[];
};
let saved=new Set(readList('watch')),seen=new Set(readList('seen'));
let view='all',stacked=false;
function syncLayout(){
  $('main').classList.toggle('stacked',stacked);
  $('main').classList.toggle('ranked',canReorder());
  for(const button of $('layouts').children){
    const active=button.dataset.layout===(stacked?'line':'tile');
    if(button.getAttribute('aria-pressed')!==String(active))button.setAttribute('aria-pressed',active);
  }
}
$('layouts').onclick=e=>{
  const button=e.target.closest('[data-layout]');
  if(!button||button.getAttribute('aria-pressed')==='true')return;
  if(scheduled)update();
  const state=snapshot();
  keepCatalogGrid();
  stacked=button.dataset.layout==='line';
  const persisted=put('layout',button.dataset.layout);
  restoreId++;
  syncLayout();
  // A layout change never changes membership, sorting or the active filters.
  // Leave the existing cover nodes in place on the list overview as well.
  if(!pendingPage){
    if(view!=='lists'&&results.length)paintResults(state);
    scrollToState(state);
  }
  scheduleSave();
  if(innerWidth<=480)$('layouts').querySelector('[aria-pressed=false]').focus({preventScroll:true});
  if(!persisted)tell('This layout will last until you reload.');
};
readCollections();
const amount=n=>n.toLocaleString('en-US')+' film'+(n===1?'':'s');
const starText=f=>activeList()?(starred.has(f.key)?'Remove from ':'Add to ')+activeList().name:'Create a list and add film';
const saveText=f=>saved.has(f.key)?'Remove from watchlist':'Add to watchlist';
const seenText=f=>seen.has(f.key)?'Mark as unwatched':'Mark as watched';
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const acrossAll=()=>onGrid()&&$('acrossAll').checked;
const useUSDates=()=>!!$('kind').value||(!inList()&&scope==='us'&&!acrossAll());
const displayedDate=f=>useUSDates()&&f.opening?f.opening:f.d;
function fullDate(f){
  const d=displayedDate(f);
  return months[+d.slice(5,7)-1]+' '+Number(d.slice(8))+', '+d.slice(0,4);
}
function stamp(f){
  const d=displayedDate(f);
  const day=months[+d.slice(5,7)-1].slice(0,3)+' '+Number(d.slice(8));
  return '<time class="stamp" datetime="'+d+'">'+day+($('year').value?'':', '+d.slice(0,4))+'</time>';
}
function poster(f,modal=false,priority=false,cover=false){
  const a=[];
  if(f.p)a.push(f.p.startsWith('https://')?f.p:'https://image.tmdb.org/t/p/'+(cover?'w154':modal?'w500':posterWidth)+'/'+f.p);
  if(f.p?.includes('m.media-amazon.com/'))a.push(f.p.replaceAll('%40','@').replace(/\._V1_.*$/,'._V1_SX400.jpg'));
  if(Object.hasOwn(extraArt,f.t))a.push(extraArt[f.t]);
  if(f.id){
    const host=f.live?'live':'images';
    a.push('https://'+host+'.metahub.space/poster/medium/'+f.id+'/img');
    a.push('https://'+host+'.metahub.space/poster/small/'+f.id+'/img');
  }
  const bg=['#384d63','#5f3733','#3c4d42','#3c354f','#57402a','#194952'][f.n%6];
  return '<span class="art'+(f.landscape?' landscape':'')+'" style="--shade:'+bg+'">'+
    (a.length?'':'<span class="fallback" aria-hidden="true"><b>'+esc(f.t)+'</b><small>No poster available</small></span>')+
    (a.length?'<img alt="" width="342" height="513" referrerpolicy="no-referrer" '+(priority?'fetchpriority="high" loading="eager" decoding="async"':modal&&!cover?'loading="eager"':'loading="lazy" decoding="async"')+' data-backup="'+esc(a.slice(1).join(' '))+'" src="'+esc(a[0])+'">':'')+
    (f.landscape?'<span class="specialTitle" aria-hidden="true">WEATHERED<small>INSIDE THE LA FIRESTORM</small></span>':'')+
    (modal?'':stamp(f)+tileRating(f))+
    (!modal&&f.soon?'<span class="flag">Upcoming</span>':'')+'</span>';
}
document.addEventListener('error',e=>{
 const img=e.target;
 if(!img.matches?.('.art img'))return;
 const parts=img.dataset.backup.split(' ').filter(Boolean);
 if(parts.length){img.src=parts.shift();img.dataset.backup=parts.join(' ')}
 else {
   const box=img.closest('.art');
   const n=box.closest('[data-open]')?.dataset.open;
   if(n!=null)calendar[n].art=false;
   const name=calendar[n]?.t||$('dt')?.textContent;
   img.remove();
   box.querySelector('.specialTitle')?.remove();
   box.insertAdjacentHTML('afterbegin','<span class="fallback" aria-hidden="true"><b>'+esc(name)+'</b><small>No poster available</small></span>');
 }
},true);
function scores(f,rank){
  const mode=isOrdered()?'rank':$('order').value;
  const label=mode==='gross'&&f.gross?dollars.format(f.gross):mode==='pop'&&f.pop?'#'+rank.toLocaleString('en-US')+' popular':'';
  const facts=label?'<span class="stat" title="'+(mode==='pop'?'TMDB popularity rank in this selection':'Worldwide box office')+'">'+label+'</span>':'';
  if(stacked&&f.i==null&&f.r==null&&f.m==null)return facts;
  if(!label&&f.i==null&&f.r==null&&f.m==null)return '<span class="scores muted">'+esc(f.runtime||f.genre?.split(',')[0]||'')+'</span>';

  return facts+'<span class="scores">'+Object.keys(expanded).filter(k=>f[k]!=null).map(k=>'<span aria-label="'+expanded[k]+' '+format(f,k)+'" title="'+expanded[k]+(k==='r'?' Tomatometer':'')+' · '+format(f,k)+'" class="score'+(f[k]==null?' na':'')+'">'+badge(f,k)+format(f,k)+'</span>').join('')+'</span>';
}
const priorityCount=()=>stacked?2:columnsAtLoad;
function movieRow(f,priority,rank){
  const date=displayedDate(f),name=esc(f.t);
  const details=[f.soon?'Upcoming':'',f.a,f.runtime].filter(Boolean).map(esc).join(' · ');
  const genre=f.genre?'<span class="rowGenre">'+(details?' · ':'')+esc(f.genre)+'</span>':'';
  const open='data-open="'+f.n+'" title="'+name+' · '+fullDate(f)+'"';
  return '<button class="open" '+open+' tabindex="-1" aria-label="Open '+name+'">'+poster(f,true,priority,true)+'</button>'+
    '<div class="rowInfo"><h3><button class="rowTitle" '+open+'><span class="title">'+name+'</span> '+
    '<time datetime="'+date+'">'+(f.soon||$('order').value==='date'?fullDate(f):date.slice(0,4))+'</time></button></h3>'+
    (details||genre?'<p class="rowMeta">'+details+genre+'</p>':'')+scores(f,rank)+'</div>'+listNote(f);
}
function card(f,priority=false,rank=0){
  const number=orderNumber(f);
  const handle=canReorder()?'<button class="position" data-position="'+f.n+'" aria-label="Change rank of '+esc(f.t)+', currently '+number+'" title="Drag to reorder or click to set position">'+icon('grip')+'<span>'+number+'</span></button>':'';
  const text=esc(starText(f));
  const star='<button class="star" data-star="'+f.n+'" aria-pressed="'+starred.has(f.key)+'" aria-label="'+text+' · '+esc(f.t)+'" title="'+text+'">'+icon('star')+'</button>';
  const watched='<button class="seen" data-seen="'+f.n+'" aria-pressed="'+seen.has(f.key)+'" aria-label="'+seenText(f)+' · '+esc(f.t)+'" title="'+seenText(f)+'">'+icon('eye')+'</button>';
  const bookmark='<button class="save" data-save="'+f.n+'" aria-pressed="'+saved.has(f.key)+'" title="'+saveText(f)+'" aria-label="'+saveText(f)+' · '+esc(f.t)+'">'+icon('mark')+'</button>';
  const content=!stacked?'<button class="open" data-open="'+f.n+'" title="'+esc(f.t)+' · '+fullDate(f)+'">'+poster(f,false,priority)+'<span class="title">'+esc(f.t)+'</span>'+scores(f,rank)+'</button>'+tileReviews(f):movieRow(f,priority,rank);
  return '<article class="film" id="film-'+f.n+'" data-id="'+f.n+'">'+content+handle+'<div class="actions">'+bookmark+watched+star+'</div></article>';
}
// Render complete rows just ahead of the viewport. Search and sorting always
// operate on the whole catalog, including posters that have not been loaded.
let results=[],shown=0;
// Keep both layouts available during menu changes. A windowed grid retains the mounted
// rows and a bounded set of neighbors, even after a very long scroll.
const recentGrids=new Map(),gridMeta=new WeakMap();
function gridFormat(){
  return [stacked,$('order').value,$('year').value,useUSDates()].join('|');
}
const layoutKey=()=>(plainGrid?'home:'+scope:pageKey())+'|'+(stacked?'line':'tile');
function keepCatalogGrid(){
  const key=layoutKey();
  const grid=$('main').querySelector('.grid'),meta=gridMeta.get(grid);
  if(!complete||!meta||shown>120&&!gridWindows.has(grid))return;
  recentGrids.delete(key);
  // Dragging a saved title mutates the live order. Keep the cached prefix
  // independent so a second layout cannot reuse cards in the old order.
  const films=canReorder()?results.slice(0,shown):results;
  recentGrids.set(key,{grid,meta,films,shown,version:meta.version});
  if(recentGrids.size>5)recentGrids.delete(recentGrids.keys().next().value);
}
function reuseCatalogGrid(limit,format){
  const key=layoutKey();
  const cached=recentGrids.get(key);
  if(!cached)return false;
  recentGrids.delete(key);
  const {grid,meta,films,version}=cached,win=gridWindows.get(grid);
  // The sentinel can already have loaded a second batch at scroll position
  // zero. Reuse that batch too if the prefix still matches.
  if(meta.format!==format||meta.list!==currentList()||!results.length||
     cached.shown>results.length||cached.shown<Math.min(results.length,Math.max(firstBatch,limit)))return false;
  // Check only the rows with actual nodes. Other rows will use live results.
  if(films!==results){
    if(win){
      for(const i of win.nodes.keys())if(films[i]!==results[i])return false;
      for(const i of win.cache.keys())if(films[i]!==results[i])win.cache.delete(i);
    }else for(let i=0;i<cached.shown;i++)if(films[i]!==results[i])return false;
  }
  const changedReviews=meta.reviewVersion!==reviewVersion||(!stacked&&meta.activeId!==activeId);
  if(version!==actionVersion){
    if(win){for(const [i,node] of win.nodes)syncCardActions(node,results[i],changedReviews)}
    else for(let i=0;i<cached.shown;i++)syncCardActions(grid.children[i],results[i],changedReviews);
    meta.version=actionVersion;
    meta.reviewVersion=reviewVersion;
    meta.activeId=activeId;
  }
  if(view!=='all'){
    $('main').innerHTML=listHeading();
    $('main').append(grid);
  }else $('main').replaceChildren(grid);
  shown=cached.shown;
  if(win){
    liveGrid=win;
    if(win.layoutVersion!==layoutVersion||changedReviews){win.start=-1;sizeWindow(win)}
    if(!limit)renderWindow(win,0);
  }
  $('more').hidden=shown===results.length;
  return true;
}
// Preserve matching posters and their decoded images as a search narrows.
// Ranked cards carry editable notes and positions and use their own renderer.
function patchGrid(limit,format){
  const grid=$('main').querySelector('.grid'),meta=gridMeta.get(grid);
  if(!meta||meta.key!==pageKey()||meta.format!==format||inList()||!results.length||
     gridWindows.has(grid)||limit>firstBatch||grid.childElementCount>120)return false;
  for(const entry of recentGrids.values())if(entry.grid===grid)return false;
  const count=Math.min(results.length,firstBatch);
  const matches=new Map(),missing=[],spares=meta.spares??=new Map();
  for(let i=0;i<count;i++){
    const n=results[i].n,node=$('film-'+n);
    if(node&&node.parentNode===grid)matches.set(i,node);
    else if(spares.has(n)){
      const cached=spares.get(n);
      spares.delete(n);
      if(cached.version!==actionVersion)syncCardActions(cached.node,results[i]);
      matches.set(i,cached.node);
    }else missing.push(i);
  }
  // Backspacing often brings the exact same posters back. Keep up to two
  // starter batches, scoped to this grid and its display format.
  const retained=new Set(matches.values());
  for(let node=grid.firstElementChild,next;node;node=next){
    next=node.nextElementSibling;
    if(retained.has(node))continue;
    node.remove();
    spares.set(+node.dataset.id,{node,version:meta.version});
  }
  while(spares.size>firstBatch*2)spares.delete(spares.keys().next().value);
  let added;
  if(missing.length){
    added=document.createElement('template');
    added.innerHTML=missing.map(i=>card(results[i],i<priorityCount(),i+1)).join('');
  }
  let cursor=grid.firstElementChild;
  for(let i=0;i<count;i++){
    let node=matches.get(i);
    if(node){
      if(meta.version!==actionVersion)syncCardActions(node,results[i]);
      if(savedView())syncPosition(node,results[i],i+1);
      if($('order').value==='pop'&&results[i].pop)node.querySelector('.stat').textContent='#'+(i+1)+' popular';
    }else node=added.content.firstElementChild;
    if(node===cursor)cursor=cursor.nextElementSibling;
    else grid.insertBefore(node,cursor);
  }
  meta.version=actionVersion;
  meta.reviewVersion=reviewVersion;
  meta.activeId=activeId;
  shown=count;
  $('more').hidden=shown===results.length;
  return true;
}
function loadMore(minimum=0,batch=60,state=null){
  const grid=$('main').querySelector('.grid');
  if(!grid||shown>=results.length)return;
  const end=Math.min(results.length,Math.max(minimum,shown?shown+batch:firstBatch));
  // Keep a bounded window in both catalog layouts. Personal lists stay
  // in document order for dragging and editing.
  if(view==='all'&&end>60&&canWindow()){
    const prior=shown;
    if(windowGrid(grid,end,state)){
      $('more').hidden=shown===results.length;
      return;
    }
    shown=prior;
  }
  grid.insertAdjacentHTML('beforeend',results.slice(shown,end).map((f,i)=>card(f,shown===0&&i<priorityCount()&&window.scrollY<80,shown+i+1)).join(''));
  shown=end;
  $('more').hidden=shown===results.length;
}
if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting))loadMore(0,gridWindow()?60:20);
  },{rootMargin:'920px 0px'});
  observer.observe($('more'));
}
$('more').innerHTML='<button>Load more films</button>';
$('more').onclick=()=>loadMore();
const collator=new Intl.Collator('en',{sensitivity:'base'});
const byName=(a,b)=>a.alpha!=null&&b.alpha!=null?a.alpha-b.alpha:collator.compare(a.t,b.t);
const dateOrder=(a,b)=>a<b?-1:a>b?1:0;
const byDay=(a,b)=>dateOrder(a.d,b.d)||Number(b.k==='Wide')-Number(a.k==='Wide')||b.gross-a.gross;
const byTop=(a,b)=>b.top-a.top||b.votes-a.votes||b.pop-a.pop;
const byPop=(a,b)=>b.pop-a.pop||b.votes-a.votes;
const firstUS=new Set(front.keys);
let allCatalog=front.films.slice(0,15),usCatalog=front.films.filter(f=>firstUS.has(f.key));
let marketCatalog=front.films.filter(f=>firstUS.has(f.key)||f.opening);
const scopes=[['us','US catalog','American productions and films released in US theaters'],
  ['american','American productions only','US productions and co-productions'],
  ['all','All films','All countries, including films with missing credits']];
let scope=get('scope','us');
if(!scopes.some(s=>s[0]===scope))scope='us';
const discovery=()=>scope==='all'||acrossAll()?allCatalog:scope==='american'?usCatalog:marketCatalog;
const chartCache=new Map(),preordered=new WeakSet();
// A first-run query should only sort the films with an opening, and
// subsequent year changes can reuse the smaller, date-specific index.
const openingCatalogs=new WeakMap();
function theatrical(source){
  if(!openingCatalogs.has(source)){
    const films=source.filter(f=>f.opening);
    openingCatalogs.set(source,films);
    if(preordered.has(source))preordered.add(films);
  }
  return openingCatalogs.get(source);
}
function charts(personal=false,openings=false){
  const base=personal?allCatalog:discovery();
  const source=openings?theatrical(base):base;
  const usDates=openings||base===marketCatalog;
  if(!chartCache.has(source)){
    const orders=new Map();
    if(preordered.has(source))orders.set('top',source);
    let yearRows;
    const yearOrders=new Map();
    chartCache.set(source,{
      ready(year,sort){
        return sort==='top'||(year?yearOrders.has(year+'-'+sort):orders.has(sort));
      },
      sorted(sort){
        if(!orders.has(sort)){
          // Packed films already have a unique worldwide alphabetical rank.
          if(sort==='alpha'&&source.length>5000&&source[0].alpha!=null){
            const slots=new Array(front.count);
            for(const f of source)slots[f.alpha]=f;
            orders.set(sort,slots.filter(Boolean));
          }else if(sort==='i'||sort==='m'||sort==='r'){
            // Stable score buckets preserve popularity and ID tie-breaks.
            const buckets=Array.from({length:102},()=>[]);
            for(const f of this.sorted('pop')){
              const value=f[sort];
              buckets[value==null?101:100-Math.round(sort==='i'?value*10:value)].push(f);
            }
            orders.set(sort,[].concat(...buckets));
          }else{
            const compareFilms=compare(sort,usDates);
            orders.set(sort,source.slice().sort((a,b)=>compareFilms(a,b)||a.n-b.n));
          }
        }
        return orders.get(sort);
      },
      inYear(year,sort){
        if(!yearRows){
          yearRows=new Map();
          for(const f of this.sorted('top')){
            const y=usDates&&f.opening?f.opening.slice(0,4):f.year;
            if(!yearRows.has(y))yearRows.set(y,[]);
            yearRows.get(y).push(f);
          }
        }
        const rows=yearRows.get(year)||[];
        if(sort==='top')return rows;
        const key=year+'-'+sort;
        if(!yearOrders.has(key)){
          if(yearOrders.size>=12)yearOrders.delete(yearOrders.keys().next().value);
          const cmp=compare(sort,usDates);
          yearOrders.set(key,rows.slice().sort((a,b)=>cmp(a,b)||a.n-b.n));
        }
        return yearOrders.get(key);
      }
    });
  }
  return chartCache.get(source);
}
function settings(){
  const choices=scopes;
  const options=choices.map(([id,label,detail])=>'<button class="choice" data-scope="'+id+'" aria-pressed="'+(scope===id)+'" '+(id==='us'&&!usCatalog.length?'disabled':'')+'><span>'+label+'<small>'+detail+'</small></span>'+icon('checked')+'</button>').join('');
  show('<div class="copy entry choices"><h2 id="dt">Settings</h2><h3>Movie catalog</h3>'+options+'<p>Applies to browsing and finding films to add. Your saved films stay visible in every list.</p><button class="reset" id="openTransfer">Import, export &amp; backups</button><p class="credits">Information courtesy of <a href="https://www.imdb.com/" target="_blank" rel="noopener noreferrer">IMDb</a>. This product uses the TMDB API but is not endorsed or certified by TMDB. <a href="catalog/NOTICE.md" target="_blank" rel="noopener noreferrer">Credits</a></p></div>');
  $('openTransfer').onclick=()=>openTransfers();
  $('inside').querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{
    $('detail').close();
    if(scope===b.dataset.scope)return;
    remember();
    const previous=pages.get(pageKey());
    scope=b.dataset.scope;
    previous.fields.acrossAll=false;
    const stored=put('scope',scope);
    if(view==='all'||view==='lists'){
      if(!pages.has(pageKey()))pages.set(pageKey(),{fields:previous.fields,y:0});
      restorePage();
    }
    if(!stored)tell('Browser storage is unavailable. This setting lasts until reload.');
    else tell(choices.find(s=>s[0]===scope)[1]);
  });
}
function compare(sort,usDates=useUSDates()){
  if(sort==='top'||sort==='best')return byTop;
  if(sort==='pop')return byPop;
  if(sort==='date'||sort==='latest'){
    const sign=sort==='date'?1:-1;
    if(usDates)return (a,b)=>sign*dateOrder(a.opening||a.d,b.opening||b.d)||byDay(a,b);
    return (a,b)=>sign*byDay(a,b);
  }
  if(sort==='alpha')return byName;
  if(sort==='gross')return (a,b)=>b.gross-a.gross||byPop(a,b);
  if(sort==='i')return (a,b)=>(b.i??-1)-(a.i??-1)||byPop(a,b);
  if(sort==='r')return (a,b)=>(b.r??-1)-(a.r??-1)||byPop(a,b);
  return (a,b)=>(b.m??-1)-(a.m??-1)||byPop(a,b);
}
function counts(){
  for(const [id,value] of [['count',saved.size],['seenCount',seen.size]]){
    const text=value?String(value):'',el=$(id);
    if(el.textContent!==text)el.textContent=text;
  }
}
const genreCache=new Map();
function hasGenre(f,genre){
  let genres=genreCache.get(f.genre);
  if(!genres){genres=f.genre?.split(', ')||[];genreCache.set(f.genre,genres)}
  return genres.includes(genre);
}
function searchable(f){
  if(f.find==null){
    const title=f.normalTitle??=norm(f.t),alt=f.alt?norm(f.alt):'',director=f.a?norm(f.a):'';
    const openingYear=f.opening?.slice(0,4);
    f.find=[title+f.year,alt&&alt+f.year,openingYear&&openingYear!==f.year?title+openingYear:'',
      title+director,director+f.year,f.id||''].join('|');
  }
  return f.find;
}
let lastSearch=null;
function exactFirst(films,search){
  let exact,others;
  for(let i=0;i<films.length;i++){
    const film=films[i];
    const t=film.normalTitle??=norm(film.t);
    if(t===search||t.length+4===search.length&&t+film.year===search||film.id===search){
      if(!exact){exact=[];others=films.slice(0,i)}
      exact.push(film);
    }else if(others)others.push(film);
  }
  return exact?exact.concat(others):films;
}
function searchHint(){
  $('search').placeholder=window.innerWidth<=465?'Search':view==='lists'?'Search lists':'Search films';
}
window.addEventListener('resize',searchHint);
// Typing normally changes only the results. Do not rewrite navigation
// attributes or reset the year picker on each character.
let previousControls;
function refreshControls(year,sort,filterCount){
  const list=activeList(),world=acrossAll(),old=previousControls;
  if(old&&old.view===view&&old.year===year&&old.sort===sort&&old.filterCount===filterCount&&
     old.list===list&&old.world===world)return;
  previousControls={view,year,sort,filterCount,list,world};
  $('filterTotal').textContent=filterCount?' · '+filterCount:'';
  $('yearText').textContent=year||'All Years';
  $('categories').hidden=inList();
  $('panel').classList.toggle('personal',inList());
  $('orders').querySelector('[data-order=manual]').hidden=!savedView();
  for(const [group,key,value] of [['panel','year',year],['orders','order',sort]]){
    const el=$(group);
    if(el.dataset.selected===value)continue;
    el.querySelector('[data-'+key+'][aria-pressed=true]')?.setAttribute('aria-pressed','false');
    const chosen=el.querySelector('[data-'+key+'="'+value+'"]');
    chosen?.setAttribute('aria-pressed','true');
    if(key==='year'&&$('yearGrid').children.length){
      const grid=$('yearGrid'),previous=grid.querySelector('[tabindex="0"]');
      if(previous)previous.tabIndex=-1;
      const target=value?chosen:grid.querySelector('button:not([hidden])');
      if(target)target.tabIndex=0;
    }
    el.dataset.selected=value;
  }
  $('unlisted').parentElement.hidden=inList()||!activeList();
  $('unlisted').parentElement.title=activeList()?.name||'';
  $('unseen').parentElement.hidden=view==='watched';
  $('period').parentElement.hidden=!!year&&year!=='2026';
  filterState(year,sort,filterCount);
  searchHint();
  $('search').setAttribute('aria-label',view==='lists'?'Search lists':acrossAll()?'Search all countries':'Search by title or director');
}
// Retain the last filtered catalog and one order per saved view. A catalog
// filter only depends on personal actions if it excludes listed or seen movies.
const savedSelections=new Map();
function render(keepPosition=false,state=null){
  if(keepPosition)state=snapshot();
  syncLayout();
  pendingPage=null;
  scheduleSave();
  const query=$('search').value.trim();
  if(!query)$('acrossAll').checked=false;
  const search=norm(view==='lists'?query:query.match(/^(?:https?:\/\/)?(?:www\.|m\.)?imdb\.com\/title\/(tt\d+)\b/i)?.[1]||query),month=+$('months').value,year=$('year').value;
  const kind=$('kind').value,period=$('period').value,rated=$('rated').value,genre=$('genre').value;
  const minGross=+$('gross').value,popular=+$('popular').value;
  const unlisted=!!activeList()&&!inList()&&$('unlisted').checked;
  const unseen=view!=='watched'&&$('unseen').checked;
  const sort=inList()?'rank':$('order').value;
  counts();
  const filterCount=[kind,period,rated,unlisted,unseen,genre,month,minGross,popular].filter(Boolean).length;
  plainGrid=view==='all'&&!filterCount&&!year&&!query&&sort==='top'?pageKey():null;
  refreshControls(year,sort,filterCount);
  if(view==='lists'){
    results=[];shown=0;
    listHome(search);
    $('apply').textContent='Browse films';
    if(complete&&!worldwide&&collections.some(l=>l.items.slice(0,3).some(i=>!byKey.has(i.key))))requestWorld();
    if(keepPosition)scrollToState(state);
    return;
  }
  const catalogFilter=view==='all'&&filterCount>0;
  const membership=view==='watch'?saved:view==='watched'?seen:catalogFilter?discovery():null;
  const selection=membership&&complete?[search,year,month,kind,period,rated,genre,minGross,popular,unlisted,unseen,sort,useUSDates(),
    !catalogFilter||unlisted||unseen?actionVersion:0].join('|'):null;
  if(selection){
    const cached=savedSelections.get(view);
    if(cached?.selection===selection&&cached.membership===membership){
      results=cached.films;
      entries=cached.positions;
      return displaySelection(state,keepPosition);
    }
  }
  entries=inList()?indexList(currentList()):new Map();
  const list=inList()?[...entries.keys()]:savedView()?[...membership]:null;
  const needWorld=!worldwide&&(view==='all'?(scope==='all'||acrossAll())&&complete:
    list.some(k=>!byKey.has(k)));
  // An unfiltered saved position within the starter rows can be restored now.
  const deep=!complete&&view==='all'&&state?.y&&(!state.anchor||state.shown>discovery().length||
    !discovery().includes(byKey.get(state.anchor)));
  const needsCatalog=!complete&&(kind||view==='all'&&(year||filterCount||search||sort!=='top'||deep));
  if(needsCatalog||needWorld){
    if(complete&&needWorld)requestWorld();
    pendingPage=state||{shown:0,y:0};
    results=[];shown=0;
    $('main').innerHTML='<div id="loading" role="status">'+(loadingFailed?'Reload to try again.':'Loading films…')+'</div>';
    $('more').hidden=true;
    $('apply').textContent='Show films';
    return;
  }
  if(kind&&!window.US_OPENINGS){
    $('main').innerHTML='<div class="empty"><h2>Couldn’t load US openings</h2><p>Reload the page to retry.</p><button class="primary" data-reset>Clear filters</button></div>';
    results=[];shown=0;$('more').hidden=true;$('apply').textContent='Close';$('status').textContent='Openings unavailable';
    return;
  }
  const chart=list?null:charts(false,!!kind);
  const order=sort==='best'?'top':sort;
  // With only a popularity limit, the selected set is already known.
  // For other filters reuse a sorted chart when one is available.
  const popOnly=!list&&popular&&filterCount===1&&!search;
  const filteredOrder=!list&&(filterCount||search)&&!chart.ready(year,order);
  const sourceOrder=popOnly?'pop':filteredOrder?'top':order;
  const searchId=/^tt\d{6,12}$/.test(search);
  const matches=f=>searchId?f.id===search:searchable(f).includes(search);
  const source=list?list.map(key=>byKey.get(key)).filter(Boolean):
    year?chart.inYear(year,sourceOrder):chart.sorted(sourceOrder);
  const localDates=useUSDates();
  const simple=!filterCount&&!list;
  // Keep a short history before applying limits and exact-title promotion.
  // A longer query can filter those rows without repeating filters or sorts.
  // A new scope, date source, filter or affected collection resets the cache.
  let prefix=null;
  if(!list&&search&&!searchId){
    const key=[order,month,genre,period,minGross,rated,unlisted,unseen,
      unlisted||unseen?actionVersion:0].join('|');
    if(lastSearch?.source!==source||lastSearch.key!==key)lastSearch={source,key,queries:new Map()};
    for(const query of lastSearch.queries.keys()){
      if(search.startsWith(query)&&(!prefix||query.length>prefix.length))prefix=query;
    }
  }else lastSearch=null;
  if(prefix){
    const prior=lastSearch.queries.get(prefix);
    results=prefix===search?prior:prior.filter(matches);
  }else if(popOnly)results=source.slice(0,popular);
  else if(simple)results=search?source.filter(matches):source;
  else results=source.filter(f=>{
    const date=kind?f.opening:localDates&&f.opening||f.d;
    if(list&&(!date||year&&!date.startsWith(year)))return false;
    if(month&&+date.slice(5,7)!==month)return false;
    if(genre&&!hasGenre(f,genre))return false;
    if(unlisted&&starred.has(f.key)||unseen&&seen.has(f.key))return false;
    if(period&&((period==='soon')!==(date>'2026-12-13')))return false;
    if(minGross&&!(f.gross>=minGross))return false;
    if(rated==='all'&&(f.i==null||f.r==null||f.m==null))return false;
    if(rated&&rated!=='all'&&!(f[rated]>={i:7,r:80,m:75}[rated]))return false;
    return !search||matches(f);
  });
  // Limits describe the current selection. They should never replace a
  // year, silently change the user's ranking, or sort the catalog in place.
  if(!isOrdered()&&!prefix&&(list||(popOnly?order!=='pop':filteredOrder))){
    const cmp=compare(sort);
    results.sort(list?cmp:(a,b)=>cmp(a,b)||a.n-b.n);
  }
  if(lastSearch&&prefix!==search){
    const cache=lastSearch.queries;
    if(cache.size>=8)cache.delete(cache.keys().next().value);
    cache.set(search,results);
  }
  if(popular&&results.length>popular){
    if(sort==='pop')results=results.slice(0,popular);
    else{
      const ranked=!list&&results.length>source.length/6?(year?chart.inYear(year,'pop'):chart.sorted('pop')):null;
      const keep=new Set();
      if(ranked){
        const eligible=new Set(results);
        for(const film of ranked){
          if(eligible.has(film))keep.add(film);
          if(keep.size===popular)break;
        }
      }else{
        for(const film of results.slice().sort((a,b)=>byPop(a,b)||a.n-b.n).slice(0,popular))keep.add(film);
      }
      results=results.filter(f=>keep.has(f));
    }
  }
  if(sort==='best'){
    const best=[];
    for(const film of results){
      if(film.i&&film.votes>0)best.push(film);
      if(best.length===250)break;
    }
    results=best;
  }
  if(!isOrdered()&&search&&!searchId&&sort!=='pop'&&results.length>1)results=exactFirst(results,search);
  if(savedView())for(let i=0;i<results.length;i++)entries.set(results[i].key,i+1);
  if(selection)savedSelections.set(view,{selection,membership,films:results,positions:entries});
  displaySelection(state,keepPosition);
}
function displaySelection(state,keepPosition){
  const total=amount(!complete&&view==='all'?(scope==='us'?front.market:scope==='american'?front.american:front.count):results.length);
  $('status').textContent=total;
  $('apply').textContent='Show '+total;
  $('apply').title=view==='watch'?'Watchlist':view==='watched'?'Watched':inList()?currentList().name:'All films';
  paintResults(state);
  if(keepPosition)scrollToState(state);
}
function paintResults(state){
  let limit=state?.y?state.shown||0:0;
  if(state?.anchor)limit=Math.max(limit,results.indexOf(byKey.get(state.anchor))+1);
  shown=0;
  const format=gridFormat();
  if(reuseCatalogGrid(limit,format)||patchGrid(limit,format))return;
  $('main').innerHTML=(view!=='all'?listHeading():'')+(results.length?'<div class="grid"></div>':emptyMessage());
  $('more').hidden=true;
  if(results.length){
    gridMeta.set($('main').querySelector('.grid'),{key:pageKey(),format,list:currentList(),version:actionVersion,reviewVersion,activeId});
    loadMore(limit,60,state);
  }
}
function emptyMessage(){
  if(inList()&&!currentList().items.length)return '<div class="empty"><h2>Add your first movie</h2><p>Star a film on the main grid to add it here. Then rate it or write a review.</p><button class="primary" data-add-movies>Add films</button></div>';
  const watch=view==='watch'&&!saved.size,empty=view==='watched'&&!seen.size;
  const title=empty?'What have you seen?':watch?'Your watchlist is empty':'No matching films';
  if(!empty&&!watch&&(view==='watch'||view==='watched')){
    const target=view==='watch'?'Watchlist':'watched films';
    return '<div class="empty"><h2>No matches in your '+target+'</h2><button class="primary" data-show-saved>Show '+(view==='watch'?'entire Watchlist':'all watched films')+'</button><button class="reset" data-view="all">Browse all films</button></div>';
  }
  if(!empty&&!watch&&$('search').value.trim()){
    const expand=view==='all'&&(scope!=='all'&&!acrossAll()||!$('clear').disabled);
    return '<div class="empty"><h2>No matching films</h2><p>'+(expand?'Try this search across every year and country.':'Try another title, director or IMDb link.')+'</p>'+
      (expand?'<button class="primary" data-search-world>Search all films</button><button class="reset" data-search-reset>Clear search</button>':'<button class="primary" data-search-reset>Clear search</button>')+
      ($('clear').disabled?'':'<button class="reset" data-reset>Reset filters</button>')+'</div>';
  }
  if(!empty&&!watch&&$('kind').value){
    return '<div class="empty"><h2>No matching US openings</h2><p>Earlier years have partial coverage. Try another year or include other release formats.</p><button class="primary" data-formats>Show all formats</button></div>';
  }
  const message=empty?'Tap the eye beside a title to mark it as watched.':watch?'Tap the bookmark on a poster to save it here.':'Try another search or clear your filters.';
  return '<div class="empty">'+(empty?icon('eye'):watch?icon('mark'):'')+'<h2>'+title+'</h2><p>'+message+'</p><button class="primary" '+(watch||empty?'data-view="all">Browse films':'data-reset>Clear filters')+'</button></div>';
}
function update(){
  const origin=searchOrigin;
  cancelSearch();
  if(plainGrid===pageKey()&&!pendingPage){
    saveUnfiltered(origin);
    keepCatalogGrid();
  }
  restoreId++;
  hideToast();
  window.scrollTo(0,0);
  render();
}
function clear(){
  for(const id of ['kind','period','rated','search','genre','year','popular','gross'])$(id).value='';
  $('months').value='0';
  $('acrossAll').checked=$('unseen').checked=$('unlisted').checked=false;
  if($('order').value==='best')$('order').value='top';
}
let toastTimer;
function hideToast(){
  clearTimeout(toastTimer);
  $('toast').hidden=true;
}
function tell(message,action,onClick){
  hideToast();
  const el=$('toast'),button=el.querySelector('button');
  el.querySelector('span').textContent=message;
  button.hidden=!action;
  button.textContent=action||'';
  button.onclick=()=>{hideToast();onClick?.()};
  el.hidden=false;
  $('status').textContent=message;
  toastTimer=setTimeout(hideToast,action==='Undo'?6500:3600);
}
// Leave a loaded poster and keyboard focus in place on one-click actions.
function syncButton(button,f,kind){
  const yes=kind==='star'?starred.has(f.key):kind==='seen'?seen.has(f.key):saved.has(f.key);
  const label=kind==='star'?starText(f):kind==='seen'?seenText(f):saveText(f);
  if(button.getAttribute('aria-pressed')===String(yes)&&button.title===label)return;
  button.setAttribute('aria-pressed',yes);
  button.setAttribute('aria-label',label+' · '+f.t);
  button.title=label;
}
function refreshCard(f,kind){
  const button=$('film-'+f.n)?.querySelector('[data-'+kind+']');
  if(button)syncButton(button,f,kind);
}
// Undo restores a removed film at its previous position in the saved order.
function restoreKey(keys,key,position){
  if(position<0||position>=keys.size){keys.add(key);return keys}
  const values=[...keys];
  values.splice(position,0,key);
  return new Set(values);
}
function save(n,position=-1){
  actionVersion++;
  const f=calendar[n];
  const original=view==='watch'&&saved.has(f.key)?[...saved].indexOf(f.key):-1;
  if(saved.has(f.key))saved.delete(f.key);
  else saved=restoreKey(saved,f.key,position);
  const stored=put('watch',[...saved]);
  counts();
  const removed=view==='watch'&&!saved.has(f.key);
  if(removed)render(true);
  else refreshCard(f,'save');
  if($('detail').open)syncDetailAction('save',n,saveText(f));
  $('status').textContent=f.t+(saved.has(f.key)?' saved':' removed');
  if(removed&&stored&&!$('detail').open)tell('Removed from Watchlist · '+f.t,'Undo',()=>{
    if(saved.has(f.key))return;
    save(n,original);
    if(view==='watch')render(true);
  });
  if(!stored)tell('Browser storage is unavailable. Changes last until reload.');
}
function toggleSeen(n,notify=true,position=-1){
  actionVersion++;
  const f=calendar[n],watched=!seen.has(f.key);
  const original=watched?-1:[...seen].indexOf(f.key);
  if(watched)seen=restoreKey(seen,f.key,position);
  else seen.delete(f.key);
  const stored=put('seen',[...seen]);
  counts();
  if(view==='watched'||$('unseen').checked)render(true);
  else refreshCard(f,'seen');
  if($('detail').open)syncDetailAction('seen',n,seenText(f));
  if(!stored)tell('Browser storage is unavailable. Changes last until reload.');
  else if(notify&&!$('detail').open)tell((watched?'Watched · ':'Unwatched · ')+f.t,'Undo',()=>{if(seen.has(f.key)===watched)toggleSeen(n,false,original)});
}
function syncDetailAction(kind,n,label){
  // Keep the poster, reviews and dialog scroll position intact.
  const button=$('inside').querySelector('[data-'+kind+'="'+n+'"]');
  if(button)button.lastChild.textContent=label;
}
function editPosition(n){
  const f=calendar[n],rank=orderNumber(f);
  show('<form id="change" class="copy"><h2 id="dt">'+esc(f.t)+'</h2><label for="place">Position <span>of '+orderSize()+'</span></label><input id="place" type="number" inputmode="numeric" required min="1" max="'+orderSize()+'" value="'+rank+'"><button class="primary">Set position</button></form>');
  $('change').onsubmit=e=>{
    e.preventDefault();
    const to=$('place').valueAsNumber;
    $('detail').close();
    changeListPosition(n,to,true);
  };
  $('place').focus();
  $('place').select();
}
function show(html){
 hideToast();
 $('inside').innerHTML=html;
 if(!$('detail').open)$('detail').showModal();
 $('detail').scrollTop=0;
}
function openFilm(n){
 $('search').blur();
 const f=calendar[n],q=encodeURIComponent(f.t);
 const thumbnail=$('film-'+n)?.querySelector('img');
 const preview=thumbnail?.complete&&thumbnail.naturalWidth?thumbnail.currentSrc:'';
 const links={i:f.id?'https://www.imdb.com/title/'+f.id+'/':'https://www.imdb.com/find/?s=tt&q='+q,r:f.rt?'https://www.rottentomatoes.com/m/'+f.rt:'https://www.rottentomatoes.com/search?search='+q,m:f.mcSlug?'https://www.metacritic.com/movie/'+f.mcSlug+'/':'https://www.metacritic.com/search/'+q+'/?category=2'};
 const ratings=Object.keys(expanded).map(k=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(links[k])+'">'+badge(f,k)+expanded[k]+'<strong>'+format(f,k)+'</strong>'+(f[k]!=null&&k!=='r'?'<small>/ '+(k==='i'?10:100)+'</small>':'')+'</a>').join('');
 const detail=[f.a,f.runtime].filter(Boolean).map(esc).join(' · ');
 const tag=useUSDates()&&f.opening?'US theatrical opening':{Wide:'Wide release',Limited:'Limited release',Event:'Special engagement',Reissue:'Reissue',Carryover:'Played in 2026'}[f.k]||'';
 const reviews=filmReviews(f);
 show('<div class="details">'+poster(f,true)+'<div class="desc"><div class="eyebrow">'+(displayedDate(f)>'2026-12-13'?'Upcoming · ':'')+fullDate(f)+'</div><h2 id="dt">'+esc(f.t)+'</h2>'+(tag?'<p>'+tag+'</p>':'')+(detail?'<p>'+detail+'</p>':'')+(f.genre?'<p>'+esc(f.genre)+'</p>':'')+(f.gross?'<p>Worldwide gross · '+dollars.format(f.gross)+'</p>':'')+'<div class="ratings">'+ratings+'</div><button class="secondary" data-save="'+n+'">'+icon('mark')+saveText(f)+'</button><button class="secondary" data-seen="'+n+'">'+icon('eye')+seenText(f)+'</button><button class="primary" data-star="'+n+'">'+icon('star')+esc(starText(f))+'</button>'+reviews.action+'</div></div>'+reviews.sections);
 if(reviews.sections){
   $('inside').querySelector('.doneReading').onclick=()=>$('detail').close();
 }
 if(preview){const art=$('inside').querySelector('.art');art.style.backgroundImage='url('+JSON.stringify(preview)+')';art.style.backgroundSize='cover'}
}
function panel(open){
  const wasOpen=!$('panel').hidden;
  $('panel').hidden=!open;
  $('filters').setAttribute('aria-expanded',open);
  if(open&&!wasOpen){
    fillYears();
    syncYears();
    showSection('years');
  }
}
function jumpTo(y){
  const grid=$('yearGrid');
  const button=grid.querySelector('[data-year="'+y+'"]');
  if(button)grid.scrollTop=button.offsetTop-3;
}
// Drag with a mouse anywhere on a ranked poster. On touch screens, only the
// rank handle captures a drag so scrolling through the rest of the grid works.
let drag=null,animation,skipClick=false;
function dropTarget(){
  const {x,y,article}=drag;
  const next=document.elementFromPoint(x,y)?.closest('article[data-id]');
  if(drag.target===next)return;
  drag.target?.classList.remove('target');
  drag.target=next;
  if(next&&next!==article)next.classList.add('target');
}
function track(){
  if(!drag?.ghost)return;
  const top=$('bar').getBoundingClientRect().bottom;
  const speed=Math.max(-18,Math.min(18,drag.y<top+50?(drag.y-top-50)/3:Math.max(0,drag.y-innerHeight+60)/3));
  if(speed)window.scrollBy(0,speed);
  dropTarget();
  animation=requestAnimationFrame(track);
}
function finishDrag(accept){
  if(!drag)return;
  const {ghost,target,article}=drag;
  drag=null;
  if(!ghost)return;
  cancelAnimationFrame(animation);
  ghost.remove();
  target?.classList.remove('target');
  article.classList.remove('moving');
  document.body.classList.remove('dragging');
  skipClick=true;
  if(accept&&target&&target!==article)changeListPosition(+article.dataset.id,orderNumber(calendar[+target.dataset.id]));
}
document.addEventListener('pointerdown',e=>{
  skipClick=false;
  if(!canReorder()||!e.isPrimary||e.button!==0||orderSize()<2)return;
  const article=e.target.closest('.ranked article');
  if(!article||!e.target.closest(e.pointerType==='mouse'?'.position,.open':'.position'))return;
  drag={article,pointer:e.pointerId,startX:e.clientX,startY:e.clientY};
});
$('main').addEventListener('dragstart',e=>{if(canReorder())e.preventDefault()});
document.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pointer)return;
  drag.x=e.clientX;
  drag.y=e.clientY;
  if(!drag.ghost){
    if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<6)return;
    const ghost=drag.ghost=drag.article.querySelector('.art').cloneNode(true);
    ghost.classList.add('ghost');
    ghost.setAttribute('aria-hidden','true');
    document.body.append(ghost);
    drag.article.classList.add('moving');
    document.body.classList.add('dragging');
    $('main').setPointerCapture(e.pointerId);
    track();
  }
  drag.ghost.style.transform='translate3d('+drag.x+'px,'+drag.y+'px,0) translate(-50%,-50%) rotate(4deg)';
});
document.addEventListener('pointerup',e=>{
  if(drag?.pointer!==e.pointerId)return;
  if(drag.ghost){drag.x=e.clientX;drag.y=e.clientY;dropTarget()}
  finishDrag(true);
});
document.addEventListener('pointercancel',e=>{if(drag?.pointer===e.pointerId)finishDrag(false)});
window.addEventListener('blur',()=>finishDrag(false));

$('months').innerHTML=['All months',...months].map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('');
const years=front.years;
const usYears=years.filter(year=>year>=front.firstAmericanYear);
function inCatalogYears(){
  return (view==='all'||view==='lists')&&scope!=='all'&&!acrossAll()?usYears:years;
}
// Only build the year buttons when the menu is used. A saved list can
// contain films from any country, even while discovery is set to US.
function fillYears(){
  const grid=$('yearGrid');
  let available=inCatalogYears();
  if((view==='all'||view==='lists')&&$('kind').value&&complete&&window.US_OPENINGS){
    const present=new Set(theatrical(discovery()).map(f=>f.opening.slice(0,4)));
    if($('year').value)present.add($('year').value);
    available=available.filter(y=>present.has(y));
  }
  if(view==='watch'||view==='watched'||inList()){
    const keys=inList()?currentList().items.map(i=>i.key):view==='watch'?saved:seen;
    const present=new Set();
    for(const key of keys){
      const f=byKey.get(key);
      if(f){const date=$('kind').value?f.opening:displayedDate(f);if(date)present.add(date.slice(0,4))}
      else if(!worldwide)return drawYears(available);
    }
    if($('year').value)present.add($('year').value);
    available=years.filter(y=>present.has(y));
  }
  drawYears(available);
  function drawYears(rows){
    const id=rows.join();
    if(grid.dataset.years===id)return;
    grid.dataset.years=id;
    grid.innerHTML=rows.map(y=>'<button tabindex="-1" data-year="'+y+'" aria-pressed="'+(y===$('year').value)+'">'+y+'</button>').join('');
  }
}
function showSection(name){
  const el=$('panel');
  el.dataset.section=name;
  for(const btn of el.querySelectorAll('button[data-section]'))btn.setAttribute('aria-pressed',btn.dataset.section===name);
  el.scrollTop=0;
  if(name==='years')jumpTo($('year').value||years[0]);
}
$('orders').innerHTML=Array.from($('order').options,opt=>'<button data-order="'+opt.value+'">'+opt.textContent+icon('checked')+'</button>').join('');
$('panel').onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.dataset.section)return showSection(b.dataset.section);
  if(b.hasAttribute('data-year')){
    $('year').value=b.dataset.year;
    $('year').onchange();
  }
  if(b.hasAttribute('data-order')){
    $('order').value=b.dataset.order;
    $('order').onchange();
  }
};
$('genre').innerHTML+=front.genres.filter(g=>g!=='N/A').sort().map(g=>'<option>'+esc(g)+'</option>').join('');
$('year').onchange=()=>{
  if($('year').value&&$('year').value!=='2026'){
    $('period').value='';
  }
  applyFilterChange();
};
$('order').onchange=applyFilterChange;
let scheduled=0,searchOrigin=null;
// Capture the grid before an input method scrolls the caret into view.
// Several keystrokes may arrive before the first search frame.
$('search').onbeforeinput=()=>{
  if(!scheduled&&plainGrid===pageKey()&&!pendingPage)searchOrigin=snapshot();
};
function cancelSearch(){
  if(scheduled)cancelAnimationFrame(scheduled);
  searchOrigin=null;
  scheduled=0;
}
function clearQuery(){
  cancelSearch();
  $('search').value='';
  $('search').blur();
  update();
}
$('clearSearch').onclick=clearQuery;
$('search').onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();clearQuery()}
  else if(e.key==='Enter'){
    e.preventDefault();
    if(scheduled)update();
    $('search').blur();
  }
};
$('search').oninput=()=>{
  if(scheduled)cancelAnimationFrame(scheduled);
  scheduled=requestAnimationFrame(()=>{scheduled=0;update()});
};
$('apply').onclick=()=>{panel(false);if(view==='lists')switchView('all');$('filters').focus({preventScroll:true})};
$('clear').onclick=resetFilters;
$('panel').onchange=e=>{
  if(['year','order'].includes(e.target.id))return;
  if(e.target.id==='kind'){fillYears();syncYears()}
  if(e.target.parentElement.hidden&&e.target.tagName==='SELECT')e.target.value='';
  applyFilterChange();
};
$('settings').onclick=settings;
$('close').onclick=()=>$('detail').close();
document.addEventListener('click',e=>{
  if(skipClick&&e.detail){skipClick=false;return}
  if(!e.composedPath().includes($('panel'))&&!e.target.closest('#catalogMenu'))panel(false);
  if(!e.target.closest('#listMenu,#listPanel'))closeListMenu();
  if(e.target===$('detail'))$('detail').close();
  const button=e.target.closest('button');
  if(!button)return;
  const data=button.dataset;
  if('view' in data){
    if(button.closest('#views'))toggleSaved(data.view);
    else if(data.view==='all')goHome();
    else switchView(data.view);
  }
  if('manageTransfer' in data)openTransfers();
  if('open' in data)openFilm(+data.open);
  if('newList' in data)filmListForm();
  if('editList' in data)filmListForm(true);
  if('exportList' in data)openTransfers('','export');
  if('formats' in data){$('kind').value='';update()}
  if('list' in data)openList(data.list);
  if('toList' in data)reviewFilm(+data.toList,false,data.reviewList);
  if('review' in data)reviewFilm(+data.review,true,data.reviewList);
  if('addMovies' in data)browseForList();
  if('star' in data)toggleStar(+data.star);
  if('position' in data)editPosition(+data.position);
  if('save' in data)save(+data.save);
  if('seen' in data)toggleSeen(+data.seen);
  if('reset' in data)resetFilters();
  if('searchWorld' in data){
    const query=$('search').value,previous=snapshot();
    clear();
    $('order').value='top';
    $('search').value=query;
    $('acrossAll').checked=true;
    update();
    tell('Searching all films','Undo',()=>{loadFilters(previous);update()});
  }
  if('showSaved' in data){clear();$('order').value='top';update()}
  if('searchReset' in data)clearQuery();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    hideToast();
    finishDrag(false);
  }
  if(e.key==='/'&&!$('detail').open&&!e.target.matches('input,textarea,select')&&!e.metaKey&&!e.ctrlKey){
    e.preventDefault();
    panel(false);
    $('search').focus({preventScroll:true});
    $('search').select();
  }
});
window.addEventListener('storage',e=>{
  if(e.key!==null&&!['marquee26-watch','marquee26-seen','marquee26-lists'].includes(e.key))return;
  finishDrag(false);
  hideToast();
  // A watch or bookmark change in another tab must not erase a review draft.
  const changesLists=e.key===null||e.key==='marquee26-lists';
  const editing=$('detail').open&&($('reviewForm')||$('listForm'));
  if($('detail').open&&!editing)$('detail').close();
  actionVersion++;
  seen=new Set(readList('seen'));
  saved=new Set(readList('watch'));
  if(changesLists){closeListMenu();readCollections()}
  if(inList()&&!currentList())switchView('lists');
  else render(true);
});
initListMenu();
initMenus();
initNavigation();
checkSharedLink();
// The visible films are already in place. Start the full catalog in parallel
// with the next screen and the opening dates, keeping images ahead of it.
const warmPackets=new Map();
function startPacket(name){
  // Let the browser decompress each packet while the opening index loads.
  const request=window.earlyCatalog?.get(name)||fetch('catalog/fast/'+name,{cache:'force-cache',priority:'low'});
  const rows=request.then(response=>{
    if(!response.ok)throw Error('Unavailable packet '+name);
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
  });
  // A later consumer handles any fetch error and activates the offline path.
  rows.catch(()=>{});
  return rows;
}
if(location.protocol!=='file:'&&!window.CATALOG&&window.DecompressionStream&&window.fetch){
  for(const group of ['us',scope==='all'?'other':'market']){
    for(const name of front.packets[group])warmPackets.set(name,startPacket(name));
  }
}
delete window.earlyCatalog;
function extendStarter(rows){
  if(complete)return;
  const films=front.films.slice(),productions=new Set(firstUS);
  for(const [american,f] of rows){
    calendar[f.n]=f;
    byKey.set(f.key,f);
    films.push(f);
    if(american)productions.add(f.key);
  }
  films.sort((a,b)=>byTop(a,b)||a.n-b.n);
  allCatalog=films.slice(0,120);
  usCatalog=films.filter(f=>productions.has(f.key)).slice(0,120);
  marketCatalog=films.filter(f=>productions.has(f.key)||f.opening).slice(0,120);
  for(const source of [allCatalog,usCatalog,marketCatalog])preordered.add(source);
  chartCache.clear();
  if(view==='all'&&!pendingPage){
    results=discovery();
    $('more').hidden=shown>=results.length;
  }else if(pendingPage&&(view!=='all'||pendingPage.anchor&&pendingPage.shown<=discovery().length)){
    const state=pendingPage;
    render(false,state);
    if(!pendingPage)scrollToState(state);
  }
}
// The optional extra rows load independently. They can arrive before this
// script, after initialization or even after the full catalog is ready.
if(window.earlyFilms){
  extendStarter(window.earlyFilms);
  delete window.earlyFilms;
}
// The starter rows keep the same numeric IDs across the domestic and
// worldwide snapshots. Index by that ID even when a country is absent.
function attachCatalog(films,american,full,sorted=false){
  if(films.length!==(full?front.count:front.market)||american.length!==front.american)throw Error('Incomplete film data');
  const wasReady=complete,state=pendingPage;
  const slots=new Array(front.count),index=new Map();
  for(const f of films){
    if(!f.key||!Number.isInteger(f.n)||f.n<0||f.n>=front.count||slots[f.n])throw Error('Invalid film row');
    slots[f.n]=f;
    index.set(f.key,f);
  }
  if(index.size!==films.length||front.films.some(f=>(full||firstUS.has(f.key))&&slots[f.n]?.key!==f.key))throw Error('Inconsistent catalog');
  // The opening index uses the same ordinals as the packed and fallback catalogs.
  for(const [date,ids] of Object.entries(window.US_OPENINGS||{})){
    for(const n of ids)if(slots[n])slots[n].opening=date;
  }
  warmPackets.clear();
  calendar=slots;
  allCatalog=films;
  byKey=index;
  usCatalog=american;
  // Keep production membership separate from where the film opened.
  // Build the same union for a cold start and after expanding worldwide.
  if(full){
    const productions=new Set(american);
    marketCatalog=films.filter(f=>productions.has(f)||f.opening);
  }else marketCatalog=films;
  complete=true;
  worldwide=full;
  if(sorted){preordered.add(american);preordered.add(films);preordered.add(marketCatalog)}
  chartCache.clear();
  recentGrids.clear();
  savedSelections.clear();
  lastSearch=null;
  if(!$('panel').hidden){fillYears();syncYears()}
  if(!$('listPanel').hidden&&!$('listOptions').contains(document.activeElement)){
    drawListOptions();
    if($('findList').value)$('findList').oninput();
  }
  if(state){
    render(false,state);
    if(!pendingPage)scrollToState(state);
  }else if(view==='all'&&!wasReady){
    if(scope==='all'&&!full)render(true);
    else{
      // Keep the initial poster nodes intact, even on a slow connection.
      results=charts().sorted('top');
      $('more').hidden=shown===results.length;
      if(shown<results.length){
        const moreTop=$('more').getBoundingClientRect().top;
        if(moreTop>0&&moreTop<window.innerHeight+80)loadMore(0,20);
      }
    }
  }else if(view==='lists'||(!wasReady&&view!=='all'&&!full&&results.some(f=>!index.has(f.key))))render(true);
  // Prepare text in small idle slices. Browsers without requestIdleCallback
  // get short timer batches instead of doing all the work on the first key.
  if(window.requestIdleCallback||window.matchMedia){
    let index=0;
    const queue=window.requestIdleCallback?fn=>requestIdleCallback(fn):fn=>setTimeout(fn,24);
    function prepareSearch(deadline){
      if(films!==allCatalog)return;
      const end=Math.min(films.length,index+(deadline?750:400));
      while(index<end&&(!deadline||deadline.timeRemaining()>4))searchable(films[index++]);
      if(index<films.length)queue(prepareSearch);
    }
    queue(prepareSearch);
  }
}
