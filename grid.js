'use strict';
// Only keep nearby rows mounted. All personal lists keep a natural variable height.
const gridWindows=new WeakMap();
let gridFrame=0,liveGrid=null,layoutVersion=0;
const canWindow=()=>typeof ResizeObserver==='function'&&typeof requestAnimationFrame==='function';
function gridWindow(){
  if(liveGrid&&!liveGrid.grid.isConnected)liveGrid=null;
  return liveGrid;
}
// Tiles have a constant step. For lines, keep the measured height of each
// visited movie so long reviews and wrapped titles can expand independently.
function rowAt(state,offset){
  const tops=state.tops;
  if(!tops)return Math.max(0,Math.floor((offset+state.gap)/state.step));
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
  const index=row*columns;
  if(index>=shown)return {y};
  return {y,anchor:results[index].key,offset:origin+(tops?tops[row]:row*step)-y-bar};
}
function placeCard(state,node,index){
  node.style.top=(state.tops?state.tops[index]:Math.floor(index/state.columns)*state.step)+'px';
  if(!state.tops)node.style.setProperty('--col',index%state.columns);
}
function lineOffsets({tops,heights,step,grid},start){
  for(let i=start;i<shown;i++)tops[i+1]=tops[i]+(heights.get(i)||step);
  grid.style.height=tops[shown]+'px';
}
function measureLines(state,indices,anchor=null){
  const {nodes,heights,tops,step}=state;
  let start=tops.length-1;
  for(const i of indices){
    const height=nodes.get(i).getBoundingClientRect().height;
    if(height>0&&height!==(heights.get(i)||step)){
      heights.set(i,height);
      start=Math.min(start,i);
    }
  }
  if(start>=shown)return;
  const before=anchor==null?0:tops[anchor];
  lineOffsets(state,start);
  for(const [i,node] of nodes)if(i>=start)placeCard(state,node,i);
  // If an earlier row changed while scrolling backwards, hold the current
  // movie still instead of jumping by the new review's height.
  if(before&&before!==tops[anchor])window.scrollTo(0,window.scrollY+tops[anchor]-before);
  state.viewport=gridAnchor(state,window.scrollY);
}
function syncCardActions(node,film){
  const actions=node.lastElementChild.children;
  syncButton(actions[0],film,'save');
  syncButton(actions[1],film,'seen');
  syncButton(actions[2],film,'star');
  if(stacked&&!inList())refreshReview(node,film);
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
  if(state.tops&&incoming.length)measureLines(state,incoming,focusIndex==null?row:null);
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
  const sizes=sample.map(el=>el.getBoundingClientRect().height);
  const height=stacked?Math.min(...sizes):Math.max(...sizes);
  if(!(height>0))return false;
  state.layoutVersion=layoutVersion;
  state.origin=grid.getBoundingClientRect().top+window.scrollY;
  state.bar=$('bar').getBoundingClientRect().bottom;
  state.columns=columns;state.step=height+gap;state.gap=gap;
  // Reserve the scroll height before removing rows from normal flow.
  // A layout read with an empty grid would clamp the page back to the top.
  if(stacked){
    state.tops=[0];
    state.heights=new Map();
    for(let i=0;i<sample.length;i++){
      if(sizes[i]!==height)state.heights.set(state.indexOf.get(sample[i]),sizes[i]);
    }
    lineOffsets(state,0);
  }else grid.style.height=(Math.ceil(shown/columns)*state.step-gap)+'px';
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
    if(state.tops)lineOffsets(state,state.tops.length-1);
    else grid.style.height=(Math.ceil(shown/state.columns)*state.step-state.gap)+'px';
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
