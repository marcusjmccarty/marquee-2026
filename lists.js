'use strict';
// A visible ranking and the destination of poster stars always agree.
let collections=[],selectedListId=null,activeId=null;
let entries=new Map(),starred=new Map(),actionVersion=0,reviewVersion=0;
// List writes replace the items array. Keep a single lookup for poster
// stars, reviews, and rank numbers for as long as that array is in use.
const listIndexes=new WeakMap();
function indexList(list){
  let index=listIndexes.get(list.items);
  if(!index){
    index=new Map();
    list.items.forEach((item,i)=>index.set(item.key,{...item,number:i+1}));
    listIndexes.set(list.items,index);
  }
  return index;
}
const inList=()=>view==='list';
const savedView=()=>view==='watch'||view==='watched';
const canReorder=()=>inList()||savedView();
const isOrdered=()=>inList()||savedView()&&$('order').value==='manual';
const currentList=()=>collections.find(list=>list.id===selectedListId);
let activeCollection=null;
const activeList=()=>activeCollection;
const orderNumber=f=>inList()?entries.get(f.key)?.number:entries.get(f.key);
const orderSize=()=>inList()?currentList().items.length:results.length;
function activateList(id,persist=true){
  actionVersion++;
  activeCollection=collections.find(l=>l.id===id)||collections[0]||null;
  activeId=activeCollection?.id||null;
  starred=activeCollection?indexList(activeCollection):new Map();
  if(persist)put('activeList',activeId);
  syncListLabel();
}
function syncListLabel(){
  const list=activeList(),button=$('myLists'),name=list?.name||'My Lists';
  if($('targetList').textContent!==name)$('targetList').textContent=name;
  if(list){
    button.removeAttribute('aria-expanded');
    button.setAttribute('aria-pressed',inList());
    button.setAttribute('aria-controls','main');
    button.title=inList()?'Return to browsing':'View '+name;
    button.setAttribute('aria-label',name+' · '+(inList()?'Return to browsing':'Show ranked list'));
  }else{
    button.removeAttribute('aria-pressed');
    button.setAttribute('aria-expanded',!$('listPanel').hidden);
    button.setAttribute('aria-controls','listPanel');
    button.title='My Lists';
    button.setAttribute('aria-label','My Lists');
  }
  $('listToggle').setAttribute('aria-label',list?'My Lists · Stars save to '+name:'My Lists menu');
  $('listToggle').title='Switch or manage lists';
}
function readCollections(){
  reviewVersion++;
  const lists=get('lists',[]);
  collections=Array.isArray(lists)?lists.filter(l=>l&&typeof l.name==='string'&&Array.isArray(l.items)):[];
  // Preserve old picks in order as one editable list. Leave the old data
  // intact, and never recreate a list the user subsequently deletes.
  const prior=readList('ranking');
  if(prior.length&&!get('convertedPicks',false)){
    const id='imported-picks';
    if(!collections.some(l=>l.id===id)){
      const name=collections.some(l=>l.name==='Saved picks')?'Previous picks':'Saved picks';
      const converted=[...collections,{id,name,items:prior.map(key=>({key,review:'',rating:0}))}];
      if(put('lists',converted))collections=converted;
    }
    if(collections.some(l=>l.id===id))put('convertedPicks',true);
  }
  activateList(currentList()?.id||activeId||get('activeList',null),false);
}
function closeListMenu(focus=false){
  if($('listPanel').hidden)return;
  $('listPanel').hidden=true;
  $('listToggle').setAttribute('aria-expanded','false');
  if(!activeList())$('myLists').setAttribute('aria-expanded','false');
  if(focus)$('listToggle').focus({preventScroll:true});
}
function positionListMenu(){
  const menu=$('listPanel'),trigger=$('listMenu');
  if(menu.hidden)return;
  const wrap=menu.parentElement;
  const x=trigger.getBoundingClientRect().left-wrap.getBoundingClientRect().left;
  menu.style.left=Math.max(0,Math.min(x,wrap.clientWidth-menu.offsetWidth))+'px';
}
function listCover(list,limit=1){
  const films=list.items.slice(0,limit).map(i=>byKey.get(i.key)).filter(Boolean);
  if(!films.length)return '<span class="blankCover">'+icon('listIcon')+'</span>';
  return films.map(f=>poster(f,true,false,true)).join('');
}
// The same list chooser works for browsing, saved films and rankings.
// Reuse covers on repeated opens and invalidate them when the data changes.
let menuCache;
function drawListOptions(){
  const options=$('listOptions'),ranked=inList();
  if(menuCache?.collections===collections&&menuCache.activeId===activeId&&
     menuCache.ranked===ranked&&menuCache.index===byKey&&menuCache.size===byKey.size)return;
  menuCache={collections,activeId,ranked,index:byKey,size:byKey.size};
  $('findList').hidden=collections.length<6;
  options.innerHTML=collections.length?collections.map(l=>{
    const name=esc(l.name),id=esc(l.id),selected=l.id===activeId;
    return '<div class="listOption"><button class="selectTarget" data-target="'+id+'" aria-pressed="'+selected+'" aria-label="'+
      (selected?'Active list, ':ranked?'Switch to ':'Save stars to ')+name+', '+amount(l.items.length)+'">'+
      listCover(l)+'<span class="listInfo"><strong>'+name+'</strong><small>'+amount(l.items.length)+'</small></span>'+
      icon('checked')+'</button>'+(ranked?'':'<button class="goList" data-go-list="'+id+'" aria-label="Open list · '+name+'">Open list</button>')+'</div>';
  }).join(''):'<p>Create a list, then star a movie to save it here.</p>';
  for(const row of options.querySelectorAll('.listOption'))row.dataset.name=norm(row.querySelector('strong').textContent);
}
function chooseTarget(){
  if(!$('listPanel').hidden)return;
  panel(false);
  hideToast();
  drawListOptions();
  if($('findList').value){$('findList').value='';$('findList').oninput()}
  $('noLists').hidden=true;
  $('listPanel').hidden=false;
  $('listToggle').setAttribute('aria-expanded','true');
  if(!activeList())$('myLists').setAttribute('aria-expanded','true');
  positionListMenu();
  const options=$('listOptions'),current=options.querySelector('[aria-pressed=true]')?.parentElement;
  options.scrollTop=current?Math.max(0,current.offsetTop+current.offsetHeight-options.clientHeight):0;
}
// Leave transfer code off the critical path. Load only after an explicit
// request, or when following one of this site's shared list links.
let transferLoader;
function loadTransfers(){
  if(typeof transferHome==='function')return Promise.resolve();
  if(!transferLoader)transferLoader=new Promise((resolve,reject)=>{
    const el=document.createElement('script');
    el.src='transfer.js?v=24';
    el.fetchPriority='low';
    el.onload=resolve;
    el.onerror=()=>{transferLoader=null;el.remove();reject(Error('Transfer tools unavailable.'))};
    document.head.append(el);
  });
  return transferLoader;
}
function openTransfers(shared='',tab='import'){
  if(typeof transferHome==='function')return transferHome(shared,tab);
  show('<div class="copy entry"><h2 id="dt">Import / Export</h2><p id="loadingTransfer">Opening…</p></div>');
  const el=$('loadingTransfer');
  loadTransfers().then(()=>{
    if(el.isConnected&&$('detail').open)transferHome(shared,tab);
  }).catch(()=>{el.textContent='Could not load these tools. Close this window and try again.'});
}
function checkSharedLink(){
  if(!location.hash.startsWith('#list='))return;
  const link=location.href;
  history.replaceState(history.state,'',location.pathname+location.search);
  openTransfers(link);
}
window.addEventListener('hashchange',checkSharedLink);
function initListMenu(){
  window.addEventListener('resize',positionListMenu);
  $('findList').oninput=()=>{
    const query=norm($('findList').value);
    let matches=0;
    for(const row of $('listOptions').querySelectorAll('.listOption')){
      row.hidden=!row.dataset.name.includes(query);
      if(!row.hidden)matches++;
    }
    $('noLists').hidden=!!matches;
    $('listOptions').scrollTop=0;
  };
  $('listPanel').onkeydown=e=>{
    if(e.key==='Enter'&&e.target===$('findList')&&!e.isComposing){
      e.preventDefault();
      $('listOptions').querySelector('.listOption:not([hidden]) .selectTarget')?.click();
      return;
    }
    if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return;
    const focused=e.target.closest('.listOption');
    if(!focused&&e.key!=='ArrowDown')return;
    const rows=[...$('listPanel').querySelectorAll('.listOption:not([hidden])')];
    if(!rows.length)return;
    const idx=rows.indexOf(focused);
    const next=e.key==='ArrowUp'?Math.max(0,idx-1):e.key==='ArrowDown'?Math.min(rows.length-1,idx+1):idx;
    const action=e.key==='ArrowRight'||(e.key!=='ArrowLeft'&&e.target.matches('.goList'));
    e.preventDefault();
    const row=rows[next];
    (action&&row.querySelector('.goList')||row.querySelector('.selectTarget')).focus();
  };
  $('listOptions').onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    closeListMenu(true);
    if(b.dataset.goList)openList(b.dataset.goList);
    else if(b.dataset.target&&b.dataset.target!==activeId)setTarget(b.dataset.target);
  };
  $('newTarget').onclick=()=>{closeListMenu(true);filmListForm(false,onGrid()?{}:null)};
  $('lists').onclick=()=>closeListMenu(true);
  $('transferLists').onclick=()=>{closeListMenu(true);openTransfers()};
  for(const event of ['pointerenter','focus'])$('transferLists').addEventListener(event,()=>{loadTransfers().catch(()=>{})});

}
function setTarget(id){
  if(inList())return openList(id);
  activateList(id);
  if(view==='lists'||$('unlisted').checked)return render(true);
  $('unlisted').parentElement.hidden=!activeList();
  $('unlisted').parentElement.title=activeList()?.name||'';
  for(const button of $('main').querySelectorAll('[data-star]')){
    const f=calendar[button.dataset.star];
    syncButton(button,f,'star');
    if(!stacked)syncTileRating(button.parentElement.parentElement,f);
  }
  scheduleSave();
}
function toggleStar(n){
  const f=calendar[n],l=activeList();
  if(!l)return filmListForm(false,{film:f});
  const item=starred.get(f.key);
  if(item){
    if(item.review||item.rating){
      show('<div class="copy entry"><h2 id="dt">Remove '+esc(f.t)+'?</h2><p>This also removes your review or rating from '+esc(l.name)+'.</p><button class="primary" id="keepFilm">Keep film</button><button class="remove" id="confirmRemove">Remove from list</button></div>');
      $('keepFilm').onclick=()=>$('detail').close();
      $('confirmRemove').onclick=()=>removeItem(l,f);
    }else removeItem(l,f);
    return;
  }
  if(!replaceList({...l,items:[...l.items,{key:f.key,review:'',rating:0}]}))return;
  if($('detail').open)$('detail').close();
  if($('unlisted').checked)render(true);
  else refreshCard(f,'star');
  tell('Added to '+l.name,'View list',()=>openList(l.id));
}
function removeItem(l,f){
  const index=l.items.findIndex(i=>i.key===f.key);
  if(index<0||!replaceList({...l,items:l.items.filter(i=>i.key!==f.key)}))return;
  if($('detail').open)$('detail').close();
  if(inList()||$('unlisted').checked)render(true);
  else refreshCard(f,'star');
  if(!inList()&&(l.items[index].review||l.items[index].rating))refreshReview($('film-'+f.n),f);
  tell('Removed from '+l.name,'Undo',()=>{
    const updated=collections.find(x=>x.id===l.id);
    if(!updated||updated.items.some(i=>i.key===f.key))return;
    const items=updated.items.slice();
    items.splice(index,0,l.items[index]);
    if(replaceList({...updated,items}))render(true);
  });
}
function writeLists(next){
  if(!put('lists',next)){
    const text='Could not save changes. Check available browser storage.';
    if($('detail').open){
      $('listError')?.remove();
      $('inside').insertAdjacentHTML('afterbegin','<p id="listError" role="alert">'+text+'</p>');
    }else tell(text);
    return false;
  }
  collections=next;
  reviewVersion++;
  activateList(activeId,false);
  return true;
}
function replaceList(list){
  const exists=collections.some(item=>item.id===list.id);
  return writeLists(exists?collections.map(item=>item.id===list.id?list:item):[list,...collections]);
}
function listFor(name){
  return {id:crypto.randomUUID(),name,items:[]};
}
function listHome(query){
  const matches=collections.filter(l=>norm(l.name).includes(query));
  const header='<div class="listHead"><h2>My Lists</h2><button class="muted" data-manage-transfer>Import / Export</button><button class="primary" data-new-list>'+icon('plus')+'New list</button></div>';
  const cards=matches.map(l=>{
    const active=activeId===l.id;
    return '<button class="collection" data-list="'+esc(l.id)+'" aria-label="Open '+esc(l.name)+', '+amount(l.items.length)+(active?', active list':'')+'">'+
      '<span class="covers">'+listCover(l,3)+'</span><span class="listInfo"><strong>'+esc(l.name)+'</strong><small>'+amount(l.items.length)+
      (active?' <b>'+icon('star')+' Active</b>':'')+'</small></span>'+icon('down')+'</button>';
  });
  $('main').innerHTML=matches.length?header+'<div class="collections">'+cards.join('')+'</div>':
    collections.length?header+'<div class="empty"><h2>No matching lists</h2><button class="reset" data-search-reset>Clear search</button></div>':
    '<div class="empty">'+icon('star')+'<h2>My Lists</h2><p>Star films, rank your favorites and write reviews.</p><button class="primary" data-new-list>'+icon('plus')+'New list</button><button class="reset" data-manage-transfer>Import / Export</button></div>';
  $('more').hidden=true;
  $('status').textContent=matches.length+(matches.length===1?' list':' lists');
}
function listHeading(){
  if(!inList())return '<div class="listHead"><h2>'+(view==='watch'?'Watchlist':'Watched')+'</h2></div>';
  const l=currentList();
  return '<div class="listHead"><button class="muted" data-view="lists">'+icon('listIcon')+'All lists</button><h2>'+esc(l.name)+'</h2><button class="tool addTo" data-add-movies>'+icon('plus')+'Add films</button><button class="reset" data-export-list>Export</button><button class="reset" data-edit-list>Edit list</button></div>';
}
// Build one lookup for the movies that have notes or scores. Unrated
// membership-only entries do not need copies for browsing the catalog.
let indexedCollections,notesByFilm;
const noNotes=[];
function movieNotes(f){
  if(indexedCollections!==collections){
    indexedCollections=collections;
    notesByFilm=new Map();
    for(const list of collections)for(const item of list.items){
      if(!item.rating&&!item.review?.trim())continue;
      let notes=notesByFilm.get(item.key);
      if(!notes)notesByFilm.set(item.key,notes=[]);
      notes.push({list,item});
    }
  }
  return notesByFilm.get(f.key)||noNotes;
}
function reviewScore(item,source='',badge){
  const rating=Number(item.rating);
  if(!(rating>0&&rating<=10))return '';
  const text='My rating'+(source?' in '+source:'')+': '+rating+' out of 10';
  if(badge?.title===text)return null;
  const label=esc(text);
  return '<b class="reviewScore'+(source?' tileRating':'')+'" aria-label="'+label+'"'+(source?' title="'+label+'"':'')+'>'+icon('star')+rating+'<small>/10</small></b>';
}
function tileRating(f,badge){
  const item=starred.get(f.key);
  if(item?.rating)return reviewScore(item,activeList().name,badge);
  // A ranking displays only its own score. Elsewhere, keep a score from
  // another list visible when the selected list has none.
  if(inList()||collections.length<2)return '';
  const entry=movieNotes(f).find(note=>note.item.rating);
  return entry?reviewScore(entry.item,entry.list.name,badge):'';
}
function syncTileRating(card,f){
  const art=card.firstElementChild.firstElementChild;
  const badge=art.querySelector('.tileRating'),next=tileRating(f,badge);
  if(next===null)return;
  if(!next)badge?.remove();
  else if(!badge)art.insertAdjacentHTML('beforeend',next);
  else badge.outerHTML=next;
}
function reviewText(item){
  return '<div class="reviewText" dir="auto">'+esc(item.review)+'</div>';
}
// Leave unreviewed tiles unchanged. A review is selectable text outside
// the poster button and the drag target, including when it has no score.
function tileReviews(f){
  let body='';
  if(inList()||collections.length<2){
    const item=starred.get(f.key);
    if(!item?.review?.trim())return '';
    body=reviewText(item);
  }else{
    const notes=movieNotes(f);
    for(const {item,list} of notes){
      if(!item.review?.trim())continue;
      if(notes.length>1)body+='<div class="tileSource"><bdi>'+esc(list.name)+'</bdi>'+reviewScore(item)+'</div>';
      body+=reviewText(item);
    }
  }
  return body?'<div class="tileReviews" data-version="'+reviewVersion+'">'+body+'</div>':'';
}
function tileNote(card){
  const node=card.firstElementChild.nextElementSibling;
  return node?.classList.contains('tileReviews')?node:null;
}
// Rankings show just the entry for that list. Saved views collect all of a
// film's entries and label each one so an edit goes to the right list.
function reviewSection(f,list,item,ranked=false){
  const written=!!item?.review?.trim();
  const action=written?'Edit review':item?.rating?'Write review':'Rate &amp; review';
  const label=list&&!ranked?'<span class="reviewList">'+esc(list.name)+'</span>':'';
  const target=list?' data-review-list="'+esc(list.id)+'"':'';
  return '<section class="reviewSection"><div class="reviewLine">'+(item?reviewScore(item):'')+label+
    '<button class="editReview" data-review="'+f.n+'"'+target+' aria-haspopup="dialog" aria-label="'+action+' for '+esc(f.t)+(label?' in '+esc(list.name):'')+'">'+action+'</button></div>'+
    (written?reviewText(item):'')+'</section>';
}
function listNote(f){
  if(inList())return '<div class="review">'+reviewSection(f,currentList(),entries.get(f.key),true)+'</div>';
  let notes='';
  for(const {list,item} of movieNotes(f))notes+=reviewSection(f,list,item);
  return '<div class="review" data-version="'+reviewVersion+'">'+(notes||reviewSection(f))+'</div>';
}
function refreshReview(card,f){
  if(!card)return;
  if(!stacked)syncTileRating(card,f);
  const note=stacked?card.querySelector('.review'):tileNote(card);
  if(note?.dataset.version===String(reviewVersion))return;
  const next=stacked?listNote(f):tileReviews(f);
  if(!note&&!next)return;
  const focused=note?.contains(document.activeElement);
  if(note)note.outerHTML=next;
  else card.firstElementChild.insertAdjacentHTML('afterend',next);
  const win=gridWindows.get(card.parentElement);
  if(win&&card.isConnected)measureRows(win,[win.indexOf.get(card)]);
  if(focused)card.querySelector('.editReview')?.focus({preventScroll:true});
}
function filmReviews(f){
  const reviews=[];
  let hasCurrent=false,hasText=false;
  for(const {list,item} of movieNotes(f)){
    if(item.review?.trim())hasText=true;
    const section=reviewSection(f,list,item);
    if(list.id===activeId){
      hasCurrent=true;
      reviews.unshift(section);
    }else reviews.push(section);
  }
  const heading=hasText?'My ratings and reviews':reviews.length>1?'My ratings':'My rating';
  const sections=reviews.length?'<div class="filmReviews"><h3>'+heading+'</h3>'+reviews.join('')+
    '<button class="doneReading">Done</button></div>':'';
  const action=hasCurrent?'':'<button class="secondary" data-to-list="'+f.n+'">'+icon('listIcon')+'Rate &amp; review</button>';
  return {action,sections};
}
function openList(id){
  switchView('list',id);
}
function syncPosition(node,f,number){
  const button=node.querySelector('.position');
  if(!button||button.lastElementChild.textContent===String(number))return;
  button.lastElementChild.textContent=number;
  button.setAttribute('aria-label','Change rank of '+f.t+', currently '+number);
}
function changeListPosition(n,to,focus){
  if(!canReorder())return;
  const f=calendar[n],from=orderNumber(f),size=orderSize();
  if(!from||from===to||!Number.isInteger(to)||to<1||to>size)return;
  const move=items=>items.splice(to-1,0,items.splice(from-1,1)[0]);
  const sorted=!isOrdered();
  if(inList()){
    const list=currentList(),items=list.items.slice();
    move(items);
    if(!replaceList({...list,items}))return;
    entries=starred;
  }else{
    // Reorder only the visible slots. Hidden and unavailable movies retain
    // their positions, including during a search or a year filter.
    const watch=view==='watch',keys=results.map(movie=>movie.key);
    move(keys);
    let i=0;
    const next=Array.from(watch?saved:seen,key=>entries.has(key)?keys[i++]:key);
    if(!put(watch?'watch':'seen',next))return tell('Could not save the new order. Check browser storage.');
    if(watch)saved=new Set(next);
    else seen=new Set(next);
    $('order').value='manual';
  }
  // Keep decoded posters and reviews in place for a normal drag.
  const node=$('film-'+n),grid=node?.parentElement;
  if(!sorted&&grid&&results.length===size&&Math.max(from,to)<=shown){
    const destination=grid.children[to-1];
    grid.insertBefore(node,from<to?destination.nextElementSibling:destination);
    move(results);
    for(let i=Math.min(from,to)-1;i<Math.max(from,to);i++){
      if(savedView())entries.set(results[i].key,i+1);
      syncPosition(grid.children[i],results[i],i+1);
    }
    gridMeta.get(grid).list=currentList();
    scheduleSave();
  }else render(true);
  if(focus){
    const index=results.indexOf(f);
    if(index>=shown)loadMore(index+1);
    $('main').querySelector('[data-position="'+n+'"]')?.focus();
  }
  $('status').textContent=f.t+' moved to position '+orderNumber(f);
}
function nameField(value=''){
  return '<label>List name<input id="listName" placeholder="Best movies of 2026" required maxlength="120" autocomplete="off" value="'+esc(value)+'"></label>';
}
function filmListForm(edit=false,quick=null){
  const film=quick?.film;
  const l=edit?currentList():null;
  show('<form class="copy entry" id="listForm"><h2 id="dt">'+(edit?'Edit list':'New list')+'</h2>'+
    (film?'<p>Star '+esc(film.t)+' in your first list.</p>':'')+
    nameField(l?.name)+'<button class="primary" type="submit">'+(edit?'Save changes':film?'Create list and add film':'Create list')+'</button>'+
    (edit?'<button type="button" class="remove" id="deleteList">Delete list</button>':'')+'</form>');
  $('listName').focus();
  $('listForm').onsubmit=e=>{
    e.preventDefault();
    const name=$('listName').value.trim();
    if(!name)return $('listName').focus();
    const live=l&&collections.find(item=>item.id===l.id);
    if(l&&!live){
      $('detail').close();
      return tell('This list was deleted in another tab.');
    }
    const next=live?{...live,name}:listFor(name);
    if(film)next.items.push({key:film.key,review:'',rating:0});
    if(!replaceList(next))return;
    $('detail').close();
    if(edit)return render(true);
    if(quick){
      setTarget(next.id);
      tell((film?'Added to ':'Stars now save to ')+name,'View list',()=>openList(next.id));
    }else{
      activateList(next.id);
      browseForList();
    }
  };
  if(edit)$('deleteList').onclick=()=>{
    show('<div class="copy entry"><h2 id="dt">Delete '+esc(l.name)+'?</h2><p>This removes this list and its reviews. Your other lists stay intact.</p><button class="primary" id="keepList">Cancel</button><button class="remove" id="confirmDelete">Delete list</button></div>');
    $('keepList').onclick=()=>$('detail').close();
    $('confirmDelete').onclick=()=>{
      if(!writeLists(collections.filter(x=>x.id!==l.id)))return;
      $('detail').close();
      activateList(activeId);
      switchView('lists');
      pages.delete('list:'+l.id);
      remember();
    };
  };
}
function browseForList(){
  const l=currentList()||activeList();
  if(l&&l.id!==activeId)activateList(l.id);
  switchView('all');
  tell('Star films to add to '+l.name,'View list',()=>openList(l.id));
}
function reviewFilm(n,direct=false,listId){
  const f=calendar[n];
  const target=collections.find(l=>l.id===listId)||currentList()||activeList();
  const options=collections.map(l=>'<option value="'+esc(l.id)+'" '+(target?.id===l.id?'selected':'')+'>'+esc(l.name)+(indexList(l).has(f.key)?'  ✓':'')+'</option>').join('');

  show('<form class="copy entry" id="reviewForm"><h2 id="dt">'+esc(f.t)+'</h2>'+
    '<label>List<select id="chooseList">'+options+'<option value="">+ New list</option></select></label>'+
    nameField()+ratingControl()+
    '<label>My review<textarea id="notes" placeholder="What did you think?" rows="6"></textarea></label>'+
    '<button class="primary" id="saveEntry" type="submit"></button><button class="remove" id="removeEntry" type="button">Remove from list</button></form>');
  const showRating=wireRating();
  const targetList=()=>collections.find(l=>l.id===$('chooseList').value);
  const drafts=new Map();
  let previous;
  function loadEntry(){
    if(previous!==undefined)drafts.set(previous,{review:$('notes').value,rating:+$('rating').value});
    previous=$('chooseList').value;
    const l=targetList(),item=l&&indexList(l).get(f.key);
    const draft=drafts.get(previous)||item;
    $('listName').parentElement.hidden=!!l;
    $('listName').disabled=!!l;
    $('notes').value=draft?.review||'';
    showRating(draft?.rating||0);
    $('saveEntry').textContent=item?'Save review':l?'Add to list':'Create list and add film';
    $('removeEntry').hidden=!item;
    if(!l)$('listName').focus();
  }
  $('chooseList').onchange=loadEntry;
  loadEntry();
  if(direct&&target)($('notes').value?$('notes'):$('stars')).focus({preventScroll:true});
  $('reviewForm').onsubmit=e=>{
    e.preventDefault();
    const name=$('listName').value.trim();
    if($('chooseList').value&&!targetList()){
      $('chooseList').value='';
      $('listName').disabled=false;
      $('listName').parentElement.hidden=false;
      $('saveEntry').textContent='Create list and add film';
      $('removeEntry').hidden=true;
      $('listName').placeholder='List deleted elsewhere. Enter a new name.';
      return $('listName').focus();
    }
    if(!targetList()&&!name)return $('listName').focus();
    const l=targetList()||listFor(name);
    const next={key:f.key,review:$('notes').value.trim(),rating:+$('rating').value};
    const items=l.items.slice(),index=(indexList(l).get(f.key)?.number||0)-1;
    if(index<0)items.push(next);
    else items[index]=next;
    const sameList=l===currentList()&&index>=0,previousTarget=activeId;
    if(!replaceList({...l,items}))return;
    $('detail').close();
    // A changed note or personal rating doesn't affect membership, filters
    // or order. Keep every poster and the user's position in the ranking.
    if(sameList){
      entries=starred;
      const card=$('film-'+n);
      refreshReview(card,f);
      const meta=gridMeta.get(card?.parentElement);
      if(meta)meta.list=currentList();
      scheduleSave();
    }else if(!inList()){
      if(previousTarget!==l.id)setTarget(l.id);
      else if($('unlisted').checked&&index<0)render(true);
      else refreshCard(f,'star');
      refreshReview($('film-'+n),f);
    }else if(l.id===selectedListId)render(true);
    tell('Saved to '+l.name,'View list',()=>openList(l.id));
  };
  $('removeEntry').onclick=()=>{
    const l=targetList();
    if(l)removeItem(l,f);
  };
}

