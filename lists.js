'use strict';
// The current page and the star destination are separate. Opening a list
// selects it, and leaving the list keeps that destination while browsing.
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
  const label=activeList()?.name;
  $('targetName').textContent=label||'Choose list';
  $('targetList').title=label?'Active list · '+label+' · Change list':'Choose a list for the star';
  $('targetList').setAttribute('aria-label',$('targetList').title);
  $('targetList').classList.toggle('hasList',!!label);
}
function readCollections(){
  const lists=get('lists',[]);
  collections=Array.isArray(lists)?lists.filter(l=>l&&typeof l.name==='string'&&Array.isArray(l.items)):[];
  // Preserve old picks in order as one editable list. Leave the old data
  // intact, and never recreate a list the user subsequently deletes.
  const prior=readList('ranking');
  if(complete&&prior.length&&!get('convertedPicks',false)){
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
function chooseTarget(){
  if(!collections.length)return filmListForm(false,{});
  const buttons=collections.map(l=>'<button class="choice" data-target="'+esc(l.id)+'" aria-pressed="'+(l.id===activeId)+'"><span>'+esc(l.name)+'<small>'+amount(l.items.length)+'</small></span>'+icon('checked')+'</button>').join('');
  show('<div class="copy entry choices"><h2 id="dt">Active list</h2><p>Stars add films to this list. Open another list to switch.</p>'+buttons+'<button class="primary" id="newTarget">'+icon('plus')+'New list</button></div>');
  $('newTarget').onclick=()=>filmListForm(false,{});
  $('inside').querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>{
    $('detail').close();
    setTarget(b.dataset.target);
  });
}
function setTarget(id){
  if(inList()&&id!==selectedListId)return openList(id);
  activateList(id);
  render(true);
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
    const text=complete?'Could not save changes. Check available browser storage.':'Reload the complete catalog before editing lists.';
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
    return '<button class="collection" data-list="'+esc(l.id)+'">'+(film?poster(film,true):'<span class="blankCover">'+icon('listIcon')+'</span>')+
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
  return '<div class="listHead"><button class="muted" data-view="lists">← My lists</button><h2>'+esc(l.name)+'</h2><button class="tool addTo" data-add-movies>+ Add films</button><button class="reset" data-edit-list>Edit list</button></div>';
}
function listNote(f){
  const item=entries.get(f.key);
  if(!item)return '';
  const score=item.rating?'<b>'+item.rating+'/10</b> ':'';
  return '<button class="review" data-review="'+f.n+'" aria-label="Review '+esc(f.t)+'">'+
    (score||item.review?'<span>'+score+esc(item.review||'Edit review')+'</span>':icon('plus')+'Review')+'</button>';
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
  if(focus)$('main').querySelector('[data-position="'+n+'"]')?.focus();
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
    if(edit||quick){
      setTarget(next.id);
      if(!edit)tell((film?'Added to ':'Active list · ')+name,'View list',()=>openList(next.id));
    }else{
      openList(next.id);
      pickMovies();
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
function pickMovies(){
  const l=currentList();
  show('<div class="copy entry picker"><h2 id="dt">Add to '+esc(l.name)+'</h2><input id="pickSearch" type="search" placeholder="Search by title or director" aria-label="Search the catalog" autocomplete="off"><div id="pickResults"></div><button id="done" class="primary">Done</button></div>');
  const drawResults=()=>{
    const search=norm($('pickSearch').value);
    const films=search?discovery().filter(f=>searchable(f).includes(search)).sort((a,b)=>Number(norm(b.t)===search)-Number(norm(a.t)===search)||byTop(a,b)):[...charts().top250];
    const keys=new Set(currentList().items.map(i=>i.key));
    $('pickResults').innerHTML=films.slice(0,40).map(f=>'<button data-pick="'+f.n+'" '+(keys.has(f.key)?'disabled':'')+'>'+poster(f,true)+
      '<span>'+esc(f.t)+'<small>'+f.year+(f.a?' · '+esc(f.a):'')+'</small></span>'+icon(keys.has(f.key)?'checked':'plus')+'</button>').join('')||'<p>No matching films</p>';
  };
  $('pickSearch').oninput=drawResults;
  $('pickResults').onclick=e=>{
    const b=e.target.closest('[data-pick]');
    if(!b||b.disabled)return;
    const f=calendar[+b.dataset.pick],list=currentList();
    if(list.items.some(i=>i.key===f.key))return;
    if(!replaceList({...list,items:[...list.items,{key:f.key,review:'',rating:0}]}))return;
    b.disabled=true;
    b.querySelector(':scope > svg').outerHTML=icon('checked');
    render(true);
  };
  $('done').onclick=()=>$('detail').close();
  drawResults();
  $('pickSearch').focus();
}
function reviewFilm(n,direct=false){
  const f=calendar[n];
  const target=activeList();
  const options=collections.map(l=>'<option value="'+esc(l.id)+'" '+(target?.id===l.id?'selected':'')+'>'+esc(l.name)+(l.items.some(i=>i.key===f.key)?'  ✓':'')+'</option>').join('');
  const scores=Array.from({length:10},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'/10</option>').join('');
  show('<form class="copy entry" id="reviewForm"><h2 id="dt">'+esc(f.t)+'</h2>'+
    '<label>List<select id="chooseList">'+options+'<option value="">+ New list</option></select></label>'+
    nameField()+'<label>My rating<select id="rating"><option value="0">No rating</option>'+scores+'</select></label>'+
    '<label>My review<textarea id="notes" placeholder="What did you think?" rows="6"></textarea></label>'+
    '<button class="primary" id="saveEntry" type="submit"></button><button class="remove" id="removeEntry" type="button">Remove from list</button></form>');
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
    $('rating').value=String(draft?.rating||0);
    $('saveEntry').textContent=item?'Save review':l?'Add to list':'Create list and add film';
    $('removeEntry').hidden=!item;
    if(!l)$('listName').focus();
  }
  $('chooseList').onchange=loadEntry;
  loadEntry();
  if(direct)$('notes').focus();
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
    if(!inList())activateList(l.id);
    render(true);
    tell('Saved to '+l.name,'View list',()=>openList(l.id));
  };
  $('removeEntry').onclick=()=>{
    const l=targetList();
    if(l)removeItem(l,f);
  };
}
