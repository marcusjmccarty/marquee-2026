'use strict';
const $=id=>document.getElementById(id);
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const expanded={i:'IMDb',r:'Rotten Tomatoes',m:'Metacritic'};
const format=(f,k)=>f[k]==null?'—':k==='i'?f.i.toFixed(1):k==='r'?f.r+'%':String(f.m);
const badge=(f,k)=>k==='i'?'<b class="imdb">IMDb</b>':k==='r'?icon(f.r!=null&&f.r<60?'splat':'tomato'):'<b class="mc">m</b>';
const cutoff='2026-12-13';
// Keep alternate artwork separate from the calendar snapshot.
const extraArt={'Rayavalasa':'https://feeds.abplive.com/onecms/images/uploaded-images/2026/04/05/9388bbb7f6126176db3aec324ab786101775372845245313_original.jpg?height=675&impolicy=abp_cdn&imwidth=1200'};
const calendar=window.FILMS.map((f,n)=>({...f,id:f.t==='King'?'tt28228084':f.id,n,mo:f.k==='Carryover'?13:+f.d.slice(5,7),soon:f.d>cutoff,find:norm(f.t+' '+(f.a||'')+' '+(f.alt||''))}));
const get=(k,def)=>{try{return JSON.parse(localStorage.getItem('marquee26-'+k))??def}catch{return def}};
const put=(k,v)=>{try{localStorage.setItem('marquee26-'+k,JSON.stringify(v))}catch{}};
let saved=new Set(get('watch',[])),watch=false,month=0;
const fullDate=f=>months[+f.d.slice(5,7)-1]+' '+Number(f.d.slice(8))+', '+f.d.slice(0,4);
const stamp=f=>months[+f.d.slice(5,7)-1].slice(0,3)+' '+Number(f.d.slice(8))+(f.mo===13?' ’'+f.d.slice(2,4):'');
function poster(f,modal=false){
  const a=[];
  if(f.p)a.push(f.p.startsWith('https://')?f.p:'https://image.tmdb.org/t/p/'+(modal?'w500':'w342')+'/'+f.p);
  if(f.p?.includes('m.media-amazon.com/'))a.push(f.p.replaceAll('%40','@').replace(/\._V1_.*$/,'._V1_SX400.jpg'));
  if(extraArt[f.t])a.push(extraArt[f.t]);
  if(f.id){
    const host=f.live?'live':'images';
    a.push('https://'+host+'.metahub.space/poster/medium/'+f.id+'/img');
    a.push('https://'+host+'.metahub.space/poster/small/'+f.id+'/img');
  }
  const bg=['#384d63','#5f3733','#3c4d42','#3c354f','#57402a','#194952'][f.n%6];
  return '<span class="art'+(f.landscape?' landscape':'')+'" style="--shade:'+bg+'">'+
    (a.length?'':'<span class="fallback" aria-hidden="true"><b>'+esc(f.t)+'</b><small>No poster available</small></span>')+
    (a.length?'<img alt="" referrerpolicy="no-referrer" '+(modal||f.d>='2026-01-01'&&f.d<='2026-01-04'?'loading="eager"':'loading="lazy" decoding="async"')+' data-backup="'+esc(a.slice(1).join(' '))+'" src="'+esc(a[0])+'">':'')+
    (f.landscape?'<span class="specialTitle" aria-hidden="true">WEATHERED<small>INSIDE THE LA FIRESTORM</small></span>':'')+
    (modal?'':'<time class="stamp" datetime="'+f.d+'">'+stamp(f)+'</time>'+(f.soon?'<span class="flag">Upcoming</span>':''))+'</span>';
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
   const name=box.closest('article')?.querySelector('.title')?.textContent||$('dt')?.textContent;
   img.remove();
   box.querySelector('.specialTitle')?.remove();
   box.insertAdjacentHTML('afterbegin','<span class="fallback" aria-hidden="true"><b>'+esc(name)+'</b><small>No poster available</small></span>');
 }
},true);
function scores(f){
  return '<span class="scores">'+Object.keys(expanded).map(k=>'<span aria-label="'+expanded[k]+' '+format(f,k)+'" title="'+expanded[k]+(k==='r'?' Tomatometer':'')+' · '+format(f,k)+'" class="score'+(f[k]==null?' na':'')+'">'+badge(f,k)+format(f,k)+'</span>').join('')+'</span>';
}
function card(f){
  const yes=saved.has(f.t);
  return '<article class="film"><button class="open" data-open="'+f.n+'" title="'+esc(f.t)+' · '+fullDate(f)+'">'+poster(f)+'<span class="title">'+esc(f.t)+'</span>'+scores(f)+'</button><button aria-pressed="'+yes+'" title="'+(yes?'Remove from':'Add to')+' watchlist" aria-label="'+(yes?'Remove from':'Add to')+' watchlist · '+esc(f.t)+'" class="save'+(yes?' saved':'')+'" data-save="'+f.n+'">'+icon('mark')+'</button></article>';
}
// Keep every title in the document for Find and keyboard navigation.
// Only construct poster, bookmark and rating controls close to the viewport.
const draw=el=>{
 if(!el.isConnected||!el.hasAttribute('data-pending'))return;
 const n=+el.dataset.pending;
 observer?.unobserve(el);
 el.outerHTML=card(calendar[n]);
};
const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting)draw(e.target);
},{rootMargin:'1200px 0px'}):null;
$('main').addEventListener('focusin',ev=>{
 const shell=ev.target.closest('[data-pending]');
 if(shell){
   const n=shell.dataset.pending;
   draw(shell);
   $('main').querySelector('[data-open="'+n+'"]')?.focus({preventScroll:true});
 }
});
function preview(f){
 return '<article class="film" data-pending="'+f.n+'"><button class="open" data-open="'+f.n+'"><span class="art"></span><span class="title">'+esc(f.t)+'</span><span class="scores"></span></button></article>';
}
function render(){
  const q=norm($('search').value),kind=$('kind').value,period=$('period').value,rated=$('rated').value,art=$('art').checked,sort=$('order').value;
  const n=[kind,period,rated,art].filter(Boolean).length;
  $('active').textContent=n||'';$('count').textContent=saved.size;$('watch').setAttribute('aria-pressed',watch);
  $('orderText').textContent=$('order').selectedOptions[0].textContent;
  for(const b of $('months').children)b.setAttribute('aria-pressed',+b.dataset.month===month);
  const films=calendar.filter(f=>(!month||f.mo===month)&&(!q||f.find.includes(q))&&(!watch||saved.has(f.t))&&(!kind||kind===f.k)&&
   (!period||((period==='soon')===f.soon))&&(!art||f.art)&&(!rated||(rated==='all'?f.i!=null&&f.r!=null&&f.m!=null:f[rated]>={i:7,r:80,m:75}[rated])));
  const byName=(a,b)=>a.t.localeCompare(b.t,'en',{sensitivity:'base'});
  const byDay=(a,b)=>a.d.localeCompare(b.d)||Number(b.k==='Wide')-Number(a.k==='Wide')||(b.b||0)-(a.b||0)||a.n-b.n;
  const standard=['date','latest'].includes(sort);
  films.sort(standard?(sort==='date'?byDay:(a,b)=>b.d.localeCompare(a.d)||byDay(a,b)):sort==='alpha'?byName:(a,b)=>(b[sort]??-1)-(a[sort]??-1)||byDay(a,b));
  const label=watch?'Watchlist':q?'Search results':month?months[month-1]:kind==='Carryover'?'Carryovers':period==='soon'?'Upcoming':!standard?$('orderText').textContent:'';
  const groups=new Map();
  for(const f of films){
    const group=label||(f.mo===13?'Carryovers':f.soon?'Upcoming':months[f.mo-1]);
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(f);
  }
  if(groups.has('Carryovers')){const group=groups.get('Carryovers');groups.delete('Carryovers');groups.set('Carryovers',group)}
  const total=films.length.toLocaleString('en-US')+' film'+(films.length===1?'':'s');
  $('status').textContent=total;$('apply').textContent='Show '+total;
  observer?.disconnect();
  let left=observer?32:Infinity;
  $('main').innerHTML=Array.from(groups,([title,arr])=>'<section><div class="sectionHead"><h2>'+esc(title)+'</h2><span>'+arr.length.toLocaleString('en-US')+' film'+(arr.length===1?'':'s')+'</span>'+(label&&(n||month||watch||q)?'<button class="reset" data-reset>Reset</button>':'')+'</div><div class="grid">'+arr.map(f=>left-- > 0?card(f):preview(f)).join('')+'</div></section>').join('')||
     '<div class="empty"><h2>'+(watch&&!saved.size?'Your watchlist is empty':'No matching films')+'</h2><p>'+(watch&&!saved.size?'Use the bookmark on a film to save it here.':'Try a different title or clear the filters.')+'</p><button class="primary" data-reset>Browse all films</button></div>';
  if(observer)for(const el of $('main').querySelectorAll('[data-pending]'))observer.observe(el);

}
function update(){window.scrollTo(0,0);render()}
function save(n){
 const f=calendar[n];saved.has(f.t)?saved.delete(f.t):saved.add(f.t);put('watch',[...saved]);$('count').textContent=saved.size;
 const article=document.querySelector('[data-open="'+n+'"]')?.parentElement;
 if(watch&&!saved.has(f.t))render();
 else if(article)article.outerHTML=card(f);
 if($('detail').open)openFilm(n);
 else document.querySelector('[data-save="'+n+'"]')?.focus({preventScroll:true});
 $('status').textContent=f.t+(saved.has(f.t)?' saved':' removed');
}
function show(html){
 $('inside').innerHTML=html;
 if(!$('detail').open)$('detail').showModal();
 $('detail').scrollTop=0;
}
function openFilm(n){
 const f=calendar[n],q=encodeURIComponent(f.t);
 const links={i:f.id?'https://www.imdb.com/title/'+f.id+'/':'https://www.imdb.com/find/?s=tt&q='+q,r:f.rt?'https://www.rottentomatoes.com/m/'+f.rt:'https://www.rottentomatoes.com/search?search='+q,m:'https://www.metacritic.com/search/'+q+'/?category=2'};
 const ratings=Object.keys(expanded).map(k=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(links[k])+'">'+badge(f,k)+expanded[k]+'<strong>'+format(f,k)+'</strong>'+(f[k]!=null&&k!=='r'?'<small>/ '+(k==='i'?10:100)+'</small>':'')+'</a>').join('');
 const detail=[f.a,f.runtime].filter(Boolean).map(esc).join(' · ');
 const tag={Wide:'Wide release',Limited:'Limited release',Event:'Special engagement',Reissue:'Reissue',Carryover:'Played in 2026'}[f.k];
 show('<div class="details">'+poster(f,true)+'<div class="desc"><div class="eyebrow">'+(f.soon?'Upcoming · ':'')+fullDate(f)+'</div><h2 id="dt">'+esc(f.t)+'</h2><p>'+tag+'</p>'+(detail?'<p>'+detail+'</p>':'')+(f.genre?'<p>'+esc(f.genre)+'</p>':'')+'<div class="ratings">'+ratings+'</div><button class="primary" data-save="'+n+'">'+icon('mark')+(saved.has(f.t)?'Remove from watchlist':'Add to watchlist')+'</button></div></div>');
}
function about(){
 const link=(url,t)=>'<a href="'+url+'" rel="noopener noreferrer" target="_blank">'+t+'</a>';
 show('<div class="copy"><h2 id="dt">2026 in theaters</h2><p>'+calendar.length.toLocaleString('en-US')+' films and special engagements from the U.S. and Canadian theatrical market. Calendar snapshot from December 13, 2026. Later openings are marked upcoming.</p><p>Dates come from '+link('https://www.the-numbers.com/movies/release-schedule/2026','The Numbers')+' and '+link('https://www.boxofficemojo.com/year/2026/','Box Office Mojo')+'. Each film appears once at its first listed 2026 opening, including reissues. Films that expanded nationwide count as wide releases. Earlier openings that also sold tickets in 2026 appear under Carryovers with their original dates.</p><p>Local screenings and undated releases may be missing. Schedules can change. Some titles only have limited reporting.</p><h3>Reading the scores</h3><p>IMDb user ratings are out of 10. Rotten Tomatoes shows the percentage of positive critic reviews. Metacritic scores are out of 100. A dash means no score was verified for this edition. Select a film to visit the rating sites.</p><p>Scores and metadata via '+link('https://filmdraft.co/charts?all=1&chart=imdb&season=2026','FilmDraft')+', '+link('https://movieauditor.org/','Movie Auditor')+', '+link('https://www.rottentomatoes.com/','Rotten Tomatoes')+', '+link('https://www.metacritic.com/','Metacritic')+', Wikipedia and Cinemeta. Poster art via TMDB, MetaHub and distributors belongs to its respective owners.</p><p>Watchlist selections stay in this browser. Information courtesy of '+link('https://www.imdb.com/','IMDb')+'. This independent calendar is not endorsed by TMDB or the rating services.</p></div>');
}
function panel(open){$('panel').hidden=!open;$('filters').setAttribute('aria-expanded',open)}
function clear(){for(const id of ['kind','period','rated'])$(id).value='';$('art').checked=false}
function reset(){clear();month=0;watch=false;$('search').value='';$('order').value='date';$('months').scrollLeft=0;update()}
function size(big){document.body.classList.toggle('bigger',big);$('compact').setAttribute('aria-pressed',!big);$('big').setAttribute('aria-pressed',big);put('big',big)}
$('months').innerHTML=['All months',...months.map(s=>s.slice(0,3))].map((s,i)=>'<button data-month="'+i+'">'+s+'</button>').join('');
$('months').onclick=e=>{const b=e.target.closest('button');if(!b)return;month=+b.dataset.month;if(month&&$('kind').value==='Carryover')$('kind').value='';update();b.scrollIntoView({block:'nearest',inline:'nearest'})};
$('order').onchange=update;
let scheduled;
$('search').oninput=()=>{
 month=0;$('months').scrollLeft=0;
 cancelAnimationFrame(scheduled);
 scheduled=requestAnimationFrame(update);
};
$('watch').onclick=()=>{watch=!watch;month=0;clear();$('search').value='';update()};
$('filters').onclick=()=>panel($('panel').hidden);$('apply').onclick=()=>{panel(false);update()};
$('clear').onclick=()=>{clear();render()};$('panel').onchange=()=>{if($('kind').value==='Carryover')month=0;render()};
$('compact').onclick=()=>size(false);$('big').onclick=()=>size(true);
$('about').onclick=$('sources').onclick=about;$('back').onclick=()=>window.scrollTo(0,0);
$('close').onclick=()=>$('detail').close();
document.addEventListener('click',e=>{
 if(!e.target.closest('#panel,#filters'))panel(false);
 const b=e.target.closest('button');
 if(b?.hasAttribute('data-open'))openFilm(+b.dataset.open);
 if(b?.hasAttribute('data-save'))save(+b.dataset.save);
 if(b?.hasAttribute('data-reset'))reset();
 if(e.target===$('detail'))$('detail').close();
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')panel(false);
 if(e.key==='/'&&!$('detail').open&&e.target!==$('search')&&!e.metaKey&&!e.ctrlKey){e.preventDefault();$('search').focus()}
});
size(get('big',false));render();
