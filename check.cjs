'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
global.window={};
require('./films.js');
for(const part of fs.readdirSync('catalog').filter(n=>/^scores\d+\.js$/.test(n)))require('./catalog/'+part);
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

const vm=require('node:vm');
for(const name of ['merge.js','lists.js','app.js','finish.js','transfer.js','navigation.js','catalog/front.js'])new vm.Script(fs.readFileSync(name,'utf8'));
const page=fs.readFileSync('index.html','utf8');
const parts=fs.readdirSync('catalog').filter(f=>/^films\d+\.js$/.test(f)).sort();
assert.equal(parts.length,19);
for(const file of parts){
  assert(page.includes('src="catalog/'+file+'"'));
  require('./catalog/'+file);
}
const catalog=require('./merge.js')(films,window.CATALOG,window.GENRES);
const years=new Set(catalog.map(f=>f.year));
const keys=new Set();
for(const f of catalog){
  assert(f.key&&f.t&&!keys.has(f.key),f.t);
  keys.add(f.key);
  assert.equal(catalog[f.n],f);
  assert.equal(new Date(f.d+'T00:00:00Z').toISOString().slice(0,10),f.d);
  assert(f.gross>=0&&f.pop>=0&&f.top>=0&&f.top<=10);
  assert(!f.id||/^tt\d+$/.test(f.id));
  assert(!f.p||/^https:\/\//.test(f.p)||/^[a-zA-Z0-9]+\.jpg$/.test(f.p),f.t);
}
assert.equal(catalog.length,67267);
assert.equal(years.size,141);
for(let year=1887;year<=2026;year++)assert(years.has(String(year)));
for(const f of films)assert(keys.has(f.t),f.t);
assert.equal(catalog.filter(f=>f.us).length,films.length);
assert.equal(catalog.find(f=>f.id==='tt0167260').year,'2003');
assert(new Set(catalog.filter(f=>f.t==='Avatar').map(f=>f.key)).size>=2);
console.log({catalog:catalog.length,years:years.size,storageKeys:keys.size});
require('./catalog/american.js');
const american=window.AMERICAN_KEYS;
assert.equal(american.size,31564);
for(const key of american)assert(keys.has(key),key);
assert(american.has('The Odyssey'));
assert(american.has('tt0111161'));
assert(!american.has(catalog.find(f=>f.t==='Ne Zha 2').key));
assert(page.includes('src="start.js?')&&page.indexOf('start.js')<page.indexOf('finish.js'));
assert(!page.includes('id="decade"'));
require('./build-start.cjs').verify();
assert(page.includes('<template id="catalogFiles">'));
console.log({american:american.size});

let rtCount=0,mcCount=0;
for(const f of catalog){
  for(const k of ['r','m'])if(f[k]!=null)assert(Number.isInteger(f[k])&&f[k]>=0&&f[k]<=100);
  if(f.r!=null)rtCount++;
  if(f.m!=null)mcCount++;
}
assert.equal(rtCount,23264);assert.equal(mcCount,10557);
assert.equal(catalog.find(f=>f.id==='tt0111161').m,82);
assert.equal(catalog.find(f=>f.id==='tt0068646').r,97);
console.log({rtCount,mcCount});

// The opening table is tied to catalog ordinals. Catch reordering or a
// changed title key before its opening can end up on another movie.
require('./catalog/openings.js');
const openings=new Map();
for(const [date,ids] of Object.entries(window.US_OPENINGS)){
  assert.equal(new Date(date).toISOString().slice(0,10),date);
  for(const n of ids){
    assert(catalog[n]&&!openings.has(n));
    if(date.startsWith('2026'))assert(['Wide','Limited'].includes(catalog[n].k)&&catalog[n].us===date);
    openings.set(n,date);
  }
}
assert.equal(openings.size,9705);
const fingerprint=[...openings.keys()].sort((a,b)=>a-b).map(n=>n+':'+catalog[n].key).join('\n');
assert.equal(require('node:crypto').createHash('sha256').update(fingerprint).digest('hex'),'9ca37a2a5b033c05fc51d22d92e70794d8dfa909630e2e246dbf1c738aa83eb2');
for(const [id,date] of Object.entries({tt0088763:'1985-07-03',tt0137523:'1999-10-15',tt0120737:'2001-12-19',tt0167261:'2002-12-18',tt0167260:'2003-12-17',tt12042730:'2026-03-20'})){
  assert.equal(openings.get(catalog.find(f=>f.id===id).n),date);
}
console.log('Checked '+openings.size+' distinct US theatrical openings');
