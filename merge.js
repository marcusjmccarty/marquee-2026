// Use identifiers for the shared catalog so remakes have independent state.
// The original calendar has one entry per title. Preserve its keys to migrate
// watchlists created by the 2026 edition without sending them off-device.
function* catalogBatches(original,parts,genres){
  const byId=new Map(),films=[],masks=new Map();
  const needed=new Set(original.map(f=>f.id));
  needed.add('tt28228084');
  function genreNames(mask){
    if(!masks.has(mask))masks.set(mask,genres.filter((g,i)=>mask&(1<<i)).join(', '));
    return masks.get(mask);
  }
  const topScore=(i,count)=>i?(i*count+6.5*25000)/(count+25000):0;
  const append=(fields,row)=>{
    const [tmdb,t,d,p,id,pop,gross,runtime,mask,director,score,votes,alt]=row||[];
    const f=fields||{};
    const special=f.k==='Reissue'||f.k==='Carryover';
    if(fields){
      f.us=f.d;
      f.key=f.t;
      if(special&&d)f.d=d;
      if(f.k==='Reissue'&&t&&f.t!==t){f.alt=f.t;f.t=t}
    }else{
      f.t=t; f.d=d;
      f.id=id?'tt'+id:null;
      f.key=f.id||'tmdb:'+tmdb;
    }
    const extra=f.id&&window.CRITICS?.[f.id];
    if(extra){
      f.r??=extra[0]??null;
      f.m??=extra[1]??null;
      if(!f.rt&&extra[2])f.rt=extra[2];
      if(extra[3])f.mcSlug=extra[3];
    }
    f.n=films.length;
    f.tmdb=tmdb;
    f.alt=f.alt||alt;
    f.p=f.p||(p?p+'.jpg':null);
    f.art=!!(f.art||p||(!fields&&f.id));
    f.a=f.a||director;
    f.runtime=f.runtime||(runtime?runtime+' min':null);
    f.genre=(f.genre||genreNames(mask)).replace('Sci-Fi','Science Fiction').replace('N/A','');
    f.i=f.i??(score?score/10:null);
    f.pop=pop||0;
    f.gross=gross||0;
    f.votes=votes||0;
    f.top=topScore(f.i,f.votes);
    f.year=f.d.slice(0,4);
    f.soon=f.d>'2026-12-13';
    films.push(f);
  };
  for(const part of parts)for(const row of part){
    if(row[4]&&needed.has('tt'+row[4]))byId.set('tt'+row[4],row);
  }
  const used=new Set();
  for(const entry of original){
    const f={...entry};
    if(f.t==='King')f.id='tt28228084';
    const row=byId.get(f.id);
    if(row)used.add(row);
    append(f,row);
  }
  yield;
  for(const part of parts){
    for(const row of part)if(!used.has(row))append(null,row);
    yield;
  }
  return films;
}
function buildCatalog(original,parts,genres){
  const batches=catalogBatches(original,parts,genres);
  let step;
  do{step=batches.next()}while(!step.done);
  return step.value;
}
if(typeof module!=='undefined')module.exports=buildCatalog;
