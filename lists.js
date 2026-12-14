'use strict';
// A visible ranking and the destination of poster stars always agree.
let collections=[],selectedListId=null,activeId=null;
let entries=new Map(),starred=new Map(),actionVersion=0;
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
const isOrdered=inList;
const currentList=()=>collections.find(list=>list.id===selectedListId);
let activeCollection=null;
const activeList=()=>activeCollection;
const orderNumber=f=>entries.get(f.key)?.number;
const orderSize=()=>currentList().items.length;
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
  $('starHint').hidden=ranked||!collections.length;
  options.innerHTML=collections.length?collections.map(l=>{
    const name=esc(l.name),id=esc(l.id),selected=l.id===activeId;
    return '<div class="listOption"><button class="selectTarget" data-target="'+id+'" aria-pressed="'+selected+'" aria-label="'+
      (selected?'Active list, ':ranked?'Switch to ':'Save stars to ')+name+', '+amount(l.items.length)+'">'+
      listCover(l)+'<span class="listInfo"><strong>'+name+'</strong><small>'+amount(l.items.length)+'</small></span>'+
      icon('checked')+'</button>'+(ranked?'':'<button class="goList" data-go-list="'+id+'" aria-label="Open '+name+'">Open'+icon('down')+'</button>')+'</div>';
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
    el.src='transfer.js?v=22';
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
  for(const button of $('main').querySelectorAll('[data-star]'))syncButton(button,calendar[button.dataset.star],'star');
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
  const l=currentList();
  return '<div class="listHead"><button class="muted" data-view="lists">'+icon('listIcon')+'All lists</button><h2>'+esc(l.name)+'</h2><button class="tool addTo" data-add-movies>'+icon('plus')+'Add films</button><button class="reset" data-export-list>Export</button><button class="reset" data-edit-list>Edit list</button></div>';
}
function reviewScore(item){
  return item.rating?'<b class="reviewScore" aria-label="My rating: '+item.rating+' out of 10">'+icon('star')+item.rating+'<small>/10</small></b>':'';
}
function listNote(f){
  const item=entries.get(f.key);
  if(!item)return '';
  const written=!!item.review?.trim();
  const action=written?'Read review':item.rating?'Write review':'Rate & review';
  const label=action+' for '+f.t+(item.rating?', rated '+item.rating+' out of 10':'');
  // Bound the preview even when importing book-length notes into a large ranking.
  const excerpt=written?item.review.slice(0,240).trim().replace(/\s+/g,' '):'';
  return '<button class="review" '+(written?'data-read-review':'data-review')+'="'+f.n+'" aria-haspopup="dialog" aria-label="'+esc(label)+'">'+
    '<span class="reviewLine">'+(reviewScore(item)||(!written?icon('plus'):''))+'<span class="reviewAction">'+esc(action)+'</span></span>'+
    (written?'<span class="reviewExcerpt" dir="auto">'+esc(excerpt)+'</span>':'')+'</button>';
}
// The ranked card opens just its own review. Film details also show reviews
// from other lists, with each edit action bound to the corresponding list.
function reviewSection(f,list,item,reader=false){
  return '<section class="reviewSection" aria-label="My review in '+esc(list.name)+'">'+
    '<div class="reviewLine">'+reviewScore(item)+'<span class="reviewList">'+esc(list.name)+'</span>'+
    '<button class="editReview" data-to-list="'+f.n+'" data-review-list="'+esc(list.id)+'">Edit review</button></div>'+
    '<div class="reviewText" dir="auto"'+(reader?' tabindex="0" role="region" aria-label="Review text"':'')+'>'+esc(item.review)+'</div></section>';
}
function readReview(n){
  const f=calendar[n],list=currentList(),item=entries.get(f.key);
  if(!list||!item?.review)return;
  show('<div class="reviewReader"><div class="reviewHeading">'+poster(f,true,false,true)+
    '<div><div class="eyebrow">My review · '+esc(f.year)+'</div><h2 id="dt">'+esc(f.t)+'</h2></div></div>'+
    reviewSection(f,list,item,true)+'</div>');
  $('inside').querySelector('.reviewText').focus({preventScroll:true});
}
function filmReviews(f){
  const reviews=[];
  let hasCurrent=false;
  for(const list of collections){
    const item=indexList(list).get(f.key);
    if(!item?.review?.trim())continue;
    const section=reviewSection(f,list,item);
    if(list.id===activeId){
      hasCurrent=true;
      reviews.unshift(section);
    }else reviews.push(section);
  }
  const sections=reviews.length?'<div class="filmReviews"><h3 id="reviewTitle" tabindex="-1">'+(reviews.length>1?'My reviews':'My review')+'</h3>'+reviews.join('')+
    '<button class="doneReading">Done</button></div>':'';
  const jump=reviews.length?'<button id="jumpReviews">'+(reviews.length>1?'Read my reviews ('+reviews.length+')':'Read my review')+'</button>':'';
  const action=hasCurrent?'':'<button class="secondary" data-to-list="'+f.n+'">'+icon('listIcon')+'Rate &amp; review</button>';
  return {action,jump,sections};
}
function openList(id){
  switchView('list',id);
}
function changeListPosition(n,to,focus){
  const l=currentList(),items=l.items.slice();
  const from=orderNumber(calendar[n]);
  if(!from||!Number.isInteger(to)||to<1||to>items.length)return;
  items.splice(to-1,0,items.splice(from-1,1)[0]);
  if(!replaceList({...l,items}))return;
  // Reorder mounted posters directly when all ranks in the move are
  // visible. Filtered lists and jumps outside the loaded rows rebuild.
  const node=$('film-'+n),grid=node?.parentElement;
  if(grid&&results.length===items.length&&Math.max(from,to)<=shown){
    entries=starred;
    const destination=grid.children[to-1];
    grid.insertBefore(node,from<to?destination.nextElementSibling:destination);
    results.splice(to-1,0,results.splice(from-1,1)[0]);
    for(let i=Math.min(from,to)-1;i<Math.max(from,to);i++){
      const button=grid.children[i].querySelector('.position');
      button.querySelector('span').textContent=i+1;
      button.setAttribute('aria-label','Change rank of '+results[i].t+', currently '+(i+1));
    }
    gridMeta.get(grid).list=currentList();
    scheduleSave();
  }else render(true);
  if(focus){
    const index=results.indexOf(calendar[n]);
    if(index>=shown)loadMore(index+1);
    $('main').querySelector('[data-position="'+n+'"]')?.focus();
  }
  $('status').textContent=calendar[n].t+' moved to position '+to;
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
  if(direct)$('stars').focus({preventScroll:true});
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
      const card=$('film-'+n),note=card?.querySelector('.review');
      if(note){
        const focused=note===document.activeElement;
        note.outerHTML=listNote(f);
        if(focused)card.querySelector('.review').focus({preventScroll:true});
      }
      const meta=gridMeta.get(card?.parentElement);
      if(meta)meta.list=currentList();
      scheduleSave();
    }else if(!inList()){
      if(previousTarget!==l.id)setTarget(l.id);
      else if($('unlisted').checked&&index<0)render(true);
      else refreshCard(f,'star');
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