// Each half of a star is a separate value. Keyboard users move a half at
// a time with the arrows, or press Home/End to clear or fill the row.
function ratingControl(){
  const row=Array.from({length:10},()=>'<span aria-hidden="true">'+icon('star')+icon('star')+'</span>').join('');
  return '<div class="ratingBox"><div class="ratingTop"><span id="ratingLabel">My rating</span><output id="ratingValue" for="stars"></output><button id="clearRating" type="button">Clear</button></div>'+
    '<input type="hidden" id="rating" value="0"><div id="stars" role="slider" tabindex="0" aria-labelledby="ratingLabel" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0" aria-describedby="ratingHint">'+row+
    '</div><small id="ratingHint">Choose the left half of a star for half a point.</small></div>';
}
function wireRating(){
  const row=$('stars'),input=$('rating'),output=$('ratingValue');
  const clamp=n=>Math.min(10,Math.max(0,Math.round(n*2)/2));
  function paint(n){
    for(let i=0;i<10;i++){
      const fill=Math.min(1,Math.max(0,n-i));
      row.children[i].style.setProperty('--cut',((1-fill)*100)+'%');
    }
    output.textContent=n?n+' / 10':'Unrated';
  }
  function commit(value){
    const n=clamp(value);
    input.value=String(n);
    row.setAttribute('aria-valuenow',n);
    row.setAttribute('aria-valuetext',n?n+' out of 10':'Unrated');
    $('clearRating').disabled=n===0;
    paint(n);
  }
  function at(e){
    const r=row.getBoundingClientRect();
    return clamp(Math.max(.5,Math.ceil((e.clientX-r.left)*20/r.width)/2));
  }
  row.onpointerdown=e=>{
    if(e.button!==0)return;
    row.setPointerCapture?.(e.pointerId);
    paint(at(e));
  };
  row.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)paint(at(e))};
  row.onpointerup=e=>{if(e.button===0)commit(at(e))};
  row.onpointerleave=row.onpointercancel=()=>paint(+input.value);
  row.onkeydown=e=>{
    const n=+input.value;
    const keys={ArrowLeft:n-.5,ArrowDown:n-.5,ArrowRight:n+.5,ArrowUp:n+.5,Home:0,End:10,Delete:0,Backspace:0};
    if(!Object.hasOwn(keys,e.key))return;
    e.preventDefault();
    commit(keys[e.key]);
  };
  $('clearRating').onclick=()=>{commit(0);row.focus()};
  return commit;
}
