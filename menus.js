'use strict';
// The two labels act on the grid. Their arrows open menus without navigating.
function initMenus(){
  let enterTimer,leaveTimer,hovered=null;
  const pairs=[
    {pair:$('catalogMenu'),label:$('all'),toggle:$('filters'),body:$('panel'),
      open:()=>{closeListMenu();panel(true)},close:()=>panel(false),
      first:()=>$('year').value&&$('yearGrid').querySelector('[aria-pressed=true]')||$('allYears')},
    {pair:$('listMenu'),label:$('myLists'),toggle:$('listToggle'),body:$('listPanel'),
      open:chooseTarget,close:()=>closeListMenu(),
      first:()=>!$('findList').hidden?$('findList'):$('listOptions').querySelector('[aria-pressed=true]')||$('newTarget')}
  ];
  function cancel(){clearTimeout(enterTimer);clearTimeout(leaveTimer)}
  function dismiss(){cancel();hovered=null;for(const item of pairs)item.close()}
  function toggle(item){
    const wasHover=hovered===item;
    cancel();hovered=null;
    if(item.body.hidden||wasHover)item.open();
    else item.close();
  }
  for(const item of pairs){
    const {pair,label,toggle:arrow,body}=item;
    for(const area of [pair,body]){
      area.addEventListener('pointerenter',e=>{
        if(e.pointerType!=='mouse'||e.buttons||$('detail').open||drag)return;
        cancel();
        if(area===body||!body.hidden)return;
        enterTimer=setTimeout(()=>{
          if($('detail').open||drag)return;
          hovered=item;
          item.open();
        },90);
      });
      area.addEventListener('pointerleave',e=>{
        if(e.pointerType!=='mouse')return;
        cancel();
        leaveTimer=setTimeout(()=>{
          if(hovered){
            hovered.close();hovered=null;
          }
        },220);
      });
    }
    arrow.onclick=()=>toggle(item);
    pair.onkeydown=e=>{
      if(e.key!=='ArrowDown')return;
      e.preventDefault();
      cancel();hovered=null;
      item.open();
      item.first().focus();
    };
    body.onfocusin=()=>{cancel()};
    body.addEventListener('keydown',()=>{cancel();hovered=null});
    body.addEventListener('pointerdown',e=>{
      if(e.target.closest('select,input[type=search]')){cancel();hovered=null}
    });
    label.onclick=()=>{
      if(label.id==='myLists'&&!activeList())return toggle(item);
      dismiss();
      if(label.id==='all')return goHome();
      if(inList())return switchView(lastGrid);
      openList(activeId);
    };
  }
  document.addEventListener('focusin',e=>{
    if(!e.target.closest('#catalogMenu,#panel,#listMenu,#listPanel'))dismiss();
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const opened=pairs.find(item=>!item.body.hidden);
    dismiss();
    if(opened){
      opened.toggle.focus({preventScroll:true});
      return;
    }
    if(!e.defaultPrevented&&!e.isComposing&&!$('detail').open&&!drag&&$('search').value)clearQuery();
  });
  document.addEventListener('pointerdown',e=>{
    if(document.activeElement===$('search')&&!e.target.closest('.search'))$('search').blur();
    if(!e.target.closest('#catalogMenu,#panel,#listMenu,#listPanel'))dismiss();
  });
  window.addEventListener('blur',()=>{cancel();if(hovered)hovered.close();hovered=null});
  $('yearGrid').onkeydown=e=>{
    const grid=$('yearGrid'),buttons=[...grid.querySelectorAll('button:not([hidden])')];
    const cols=2;
    const i=buttons.indexOf(e.target);
    const pos={ArrowRight:i+1,ArrowLeft:i-1,ArrowUp:i-cols,ArrowDown:i+cols,Home:0,End:buttons.length-1}[e.key];
    if(!Number.isInteger(pos))return;
    e.preventDefault();
    const next=buttons[Math.max(0,Math.min(buttons.length-1,pos))];
    if(next){e.target.tabIndex=-1;next.tabIndex=0;next.focus()}
  };
}
function syncYears(){
  const grid=$('yearGrid');
  const active=grid.querySelector('[aria-pressed=true]')||grid.firstElementChild;
  $('noYear').hidden=!!active;
  grid.hidden=!active;
  const last=grid.querySelector('[tabindex="0"]');
  if(last&&last!==active)last.tabIndex=-1;
  if(active)active.tabIndex=0;
  grid.scrollTop=0;
  if($('year').value)jumpTo($('year').value);
}
function filterState(year,sort,filterCount){
  $('all').setAttribute('aria-pressed',view==='all');
  $('all').setAttribute('aria-label',(year||'All Years')+' · Return to all films');
  $('all').title='Home · Clear search and filters';
  for(const b of $('views').querySelectorAll('button[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===view);
  syncListLabel();
  const overview=view==='lists';
  $('filters').setAttribute('aria-label',overview?'Browse films':'Filter '+(view==='watch'?'Watchlist':view==='watched'?'Watched':inList()?currentList().name:'films'));
  const count=filterCount+(sort!=='rank'&&sort!==(savedView()?'manual':'top')?1:0);
  $('active').textContent=count||'';
  $('clear').disabled=!year&&!count;
}
function resetFilters(){
  const query=$('search').value;
  clear();
  $('search').value=query;
  $('order').value=savedView()?'manual':'top';
  fillYears();
  syncYears();
  applyFilterChange();
}

// While managing lists the year menu previews the catalog settings. Only
// an explicit filter change navigates away, keeping list searches separate.
function applyFilterChange(){
  if(view!=='lists')return update();
  const key='all:'+scope,prior=pages.get(key);
  const fields=snapshot().fields;
  fields.search=prior?.fields?.search||'';
  pages.set(key,{fields,y:0});
  const section=$('panel').dataset.section;
  switchView('all');
  panel(true);
  showSection(section);
}
