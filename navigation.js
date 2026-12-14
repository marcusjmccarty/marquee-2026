'use strict';
// The movie grid shares its controls across Watchlist and Watched. Keep
// independent scroll anchors for the different subsets and for each ranking.
const fieldIds=['year','order','months','genre','kind','gross','popular','period','rated','search','unseen','unlisted','acrossAll'];
const navKey='marquee26-browsing-v1';
let pages=new Map(),saveTimer,restoreId=0,lastSaved='';
function route(){
  return inList()?'list:'+selectedListId:view;
}
function pageKey(){
  return view==='all'?'all:'+scope:route();
}
function cardKey(node){
  return node.dataset.list||calendar[node.dataset.id]?.key;
}
function snapshot(){
  const fields={};
  for(const id of fieldIds){
    const el=$(id);
    fields[id]=el.type==='checkbox'?el.checked:el.value;
  }
  if(pendingPage)return {...pendingPage,fields};
  const state={fields,stacked,shown:view==='lists'?0:shown,y:window.scrollY};
  const windowed=gridWindow();
  if(windowed&&state.y>0)return {...state,...gridAnchor(windowed,state.y)};
  const children=$('main').querySelector('.grid,.collections')?.children;
  if(!children?.length||state.y<=0)return state;
  // Find the first row still visible below the sticky bar, even if the
  // previous visit used a different column count or the list was edited.
  const edge=$('bar').getBoundingClientRect().bottom;
  let left=0,right=children.length;
  while(left<right){
    const mid=Math.floor((left+right)/2);
    if(children[mid].getBoundingClientRect().bottom<=edge)left=mid+1;
    else right=mid;
  }
  const card=children[left];
  if(card){
    const top=card.getBoundingClientRect().top;
    if(top<window.innerHeight){
      let anchor=card;
      // Regular CSS grid rows stretch all posters' articles equally. If
      // reading below a poster, follow the review rather than column one.
      if(!stacked&&view!=='lists'&&collections.length&&card.firstElementChild.getBoundingClientRect().bottom<edge){
        for(let tile=card;tile&&tile.getBoundingClientRect().top===top;tile=tile.nextElementSibling){
          const note=tileNote(tile);
          if(note&&note.getBoundingClientRect().bottom>edge){anchor=tile;break}
        }
      }
      state.anchor=cardKey(anchor);
      state.offset=top-edge;
    }
  }
  return state;
}
let plainGrid=null,lastGrid='all';
const onGrid=()=>view==='all'||view==='watch'||view==='watched';
function saveUnfiltered(state){
  if(plainGrid===pageKey()&&!pendingPage){
    // A filter change has already edited the form by the time this runs.
    // Save only the grid position, never the edited controls.
    const {y,shown,anchor,offset,stacked}=state||snapshot();
    pages.set('home:'+scope,{y,shown,anchor,offset,stacked});
  }
}
function capturePage(){
  const state=snapshot();
  pages.set(pageKey(),state);
  saveUnfiltered(state);
  return state;
}
function remember(){
  clearTimeout(saveTimer);
  const state=capturePage();
  const first=state.anchor?results.indexOf(byKey.get(state.anchor)):0;
  const posters=view==='lists'||pendingPage||first<0?[]:results.slice(first,first+5).map(f=>/^[a-zA-Z0-9]+\.jpg$/.test(f.p)?f.p:null);
  const data={view:route(),stacked,pages:[...pages],activeId,posters,scope,lastGrid};
  const json=JSON.stringify(data);
  if(json===lastSaved)return;
  lastSaved=json;
  try{sessionStorage.setItem(navKey,json)}catch{}
  try{localStorage.setItem(navKey,json)}catch{}
}
function scheduleSave(){
  clearTimeout(saveTimer);
  saveTimer=setTimeout(remember,140);
}
function loadFilters(state){
  clear();
  if(view==='lists')state={fields:{...pages.get('all:'+scope)?.fields,search:state?.fields?.search||''}};
  $('order').value=savedView()?'manual':'top';
  for(const id of fieldIds){
    const el=$(id),value=state?.fields?.[id];
    if(id==='year')el.value=inCatalogYears().includes(value)?value:'';
    else if(el.type==='checkbox')el.checked=value===true;
    else if(typeof value==='string'&&(el.type==='search'||[...el.options].some(o=>o.value===value)))el.value=value;
  }
  if(!savedView()&&$('order').value==='manual')$('order').value='top';
  if(!activeList())$('unlisted').checked=false;
  if(!onGrid()||!$('search').value.trim())$('acrossAll').checked=false;
  if($('year').value&&$('year').value!=='2026')$('period').value='';
}
function scrollToState(state){
  let y=state?.y||0;
  // A deep offset within a long review may be taller than a whole tile.
  const offset=state?.stacked!=null&&state.stacked!==stacked?0:state?.offset||0;
  if(state?.anchor){
    seekWindow(state.anchor);
    const node=view==='lists'?[...document.querySelectorAll('.collection')].find(el=>cardKey(el)===state.anchor):
      $('main').querySelector('[data-id="'+byKey.get(state.anchor)?.n+'"]');
    if(node)y=window.scrollY+node.getBoundingClientRect().top-$('bar').getBoundingClientRect().bottom-offset;
  }
  window.scrollTo(0,Math.max(0,y));
  const grid=gridWindow();
  if(grid){
    grid.viewport=gridAnchor(grid,window.scrollY);
    if(state?.anchor&&$('film-'+byKey.get(state.anchor)?.n)){
      grid.viewport.anchor=state.anchor;
      grid.viewport.offset=offset;
    }
  }
}
function restorePage(shared=false){
  const id=++restoreId;
  const state=pages.get(pageKey());
  if(!shared)loadFilters(state);
  render(false,state);
  if(pendingPage)return;
  scrollToState(state);
  const y=window.scrollY;
  if(state?.anchor&&document.fonts?.status==='loading'){
    document.fonts.ready.then(()=>{
      if(restoreId===id&&window.scrollY===y)scrollToState(state);
    });
  }
  scheduleSave();
}
function recordHistory(method){
  try{history[method]({filmView:route()},'')}catch{}
}
// Keep matching anchors when turning a subset off and on. A different
// filter combination starts with the first matching movie.
function toggleSaved(next){
  if(view===next)next='all';
  switchView(next,null,false,onGrid());
}
function goHome(){
  if(searchOrigin)saveUnfiltered(searchOrigin);
  cancelSearch();
  $('search').blur();
  const key='all:'+scope;
  const home=pages.get('home:'+scope);
  if(view!=='all'){
    pages.set(key,home||{y:0});
    switchView('all');
    return;
  }
  hideToast();
  if(plainGrid===key&&!$('search').value){
    window.scrollTo(0,0);
    scheduleSave();
    return;
  }
  pages.set(key,home||{y:0});
  restorePage();
}
function switchView(next,listId=null,historyMove=false,shared=false){
  if(!['list','lists','watched','watch','all'].includes(next))next='all';
  if(next==='list'&&!collections.some(l=>l.id===listId))next='lists';
  closeListMenu();
  panel(false);
  hideToast();
  if(view===next&&(!inList()||selectedListId===listId))return;
  const pendingSearch=!!scheduled;
  cancelSearch();
  $('search').blur();
  // A pending search still has the previous grid on screen. Carry over the
  // typed value, but never apply that grid's deep scroll to new matches.
  const previous=capturePage();
  if(pendingSearch)pages.set(pageKey(),{fields:previous.fields,y:0});
  const previousView=view;
  if(onGrid())lastGrid=view;
  keepCatalogGrid();
  view=next;
  selectedListId=inList()?listId:null;
  if(inList()&&activeId!==listId)activateList(listId);
  if(shared){
    const fields={...previous.fields},key=pageKey(),prior=pages.get(key);
    // Custom order belongs to the two saved views, never the catalog.
    if(next==='all'&&fields.order==='manual')fields.order='top';
    if(savedView()&&fields.order==='top'&&previousView==='all')fields.order='manual';
    $('order').value=fields.order;
    // The saved-film toggles only change membership. Leave the form
    // and any expanded worldwide search intact, including through a round trip.
    if(!prior?.fields||!fieldIds.every(id=>prior.fields[id]===fields[id]))pages.set(key,{fields,y:0});
  }
  restorePage(shared);
  if(!historyMove)recordHistory('pushState');
}
function routeParts(name){
  return typeof name==='string'&&name.startsWith('list:')?['list',name.slice(5)]:[name,null];
}
function initNavigation(){
  let data;
  try{data=JSON.parse(sessionStorage.getItem(navKey))}catch{}
  if(data?.activeId&&collections.some(l=>l.id===data.activeId))activateList(data.activeId,false);
  data=data||get('browsing-v1',{});
  if(['watch','watched'].includes(data.lastGrid))lastGrid=data.lastGrid;
  if(Array.isArray(data.pages))pages=new Map(data.pages.filter(p=>Array.isArray(p)&&p.length===2));
  const [name,id]=routeParts(history.state?.filmView||data.view);
  if(name==='list'&&collections.some(l=>l.id===id)){
    view=name;selectedListId=id;activateList(id,false);
  }else if(['watch','watched','lists'].includes(name))view=name;
  // Migrate the last used per-page setting once. Thereafter one preference
  // follows the reader through every page, including back and forward.
  let layout=get('layout',null);
  if(layout!=='line'&&layout!=='tile'){
    const legacy=get('layouts',null);
    layout=legacy?.[route()]??legacy?.all??(data.stacked?'line':'tile');
    if(legacy)put('layout',layout);
  }
  stacked=layout==='line';
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  // Previous versions only saved a single catalog position.
  const previous=pages.get('all:'+scope),f=previous?.fields;
  if(f&&!pages.has('home:'+scope)&&!fieldIds.some(id=>f[id]&&!(id==='months'&&f[id]==='0'||id==='order'&&f[id]==='top')))pages.set('home:'+scope,previous);
  recordHistory('replaceState');
  restorePage();
  window.addEventListener('scroll',scheduleSave,{passive:true});
  window.addEventListener('pagehide',remember);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()});
  window.addEventListener('popstate',e=>{
    if(!e.state?.filmView)return;
    if($('detail').open)$('detail').close();
    switchView(...routeParts(e.state.filmView),true);
  });
}
