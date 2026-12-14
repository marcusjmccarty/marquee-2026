'use strict';
// Labels navigate. The adjacent arrows work on touch and keyboard and can
// hold a menu open while the pointer moves away. A hover never changes views.
function initMenus(){
  let enterTimer,leaveTimer,hovered=null;
  const pairs=[
    {pair:$('catalogMenu'),label:$('all'),toggle:$('filters'),body:$('panel'),
      open:()=>{closeListMenu();panel(true)},close:()=>panel(false),
      first:()=>$('yearJump')},
    {pair:$('listMenu'),label:$('targetList'),toggle:$('listToggle'),body:$('listPanel'),
      open:chooseTarget,close:()=>closeListMenu(),
      first:()=>$('findList').hidden?$('listOptions').querySelector('.current .goList')||$('newTarget'):$('findList')}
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
      item.first().focus({preventScroll:true});
    };
    body.onfocusin=()=>{cancel()};
    body.addEventListener('keydown',()=>{cancel();hovered=null});
    body.addEventListener('pointerdown',e=>{
      if(e.target.closest('select,input[type=search]')){cancel();hovered=null}
    });
    label.onclick=()=>{
      const same=label===$('all')?view==='all':inList()||(!activeId&&view==='lists');
      if(same)return toggle(item);
      dismiss();
      if(label===$('all'))switchView('all');
      else if(activeId)openList(activeId);
      else switchView('lists');
    };
  }
  document.addEventListener('focusin',e=>{
    if(!e.target.closest('#catalogMenu,#panel,#listMenu,#listPanel'))dismiss();
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const opened=pairs.find(item=>!item.body.hidden);
    dismiss();
    if(opened)opened.toggle.focus({preventScroll:true});
  });
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#catalogMenu,#panel,#listMenu,#listPanel'))dismiss();
  });
  window.addEventListener('blur',()=>{cancel();if(hovered)hovered.close();hovered=null});
  // A phone lays out five years per row and desktop uses three. The old
  // scroll offset points to a different decade after crossing this boundary.
  window.matchMedia?.('(max-width:660px)')?.addEventListener?.('change',()=>{
    if($('panel').hidden||!$('year').value||$('yearJump').value)return;
    requestAnimationFrame(()=>{if(!$('panel').hidden)jumpTo($('year').value)});
  });
  $('yearJump').oninput=searchYears;
  $('yearJump').onkeydown=e=>{
    if(e.key!=='Enter')return;
    e.preventDefault();
    const matches=$('yearGrid').querySelectorAll('button:not([hidden])');
    if(matches.length===1)matches[0].click();
    else matches[0]?.focus();
  };
  $('yearGrid').onkeydown=e=>{
    const grid=$('yearGrid'),buttons=[...grid.querySelectorAll('button:not([hidden])')];
    const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const i=buttons.indexOf(e.target);
    const pos={ArrowRight:i+1,ArrowLeft:i-1,ArrowUp:i-cols,ArrowDown:i+cols,Home:0,End:buttons.length-1}[e.key];
    if(!Number.isInteger(pos))return;
    e.preventDefault();
    const next=buttons[Math.max(0,Math.min(buttons.length-1,pos))];
    if(next){e.target.tabIndex=-1;next.tabIndex=0;next.focus()}
  };
}
function searchYears(){
  const grid=$('yearGrid'),field=$('yearJump');
  const value=field.value=field.value.replace(/\D/g,'').slice(0,4);
  let count=0;
  for(const b of grid.children){
    b.hidden=!b.dataset.year.startsWith(value);
    if(!b.hidden)count++;
  }
  $('noYear').textContent=value?'No matching year':'No years yet';
  $('noYear').hidden=!!count;
  grid.hidden=!count;
  const active=grid.querySelector('button[aria-pressed=true]:not([hidden])')||grid.querySelector('button:not([hidden])');
  const last=grid.querySelector('[tabindex="0"]');
  if(last&&last!==active)last.tabIndex=-1;
  if(active)active.tabIndex=0;
  grid.scrollTop=0;
  if(!value&&$('year').value)jumpTo($('year').value);
}
function filterState(year,sort,filterCount){
  $('all').setAttribute('aria-pressed',view==='all');
  $('all').setAttribute('aria-label',view==='all'?(year||'All Years'):'Return to all films');
  $('targetList').setAttribute('aria-pressed',inList()||view==='lists');
  for(const b of $('views').querySelectorAll('button[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===view);
  const overview=view==='lists';
  $('filters').setAttribute('aria-label',overview?'Browse films':'Filter '+(view==='watch'?'Watchlist':view==='watched'?'Watched':inList()?currentList().name:'films'));
  const selected=[];
  if(year)selected.push(['year',year]);
  if(sort!=='top'&&sort!=='rank')selected.push(['order',$('order').selectedOptions[0].textContent]);
  for(const id of ['genre','months','gross','popular','rated','period','kind','unseen','art','unlisted']){
    const el=$(id);
    if(el.parentElement.hidden)continue;
    if(el.type==='checkbox'){
      if(el.checked)selected.push([id,el.parentElement.textContent.trim()]);
    }else if(el.selectedIndex>0){
      const text=el.selectedOptions[0].textContent;
      selected.push([id,id==='popular'?'Popular '+text:id==='kind'?'US 2026 · '+text:text]);
    }
  }
  $('active').textContent=filterCount+(sort!=='rank'&&sort!=='top'?1:0)||'';
  const chips=$('filterChips'),key=JSON.stringify(selected);
  if(chips.dataset.state!==key){
    chips.dataset.state=key;
    chips.hidden=!selected.length;
    chips.innerHTML=selected.map(([id,text])=>'<button data-clear-field="'+id+'" aria-label="Remove '+esc(text)+'">'+esc(text)+icon('cross')+'</button>').join('');
  }
  $('clear').disabled=!selected.length;
}
function resetFilters(){
  const query=$('search').value;
  clear();
  $('search').value=query;
  $('order').value='top';
  $('yearJump').value='';
  searchYears();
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
