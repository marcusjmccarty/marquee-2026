'use strict';
// Only keep nearby rows mounted. All personal lists keep a natural variable height.
const gridWindows=new WeakMap();
let gridFrame=0,liveGrid=null,layoutVersion=0;
const canWindow=()=>typeof ResizeObserver==='function'&&typeof requestAnimationFrame==='function';
function gridWindow(){
  if(liveGrid&&!liveGrid.grid.isConnected)liveGrid=null;
  return liveGrid;
}
// Plain tiles use constant spacing. Only build offsets for line view or
// when a written review needs extra height in a tile row.
function rowAt(state,offset){
  const tops=state.tops;
  if(!tops)return Math.max(0,Math.floor((offset+state.gap)/state.step));
  offset+=state.gap;
  let low=0,high=tops.length;
  while(low+1<high){
    const mid=(low+high)>>>1;
    if(tops[mid]<=offset)low=mid;
    else high=mid;
  }
  return low;
}
function gridAnchor(state,y){
  const {columns,origin,bar,step,tops}=state;
  const row=rowAt(state,y+bar-origin);
  let index=row*columns;
  const top=tops?tops[row]:row*step;
  if(columns>1&&y+bar-origin-top>step-state.gap)index=state.longest.get(row)??index;
  if(index>=shown)return {y};
  return {y,anchor:results[index].key,offset:origin+top-y-bar};
}
function placeCard(state,node,index){
  const row=Math.floor(index/state.columns);
  node.style.top=(state.tops?state.tops[row]:row*state.step)+'px';
  if(state.columns>1)node.style.setProperty('--col',index%state.columns);
}
function updateOffsets(state,start){
  const {heights,step,grid,gap,columns}=state;
  const rows=Math.ceil(shown/columns);
  if(!state.tops){
    if(!heights.size){grid.style.height=(rows*step-gap)+'px';return}
    state.tops=[0];
    start=0;
  }
  const tops=state.tops;
  for(let i=start;i<rows;i++)tops[i+1]=tops[i]+(heights.get(i)||step);
  grid.style.height=(tops[rows]-gap)+'px';
}
function measureRows(state,indices,anchor=null,initial=false){
  const {nodes,heights,tops,step,columns,gap,longest}=state;
  let start=shown,previous=-1;
  // Read heights before any writes. For a tile row, only cards with text
  // need a layout read. A shortened or cleared review can shrink its row.
  for(const i of indices){
    const row=Math.floor(i/columns);
    if(row===previous)continue;
    previous=row;
    let height=step,tallest;
    if(columns===1){
      height=nodes.get(i).getBoundingClientRect().height||step;
    }else{
      for(let j=row*columns;j<Math.min((row+1)*columns,shown);j++){
        const node=nodes.get(j);
        if(!node||!tileNote(node))continue;
        const size=node.getBoundingClientRect().height+gap;
        if(size>height){height=size;tallest=j}
      }
      if(tallest!=null)longest.set(row,tallest);
      else longest.delete(row);
    }
    if(height===(heights.get(row)||step))continue;
    if(height===step)heights.delete(row);
    else heights.set(row,height);
    start=Math.min(start,row);
  }
  if(initial)return updateOffsets(state,0);
  if(start>=shown)return;
  const before=anchor==null?0:tops?tops[anchor]:anchor*step;
  updateOffsets(state,start);
  for(const [i,node] of nodes)if(i>=start*columns)placeCard(state,node,i);
  // An earlier row changing size while scrolling back must not move the
  // movie at the top of the viewport.
  if(before&&before!==state.tops[anchor])window.scrollTo(0,window.scrollY+state.tops[anchor]-before);
  state.viewport=gridAnchor(state,window.scrollY);
}
function syncCardActions(node,film,notes=true){
  const actions=node.lastElementChild.children;
  syncButton(actions[0],film,'save');
  syncButton(actions[1],film,'seen');
  syncButton(actions[2],film,'star');
  if(!inList()&&notes)refreshReview(node,film);
}
function renderWindow(state,focusIndex=null){
  if(!state?.grid.isConnected)return;
  const {grid,columns,step,nodes,cache,origin}=state;
  const y=window.scrollY;
  if(state.viewport?.y!==y)state.viewport=gridAnchor(state,y);
  const row=Math.max(0,Math.min(Math.ceil(shown/columns)-1,
    focusIndex==null?rowAt(state,y-origin):Math.floor(focusIndex/columns)));
  const visible=Math.ceil(window.innerHeight/step);
  const first=Math.max(0,(row-4)*columns);
  const end=Math.min(shown,(row+visible+6)*columns);
  if(state.start===first&&state.end===end)return;
  state.start=first;state.end=end;
  const focused=document.activeElement;
  // One extra focused card can stay mounted during a keyboard traversal.
  for(const [i,node] of nodes){
    if((i>=first&&i<end)||node.contains(focused))continue;
    node.remove();
    nodes.delete(i);
    cache.set(i,{node,version:actionVersion});
  }
  const incoming=[],markup=[];
  for(let i=first;i<end;i++){
    if(nodes.has(i))continue;
    incoming.push(i);
    if(!cache.has(i))markup.push(card(results[i],false,i+1));
  }
  // Create only entering cards. Retain the same image elements on reversal.
  if(markup.length)state.template.innerHTML=markup.join('');
  const fragment=state.template.content;
  let next=null;
  for(let k=incoming.length-1;k>=0;k--){
    const i=incoming[k];
    const cached=cache.get(i);
    let node=cached?.node;
    if(node){
      cache.delete(i);
      if(cached.version!==actionVersion)syncCardActions(node,results[i]);
    }else node=fragment.lastElementChild;
    placeCard(state,node,i);
    // Preserve both reading order and the current keyboard focus.
    if(!next||next.index!==i+1){
      let sibling=grid.lastElementChild;
      while(sibling&&state.indexOf.get(sibling)>i)sibling=sibling.previousElementSibling;
      next={node:sibling?sibling.nextElementSibling:grid.firstElementChild};
    }
    grid.insertBefore(node,next.node);
    nodes.set(i,node);
    state.indexOf.set(node,i);
    next={index:i,node};
  }
  if(incoming.length&&(columns===1||collections.length||state.tops))measureRows(state,incoming,focusIndex==null?row:null);
  while(cache.size>columns*24)cache.delete(cache.keys().next().value);
  prepareNextRow(state);
}
// Parse the next row in a template during spare time. Template contents
// are inert, so this doesn't trigger extra poster downloads.
function prepareNextRow(state){
  if(!window.requestIdleCallback||state.idle||state.end>=shown)return;
  state.idle=requestIdleCallback(deadline=>{
    state.idle=0;
    if(deadline.timeRemaining()<3||state!==gridWindow()||document.hidden)return;
    const {end,columns,cache,nodes,template}=state;
    const indices=[],html=[];
    for(let i=end;i<Math.min(end+columns,shown);i++){
      if(nodes.has(i)||cache.has(i))continue;
      indices.push(i);
      html.push(card(results[i],false,i+1));
    }
    if(!indices.length)return;
    template.innerHTML=html.join('');
    indices.forEach((i,j)=>cache.set(i,{node:template.content.children[j],version:actionVersion}));
  });
}
function sizeWindow(state){
  const {grid,nodes}=state,style=getComputedStyle(grid);
  const columns=stacked?1:parseInt(style.getPropertyValue('--columns'))||style.gridTemplateColumns.split(' ').length;
  const gap=stacked?0:parseFloat(style.rowGap)||0;
  const sample=[...nodes.values()].slice(0,stacked?nodes.size:Math.max(columns,15));
  // The open button ends after the scores, before any written review.
  const sizes=sample.map(el=>(stacked?el:el.firstElementChild).getBoundingClientRect().height);
  const height=stacked?Math.min(...sizes):Math.max(...sizes);
  if(!(height>0))return false;
  state.layoutVersion=layoutVersion;
  state.origin=grid.getBoundingClientRect().top+window.scrollY;
  state.bar=$('bar').getBoundingClientRect().bottom;
  state.columns=columns;state.step=height+gap;state.gap=gap;
  // Reserve the scroll height before removing rows from normal flow.
  // A layout read with an empty grid would clamp the page back to the top.
  state.tops=stacked?[0]:null;
  state.heights=new Map();
  state.longest=new Map();
  if(stacked){
    for(let i=0;i<sample.length;i++){
      if(sizes[i]!==height)state.heights.set(state.indexOf.get(sample[i]),sizes[i]);
    }
    updateOffsets(state,0);
  }else measureRows(state,nodes.keys(),null,true);
  grid.classList.add('windowed');
  for(const [i,node] of nodes)placeCard(state,node,i);
  return true;
}
function windowGrid(grid,total,restore){
  let state=gridWindows.get(grid);
  if(!state){
    // Existing rows provide sizing, so the normal infinite-scroll path
    // never builds a second sample or a full catalog position map.
    const prior=shown;
    shown=total;
    if(!grid.children.length)grid.innerHTML=results.slice(0,firstBatch).map((f,i)=>card(f,false,i+1)).join('');
    const nodes=new Map(),indexOf=new WeakMap();
    let i=0;
    for(const el of grid.children){nodes.set(i,el);indexOf.set(el,i++)}
    state={grid,nodes,indexOf,cache:new Map(),template:document.createElement('template')};
    if(!sizeWindow(state)){
      if(!prior)grid.replaceChildren();
      shown=prior;
      return false;
    }
    gridWindows.set(grid,state);
  }else{
    shown=total;
    updateOffsets(state,state.tops?state.tops.length-1:0);
  }
  liveGrid=state;
  const index=restore?.anchor?results.indexOf(byKey.get(restore.anchor)):
    restore?.y?rowAt(state,restore.y)*state.columns:null;
  renderWindow(state,index>=0?index:null);
  return true;
}
function seekWindow(key){
  const state=gridWindow(),film=byKey.get(key);
  if(!state||!film)return;
  const index=results.indexOf(film);
  if(index>=0&&index<shown)renderWindow(state,index);
}
function updateWindow(){
  if(!liveGrid||gridFrame)return;
  gridFrame=requestAnimationFrame(()=>{
    gridFrame=0;
    renderWindow(gridWindow());
  });
}
function resizeGrid(){
  layoutVersion++;
  const state=gridWindow();
  if(!state)return;
  const saved=state.viewport||snapshot();
  state.start=-1;
  if(sizeWindow(state)){
    scrollToState(saved);
    updateWindow();
  }
}
window.addEventListener('scroll',updateWindow,{passive:true});
window.addEventListener('resize',resizeGrid);
if(document.fonts)document.fonts.ready.then(resizeGrid);
