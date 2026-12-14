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
function transferLookup(withNames=true){
  if(transferIndex?.source!==allCatalog)transferIndex={source:allCatalog};
  if(transferIndex.imdb&&(!withNames||transferIndex.names))return transferIndex;
  const imdb=transferIndex.imdb||new Map(),tmdb=transferIndex.tmdb||new Map();
  const names=withNames?new Map():null,titles=withNames?new Map():null;
  const buildIds=!transferIndex.imdb;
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
    if(buildIds){
      add(imdb,f.id,f);
      if(f.tmdb)add(tmdb,String(f.tmdb),f);
    }
    if(withNames)for(const t of [f.t,f.alt])if(t){
      const title=t===f.t?(f.normalTitle??=norm(t)):norm(t);
      add(names,f.year+'|'+title,f);
      addTitle(title,f);
      // Letterboxd often drops the ampersand from its film URL.
      if(t.includes('&'))addTitle(norm(t.replaceAll('&','')),f);
    }
  }
  Object.assign(transferIndex,{imdb,tmdb});
  if(withNames)Object.assign(transferIndex,{names,titles});
  return transferIndex;
}
function matchFilms(rows){
  // Most IMDb exports already use the exact catalog key. Only build the
  // full secondary indexes when a row actually needs a different lookup.
  const direct=rows.every(r=>!r.tmdb&&byKey.has(r.key||r.imdb)&&(!r.key||!r.imdb||r.imdb===r.key));
  const withNames=!direct&&rows.some(r=>!byKey.has(r.picked||r.key)&&!r.imdb&&!r.tmdb);
  const {imdb,tmdb,names,titles}=direct?{}:transferLookup(withNames),items=[],skips=[],unresolved=[],choices=[],keys=new Set();
  let duplicates=0,invalid=0;
  for(const [position,row] of rows.entries()){
    const title=String(row.title||'').trim(),year=String(row.year||'');
    const id=String(row.imdb||'').toLowerCase().match(/tt\d+/)?.[0];
    const tm=String(row.tmdb||'').trim().replace(/^movie:/,'');
    let f=byKey.get(row.picked||row.key)||(id&&(direct?byKey.get(id):imdb?.get(id)))||(tm&&tmdb?.get(tm));
    const other=/^(tv(?! movie| short| special)|series|episode|show|game|person|video game)/i.test(String(row.kind||''));
    if(!f&&row.original&&year&&!id&&!tm&&!other){
      const literal=titles.get(norm(row.original));
      if(literal&&!Array.isArray(literal)&&!/[()]/.test(row.original))f=literal;
    }
    if(!f&&!other&&!id&&!tm&&title&&(year||row.slug||row.pasted)){
      // A year in a slug can also be part of the title (Blade Runner 2049).
      const dated=!year&&!titles.has(norm(title))&&title.match(/^(.+?)\s+((?:18|19|20)\d\d)$/);
      const base=dated?dated[1]:title,wanted=dated?dated[2]:year;
      const key=norm(base),lookup=titles.get(key);
      const variants=Array.isArray(lookup)?lookup:lookup?[lookup]:[];
      if(wanted)f=names.get(wanted+'|'+key);
      else if(variants.length===1)f=variants[0];
      if(!f&&variants.length){
        // Never silently choose between same-year releases or assume
        // that festival, international and domestic dates are identical.
        const exact=variants.filter(v=>v.year===wanted);
        const films=(exact.length?exact:variants).slice().sort((a,b)=>
          (wanted?Math.abs(+a.year-wanted)-Math.abs(+b.year-wanted):0)||b.year.localeCompare(a.year));
        choices.push({row,position,films,label:(row.slug?films[0].t:base)+(wanted?' ('+wanted+')':''),wanted});
        continue;
      }
    }
    if(!f||!row.picked&&(other||id&&f.id&&id!==f.id||tm&&f.tmdb&&tm!==String(f.tmdb))){
      const label=[title,year,id||tm].filter(Boolean).join(' · ')||'Untitled row';
      skips.push(label);
      if(!other)unresolved.push({row,position,label});
      continue;
    }
    if(keys.has(f.key)){duplicates++;continue}
    keys.add(f.key);
    let rating=Number(row.rating??0);
    if(!Number.isFinite(rating)||rating<0||rating>10){rating=0;invalid++}
    items.push({key:f.key,rating:Math.round(rating*2)/2,review:typeof row.review==='string'?row.review:''});
  }
  return {items,skips,unresolved,choices,duplicates,invalid};
}
// Suggestions stay provisional until the user chooses them. A director
// must be named in the list and credited on other matched movies.
function suggestVersions(result,name){
  const credits=new Map(),heading=norm(name);
  for(const item of result.items){
    const director=norm(byKey.get(item.key)?.a||'');
    if(director.length>=5&&heading.includes(director))credits.set(director,(credits.get(director)||0)+1);
  }
  for(const choice of result.choices){
    const directed=choice.films.filter(f=>credits.get(norm(f.a||''))>=2);
    if(directed.length===1)choice.suggested=directed[0];
    else if(choice.wanted){
      const near=choice.films.filter(f=>Math.abs(+f.year-choice.wanted)===1);
      if(near.length===1&&!choice.films.some(f=>f.year===choice.wanted))choice.suggested=near[0];
    }
  }
}
function filmOption(f){
  return [f.year,f.t,f.a].filter(Boolean).join(' · ');
}
function repairResults(query){
  const value=query.trim(),id=value.match(/\btt\d{6,12}\b/i)?.[0].toLowerCase();
  if(id){
    const f=transferLookup(false).imdb.get(id);
    return f?[f]:[];
  }
  const dated=value.match(/^(.+?)\s+\(?((?:18|19|20)\d{2})\)?$/);
  const key=norm(dated?dated[1]:value);
  if(!key)return [];
  const exact=[],starts=[],contains=[];
  for(const f of allCatalog){
    if(dated&&f.year!==dated[2]&&f.opening?.slice(0,4)!==dated[2])continue;
    const name=f.normalTitle??=norm(f.t);
    if(name===key)exact.push(f);
    else if(starts.length<12&&name.startsWith(key))starts.push(f);
    else if(contains.length<12&&searchable(f).includes(key))contains.push(f);
  }
  return [...exact,...starts,...contains].slice(0,12);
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
  const nextLists=plan.replacement?collections.map(l=>l.id===plan.replacement.id?plan.replacement:l):[...plan.lists,...collections];
  const nextWatch=new Set([...saved,...plan.watch]),nextSeen=new Set([...seen,...plan.seen]);
  const edits=[];
  if(plan.watch.length)edits.push(['watch',[...nextWatch],[...saved]]);
  if(plan.seen.length)edits.push(['seen',[...nextSeen],[...seen]]);
  if(plan.lists.length||plan.replacement)edits.push(['lists',nextLists,collections]);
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
  if(plan.lists.length||plan.replacement)reviewVersion++;
  activateList(plan.active||plan.lists[0]?.id||activeId);
  $('detail').close();
  const target=destination||(plan.lists.length?'lists':plan.watch.length?'watch':'watched');
  if(target==='list'&&inList()&&selectedListId===activeId)render(true);
  else if(target==='list')openList(activeId);
  else if(view===target)render(true);
  else switchView(target);
  tell('Import complete');
}
let transferDraft='';
function transferFrame(title,body,back=true){
  show('<div class="copy entry transfer"><h2 id="dt">'+esc(title)+'</h2>'+body+
    '<div role="alert" id="transferError"></div>'+(back?'<button class="reset" id="transferBack">← Back</button>':'')+'</div>');
  if(back)$('transferBack').onclick=()=>transferHome('',title==='Restore backup'?'backup':'import',transferDraft);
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
  const {choices,unresolved}=result;
  const name=label.replace(/\.[^.]+$/,'').trim().slice(0,120)||'Imported films';
  const suggested=result.items.some(i=>i.review||i.rating)?'list':/^watched$/i.test(name)?'watched':/^watchlist$/i.test(name)?'watch':'list';
  suggestVersions(result,name);
  const hasFilms=!!(result.items.length||choices.length||unresolved.length);
  const targets=collections.length?'<optgroup label="Add to a list">'+collections.map(l=>'<option value="append:'+esc(l.id)+'">'+esc(l.name)+(activeId===l.id?' · Active':'')+'</option>').join('')+'</optgroup>':'';
  transferFrame('Review import','<p id="matchTotal" role="status"></p>'+
    (notice?'<p class="fine">'+esc(notice)+'</p>':'')+
    (more?'<button class="reset" id="nextImport">Load next page</button><div id="pageStatus" role="status"></div>':'')+
    (choices.length?'<details id="versions" '+(choices.length<=4||!result.items.length?'open':'')+'><summary></summary>'+
      '<p class="fine">Choose the right release. Skipped films stay out of the list.</p>'+
      choices.map(({films,position,label,suggested},i)=>'<label>'+esc((position+1)+'. '+label)+'<select data-choice="'+i+'"><option value="">Skip this movie</option>'+
        films.map(f=>'<option value="'+esc(f.key)+'">'+esc(filmOption(f))+(suggested===f?' · Suggested':'')+'</option>').join('')+'</select></label>').join('')+
        '<button class="reset" id="useSuggestions" hidden></button></details>':'')+
    (unresolved.length?'<details id="repair" '+(!result.items.length&&!choices.length?'open':'')+'><summary>Fix unmatched movies</summary>'+
      '<label>Original entry<select id="issue">'+unresolved.map(({label,position},i)=>'<option value="'+i+'">'+esc((position+1)+'. '+label)+'</option>').join('')+'</select></label>'+
      '<div id="chosenFilm"></div><button class="reset" id="undoPick" hidden>Undo match</button>'+
      '<label>Search by title or IMDb ID<input id="repairQuery" type="search" placeholder="Find the right film…" autocomplete="off"></label>'+
      '<div id="repairResults"></div></details>':'')+
    '<div id="matchNotes"></div>'+
    (hasFilms?'<ol class="sample" aria-label="Matched movies"></ol><button class="reset" id="moreMatches" hidden>Show more matches</button>'+
    '<label>Save to<select id="importTo"><option value="list">New list</option>'+targets+'<option value="watch">Watchlist</option><option value="watched">Watched</option></select></label>'+
    nameField(name)+'<label class="alsoSeen"><input id="alsoSeen" type="checkbox">Also mark as watched</label><p id="importHint" role="status"></p><button class="primary" id="confirmImport">Import films</button>':'<p>Try pasting IMDb links or titles with release years.</p>'));
  const to=$('importTo'),field=$('listName'),confirm=$('confirmImport'),also=$('alsoSeen');
  let visible=0;
  function moreMatches(){
    const sample=$('inside').querySelector('.sample');
    const batch=result.items.slice(visible,visible+100);
    sample.insertAdjacentHTML('beforeend',batch.map(r=>{
      const f=byKey.get(r.key);
      return '<li>'+esc(f.t)+' <small>'+f.year+(r.rating?' · '+r.rating+'/10':'')+'</small></li>';
    }).join(''));
    visible+=batch.length;
    $('moreMatches').hidden=visible>=result.items.length;
  }
  function destination(){
    const {items}=result,create=to.value==='list';
    const existing=collections.find(l=>'append:'+l.id===to.value);
    const personal=create||!!existing;
    const keys=existing?new Set(existing.items.map(i=>i.key)):create?new Set():to.value==='watch'?saved:seen;
    const fresh=items.filter(i=>!keys.has(i.key));
    const mark=personal&&also.checked?items.map(i=>i.key).filter(k=>!seen.has(k)):[];
    const unchanged=items.length-fresh.length;
    const tagged=items.some(i=>i.rating||i.review);
    const hint=existing?'New films go at the end. Existing ranks and reviews stay intact.':
      create?'Keeps the order'+(tagged?', ratings and reviews.':'.'):
      tagged?'Only membership is saved. Choose a list to keep ratings and reviews.':'';
    field.parentElement.hidden=!create;
    also.parentElement.hidden=!personal;
    $('importHint').textContent=(unchanged?unchanged+' already saved. ':'')+hint;
    confirm.disabled=!fresh.length&&!mark.length;
    confirm.textContent=confirm.disabled?(items.length?'Already saved':'Select a match'):
      fresh.length?(create?'Import ':'Add ')+amount(fresh.length):'Mark '+amount(mark.length)+' watched';
    return {create,existing,fresh,mark};
  }
  function refreshPreview(){
    const {items,skips,duplicates,invalid}=result;
    const ratings=items.filter(i=>i.rating).length,reviews=items.filter(i=>i.review).length;
    $('matchTotal').innerHTML='<strong>'+amount(items.length)+' matched</strong>'+(ratings?' · '+ratings+' rated':'')+(reviews?' · '+reviews+' reviewed':'');
    $('matchNotes').innerHTML=(duplicates?'<p class="fine">'+duplicates+' repeated '+(duplicates===1?'entry':'entries')+' skipped.</p>':'')+
      (invalid?'<p>'+invalid+' invalid ratings left blank.</p>':'')+skipSummary(skips);
    wireSkipped(skips);
    if(!hasFilms)return;
    if(choices.length){
      const missing=choices.filter(c=>!c.row.key);
      $('versions').querySelector('summary').textContent=missing.length?'Choose versions · '+missing.length+' unresolved':'Versions selected';
      const suggested=missing.filter(c=>c.suggested);
      $('useSuggestions').hidden=!suggested.length;
      $('useSuggestions').textContent='Use '+suggested.length+' suggested '+(suggested.length===1?'match':'matches');
    }
    const sample=$('inside').querySelector('.sample');
    sample.hidden=!items.length;
    sample.replaceChildren();
    visible=0;
    moreMatches();
    destination();
  }
  // Repair a row in the original sequence so its rating, review and
  // position are preserved. Only render the currently selected issue.
  if(unresolved.length){
    const issue=$('issue'),search=$('repairQuery'),options=$('repairResults'),undo=$('undoPick');
    let frame;
    function drawRepairs(){
      const films=repairResults(search.value);
      options.innerHTML=films.map(f=>'<button type="button" data-pick="'+esc(f.key)+'">'+esc(filmOption(f))+'</button>').join('')||
        (search.value.trim()?'<p class="fine">Try a shorter title or an IMDb ID.</p>':'');
    }
    function describeIssue(){
      const {row}=unresolved[+issue.value];
      const picked=byKey.get(row.picked);
      undo.hidden=!picked;
      $('chosenFilm').textContent=picked?'Using '+filmOption(picked):'';
      search.value=picked?'':String(row.title||'').trim();
      drawRepairs();
    }
    function assign(key){
      const entry=unresolved[+issue.value];
      entry.row.picked=key;
      issue.selectedOptions[0].textContent=(key?'✓ ':'')+(entry.position+1)+'. '+entry.label;
      result=matchFilms(rows);
      refreshPreview();
      describeIssue();
    }
    issue.onchange=describeIssue;
    search.oninput=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(options.isConnected)drawRepairs()})};
    options.onclick=e=>{
      const b=e.target.closest('[data-pick]');
      if(b)assign(b.dataset.pick);
    };
    undo.onclick=()=>assign('');
    $('repair').ontoggle=e=>{if(e.target.open)describeIssue()};
  }
  if(choices.length)$('useSuggestions').onclick=()=>{
    for(const [i,c] of choices.entries())if(c.suggested&&!c.row.key){
      c.row.key=c.suggested.key;
      $('versions').querySelector('[data-choice="'+i+'"]').value=c.row.key;
    }
    result=matchFilms(rows);
    refreshPreview();
  };
  if(more)$('nextImport').onclick=()=>appendPage(rows,label,more);
  if(!hasFilms)return refreshPreview();
  to.value=suggested;
  to.onchange=also.onchange=destination;
  $('moreMatches').onclick=moreMatches;
  if(choices.length)$('versions').onchange=e=>{
    choices[+e.target.dataset.choice].row.key=e.target.value;
    result=matchFilms(rows);
    refreshPreview();
  };
  refreshPreview();
  confirm.onclick=()=>{
    const {create,existing,fresh,mark}=destination();
    if(confirm.disabled)return;
    const plan={lists:[],watch:[],seen:mark};
    if(create){
      const title=field.value.trim();
      if(!title)return field.focus();
      let unique=title,i=1;
      while(collections.some(l=>l.name===unique))unique=title+' ('+(++i)+')';
      plan.lists.push({...listFor(unique),items:fresh});
    }else if(existing){
      plan.replacement={...existing,items:existing.items.concat(fresh)};
      plan.active=existing.id;
    }else if(to.value==='watch'||to.value==='watched'){
      plan[to.value==='watch'?'watch':'seen']=fresh.map(i=>i.key);
    }else return;
    applyImport(plan,existing?'list':to.value);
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
    const row={key,title:key,rating:(parts[2]||0)/2};
    // Older calendar entries use title keys even when they have both IDs.
    if(!byKey.has(key)){
      if(imdbId.test(key))row.imdb=key;
      else if(/^tmdb:\d+$/.test(key))row.tmdb=key.slice(5);
    }
    return row;
  });
  return {name,rows};
}
// Accept only known public paths. Never relay an arbitrary host, fragment,
// sign-in parameter or share token. Pasted movie links stay on the device.
function publicPage(url){
  if(url.protocol!=='https:'||url.username||url.password||url.port)return;
  const path=url.pathname.replace(/\/$/,'');
  if(url.hostname==='boxd.it'&&/^\/(?:l\/)?[a-zA-Z0-9]{3,16}$/.test(path)){
    return {name:'Letterboxd',href:'https://boxd.it'+path};
  }
  if(/^(?:(?:www|m)\.)?imdb\.com$/.test(url.hostname)&&/^\/chart\/(top|moviemeter|boxoffice)$/.test(path)){
    return {name:'IMDb',href:'https://www.imdb.com'+path+'/'};
  }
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
function pastedTable(text){
  // Accept copied spreadsheet cells and whole CSV exports, including
  // Letterboxd's preamble. An ordinary title containing a comma is text.
  const first=text.replace(/^\uFEFF/,'').split(/\r?\n/,1)[0];
  if(/^Letterboxd list export/i.test(first))return true;
  if(!/[,;\t]/.test(first)||!text.includes('\n'))return false;
  const keys=first.split(/[,;\t]/).map(norm);
  return keys.some(k=>['title','name','film','const','imdbid','tmdbid','filmkey'].includes(k))&&
    keys.some(k=>['year','releasedate','releaseyear','const','imdbid','filmkey','tmdbid'].includes(k));
}
function pastedRows(text){
  if(pastedTable(text))return parseFilmCsv(text);
  const rows=[];
  for(const raw of text.split(/\r?\n/)){
    let line=raw.trim();
    if(!line)continue;
    // Both 8.5/10 and four-and-a-half Letterboxd stars are common in
    // copied lists. Leave bare numbers alone (1917 and 2001 are titles).
    const score=line.match(/\s+(?:[·—–-]\s*)?(10|[0-9](?:\.5)?)\s*\/\s*10\s*$/);
    const stars=!score&&line.match(/\s+(?:[·—–-]\s*)?(★{1,5})(½?)\s*$/);
    const rating=score?Number(score[1]):stars?stars[1].length*2+Number(!!stars[2]):0;
    if(score||stars)line=line.slice(0,(score||stars).index);
    const links=movieLinks(line);
    if(links.length){for(const link of links)rows.push({...link,rating});continue}
    const ids=line.match(/\btt\d{6,12}\b/ig);
    if(ids){for(const imdb of ids)rows.push({imdb:imdb.toLowerCase(),rating});continue}
    line=line.replace(/^(?:#?\d+[.)]|[•*-])\s+/,'').trim();
    if(!line)continue;
    const dated=line.match(/^(.+?)(?:\s+|\s*[,–—]\s*|\s*(?=\())\(?((?:18|19|20)\d\d)\)?(?:\s+.*)?$/);
    if(dated)rows.push({title:dated[1].trim(),year:dated[2],rating,pasted:true,original:line});
    else rows.push({title:line,pasted:true,rating});
  }
  return rows;
}
function normalizedInput(value){
  return value.replace(/^(?=(?:(?:www|m)\.)?(?:imdb\.com|letterboxd\.com|boxd\.it|themoviedb\.org|marcusjmccarty\.github\.io)\/)/gim,'https://');
}
function pastedPage(text){
  if(!text||/\s/.test(text)||!/(?:imdb\.com|letterboxd\.com|boxd\.it)\//i.test(text))return;
  try{
    const url=new URL(normalizedInput(text));
    if(url.protocol==='http:'&&!url.port)url.protocol='https:';
    return publicPage(url);
  }catch{}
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
    if(!canMatchLoaded(data.rows))await ensureWorldwide();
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
  if(!pastedTable(text))text=normalizedInput(text);
  if(!text||text.length>1000000)throw Error('Paste a list link or a selection of movies.');
  let url;
  if(!/\s/.test(text))try{url=new URL(text)}catch{}
  if(url?.hash.startsWith('#list=')&&(url.origin+url.pathname===shareBase||
      (url.origin===location.origin&&url.pathname===location.pathname)))return decodeList(url);
  const page=pastedPage(text);
  if(page)return readPublicPage(page,signal);
  if(url&&!movieLinks(text).length)throw Error('Unsupported link. Use a public IMDb or Letterboxd list, or paste movie titles.');
  if(/imdb\.com|letterboxd\.com/i.test(text)&&text.split(/\r?\n/).some(s=>pastedPage(s.trim())))throw Error('Preview one public list URL at a time.');
  const rows=pastedRows(text);
  if(rows.length>15000)throw Error('Paste up to 15,000 films at a time.');
  if(!rows.length)throw Error('Paste a public IMDb or Letterboxd list URL, movie links, or titles like The Matrix (1999).');
  return {name:'Imported films',rows};
}
function canMatchLoaded(rows){
  let ids;
  return rows.every(row=>{
    if(byKey.has(row.key||row.imdb)&&!row.tmdb)return true;
    if(!row.imdb&&!row.tmdb)return false;
    ids??=transferLookup(false);
    const id=String(row.imdb||'').toLowerCase().match(/tt\d+/)?.[0];
    const tm=String(row.tmdb||'').replace(/^movie:/,'');
    return !!(id&&ids.imdb.get(id)||tm&&ids.tmdb.get(tm));
  });
}
async function ensureWorldwide(){
  if(!worldwide)await requestWorld();
  if(!worldwide)throw Error('The full catalog is unavailable. Check your connection and try again.');
}
async function previewLink(){
  const submit=$('previewUrl'),field=$('importUrl'),error=$('transferError'),status=$('linkStatus');
  if(field.readOnly||!field.value.trim())return;
  const controller=new AbortController(),cancel=()=>controller.abort();
  const timer=setTimeout(cancel,15000);
  $('detail').addEventListener('close',cancel,{once:true});
  submit.disabled=field.readOnly=true;
  error.textContent='';
  status.textContent='Reading movies…';
  try{
    transferDraft=field.value;
    const {name,rows,notice,more}=await readLink(transferDraft,controller.signal);
    clearTimeout(timer);
    if(!submit.isConnected||!$('detail').open||controller.signal.aborted)return;
    status.textContent='Checking matches…';
    if(!complete)await window.catalogReady;
    if(!canMatchLoaded(rows))await ensureWorldwide();
    for(const r of rows)if(!r.key&&r.imdb&&byKey.has(r.imdb))r.key=r.imdb;
    if(submit.isConnected&&$('detail').open&&!$('importPane').hidden&&!controller.signal.aborted)previewFilms(rows,name+'.csv',notice,more);
  }catch(e){
    if(!submit.isConnected||!$('detail').open)return;
    error.textContent=e.message||'Could not read this link.';
    const page=pastedPage(field.value.trim());
    if(page){
      const a=document.createElement('a');
      a.href=page.href;a.target='_blank';a.rel='noopener noreferrer';
      a.textContent='Open on '+page.name+' ↗';
      const paste=document.createElement('button');
      paste.type='button';paste.className='reset';paste.textContent='Paste movies instead';
      paste.onclick=()=>{field.focus();field.select()};
      const actions=document.createElement('div');
      actions.className='retryImport';actions.append(a,paste);error.append(actions);
    }
  }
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
// A checklist records explicit confirmations. Opening a title or copying
// its ID never implies that IMDb has added the film.
function sendToImdb(){
  const {name,items,id}=exportSelection(),selection=$('exportList').value;
  const ratings=$('shareScores').checked;
  const films=items.map(item=>byKey.get(item.key));
  if(films.some(f=>!f))throw Error('Some films are unavailable. A backup preserves every entry.');
  const storageKey='imdb-progress-'+(id?'list-'+id:selection);
  const keys=new Set(items.map(item=>item.key));
  const done=new Set(readList(storageKey).filter(key=>keys.has(key)));
  const address=f=>imdbId.test(f.id)?'https://www.imdb.com/title/'+f.id+'/':
    'https://www.imdb.com/find/?s=tt&q='+encodeURIComponent(f.t+' '+f.year);
  transferFrame('Add to IMDb','<section id="imdbSteps">'+
    '<h3>'+esc(name)+'</h3><div class="imdbLinks">'+
    '<a href="https://www.imdb.com/profile/lists" target="_blank" rel="noopener noreferrer">Your IMDb lists ↗</a>'+
    '<a href="https://www.imdb.com/list/create" target="_blank" rel="noopener noreferrer">Create a list ↗</a></div>'+
    '<p>Open each film on IMDb or copy its title into the list editor. Check it off here once you’ve added it.</p>'+
    '<div id="imdbQueue"><div id="queueTitle"></div><div class="queueActions"><button id="queueCopy">Copy title</button><button id="queueDone">Added · Copy next</button></div></div>'+
    '<div class="imdbStatus"><strong id="imdbProgress" role="status"></strong><button id="nextTitle">Next unchecked</button></div>'+
    '<ol id="imdbRows"></ol><div id="imdbPaging"><button id="imdbPrev">Previous</button><span id="imdbRange"></span><button id="imdbNext">Next</button></div>'+
    '<div role="status" id="exportStatus"></div><textarea id="copyFallback" aria-label="Text to copy" readonly hidden></textarea>'+
    '<details id="imdbCompare"><summary>Check against an existing IMDb list</summary>'+
    '<form><p>Paste a public IMDb list URL to check one page via Jina Reader. For a private list, paste movie links to compare locally.</p>'+
    '<textarea aria-label="IMDb list URL or title links" id="compareUrl" rows="2" required placeholder="https://www.imdb.com/list/ls…"></textarea>'+
    '<button id="compareList">Check matches</button> <button type="button" hidden id="compareNext">Check next page</button></form>'+
    '<p id="compareStatus" role="status"></p><button hidden id="confirmMatches"></button></details>'+
    '<button id="clearChecks">Reset checklist</button></section>');
  $('transferBack').onclick=()=>{
    transferHome('','export',transferDraft);
    $('exportList').value=selection;
    $('exportList').onchange();
    $('shareScores').checked=ratings;
    $('copyImdb').focus({preventScroll:true});
  };
  const rows=$('imdbRows'),pageSize=30;
  let start=0,reset=false;
  let cursor=0;
  function queue(){
    cursor=films.findIndex(f=>!done.has(f.key));
    $('imdbQueue').hidden=cursor===-1;
    if(cursor===-1)return;
    const f=films[cursor];
    $('queueTitle').textContent=(cursor+1)+'. '+f.t+' ('+f.year+')';
    $('queueDone').textContent=done.size===items.length-1?'Mark added':'Added · Copy next';
  }
  function copyQueued(){
    if(cursor<0)return;
    const f=films[cursor];
    return copyOutput(f.t,'Copied '+f.t+' ('+f.year+').');
  }
  $('queueCopy').onclick=copyQueued;
  $('queueDone').onclick=()=>{
    if(cursor<0)return;
    done.add(films[cursor].key);
    status(true);resume(false);
    if(cursor>=0)copyQueued();
    else{$('exportStatus').textContent='Checklist complete.';$('copyFallback').hidden=true}
  };
  function status(save=false){
    queue();
    if(save&&!put(storageKey,[...done]))$('transferError').textContent='Progress could not be saved on this device.';
    $('imdbProgress').textContent=done.size+' of '+items.length+' checked';
    $('exportStatus').textContent='';
    $('copyFallback').hidden=true;
    $('nextTitle').disabled=done.size===items.length;
    $('clearChecks').hidden=!done.size;
    $('clearChecks').textContent='Reset checklist';
    reset=false;
  }
  function draw(){
    const limit=Math.min(items.length,start+pageSize);
    rows.start=start+1;
    rows.innerHTML=films.slice(start,limit).map((f,i)=>{
      const n=start+i,known=imdbId.test(f.id);
      return '<li><div><input type="checkbox" data-added="'+n+'" aria-label="Added '+esc(f.t)+' on IMDb" '+(done.has(f.key)?'checked':'')+'>'+
        '<a target="_blank" rel="noopener noreferrer" href="'+esc(address(f))+'">'+esc(f.t)+' <small>('+esc(f.year)+')'+(known?'':' · Search')+' ↗</small></a>'+
        '<button data-copy-film="'+n+'" aria-label="Copy '+(known?'IMDb ID':'title')+' for '+esc(f.t)+'">'+(known?'Copy ID':'Copy title')+'</button></div></li>';
    }).join('');
    rows.scrollTop=0;
    $('imdbPaging').hidden=items.length<=pageSize;
    $('imdbRange').textContent=(start+1)+'–'+limit+' of '+items.length;
    $('imdbPrev').disabled=!start;
    $('imdbNext').disabled=limit>=items.length;
  }
  function resume(focus){
    const index=Math.max(0,items.findIndex(item=>!done.has(item.key)));
    start=Math.floor(index/pageSize)*pageSize;
    draw();
    const target=rows.children[index-start];
    rows.scrollTop=target.offsetTop;
    if(focus)target.querySelector('a').focus({preventScroll:true});
  }
  $('imdbNext').onclick=()=>{start+=pageSize;draw()};
  $('imdbPrev').onclick=()=>{start-=pageSize;draw()};
  $('nextTitle').onclick=()=>resume(true);
  rows.onchange=e=>{
    const item=items[e.target.dataset.added];
    if(!item)return;
    if(e.target.checked)done.add(item.key);else done.delete(item.key);
    status(true);
  };
  rows.onclick=e=>{
    const b=e.target.closest('[data-copy-film]');
    if(!b)return;
    const f=films[b.dataset.copyFilm];
    copyOutput(imdbId.test(f.id)?f.id:f.t,'Copied for '+f.t+'.');
  };
  $('clearChecks').onclick=()=>{
    if(!reset){reset=true;$('clearChecks').textContent='Confirm reset';return}
    done.clear();status(true);resume(false);
  };
  status();resume(false);

  // Match by IMDb title ID only. Only the normalized public list URL leaves
  // the browser, and a match is a suggestion until the user accepts it.
  const field=$('compareUrl'),message=$('compareStatus'),submit=$('compareList');
  const next=$('compareNext'),confirm=$('confirmMatches');
  let matches=new Set(),nextPage,controller;
  function clearCompare(){
    matches.clear();message.textContent='';confirm.hidden=next.hidden=true;nextPage=null;
  }
  field.oninput=clearCompare;
  const cancel=()=>controller?.abort();
  async function compare(another=false){
    if(submit.disabled)return;
    if(!another)clearCompare();
    const text=field.value.trim(),page=another?nextPage:pastedPage(text);
    if(page&&page.name!=='IMDb'){message.textContent='Use an IMDb list or IMDb movie links.';return}
    controller=new AbortController();
    const timer=setTimeout(cancel,15000),dialog=$('detail');
    dialog.addEventListener('close',cancel);
    submit.disabled=next.disabled=confirm.disabled=field.readOnly=true;
    message.textContent='Checking IMDb IDs…';
    try{
      const data=page?await readPublicPage(page,controller.signal):{rows:movieLinks(text)};
      if(!field.isConnected||!dialog.open)return;
      const ids=new Set(data.rows.map(r=>r.imdb).filter(Boolean));
      if(!ids.size)throw Error('Paste a public IMDb list URL or links to the films on IMDb.');
      for(const f of films)if(ids.has(f.id)&&!done.has(f.key))matches.add(f.key);
      nextPage=data.more?.page;
      next.hidden=!nextPage;
      message.textContent=matches.size+' unchecked '+(matches.size===1?'film matches':'films match')+' the links read so far.';
      confirm.hidden=!matches.size;
      confirm.textContent='Check off '+amount(matches.size);
    }catch(e){message.textContent=page?'Couldn’t read the page. Paste the IMDb movie links instead.':e.message}
    finally{
      clearTimeout(timer);dialog.removeEventListener('close',cancel);
      submit.disabled=next.disabled=confirm.disabled=field.readOnly=false;
    }
  }
  submit.form.onsubmit=e=>{e.preventDefault();compare()};
  next.onclick=()=>compare(true);
  confirm.onclick=()=>{
    for(const key of matches)done.add(key);
    matches.clear();confirm.hidden=true;message.textContent='Matched films checked off.';
    status(true);resume(false);
  };
}
function titleLines(items,ratings){
  return items.map(({key,rating},i)=>{
    const f=byKey.get(key);
    if(!f)throw Error('Some titles are missing from the catalog. Use a backup to keep all entries.');
    return (i+1)+'. '+f.t+' ('+f.year+')'+(ratings&&rating?' · '+rating+'/10':'');
  }).join('\n');
}
function transferHome(shared='',tab='import',draft=''){
  transferDraft=shared||draft;
  const tabs={import:'Import',export:'Export',backup:'Backup'};
  const titles={import:'Import movies',export:'Export a list',backup:'Back up & restore'};
  transferFrame(titles[tab],
    '<div class="transferTabs" role="group" aria-label="List tools">'+Object.entries(tabs).map(([id,label])=>
      '<button type="button" data-transfer="'+id+'" aria-controls="'+id+'Pane">'+label+'</button>').join('')+'</div>'+
    '<section id="importPane"><form id="linkForm">'+
      '<label for="importUrl">List URL or movie titles</label>'+
      '<textarea rows="3" id="importUrl" required spellcheck="false" autocapitalize="off" placeholder="Paste an IMDb, Letterboxd or shared list link&#10;or enter one movie per line"></textarea>'+
      '<p class="fine" id="pasteHint"></p>'+
      '<button id="previewUrl" class="primary">Preview import</button><div id="linkStatus" role="status"></div></form>'+
      '<details class="pasteHelp"><summary>Private lists and other formats</summary><p class="fine">Select and copy the movies from a private list. Paste them above as links or titles with years, like The Matrix (1999). IMDb, Letterboxd and TMDB movie links work here.</p>'+
      '<label>Import CSV, Letterboxd ZIP or Trakt JSON<input type="file" id="importFile" accept=".json,.csv,.zip,.tsv"></label></details></section>'+
    '<section id="exportPane" hidden><label>List<select id="exportList">'+
      collections.map((l,i)=>'<option value="'+i+'" '+(l.id===activeId?'selected':'')+'>'+esc(l.name)+' · '+l.items.length+'</option>').join('')+
      '<option value="watch">Watchlist · '+saved.size+'</option><option value="watched">Watched · '+seen.size+'</option></select></label>'+
      '<label class="alsoSeen" id="ratingOption"><input id="shareScores" type="checkbox"> Include ratings in shared links and text</label>'+
      '<div class="exportRow shareActions"><button class="primary" id="shareLink">Copy list link</button><button id="copyTitles">Copy as text</button></div>'+
      '<p class="fine" id="shareHint"></p>'+
      '<div class="exportRow services"><button id="copyImdb">Add to IMDb</button><button id="letterboxd">Export to Letterboxd</button></div>'+
      '<div role="status" id="exportStatus"></div><textarea id="copyFallback" aria-label="Text to copy" readonly hidden></textarea>'+
      '<section id="letterboxdTools" hidden><h3>Letterboxd</h3><p class="fine">Download the CSV, then choose Import in the Letterboxd list editor. The file follows your ranking.</p>'+
      '<label class="alsoSeen" id="lbNotes"><input type="checkbox" id="includeNotes"> Include reviews as list notes</label>'+
      '<div class="exportRow"><button id="saveLetterboxd">Download CSV</button><a href="https://letterboxd.com/list/new/" rel="noopener noreferrer" target="_blank">New list ↗</a></div></section>'+
      '<details id="fileTools"><summary>Download a spreadsheet</summary>'+
      '<div class="csvRow"><select id="csvStyle" aria-label="CSV format"><option value="exact">Full CSV</option><option value="letterboxd">Letterboxd ratings CSV</option><option value="imdb">IMDb-style CSV</option></select>'+
      '<button id="exportCsv">Download CSV</button></div><p class="fine" id="formatHint"></p></details></section>'+
    '<section id="backupPane" hidden><p>Save a private copy of everything in this browser, including ranks, ratings and reviews.</p>'+
      '<ul class="summary"><li>Lists <b>'+collections.length+'</b></li><li>Watchlist <b>'+amount(saved.size)+'</b></li><li>Watched <b>'+amount(seen.size)+'</b></li></ul>'+
      '<button class="primary" id="backup">Download backup</button>'+
      '<label>Restore a backup<input type="file" id="restoreFile" accept=".json"></label>'+
      '<p class="fine">You can review changes first. Existing lists and reviews stay intact.</p></section>'+
    '<div id="reading" role="status"></div>',false);
  const field=$('importUrl'),error=$('transferError'),input=$('importFile'),csv=$('exportCsv');
  const picker=$('exportList'),ratings=$('shareScores'),share=$('shareLink'),imdb=$('copyImdb'),plain=$('copyTitles');
  function chooseTab(key){
    tab=key;
    $('dt').textContent=titles[key];
    for(const button of $('inside').querySelectorAll('[data-transfer]')){
      const chosen=button.dataset.transfer===key;
      button.setAttribute('aria-pressed',chosen);
      $(button.dataset.transfer+'Pane').hidden=!chosen;
    }
    error.textContent='';
    $('detail').scrollTop=0;
  }
  for(const button of $('inside').querySelectorAll('[data-transfer]'))button.onclick=()=>chooseTab(button.dataset.transfer);
  function describePaste(){
    const text=field.value.trim(),page=pastedPage(text);
    error.textContent='';
    $('previewUrl').disabled=!text;
    $('pasteHint').textContent=page?'Preview sends this public '+page.name+' URL to Jina Reader. For a private list, paste the movies instead.':
      pastedTable(text)?'Spreadsheet detected. Order, ratings and reviews stay on this device.':
      text?'Matched on this device. Review before saving.':'Include the year for remakes. You can also paste spreadsheet rows.';
  }
  $('linkForm').onsubmit=e=>{e.preventDefault();previewLink()};
  field.value=transferDraft;
  field.oninput=describePaste;
  field.onpaste=e=>{
    const html=e.clipboardData?.getData('text/html');
    const plainText=e.clipboardData?.getData('text/plain')?.trim();
    if(plainText&&plainText!==html&&(pastedTable(plainText)||movieLinks(plainText).length||pastedPage(plainText)||plainText.includes('#list=')))return;
    if(field.readOnly||!html||html.length>4000000)return;
    const links=[...new Set([...html.matchAll(/\bhref=["'](https?:\/\/[^"']+)["']/gi)].map(m=>m[1]).filter(href=>movieLinks(href).length))];
    if(!links.length)return;
    e.preventDefault();
    field.setRangeText(links.join('\n'),field.selectionStart,field.selectionEnd,'end');
    describePaste();
  };
  field.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&(e.metaKey||e.ctrlKey||pastedPage(field.value.trim())||field.value.includes('#list='))){
      e.preventDefault();previewLink();
    }
  };
  describePaste();
  if(inList())picker.value=String(collections.indexOf(currentList()));
  else if(view==='watch'||view==='watched')picker.value=view;
  else if(!collections.length&&!saved.size&&seen.size)picker.value='watched';
  function resetOutput(){
    $('copyFallback').hidden=$('letterboxdTools').hidden=true;
    $('letterboxd').setAttribute('aria-expanded','false');
    $('exportStatus').textContent='';
  }
  const lb=$('letterboxd');
  lb.setAttribute('aria-controls','letterboxdTools');
  lb.onclick=()=>{
    const show=$('letterboxdTools').hidden;
    resetOutput();
    $('letterboxdTools').hidden=!show;
    lb.setAttribute('aria-expanded',show);
    if(show)$('letterboxdTools').scrollIntoView({block:'nearest'});
  };
  ratings.onchange=resetOutput;
  picker.onchange=()=>{
    resetOutput();
    ratings.checked=false;
    const {items}=exportSelection();
    $('ratingOption').hidden=!items.some(r=>r.rating);
    $('shareHint').textContent=items.length?'Anyone with the link can see the list name and order. Copied lists exclude reviews.':'Choose a list that contains movies.';
    $('includeNotes').checked=false;
    $('lbNotes').hidden=!items.some(r=>r.review);
    share.disabled=imdb.disabled=lb.disabled=plain.disabled=csv.disabled=!items.length;
  };
  picker.onchange();
  for(const b of [share,imdb,plain,csv,$('saveLetterboxd')])b.onclick=async()=>{
    const {name,items}=exportSelection(),status=$('exportStatus');
    if(b!==$('saveLetterboxd'))resetOutput();
    else status.textContent='';
    try{
      if(b===share)return await copyOutput(shareUrl(name,items,ratings.checked),'Link copied for '+name+'.');
      if(items.some(item=>!byKey.has(item.key))){
        status.textContent='Looking up films…';
        await ensureWorldwide();
        if(!b.isConnected||!$('detail').open||status.textContent!=='Looking up films…')return;
        status.textContent='';
      }
      if(b===plain)return await copyOutput(titleLines(items,ratings.checked),amount(items.length)+' copied in order.');
      if(b===imdb)return sendToImdb();
      if(b===$('saveLetterboxd')){
        const notes=$('includeNotes').checked;
        const ranked=items.map(({key,review})=>({key,review:notes?review:''}));
        downloadFile(name+' - Letterboxd.csv',listCsv(ranked,'letterboxd'),'text/csv;charset=utf-8');
        status.textContent=amount(items.length)+' exported in list order.';
        return;
      }
      downloadFile(name+'.csv',listCsv(items,$('csvStyle').value),'text/csv;charset=utf-8');
    }catch(e){status.textContent=e.message}
  };
  $('backup').onclick=()=>downloadFile('movie-lists-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(makeBackup(),null,2),'application/json');
  $('csvStyle').onchange=()=>{
    $('formatHint').textContent=$('csvStyle').value==='exact'?'Includes exact half-star ratings, IDs and reviews.':
      $('csvStyle').value==='letterboxd'?'Includes reviews and ratings rounded to whole points out of 10.':
      'For spreadsheets. Includes reviews and whole-number ratings. Use Add to IMDb for actual list entries.';
  };
  $('csvStyle').onchange();
  for(const filePicker of [input,$('restoreFile')])filePicker.onchange=async()=>{
    const file=filePicker.files[0];
    if(!file)return;
    filePicker.disabled=true;
    error.textContent='';
    transferDraft='';
    $('reading').textContent='Checking matches…';
    try{
      const zip=/\.zip$/i.test(file.name);
      if(file.size>(zip?64:24)*1024*1024)throw Error('Choose a smaller file or split it into several CSVs.');
      const content=zip?await file.arrayBuffer():await file.text();
      if(filePicker!==input&&(zip||JSON.parse(content)?.format!=='movie-lists'))throw Error('Choose a full backup saved by this site.');
      await ensureWorldwide();
      if(filePicker.isConnected&&$('detail').open&&!filePicker.closest('section').hidden)zip?chooseArchive(content):parseTransfer(content,file.name);
    }catch(e){
      if(filePicker.isConnected)error.textContent=e instanceof SyntaxError||e instanceof RangeError?'Could not read this file. Check the format and try again.':e.message;
    }finally{
      filePicker.disabled=false;filePicker.value='';
      if(filePicker.isConnected)$('reading').textContent='';
    }
  };
  chooseTab(tab);
  if(shared)previewLink();
  else if(tab==='import')field.focus({preventScroll:true});
}
