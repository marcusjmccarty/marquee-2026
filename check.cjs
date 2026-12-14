'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
global.window={};
require('./films.js');
const films=window.FILMS;
const ids=new Set(),titles=new Set(),months=new Set();
const categories=new Set(['Wide','Limited','Reissue','Event','Carryover']);
const scores={i:0,r:0,m:0};
let full=0,artwork=0,upcoming=0,previous='',carryovers=0;
for(const m of films){
  assert(m.t && !titles.has(m.t),m.t);
  titles.add(m.t);
  assert(categories.has(m.k),m.t);
  assert.equal(new Date(m.d+'T00:00:00Z').toISOString().slice(0,10),m.d);
  assert(m.d>=previous,m.t);
  previous=m.d;
  if(m.k==='Carryover'){assert(m.d<'2026-01-01');carryovers++}
  else {assert(m.d.startsWith('2026-'));months.add(m.d.slice(5,7))}
  if(m.d>'2026-12-13') upcoming++;
  if(m.art)artwork++;
  if(m.id){assert(/^tt\d+$/.test(m.id)&&!ids.has(m.id),m.t);ids.add(m.id)}
  if(m.p)assert(/^https:\/\//.test(m.p)||/^[a-zA-Z0-9]+\.jpg$/.test(m.p),m.t);
  for(const k in scores){
    if(m[k]==null)continue;
    assert(Number.isFinite(m[k])&&m[k]>=0&&m[k]<=(k==='i'?10:100),m.t);
    if(k!=='i')assert(Number.isInteger(m[k]));
    scores[k]++;
  }
  if(m.i!=null&&m.r!=null&&m.m!=null)full++;
}
assert.equal(months.size,12);
for(const file of ['app.js','style.css','index.html','mark.svg'])assert(fs.statSync(file).size);
new (require('node:vm').Script)(fs.readFileSync('app.js','utf8'));
console.log({listings:films.length,artwork,carryovers,upcoming,scores,full});
