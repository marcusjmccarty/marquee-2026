// Build the optional, compressed catalog used by the hosted site. The
// original source scripts remain the offline and older-browser fallback.
'use strict';
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
function pack(rows,group,verify=false){
  const files=[];
  const output='catalog/fast';
  if(!verify)fs.mkdirSync(output,{recursive:true});
  function encode(f){
    const fields=[f.n,f.t,f.d,f.p,f.id,f.tmdb,f.pop,f.gross,f.votes,f.i,f.a,f.runtime,f.genre,
      f.r,f.m,f.rt,f.mcSlug,f.alt];
    if(f.us)fields.push([f.key,f.k,f.us,f.art,f.live,f.landscape,f.b]);
    while(fields.at(-1)==null)fields.pop();
    return fields;
  }
  function save(batch){
    const json=JSON.stringify(batch);
    const name=group+'-'+createHash('sha256').update(json).digest('hex').slice(0,12)+'.bin';
    const path=output+'/'+name;
    const bytes=zlib.gzipSync(json,{level:9});
    if(bytes.length>340000){
      const mid=Math.floor(batch.length/2);
      save(batch.slice(0,mid));save(batch.slice(mid));
      return;
    }
    if(verify)assert(zlib.gunzipSync(fs.readFileSync(path)).toString()===json,'Rebuild '+path);
    else fs.writeFileSync(path,bytes);
    files.push(name);
  }
  const size=group==='us'?2850:3300;
  for(let i=0;i<rows.length;i+=size)save(rows.slice(i,i+size).map(encode));
  const bytes=files.reduce((n,name)=>n+fs.statSync(output+'/'+name).size,0);
  console.log(group,rows.length,'films in',files.length,'packets,',bytes,'bytes');
  return files;
}
module.exports=pack;
