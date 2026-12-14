'use strict';
// The catalog can span thousands of rows. Keep its scroll height and render
// only the nearby rows. Ranked lists retain their variable-height reviews.
const gridWindows=new WeakMap();
let gridFrame;
const canWindow=()=>typeof ResizeObserver==='function'&&typeof requestAnimationFrame==='function';
function gridWindow(){return gridWindows.get($('main').querySelector('.grid'))}
function rememberGridViewport(state){
  if(state.viewport&&state.viewportY===window.scrollY)return;
  state.viewport=snapshot();
  state.viewportY=window.scrollY;
}
function renderWindow(state,focusIndex=null){
  if(!state?.grid.isConnected)return;
  const {grid,columns,step}=state;
  const top=grid.getBoundingClientRect().top+window.scrollY;
  const row=focusIndex==null?Math.floor(Math.max(0,window.scrollY-top)/step):Math.floor(focusIndex/columns);
  const visible=Math.ceil(window.innerHeight/step),start=Math.max(0,(row-5)*columns);
  const end=Math.min(shown,(row+visible+7)*columns);
  const first=Math.min(start,Math.max(0,shown-columns));
  if(state.start===first&&state.end===end&&state.shown===shown){rememberGridViewport(state);return}
  state.start=first;state.end=end;state.shown=shown;
  const focused=document.activeElement;
  const pinned=grid.contains(focused)?focused.closest('.film'):null;
  const indices=[];
  for(let i=first;i<end;i++)indices.push(i);
  if(pinned){
    const index=state.positions.get(+pinned.dataset.id);
    if(index!=null&&(index<first||index>=end))indices.push(index);
  }
  indices.sort((a,b)=>a-b);
  const wanted=new Set(indices.map(i=>results[i].n));
  for(const [id,node] of state.nodes){
    if(!wanted.has(id)){node.remove();state.nodes.delete(id)}
  }
  const missing=indices.filter(i=>!state.nodes.has(results[i].n));
  if(missing.length){
    grid.insertAdjacentHTML('beforeend',missing.map(i=>card(results[i],false,i+1)).join(''));
    for(const node of grid.children)if(!state.nodes.has(+node.dataset.id))state.nodes.set(+node.dataset.id,node);
  }
  let cursor=grid.firstElementChild;
  for(const i of indices){
    const node=state.nodes.get(results[i].n);
    node.style.gridRow=String(Math.floor(i/columns)+1);
    node.style.gridColumn=String(i%columns+1);
    if(node!==cursor)grid.insertBefore(node,cursor);
    cursor=node.nextElementSibling;
  }
  if(pinned&&focused!==document.activeElement)focused.focus({preventScroll:true});
  rememberGridViewport(state);
}
function sizeWindow(state){
  const {grid}=state,style=getComputedStyle(grid);
  const columns=parseInt(style.getPropertyValue('--columns'))||style.gridTemplateColumns.split(' ').length;
  for(const node of grid.children){
    const index=state.positions.get(+node.dataset.id);
    node.style.gridRow=String(Math.floor(index/columns)+1);
    node.style.gridColumn=String(index%columns+1);
  }
  const gap=parseFloat(style.rowGap)||0;
  // A normal row determines the exact card height for the current font,
  // viewport and category. Ranked reviews never enter this fixed-height grid.
  const cards=[...grid.children].slice(0,Math.max(columns,15));
  const height=Math.max(...cards.map(el=>el.getBoundingClientRect().height));
  if(!(height>0))return false;
  state.columns=columns;state.step=height+gap;state.gap=gap;
  grid.style.gridAutoRows=height+'px';
  grid.style.height=(Math.ceil(shown/columns)*state.step-gap)+'px';
  return true;
}
function windowGrid(grid,total,stateToRestore){
  let state=gridWindows.get(grid);
  shown=total;
  if(!state){
    // Measure a small real sample. Its images and controls are reused.
    if(!grid.children.length)grid.innerHTML=results.slice(0,firstBatch).map((f,i)=>card(f,false,i+1)).join('');
    state={grid,nodes:new Map([...grid.children].map(el=>[+el.dataset.id,el])),
      positions:new Map(results.map((f,i)=>[f.n,i]))};
    if(!sizeWindow(state))return false;
    gridWindows.set(grid,state);
    grid.classList.add('windowed');
  }else grid.style.height=(Math.ceil(shown/state.columns)*state.step-state.gap)+'px';
  const index=stateToRestore?.anchor?results.findIndex(f=>f.key===stateToRestore.anchor):
    stateToRestore?.y?Math.floor(stateToRestore.y/state.step)*state.columns:null;
  renderWindow(state,index>=0?index:null);
  return true;
}
function seekWindow(key){
  const state=gridWindow(),film=byKey.get(key);
  if(!state||!film)return;
  const index=state.positions.get(film.n);
  if(index!=null)renderWindow(state,index);
}
function updateWindow(){
  cancelAnimationFrame(gridFrame);
  gridFrame=requestAnimationFrame(()=>renderWindow(gridWindow()));
}
window.addEventListener('scroll',updateWindow,{passive:true});
window.addEventListener('resize',()=>{
  const state=gridWindow();
  if(!state)return;
  const saved=state.viewport||snapshot();
  state.start=-1;
  if(sizeWindow(state)){
    seekWindow(saved.anchor);
    scrollToState(saved);
    updateWindow();
  }
});
if(document.fonts)document.fonts.ready.then(()=>{
  const state=gridWindow();
  if(state){const saved=state.viewport||snapshot();state.start=-1;sizeWindow(state);seekWindow(saved.anchor);scrollToState(saved);updateWindow()}
});
