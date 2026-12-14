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
  if(transferIndex)return transferIndex;
  const imdb=new Map(),tmdb=new Map(),names=new Map();
  const add=(index,key,f)=>{
    if(key)index.set(key,index.has(key)&&index.get(key)!==f?null:f);
  };
  for(const f of allCatalog){
    add(imdb,f.id,f);
    if(f.tmdb)add(tmdb,String(f.tmdb),f);
    for(const t of [f.t,f.alt])if(t)add(names,f.year+'|'+norm(t),f);
  }
  return transferIndex={imdb,tmdb,names};
}
function matchFilms(rows){
  const {imdb,tmdb,names}=transferLookup(),items=[],skips=[],keys=new Set();
  let duplicates=0,invalid=0;
  for(const row of rows){
    const title=String(row.title||'').trim(),year=String(row.year||'');
    const id=String(row.imdb||'').toLowerCase().match(/tt\d+/)?.[0];
    const tm=String(row.tmdb||'').trim().replace(/^movie:/,'');
    const a=id&&imdb.get(id),b=tm&&tmdb.get(tm);
    let f=byKey.get(row.key)||a||b;
    if(!f&&!id&&!tm&&title&&year)f=names.get(year+'|'+norm(title));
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
  return {items,skips,duplicates,invalid};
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
  if(back)$('transferBack').onclick=transferHome;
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
function previewFilms(rows,label){
  const {items,skips,duplicates,invalid}=matchFilms(rows);
  const reviews=items.filter(r=>r.review).length,ratings=items.filter(r=>r.rating).length;
  let name=label.split('/').pop().replace(/\.[^.]+$/,'').trim().slice(0,120)||'Imported films';
  const suggested=(ratings||reviews)?'list':/^watched$/i.test(name)?'watched':/^watchlist$/i.test(name)?'watch':'list';
  transferFrame('Review import','<p><strong>'+amount(items.length)+' matched</strong> · '+ratings+' rated · '+reviews+' reviewed</p>'+
    (duplicates?'<p>'+duplicates+' repeat entries skipped. The first entry for each film is kept.</p>':'')+
    (invalid?'<p>'+invalid+' invalid ratings left blank.</p>':'')+skipSummary(skips)+
    (items.length?'<ol class="sample">'+items.slice(0,5).map(r=>{
      const f=byKey.get(r.key);
      return '<li>'+esc(f.t)+' <small>'+f.year+(r.rating?' · '+r.rating+'/10':'')+'</small></li>';
    }).join('')+'</ol><label>Save to<select id="importTo"><option value="list">New list</option><option value="watch">Watchlist</option><option value="watched">Watched</option></select></label>'+
    nameField(name)+'<label class="alsoSeen"><input id="alsoSeen" type="checkbox">Also mark these films watched</label><p id="importHint"></p><button class="primary" id="confirmImport">Import films</button>':'<p>Try a file with IMDb IDs, or movie titles and release years.</p>'));
  wireSkipped(skips);
  if(!items.length)return;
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
  previewFilms(parseFilmCsv(text),listName?listName+'.csv':label);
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
function transferHome(){
  transferFrame('Import / Export',
    '<p>Your lists live in this browser. Save a backup before changing devices or clearing browsing data.</p>'+
    '<button class="primary" id="backup">Download full backup</button>'+
    '<p class="fine">All lists, ranks, half-star ratings, reviews, Watchlist and Watched in one JSON file.</p>'+
    '<h3>Import or restore</h3><p class="fine">Choose a backup, IMDb or TMDB CSV, Letterboxd CSV or ZIP, or Trakt movie JSON. Preview matches before saving.</p>'+
    '<input type="file" id="importFile" aria-label="Choose a file to preview" accept=".json,.csv,.zip,.tsv"><div id="reading" role="status"></div>'+
    '<h3>Export a list</h3><div class="exportRow"><select id="exportList" aria-label="List to export">'+
    collections.map((l,i)=>'<option value="'+i+'" '+(l.id===activeId?'selected':'')+'>'+esc(l.name)+'</option>').join('')+
    '<option value="watch">Watchlist</option><option value="watched">Watched</option></select>'+
    '<select id="csvStyle" aria-label="CSV format"><option value="exact">Full CSV</option><option value="letterboxd">Letterboxd CSV</option><option value="imdb">IMDb-style CSV</option></select></div>'+
    '<p class="fine" id="formatHint"></p><button class="secondary" id="exportCsv">Download CSV</button>',false);
  const input=$('importFile'),csv=$('exportCsv');
  if(view==='watch'||view==='watched')$('exportList').value=view;
  if(!complete){
    input.disabled=csv.disabled=true;
    $('reading').textContent='Loading the movie catalog…';
    Promise.resolve(window.catalogReady).then(()=>{
      if(!input.isConnected)return;
      input.disabled=csv.disabled=!complete;
      $('reading').textContent=complete?'':'Reload the catalog to import or export CSV.';
    });
  }
  $('backup').onclick=()=>downloadFile('movie-lists-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(makeBackup(),null,2),'application/json');
  $('csvStyle').onchange=()=>{
    $('formatHint').textContent=$('csvStyle').value==='exact'?'Includes exact half-star ratings, IDs and reviews.':
      'Rounds to the nearest whole point out of 10. Use Full CSV for exact ratings.';
  };
  $('csvStyle').onchange();
  csv.onclick=()=>{
    const value=$('exportList').value,list=collections[+value],watch=value==='watch';
    const items=list?.items||Array.from(watch?saved:seen,key=>({key}));
    downloadFile((list?.name||(watch?'Watchlist':'Watched'))+'.csv',listCsv(items,$('csvStyle').value),'text/csv;charset=utf-8');
  };
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    input.disabled=true;
    $('transferError').textContent='';
    $('reading').textContent='Checking matches…';
    try{
      const zip=/\.zip$/i.test(file.name);
      if(file.size>(zip?64:24)*1024*1024)throw Error('Choose a smaller file or split it into several CSVs.');
      const content=zip?await file.arrayBuffer():await file.text();
      if(input.isConnected&&$('detail').open)zip?chooseArchive(content):parseTransfer(content,file.name);
    }catch(e){
      if(input.isConnected)$('transferError').textContent=e instanceof SyntaxError||e instanceof RangeError?'Could not read this file. Check the format and try again.':e.message;
    }finally{
      input.disabled=false;input.value='';
      if(input.isConnected)$('reading').textContent='';
    }
  };
}
