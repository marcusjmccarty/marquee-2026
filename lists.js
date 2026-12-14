'use strict';
// Opening a list never silently redirects stars from the chosen destination.
let collections=[],selectedListId=null,activeId=null;
let entries=new Map(),starred=new Set();
const inList=()=>view==='list';
const isOrdered=inList;
const currentList=()=>collections.find(list=>list.id===selectedListId);
const activeList=()=>collections.find(list=>list.id===activeId);
const orderNumber=f=>entries.get(f.key)?.number;
const orderSize=()=>currentList().items.length;
function activateList(id,persist=true){
  activeId=collections.find(l=>l.id===id)?.id||collections[0]?.id||null;
  starred=new Set(activeList()?.items.map(i=>i.key));
  if(persist)put('activeList',activeId);
  const list=activeList(),row=$('activeRow');
  $('targetName').textContent=list?.name||'';
  $('targetList').textContent=list?.name||'Choose list';
  const toggle=$('listToggle');
  toggle.title=list?'Stars add to '+list.name+' · Change active list':'Choose or create a list for stars';
  toggle.setAttribute('aria-label',list?'Change active list, '+list.name:'Choose active list');
  $('activeHeading').textContent=list?'Active list':'My Lists';
  $('otherHeading').hidden=collections.length<2;
  row.hidden=!list;
  if(list){
    const label=row.querySelector('.selectTarget'),go=row.querySelector('.goList');
    label.dataset.target=go.dataset.goList=list.id;
    label.setAttribute('aria-label','Active list, '+list.name);
    go.setAttribute('aria-label','Go to list, '+list.name);
    $('activeSize').textContent=list.items.length.toLocaleString('en-US')+(list.items.length===1?' film':' films');
  }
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
  activateList(activeId||get('activeList',null),false);
}
function closeListMenu(focus=false){
  if($('listPanel').hidden)return;
  $('listPanel').hidden=true;
  $('listToggle').setAttribute('aria-expanded','false');
  if(focus)$('listToggle').focus({preventScroll:true});
}
function positionListMenu(){
  const menu=$('listPanel'),trigger=$('listToggle');
  if(menu.hidden)return;
  const wrap=menu.parentElement;
  const x=trigger.getBoundingClientRect().left-wrap.getBoundingClientRect().left;
  menu.style.left=Math.max(0,Math.min(x,wrap.clientWidth-menu.offsetWidth))+'px';
}
function chooseTarget(){
  if(!$('listPanel').hidden)return;
  panel(false);
  hideToast();
  $('findList').hidden=collections.length<6;
  $('findList').value='';
  $('noLists').hidden=true;
  $('listOptions').hidden=collections.length===1;
  $('listOptions').innerHTML=collections.length?collections.filter(l=>l.id!==activeId).map(l=>{
    const name=esc(l.name),id=esc(l.id);
    return '<div class="listOption"><button class="selectTarget" data-target="'+id+'" aria-pressed="false" aria-label="Make active, '+name+'">'+
      '<span>'+name+'<small>'+amount(l.items.length)+'</small></span></button>'+
      '<button class="goList" data-go-list="'+id+'" aria-label="Go to list, '+name+'">Go to list'+icon('down')+'</button></div>';
  }).join(''):'<p>Start a list, then use the star on a poster to add a film.</p>';
  $('listPanel').hidden=false;
  $('listToggle').setAttribute('aria-expanded','true');
  positionListMenu();
  $('listOptions').scrollTop=0;
}
// Leave transfer code off the critical path. Load only after an explicit
// request, or when following one of this site's shared list links.
let transferLoader;
function loadTransfers(){
  if(typeof transferHome==='function')return Promise.resolve();
  if(!transferLoader)transferLoader=new Promise((resolve,reject)=>{
    const el=document.createElement('script');
    el.src='transfer.js?v=16';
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
      row.hidden=!norm(row.querySelector('.selectTarget>span').firstChild.textContent).includes(query);
      if(!row.hidden)matches++;
    }
    $('noLists').hidden=!!matches;
    $('listOptions').scrollTop=0;
  };
  $('listPanel').onkeydown=e=>{
    if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return;
    const focused=e.target.closest('.listOption');
    if(!focused&&e.key!=='ArrowDown')return;
    const rows=[...$('listPanel').querySelectorAll('.listOption:not([hidden])')];
    if(e.target===$('findList'))rows.shift();
    if(!rows.length)return;
    const idx=rows.indexOf(focused);
    const next=e.key==='ArrowUp'?Math.max(0,idx-1):e.key==='ArrowDown'?Math.min(rows.length-1,idx+1):idx;
    const action=e.key==='ArrowRight'||(e.key!=='ArrowLeft'&&e.target.matches('.goList'));
    e.preventDefault();
    const row=rows[next];
    row.querySelector(action?'.goList':'.selectTarget').focus();
  };
  $('activeRow').onclick=$('listOptions').onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    closeListMenu(true);
    if(b.dataset.goList)openList(b.dataset.goList);
    else if(b.dataset.target&&b.dataset.target!==activeId){
      setTarget(b.dataset.target);
      if(activeList())tell('Stars add to '+activeList().name,'Go to list',()=>openList(activeId));
    }
  };
  $('newTarget').onclick=()=>{closeListMenu(true);filmListForm(false,{})};
  $('lists').onclick=()=>closeListMenu(true);
  $('transferLists').onclick=()=>{closeListMenu(true);openTransfers()};
  for(const event of ['pointerenter','focus'])$('transferLists').addEventListener(event,()=>{loadTransfers().catch(()=>{})});

}
function setTarget(id){
  activateList(id);
  if(inList()||view==='lists'||$('unlisted').checked)return render(true);
  $('unlisted').parentElement.hidden=!activeList();
  $('unlisted').parentElement.title=activeList()?.name||'';
  for(const button of $('main').querySelectorAll('[data-star]'))syncButton(button,calendar[button.dataset.star],'star');
  scheduleSave();
}
function toggleStar(n){
  const f=calendar[n],l=activeList();
  if(!l)return filmListForm(false,{film:f});
  const index=l.items.findIndex(item=>item.key===f.key);
  if(index>=0){
    const item=l.items[index];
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
  const header='<div class="listHead"><h2>My lists</h2><button class="primary" data-new-list>'+icon('plus')+'New list</button></div>';
  const cards=matches.map(l=>{
    const film=byKey.get(l.items[0]?.key);
    return '<button class="collection" data-list="'+esc(l.id)+'">'+(film?poster(film,true,false,true):'<span class="blankCover">'+icon('listIcon')+'</span>')+
      '<span><strong>'+esc(l.name)+'</strong><small>'+amount(l.items.length)+(activeId===l.id?' <b>· Active</b>':'')+'</small></span>'+icon('down')+'</button>';
  });
  $('main').innerHTML=matches.length?header+'<div class="collections">'+cards.join('')+'</div>':
    collections.length?header+'<p class="muted">No matching lists</p>':
    '<div class="empty">'+icon('listIcon')+'<h2>My lists</h2><p>Group movies, put them in order, and write a review for each one.</p><button class="primary" data-new-list>'+icon('plus')+'New list</button></div>';
  $('more').hidden=true;
  $('status').textContent=matches.length+' lists';
}
function listHeading(){
  const l=currentList();
  return '<div class="listHead"><button class="muted" data-view="lists">← My lists</button><h2>'+esc(l.name)+'</h2><button class="tool addTo" data-add-movies>+ Add films</button><button class="reset" data-export-list>Export</button><button class="reset" data-edit-list>Edit list</button></div>';
}
function listNote(f){
  const item=entries.get(f.key);
  if(!item)return '';
  const score=item.rating?'<b>'+item.rating+'/10</b> ':'';
  return '<button class="review" data-review="'+f.n+'" aria-label="Review '+esc(f.t)+'">'+
    (score||item.review?'<span>'+score+esc(item.review||'Edit review')+'</span>':icon('plus')+'Rate &amp; review')+'</button>';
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
  render(true);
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
      tell((film?'Added to ':'Active list · ')+name,'View list',()=>openList(next.id));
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
function reviewFilm(n,direct=false){
  const f=calendar[n];
  const target=currentList()||activeList();
  const options=collections.map(l=>'<option value="'+esc(l.id)+'" '+(target?.id===l.id?'selected':'')+'>'+esc(l.name)+(l.items.some(i=>i.key===f.key)?'  ✓':'')+'</option>').join('');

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
    const l=targetList(),item=l?.items.find(i=>i.key===f.key);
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
    const items=[...l.items],index=items.findIndex(i=>i.key===f.key);
    if(index<0)items.push(next);
    else items[index]=next;
    if(!replaceList({...l,items}))return;
    $('detail').close();
    if(!inList()||!previous)activateList(l.id);
    render(true);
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
