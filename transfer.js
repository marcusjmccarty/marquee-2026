'use strict';
// All file handling is local. Only build extra lookup tables for an import.
function makeBackup(){
  return {format:'movie-lists',version:1,created:new Date().toISOString(),
    lists:collections,watch:[...saved],seen:[...seen],active:activeId};
}
function downloadFile(name,content,type){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([content],{type}));
  link.download=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'-');
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function csvField(value){
  let s=String(value??'');
  // Prevent spreadsheet applications from treating titles or notes as formulas.
  if(/^\s*[=+@-]|^[\t\r]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
function listCsv(items,style){
  const headers={
    letterboxd:['Position','Title','Year','imdbID','tmdbID','Rating10','Review'],
    imdb:['Position','Const','Title','Year','Your Rating','Description','URL'],
    exact:['Position','Title','Year','imdbID','tmdbID','MyRating10','Review','FilmKey']
  };
  const lines=[headers[style].join(',')];
  items.forEach(({key,rating,review},i)=>{
    const f=byKey.get(key)||{t:key},whole=rating?Math.round(rating):'';
    const row=style==='imdb'?[i+1,f.id,f.t,f.year,whole,review,f.id?'https://www.imdb.com/title/'+f.id+'/':'']:
      [i+1,f.t,f.year,f.id,f.tmdb,style==='exact'?rating||'':whole,review];
    if(style==='exact')row.push(key);
    lines.push(row.map(csvField).join(','));
  });
  return '\uFEFF'+lines.join('\r\n')+'\r\n';
}
function csvRows(text){
  text=text.replace(/^\uFEFF/,'');
  const first=text.split(/\r?\n/,1)[0];
  const sep=first.includes('\t')?'\t':first.includes(';')&&!first.includes(',')?';':',';
  const rows=[];
  let quoted=false,cell='',row=[];
  for(let i=0;i<=text.length;i++){
    const ch=text[i];
    if(quoted){
      if(ch==='"'){
        if(text[i+1]==='"'){cell+='"';i++}
        else quoted=false;
      }else if(ch==null)throw Error('An unfinished quote was found in the CSV.');
      else cell+=ch;
    }else if(ch==='"'&&!cell)quoted=true;
    else if(ch===sep||ch==='\n'||ch==='\r'||ch==null){
      row.push(cell);
      cell='';
      if(ch!==sep){
        if(row.some(v=>v.trim()))rows.push(row);
        if(rows.length>100010)throw Error('Split this file into groups of 100,000 films or fewer.');
        row=[];
        if(ch==='\r'&&text[i+1]==='\n')i++;
      }
    }else cell+=ch;
  }
  return rows;
}
function parseFilmCsv(text){
  const rows=csvRows(text);
  const headers=rows.slice(0,20).map(row=>row.map(s=>norm(s.trim())));
  const index=headers.findIndex(h=>h.some(k=>['const','imdbid','tmdbid','filmkey'].includes(k))||
    h.some(k=>['title','name','film','movietitle'].includes(k))&&h.some(k=>['year','releasedate','releaseyear'].includes(k)));
  if(index<0)throw Error('Choose a movies CSV with IMDb or TMDB IDs, or with a title and release year.');
  const head=headers[index];
  const letterboxd=head.includes('letterboxduri')||head.includes('watcheddate')||
    (head.includes('name')&&!head.includes('tmdbid')&&!head.includes('const'));
  const ratingIndex=head.indexOf('rating');
  const data=rows.slice(index+1);
  const fivePoint=letterboxd||ratingIndex>=0&&!head.some(k=>['tmdbid','const','averagerating','ratedat','imdbid'].includes(k))&&
    data.every(r=>!r[ratingIndex]||Number(r[ratingIndex])<=5);
  const exact=head.includes('filmkey')&&head.includes('myrating10');
  const records=data.map(row=>{
    const get=(...names)=>{
      for(const name of names){const val=row[head.indexOf(name)];if(val?.trim())return exact?val.replace(/^'(?=\s*[=+@-]|[\t\r])/,''):val}
      return '';
    };
    const url=get('url');
    const explicit=get('myrating10','yourrating','rating10','personalrating','userrating');
    return {
      key:get('filmkey'),title:get('title','name','film','movietitle','originaltitle'),
      year:get('year','releaseyear','releasedate').trim().slice(0,4),
      imdb:get('const','imdbid','imdb')||url.match(/imdb\.com\/title\/(tt\d+)/i)?.[1],
      tmdb:get('tmdbid','tmdb'),kind:get('titletype','mediatype','type'),
      rating:explicit||Number(get('rating'))*(fivePoint?2:1),review:get('review','description','notes','comment'),
      position:Number(get('position','rank'))
    };
  });
  if(records.every(r=>r.position>0))records.sort((a,b)=>a.position-b.position);
  return records;
}
function parseTrakt(data){
  const rows=Array.isArray(data)?data:data?.movies;
  if(!Array.isArray(rows))throw Error('Choose a movie list backup or a Trakt movie array.');
  return rows.map(r=>{
    const movie=r?.movie||r;
    return {title:movie?.title,year:movie?.year,imdb:movie?.ids?.imdb,tmdb:movie?.ids?.tmdb,
      kind:r?.show||r?.episode?'tv':r?.type,rating:r?.rating,review:r?.review||r?.notes};
  });
}
let transferIndex;
function transferLookup(){
  if(transferIndex?.source===allCatalog)return transferIndex;
  const imdb=new Map(),tmdb=new Map(),names=new Map(),titles=new Map();
  const add=(index,key,f)=>{
    if(key)index.set(key,index.has(key)&&index.get(key)!==f?null:f);
  };
  function addTitle(key,f){
    if(!key)return;
    const prior=titles.get(key);
    if(!prior)titles.set(key,f);
    else if(Array.isArray(prior)){
      if(!prior.includes(f))prior.push(f);
    }else if(prior!==f)titles.set(key,[prior,f]);
  }
  for(const f of allCatalog){
    add(imdb,f.id,f);
    if(f.tmdb)add(tmdb,String(f.tmdb),f);
    for(const t of [f.t,f.alt])if(t){
      const title=norm(t);
      add(names,f.year+'|'+title,f);
      addTitle(title,f);
      // Letterboxd often drops the ampersand from its film URL.
      if(t.includes('&'))addTitle(norm(t.replaceAll('&','')),f);
    }
  }
  return transferIndex={imdb,tmdb,names,titles,source:allCatalog};
}
function matchFilms(rows){
  const direct=rows.every(r=>byKey.has(r.key)&&!r.tmdb&&(!r.imdb||r.imdb===r.key));
  const {imdb,tmdb,names,titles}=direct?{}:transferLookup(),items=[],skips=[],choices=[],keys=new Set();
  let duplicates=0,invalid=0;
  for(const row of rows){
    const title=String(row.title||'').trim(),year=String(row.year||'');
    const id=String(row.imdb||'').toLowerCase().match(/tt\d+/)?.[0];
    const tm=String(row.tmdb||'').trim().replace(/^movie:/,'');
    const a=id&&imdb?.get(id),b=tm&&tmdb?.get(tm);
    let f=byKey.get(row.key)||a||b;
    if(!f&&!id&&!tm&&title&&year)f=names.get(year+'|'+norm(title));
    if(!f&&row.slug&&!year&&!id&&!tm){
      const dated=title.match(/^(.+) (\d{4})$/);
      f=dated?names.get(dated[2]+'|'+norm(dated[1])):titles.get(norm(title));
      if(Array.isArray(f)){
        choices.push({row,films:f.slice().sort((a,b)=>b.year.localeCompare(a.year))});
        continue;
      }
    }
    if(!f||id&&f.id&&id!==f.id||tm&&f.tmdb&&tm!==String(f.tmdb)||
        /^(tv(?! movie| short| special)|series|episode|show|game|person|video game)/i.test(String(row.kind||''))){
      skips.push([title,year,id||tm].filter(Boolean).join(' · ')||'Untitled row');
      continue;
    }
    if(keys.has(f.key)){duplicates++;continue}
    keys.add(f.key);
    let rating=Number(row.rating??0);
    if(!Number.isFinite(rating)||rating<0||rating>10){rating=0;invalid++}
    items.push({key:f.key,rating:Math.round(rating*2)/2,review:typeof row.review==='string'?row.review:''});
  }
  return {items,skips,choices,duplicates,invalid};
}
// A backup can be restored repeatedly. Never replace a list edited since export.
function planRestore(data){
  if(data.version!==1||![data.watch,data.seen,data.lists].every(Array.isArray))throw Error('Unsupported backup format.');
  const lists=[],skips=[],names=new Set(collections.map(l=>l.name));
  let active,duplicates=0;
  function known(key){
    if(typeof key!=='string')throw Error('Invalid film key in backup.');
    if(byKey.has(key))return true;
    skips.push(key);
    return false;
  }
  for(const source of data.lists){
    if(typeof source?.name!=='string'||!source.name.trim()||!Array.isArray(source.items))throw Error('Invalid list in backup.');
    const keys=new Set(),items=[];
    for(const item of source.items){
      if(!item||typeof item.review!=='string'||!Number.isInteger(item.rating*2)||typeof item.rating!=='number'||
        item.rating<0||item.rating>10||keys.has(item.key))throw Error('Invalid entry in backup.');
      keys.add(item.key);
      if(known(item.key))items.push({key:item.key,review:item.review,rating:item.rating});
    }
    if(!items.length&&source.items.length)continue;
    const name=source.name.trim();
    let existing,i=1,candidate=name;
    while(names.has(candidate)){
      existing=[...collections,...lists].find(l=>l.name===candidate&&l.items.length===items.length&&
        l.items.every((x,j)=>x.key===items[j].key&&x.rating===items[j].rating&&x.review===items[j].review));
      if(existing)break;
      candidate=name+' ('+(++i)+')';
    }
    const list=existing||{...listFor(candidate),items};
    if(existing)duplicates++;
    else{names.add(candidate);lists.push(list)}
    if(source.id===data.active)active=list.id;
  }
  const additions=(arr,set)=>[...new Set(arr.filter(known))].filter(k=>!set.has(k));
  return {lists,active,skips,duplicates,watch:additions(data.watch,saved),seen:additions(data.seen,seen)};
}
// Read only the selected CSV from a Letterboxd archive. No third-party
// scripts, network requests or extraction to the user's file system.
function archiveFiles(buffer){
  const v=new DataView(buffer),short=i=>v.getUint16(i,true),long=i=>v.getUint32(i,true);
  const entries=[],decoder=new TextDecoder();
  let end=v.byteLength-22;
  while(end>=Math.max(0,v.byteLength-65557)&&long(end)!==0x06054b50)end--;
  if(end<0||long(end)!==0x06054b50)throw Error('Invalid ZIP. Try extracting the CSV first.');
  let pos=long(end+16);
  for(let i=0;i<short(end+10);i++){
    if(long(pos)!==0x02014b50)throw Error('Cannot open this ZIP. Extract a CSV and try again.');
    const name=decoder.decode(new Uint8Array(buffer,pos+46,short(pos+28)));
    if(/(^|\/)((watched|watchlist|ratings|reviews|diary)|lists\/[^/]+|likes\/films)\.csv$/i.test(name)&&!name.includes('__MACOSX')){
      entries.push({name,method:short(pos+10),compressed:long(pos+20),size:long(pos+24),start:long(pos+42)});
    }
    pos+=46+short(pos+28)+short(pos+30)+short(pos+32);
  }
  if(!entries.length)throw Error('No Letterboxd movie files found. Choose a CSV from the archive.');
  return entries.sort((a,b)=>a.name.localeCompare(b.name));
}
async function extractCsv(buffer,file){
  const {start,method,size,compressed}=file,v=new DataView(buffer);
  if(v.getUint32(start,true)!==0x04034b50||size>24*1024*1024)throw Error('Choose an uncompressed CSV under 24 MB.');
  const at=start+30+v.getUint16(start+26,true)+v.getUint16(start+28,true);
  const raw=new Uint8Array(buffer,at,compressed);
  if(!method&&size===compressed)return new TextDecoder().decode(raw);
  if(method!==8||!window.DecompressionStream)throw Error('Extract the ZIP first, then choose a CSV.');
  const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const bytes=new Uint8Array(size);
  let offset=0;
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    if(value.length+offset>size){await reader.cancel();throw Error('Invalid ZIP file.')}
    bytes.set(value,offset);
    offset+=value.length;
  }
  if(offset!==size)throw Error('Incomplete CSV inside the ZIP.');
  return new TextDecoder().decode(bytes);
}
function applyImport(plan,destination){
  const nextLists=[...plan.lists,...collections],nextWatch=new Set([...saved,...plan.watch]),nextSeen=new Set([...seen,...plan.seen]);
  const edits=[];
  if(plan.watch.length)edits.push(['watch',[...nextWatch],[...saved]]);
  if(plan.seen.length)edits.push(['seen',[...nextSeen],[...seen]]);
  if(plan.lists.length)edits.push(['lists',nextLists,collections]);
  const written=[];
  for(const [key,value,old] of edits){
    if(!put(key,value)){
      for(const [name,previous] of written.reverse())put(name,previous);
      $('transferError').textContent='Not enough browser storage. Try a smaller list. Your existing lists are unchanged.';
      return;
    }
    written.push([key,old]);
  }
  saved=nextWatch;seen=nextSeen;collections=nextLists;
  activateList(plan.active||plan.lists[0]?.id||activeId);
  $('detail').close();
  const target=destination||(plan.lists.length?'lists':plan.watch.length?'watch':'watched');
  if(target==='list')openList(activeId);
  else if(view===target)render(true);
  else switchView(target);
  tell('Import complete');
}
function transferFrame(title,body,back=true){
  show('<div class="copy entry transfer"><h2 id="dt">'+esc(title)+'</h2>'+body+
    '<div role="alert" id="transferError"></div>'+(back?'<button class="reset" id="transferBack">← Import / Export</button>':'')+'</div>');
  if(back)$('transferBack').onclick=()=>transferHome();
}
function skipSummary(skips){
  if(!skips.length)return '';
  return '<details><summary>'+skips.length+' unmatched · skipped</summary><ul>'+
    skips.slice(0,50).map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul><button class="reset" id="unmatched">Save unmatched titles</button></details>';
}
function wireSkipped(skips){
  if(skips.length)$('unmatched').onclick=()=>downloadFile('unmatched.txt',skips.join('\n'),'text/plain;charset=utf-8');
}
function previewRestore(plan){
  const total=plan.lists.length+plan.watch.length+plan.seen.length;
  transferFrame('Restore backup','<p>Existing films and reviews stay in place. Lists with different contents get separate names.</p>'+
    '<ul class="summary"><li>New lists <b>'+plan.lists.length+'</b></li><li>New Watchlist films <b>'+plan.watch.length+
    '</b></li><li>New Watched films <b>'+plan.seen.length+'</b></li></ul>'+
    (plan.duplicates?'<p>'+plan.duplicates+' identical lists already saved.</p>':'')+skipSummary(plan.skips)+
    (total?'<button class="primary" id="confirmImport">Restore backup</button>':'<p>Nothing new to restore.</p>'));
  wireSkipped(plan.skips);
  if(total)$('confirmImport').onclick=()=>applyImport(plan);
}
function previewFilms(rows,label,notice='',more=null){
  let result=matchFilms(rows);
  const {choices}=result;
  const reviews=result.items.filter(r=>r.review).length,ratings=result.items.filter(r=>r.rating).length;
  const name=label.replace(/\.[^.]+$/,'').trim().slice(0,120)||'Imported films';
  const suggested=(ratings||reviews)?'list':/^watched$/i.test(name)?'watched':/^watchlist$/i.test(name)?'watch':'list';
  const hasFilms=!!(result.items.length||choices.length);
  transferFrame('Review import','<p id="matchTotal" role="status"></p>'+
    (notice?'<p class="fine">'+esc(notice)+'</p>':'')+
    (more?'<button class="reset" id="nextImport">Load next page</button><div id="pageStatus" role="status"></div>':'')+
    (choices.length?'<details id="versions"><summary></summary><p class="fine">Choose a release to keep it in its original position. Blank choices are skipped.</p>'+
      choices.map(({row,films},i)=>'<label>'+esc(row.title)+'<select data-choice="'+i+'"><option value="">Skip this movie</option>'+
        films.map(f=>'<option value="'+esc(f.key)+'">'+f.year+' · '+esc(f.t)+(f.a?' · '+esc(f.a):'')+'</option>').join('')+'</select></label>').join('')+'</details>':'')+
    '<div id="matchNotes"></div>'+
    (hasFilms?'<ol class="sample"></ol><label>Save to<select id="importTo"><option value="list">New list</option><option value="watch">Watchlist</option><option value="watched">Watched</option></select></label>'+
    nameField(name)+'<label class="alsoSeen"><input id="alsoSeen" type="checkbox">Also mark these films watched</label><p id="importHint"></p><button class="primary" id="confirmImport">Import films</button>':'<p>Try pasting IMDb movie links or titles with release years.</p>'));
  function refreshPreview(){
    const {items,skips,duplicates,invalid}=result;
    $('matchTotal').innerHTML='<strong>'+amount(items.length)+' matched</strong> · '+ratings+' rated · '+reviews+' reviewed';
    $('matchNotes').innerHTML=(duplicates?'<p>'+duplicates+' repeat entries skipped. The first entry for each film is kept.</p>':'')+
      (invalid?'<p>'+invalid+' invalid ratings left blank.</p>':'')+skipSummary(skips);
    wireSkipped(skips);
    if(!hasFilms)return;
    if(choices.length)$('versions').querySelector('summary').textContent='Choose release years · '+choices.filter(c=>c.row.key).length+' of '+choices.length+' selected';
    $('confirmImport').disabled=!items.length;
    const sample=$('inside').querySelector('.sample');
    sample.hidden=!items.length;
    sample.innerHTML=items.slice(0,100).map(r=>{
      const f=byKey.get(r.key);
      return '<li>'+esc(f.t)+' <small>'+f.year+(r.rating?' · '+r.rating+'/10':'')+'</small></li>';
    }).join('')+(items.length>100?'<li class="fine">And '+amount(items.length-100)+' more</li>':'');
  }
  if(choices.length)$('versions').onchange=e=>{
    choices[+e.target.dataset.choice].row.key=e.target.value;
    result=matchFilms(rows);
    refreshPreview();
  };
  refreshPreview();
  if(more)$('nextImport').onclick=()=>appendPage(rows,label,more);
  if(!hasFilms)return;
  const to=$('importTo'),field=$('listName');
  to.value=suggested;
  to.onchange=()=>{
    const list=to.value==='list';
    field.parentElement.hidden=!list;
    $('alsoSeen').parentElement.hidden=!list;
    $('importHint').textContent=list?'Keeps list order, ratings and reviews.':'Adds missing films only. Choose New list to keep ratings and reviews.';
  };
  to.onchange();
  $('confirmImport').onclick=()=>{
    const {items}=result;
    if(!items.length)return;
    const plan={lists:[],watch:[],seen:[]};
    if(to.value==='list'){
      const title=field.value.trim();
      if(!title)return field.focus();
      let unique=title,i=1;
      while(collections.some(l=>l.name===unique))unique=title+' ('+(++i)+')';
      plan.lists.push({...listFor(unique),items});
      if($('alsoSeen').checked)plan.seen=items.map(r=>r.key).filter(k=>!seen.has(k));
    }else{
      const watch=to.value==='watch',set=watch?saved:seen;
      plan[watch?'watch':'seen']=items.map(r=>r.key).filter(k=>!set.has(k));
    }
    applyImport(plan,to.value);
  };
}
function parseTransfer(text,label){
  if(/\.json$/i.test(label)){
    const data=JSON.parse(text);
    if(data?.format==='movie-lists')return previewRestore(planRestore(data));
    return previewFilms(parseTrakt(data),label);
  }
  const listName=text.replace(/^\uFEFF/,'').startsWith('Letterboxd list export')&&csvRows(text.slice(0,text.indexOf('\nPosition,')+1))[2]?.[1];
  previewFilms(parseFilmCsv(text),listName?listName+'.csv':label.split('/').pop());
}
function chooseArchive(buffer){
  const files=archiveFiles(buffer);
  transferFrame('Letterboxd import','<p>Choose one file to preview. Ratings and reviews stay together when included in the same file.</p>'+
    '<label>Movies<select id="archiveName">'+files.map((f,i)=>'<option value="'+i+'">'+esc(f.name)+'</option>').join('')+
    '</select></label><button class="primary" id="readArchive">Preview films</button>');
  const btn=$('readArchive');
  btn.onclick=async()=>{
    btn.disabled=true;
    const file=files[+$('archiveName').value];
    try{
      const text=await extractCsv(buffer,file);
      if(btn.isConnected&&$('detail').open)parseTransfer(text,file.name);
    }catch{if(btn.isConnected)$('transferError').textContent='Cannot read this file. Try extracting the CSV first.'}
    btn.disabled=false;
  };
}
// A portable link contains only the name, ordered keys and optional scores.
// Keep everything in the fragment. Never serialize review text into a URL.
const shareBase='https://marcusjmccarty.github.io/marquee-2026/';
const imdbId=/^tt\d{6,12}$/;
function shareUrl(name,items,ratings){
  const films=items.map(({key,rating})=>{
    const token=imdbId.test(key)?key.slice(2):/^tmdb:\d+$/.test(key)?'m'+key.slice(5):
      'k'+btoa(encodeURIComponent(key)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    return token+(ratings&&rating?'.'+Math.round(rating*2):'');
  });
  const link=shareBase+'#list='+encodeURIComponent(name)+'&films='+films.join(',');
  if(link.length>90000)throw Error('This list is too long for a link. Use the full CSV or a backup below.');
  return link;
}
function decodeList(url){
  const params=new URLSearchParams(url.hash.slice(1));
  const name=params.get('list')?.trim().slice(0,120),films=params.get('films');
  if(!name||!films||url.href.length>90000)throw Error('Incomplete link. Copy the entire list link and try again.');
  const rows=films.split(',').map(token=>{
    const parts=token.match(/^(\d{6,12}|m\d{1,12}|k[\w-]+)(?:\.(\d\d?))?$/);
    if(!parts||+parts[2]>20)throw Error('Some movie IDs in this link are invalid.');
    const id=parts[1];
    const key=id[0]==='k'?decodeURIComponent(atob(id.slice(1).replaceAll('-','+').replaceAll('_','/'))):
      id[0]==='m'?'tmdb:'+id.slice(1):'tt'+id;
    return {key,title:key,rating:(parts[2]||0)/2};
  });
  return {name,rows};
}
// Accept only known public paths. Never relay an arbitrary host, fragment,
// sign-in parameter or share token. Pasted movie links stay on the device.
function publicPage(url){
  if(url.protocol!=='https:'||url.username||url.password||url.port)return;
  const path=url.pathname.replace(/\/$/,'');
  if(/^(?:(?:www|m)\.)?imdb\.com$/.test(url.hostname)&&
     /^\/(?:list\/ls\d+|user\/ur\d+\/watchlist)$/.test(path)){
    const page=url.searchParams.get('page');
    return {name:'IMDb',href:'https://www.imdb.com'+path+'/'+(/^[1-9]\d{0,3}$/.test(page)?'?page='+page:'')};
  }
  if(/^(?:www\.)?letterboxd\.com$/.test(url.hostname)&&
     /^\/[\w-]+\/(?:list\/[\w-]+|watchlist|films)(?:\/detail)?(?:\/page\/\d{1,4})?$/.test(path)){
    return {name:'Letterboxd',href:'https://letterboxd.com'+path+'/'};
  }
}
function movieLinks(text){
  const rows=[],ids=new Set();
  // Recognize title links in both plain text and copied HTML. Do not render
  // or execute any part of the clipboard or a reader response.
  const pattern=/https?:\/\/(?:(?:(?:www|m)\.)?imdb\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?title\/(tt\d{6,12})\b|(?:www\.)?themoviedb\.org\/movie\/(\d{1,12})\b|(?:www\.)?letterboxd\.com\/(?:[\w-]+\/)?film\/([\w-]+))/gi;
  for(const [,imdb,tmdb,slug] of text.matchAll(pattern)){
    const row=imdb?{imdb:imdb.toLowerCase()}:tmdb?{tmdb}:{slug,title:slug.replaceAll('-',' ')};
    const token=imdb||tmdb||slug;
    if(!ids.has(token)){rows.push(row);ids.add(token)}
  }
  return rows;
}
function pastedRows(text){
  const rows=[];
  for(const line of text.split(/\r?\n/)){
    const links=movieLinks(line);
    if(links.length){rows.push(...links);continue}
    const ids=line.match(/\btt\d{6,12}\b/ig);
    if(ids){for(const imdb of ids)rows.push({imdb:imdb.toLowerCase()});continue}
    const title=line.trim().match(/^(?:\d+[.)]\s+)?(.+?)\s+\(?((?:18|19|20)\d\d)\)?(?:\s.*)?$/);
    if(title)rows.push({title:title[1],year:title[2]});
  }
  return rows;
}
// Follow a pagination link only when it names the next page of the same
// list. A click is required, and a failed request leaves the preview intact.
function nextListPage(page,body){
  const base=page.href.replace(/(?:\?page=\d+|page\/\d+\/)$/,'');
  const number=Number(page.href.match(/(?:\?page=|\/page\/)(\d+)\/?$/)?.[1]||1);
  const expected=base+(page.name==='IMDb'?'?page='+(number+1):'page/'+(number+1)+'/');
  for(const [_,href] of body.matchAll(/\]\(((?:https:\/\/|\/|\?page=)[^)\s]+)\)/gi)){
    let candidate;
    try{candidate=publicPage(new URL(href.replaceAll('&amp;','&'),page.href))}catch{continue}
    if(candidate?.href===expected)return candidate;
  }
}
function pageNotice(site,count,pages){
  return site+' returned '+amount(count)+' from '+pages+' page'+(pages===1?'':'s')+'. Check the order and count before saving.';
}
async function appendPage(rows,label,more){
  const btn=$('nextImport'),status=$('pageStatus'),controller=new AbortController();
  const cancel=()=>controller.abort(),timer=setTimeout(cancel,15000);
  $('detail').addEventListener('close',cancel,{once:true});
  btn.disabled=true;
  status.textContent='Reading next page…';
  try{
    const data=await readPublicPage(more.page,controller.signal);
    clearTimeout(timer);
    if(!btn.isConnected||!$('detail').open||controller.signal.aborted)return;
    if(!data.rows.every(r=>byKey.has(r.imdb)))await ensureWorldwide();
    if(!btn.isConnected||!$('detail').open||controller.signal.aborted)return;
    const ids=new Set(rows.map(r=>r.imdb||r.slug));
    const fresh=data.rows.filter(r=>!ids.has(r.imdb||r.slug));
    if(!fresh.length)throw Error('That page returned no new films. Your preview is unchanged.');
    const combined=rows.concat(fresh),pages=more.pages+1;
    const to=$('importTo')?.value,seen=$('alsoSeen')?.checked,name=$('listName')?.value;
    previewFilms(combined,label,pageNotice(more.page.name,combined.length,pages),data.more&&{...data.more,pages});
    if(to&&$('importTo')){
      $('listName').value=name;
      $('alsoSeen').checked=seen;
      $('importTo').value=to;
      $('importTo').onchange();
    }
  }catch(e){status.textContent=e.message}
  finally{
    clearTimeout(timer);
    $('detail').removeEventListener('close',cancel);
    btn.disabled=false;
  }
}
async function readPublicPage(page,signal){
  const failed='Couldn’t read that public list. Open it, select and copy the films, then paste them here.';
  let text;
  try{
    const res=await fetch('https://r.jina.ai/'+page.href,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!res.ok||Number(res.headers.get('content-length'))>4000000)throw Error();
    text=await res.text();
    if(text.length>4000000)throw Error();
  }catch{throw Error(failed)}
  if(/^(?:warning:.*(?:captcha|blocked)|.*verify (?:you are|you're) human)/im.test(text.slice(0,900)))throw Error(failed);
  const body=text.split(/^#{0,5}\s*(?:Recently viewed|More like this|Related lists|More lists by|Other lists by|More to explore|You may also like|More from this user)\s*$/im)[0];
  const rows=movieLinks(body).filter(r=>page.name==='IMDb'?r.imdb:r.slug);
  if(!rows.length)throw Error(failed);
  const heading=body.match(/^Title:\s*(.+)$/im)?.[1]||body.match(/^#\s+(.+)$/m)?.[1];
  const name=heading?.replace(/\s*(?:[-|] IMDb|•.*Letterboxd|, a list by .*)$/i,'').trim()||page.name+' list';
  const next=nextListPage(page,body);
  return {name,rows,notice:pageNotice(page.name,rows.length,1),more:next&&{page:next,pages:1}};
}
async function readLink(text,signal){
  text=text.trim();
  if(!text||text.length>1000000)throw Error('Paste a list link or a selection of movies.');
  let url;
  if(!/\s/.test(text))try{url=new URL(text)}catch{}
  if(url?.hash.startsWith('#list=')&&(url.origin+url.pathname===shareBase||
      (url.origin===location.origin&&url.pathname===location.pathname)))return decodeList(url);
  const page=url&&publicPage(url);
  if(page)return readPublicPage(page,signal);
  const rows=pastedRows(text);
  if(!rows.length)throw Error('Paste a public IMDb or Letterboxd list URL, movie links, or titles like The Matrix (1999).');
  return {name:'Imported films',rows};
}
async function ensureWorldwide(){
  if(!worldwide)await requestWorld();
  if(!worldwide)throw Error('The full catalog is unavailable. Check your connection and try again.');
}
async function previewLink(){
  const submit=$('previewUrl'),field=$('importUrl'),error=$('transferError'),status=$('linkStatus');
  if(submit.disabled)return;
  const controller=new AbortController(),cancel=()=>controller.abort();
  const timer=setTimeout(cancel,15000);
  $('detail').addEventListener('close',cancel,{once:true});
  submit.disabled=field.readOnly=true;
  error.textContent='';
  status.textContent='Reading movies…';
  try{
    const {name,rows,notice,more}=await readLink(field.value,controller.signal);
    clearTimeout(timer);
    if(!submit.isConnected||!$('detail').open||controller.signal.aborted)return;
    status.textContent='Checking matches…';
    if(!complete)await window.catalogReady;
    if(!rows.every(r=>byKey.has(r.key||r.imdb)))await ensureWorldwide();
    for(const r of rows)if(r.imdb&&byKey.has(r.imdb))r.key=r.imdb;
    if(submit.isConnected&&$('detail').open&&!controller.signal.aborted)previewFilms(rows,name+'.csv',notice,more);
  }catch(e){error.textContent=e.message||'Could not read this link.'}
  finally{
    clearTimeout(timer);
    $('detail').removeEventListener('close',cancel);
    submit.disabled=field.readOnly=false;
    status.textContent='';
  }
}
function exportSelection(){
  const value=$('exportList').value,list=collections[+value],watch=value==='watch';
  return list||{name:watch?'Watchlist':'Watched',items:Array.from(watch?saved:seen,key=>({key}))};
}
async function copyOutput(value,message){
  const target=$('exportStatus'),fallback=$('copyFallback');
  fallback.hidden=true;
  target.textContent='';
  try{
    await navigator.clipboard.writeText(value);
    target.textContent=message;
  }catch{
    target.textContent='Select and copy this text manually.';
    fallback.hidden=false;
    fallback.value=value;
    fallback.focus();
    fallback.select();
  }
}
function imdbBlocks(items,ratings){
  const blocks=[''];
  for(const [i,item] of items.entries()){
    const f=byKey.get(item.key);
    if(!f)throw Error('Could not find all the movies. A backup keeps every entry.');
    const name=f.t.replace(/[\[\]\r\n]/g,' ').trim();
    const title=imdbId.test(f.id)?'[link='+f.id+']'+name+'[/link]':name;
    const line=(i+1)+'. '+title+' ('+f.year+')'+(ratings&&item.rating?' · '+item.rating+'/10':'');
    if(blocks.at(-1).length+line.length+2>9800)blocks.push('');
    blocks[blocks.length-1]+=(blocks.at(-1)?'\r\n':'')+line;
  }
  return blocks;
}
function sendToImdb(items,ratings){
  const parts=imdbBlocks(items,ratings),panel=$('imdbSteps');
  panel.hidden=false;
  panel.innerHTML='<a href="https://www.imdb.com/list/create/" target="_blank" rel="noopener noreferrer">Create an IMDb list ↗</a>'+
    '<p class="fine">Paste into Description for a linked ranking. To add actual entries, use the editor to add each film below.</p>'+
    (parts.length>1?'<p class="fine">This ranking needs '+parts.length+' descriptions. Copy each part to a separate list.</p><div class="parts">'+
      parts.map((_,i)=>'<button data-part="'+i+'">Copy part '+(i+1)+'</button>').join('')+'</div>':'')+
    '<details><summary>Add individual movies</summary><ol id="imdbRows"></ol></details>';
  const rows=$('imdbRows');
  let shown=0;
  function more(){
    const start=shown;
    shown=Math.min(start+40,items.length);
    rows.insertAdjacentHTML('beforeend',items.slice(start,shown).map(({key},i)=>{
      const f=byKey.get(key),known=imdbId.test(f.id);
      const href=known?'https://www.imdb.com/title/'+f.id+'/':'https://www.imdb.com/find/?s=tt&q='+encodeURIComponent(f.t+' '+f.year);
      return '<li><a target="_blank" rel="noopener noreferrer" href="'+esc(href)+'">'+esc(f.t)+' ('+f.year+') ↗</a> '+
        '<button data-copy-film="'+(i+start)+'">'+(known?'Copy ID':'Copy title')+'</button></li>';
    }).join(''));
    if(shown<items.length)rows.insertAdjacentHTML('afterend','<button id="moreImdb">Show more</button>');
  }
  panel.querySelector('details').ontoggle=e=>{if(e.target.open&&!shown)more()};
  panel.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.id==='moreImdb'){b.remove();more();return}
    if(b.hasAttribute('data-part'))copyOutput(parts[+b.dataset.part],'Part '+(+b.dataset.part+1)+' copied.');
    if(b.hasAttribute('data-copy-film')){
      const f=byKey.get(items[+b.dataset.copyFilm].key);
      copyOutput(imdbId.test(f.id)?f.id:f.t,'Copied for '+f.t+'.');
      b.textContent='Copy again';
    }
  };
  return copyOutput(parts[0],(parts.length>1?'Part 1':'IMDb description')+' copied.');
}
function transferHome(shared=''){
  transferFrame('Import / Export',
    '<form id="linkForm"><label for="importUrl">Import movies</label>'+
    '<textarea rows="2" id="importUrl" required spellcheck="false" autocapitalize="off" placeholder="Paste a list URL or movie links"></textarea>'+
    '<p class="fine">Shared links and copied movies stay on this device. Public IMDb and Letterboxd list URLs go to Jina Reader.</p>'+
    '<details class="pasteHelp"><summary>How to paste a private list</summary><p class="fine">Open the list, select the movies and copy them. Paste here to match IMDb, TMDB or Letterboxd movie links. You can also paste one title per line with its year, like The Matrix (1999).</p></details>'+
    '<button id="previewUrl" class="primary">Preview import</button><div id="linkStatus" role="status"></div></form>'+
    '<h3>Export a list</h3><select id="exportList" aria-label="List to export">'+
    collections.map((l,i)=>'<option value="'+i+'" '+(l.id===activeId?'selected':'')+'>'+esc(l.name)+' · '+l.items.length+'</option>').join('')+
    '<option value="watch">Watchlist · '+saved.size+'</option><option value="watched">Watched · '+seen.size+'</option></select>'+
    '<label class="alsoSeen" id="ratingOption"><input id="shareScores" type="checkbox"> Include my ratings</label>'+
    '<p class="fine" id="shareHint"></p><div class="exportRow"><button id="shareLink">Copy list link</button><button id="copyImdb">Copy for IMDb</button></div>'+
    '<div role="status" id="exportStatus"></div><textarea id="copyFallback" aria-label="Text to copy" readonly hidden></textarea><div id="imdbSteps" hidden></div>'+
    '<details id="fileTools"><summary>Backups &amp; CSV</summary>'+
    '<p class="fine">Your data lives in this browser. Back up all lists, ratings, reviews, Watchlist and Watched before changing devices.</p>'+
    '<button class="secondary" id="backup">Download full backup</button>'+
    '<label>Restore a backup or import a file<input type="file" id="importFile" accept=".json,.csv,.zip,.tsv"></label><div id="reading" role="status"></div>'+
    '<p class="fine">Accepts backup JSON, IMDb or TMDB CSV, Letterboxd ZIP or CSV, and Trakt JSON.</p>'+
    '<label>Export the selected list<select id="csvStyle"><option value="exact">Full CSV</option><option value="letterboxd">Letterboxd CSV</option><option value="imdb">IMDb-style CSV</option></select></label>'+
    '<p class="fine" id="formatHint"></p><button class="secondary" id="exportCsv">Download CSV</button></details>',false);
  const field=$('importUrl'),error=$('transferError'),input=$('importFile'),csv=$('exportCsv');
  $('linkForm').append(error);
  $('linkForm').onsubmit=e=>{e.preventDefault();previewLink()};
  field.onpaste=e=>{
    const html=e.clipboardData?.getData('text/html');
    if(field.readOnly||!html||html.length>4000000)return;
    const links=[...new Set([...html.matchAll(/\bhref=["'](https?:\/\/[^"']+)["']/gi)].map(m=>m[1]).filter(href=>movieLinks(href).length))];
    if(!links.length)return;
    e.preventDefault();
    field.setRangeText(links.join('\n'),field.selectionStart,field.selectionEnd,'end');
  };
  field.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();previewLink()}
  };
  const picker=$('exportList'),ratings=$('shareScores'),share=$('shareLink'),imdb=$('copyImdb');
  if(view==='watch'||view==='watched')picker.value=view;
  else if(!collections.length&&!saved.size&&seen.size)picker.value='watched';
  function resetOutput(){
    $('imdbSteps').hidden=$('copyFallback').hidden=true;
    $('exportStatus').textContent='';
  }
  ratings.onchange=resetOutput;
  picker.onchange=()=>{
    resetOutput();
    ratings.checked=false;
    const {items}=exportSelection();
    $('ratingOption').hidden=!items.some(r=>r.rating);
    $('shareHint').textContent=items.length?'Anyone with the link can see the list name and order. Reviews stay private.':'Choose a list with films to export.';
    share.disabled=imdb.disabled=csv.disabled=!items.length;
  };
  picker.onchange();
  for(const b of [share,imdb,csv])b.onclick=async()=>{
    const {name,items}=exportSelection(),status=$('exportStatus');
    resetOutput();
    try{
      if(b===share)return await copyOutput(shareUrl(name,items,ratings.checked),'List link copied. Open it to preview the list.');
      if(items.some(item=>!byKey.has(item.key))){
        status.textContent='Looking up films…';
        await ensureWorldwide();
        if(!b.isConnected||!$('detail').open||status.textContent!=='Looking up films…')return;
        status.textContent='';
      }
      if(b===imdb)return await sendToImdb(items,ratings.checked);
      downloadFile(name+'.csv',listCsv(items,$('csvStyle').value),'text/csv;charset=utf-8');
    }catch(e){status.textContent=e.message}
  };
  $('backup').onclick=()=>downloadFile('movie-lists-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(makeBackup(),null,2),'application/json');
  $('csvStyle').onchange=()=>{
    $('formatHint').textContent=$('csvStyle').value==='exact'?'Includes exact half-star ratings, IDs and reviews.':
      'Includes reviews. Rounds to the nearest whole point out of 10.';
  };
  $('csvStyle').onchange();
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    input.disabled=true;
    error.textContent='';
    $('reading').textContent='Checking matches…';
    try{
      const zip=/\.zip$/i.test(file.name);
      if(file.size>(zip?64:24)*1024*1024)throw Error('Choose a smaller file or split it into several CSVs.');
      const content=zip?await file.arrayBuffer():await file.text();
      await ensureWorldwide();
      if(input.isConnected&&$('detail').open)zip?chooseArchive(content):parseTransfer(content,file.name);
    }catch(e){
      if(input.isConnected)error.textContent=e instanceof SyntaxError||e instanceof RangeError?'Could not read this file. Check the format and try again.':e.message;
    }finally{
      input.disabled=false;input.value='';
      if(input.isConnected)$('reading').textContent='';
    }
  };
  if(shared){field.value=shared;previewLink()}
  else field.focus({preventScroll:true});
}
