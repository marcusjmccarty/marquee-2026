'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://local.test/',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window,d=w.document;
w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false};
const q=s=>d.querySelector(s),click=s=>{assert(q(s),s);q(s).click()};
const run=source=>vm.runInContext(source,dom.getInternalVMContext());
const script=node=>run(fs.readFileSync(node.getAttribute('src').split('?')[0],'utf8'));
for(const el of d.querySelectorAll('script[src]')){
  if(el.getAttribute('src').startsWith('finish.js'))for(const part of q('#catalogFiles').content.querySelectorAll('script'))script(part);
  script(el);
}
run(fs.readFileSync('transfer.js','utf8'));
const imdb='Position,Const,Description,Title,Year,IMDb Rating,Your Rating,Title Type\r\n'+
 '2,tt0068646,"A ""classic"", yes\r\nindeed",The Godfather,1972,9.2,8,Movie\r\n'+
 '1,tt0111161,Loved it,The Shawshank Redemption,1994,9.3,9,Movie\r\n'+
 '3,tt0111161,Duplicate,Shawshank,1994,9.3,7,Movie\r\n'+
 '4,tt90000001234,,<img onerror=fail()>,1901,9.9,,Movie\r\n'+
 '5,tt0068646,,Another,1972,10,,TV Series\r\n';
const lb='Letterboxd list export v7\r\nDate,Name,Tags,URL,Description\r\n2026-01-10,"Memories, Vol. 2",,,\r\n\r\nPosition,Name,Year,URL,Description\r\n1,The Matrix,1999,,Love this';
const match=text=>w.matchFilms(w.parseFilmCsv(text));
assert.equal(w.matchFilms([{imdb:'tt0068646'},{imdb:'tt0111161'}]).items.length,2);
assert.equal(run('transferIndex'),undefined,'Known IMDb IDs should not build title or ID indexes');
const a=match(imdb);
assert.equal(a.items.length,2);assert.equal(a.items[0].rating,9);assert.equal(a.items[1].review,'A "classic", yes\r\nindeed');
assert.equal(a.skips.length,2);assert.equal(a.duplicates,1);
assert.equal(match('Const,Title,Year,IMDb Rating\ntt0068646,The Godfather,1972,9.2').items[0].rating,0);
assert.equal(match('Date,Name,Year,Letterboxd URI,Rating,Review\n,The Matrix,1999,,4.5,"<em>Great!</em>"').items[0].rating,9);
assert.equal(match('tmdbID;Title;Release Date;Personal Rating\n603;The Matrix;1999-01-01;9.5').items[0].rating,9.5);
assert.equal(w.matchFilms(w.parseTrakt([{movie:{title:'The Matrix',ids:{imdb:'tt0133093'}},rating:7}])).items[0].rating,7);
assert.equal(match(lb).items[0].review,'Love this');
assert.equal(match('Title,Year,Rating\nThe Matrix,1999,4.5').items[0].rating,9);
assert.equal(match('Name,Year,Rating,Letterboxd URI\nThe Matrix,1999,broken,').invalid,1);
assert.equal(match(w.listCsv([{...a.items[0],review:'=1+1'}],'exact')).items[0].review,'=1+1');
assert.equal(match('Title,Year\nThe Matrix,2000\nUnknown,2026\nThe Matrix,').items.length,0);
assert.equal(match('Title,Year,imdbID,tmdbID\nThe Matrix,1999,tt0068646,603').items.length,0);
assert.throws(()=>w.parseFilmCsv('Title,Year\n"x,2001'));
assert.throws(()=>w.parseFilmCsv('profile,tag\nname,film'));
const precise=[{...a.items[1],rating:8.5}];
assert.deepEqual(JSON.stringify(match(w.listCsv(precise,'exact')).items),JSON.stringify(precise));
for(const style of ['imdb','letterboxd'])assert.equal(match(w.listCsv(precise,style)).items[0].rating,9);
assert(w.csvField('=1+1').includes("'="));
assert.equal(q('.film .scores').textContent.includes('82'),true);
click('.open');assert(q('.ratings a[href*="metacritic.com"]').textContent.includes('82'));click('#close');
click('#listToggle');click('#transferLists');assert(q('#importFile'));assert(q('#backup'));assert(q('#exportCsv'));
w.parseTransfer(imdb,'Ranks.csv');assert(!q('.transfer img'));assert.equal(w.makeBackup().lists.length,0);
assert(!q('#alsoSeen').checked);click('#confirmImport');assert.equal(w.makeBackup().lists[0].items.length,2);
w.parseTransfer(lb,'movie-list.csv');assert.equal(q('#listName').value,'Memories, Vol. 2');click('#confirmImport');
assert.equal(q('.title').textContent,'The Matrix');
w.parseTransfer('Name,Year,Letterboxd URI\nThe Matrix,1999,','watched.csv');assert.equal(q('#importTo').value,'watched');click('#confirmImport');
assert.equal(w.makeBackup().seen.length,1);
w.parseTransfer(imdb,'watchlist.csv');q('#importTo').value='watch';click('#confirmImport');assert.equal(w.makeBackup().watch.length,2);
const before=JSON.stringify(w.makeBackup()),backup=JSON.parse(before);
w.parseTransfer(before,'backup.json');assert(!q('#confirmImport'));click('#close');
assert.equal(w.makeBackup().lists.length,2);
backup.lists[0].items[0].rating=7.5;
backup.lists[0].items[0].review='Revised <b>review</b>';
backup.seen.push(a.items[1].key);
const plan=w.planRestore(backup);assert.equal(plan.lists.length,1);assert(plan.lists[0].name.endsWith('(2)'));
w.previewRestore(plan);
const originalSet=w.Storage.prototype.setItem;
w.Storage.prototype.setItem=function(key,val){if(key==='marquee26-lists')throw Error('quota');originalSet.call(this,key,val)};
click('#confirmImport');assert(q('#transferError').textContent.includes('storage'));
assert.equal(w.makeBackup().seen.length,1);assert.equal(JSON.parse(w.localStorage.getItem('marquee26-seen')).length,1);
w.Storage.prototype.setItem=originalSet;click('#confirmImport');
assert.equal(w.makeBackup().seen.length,2);assert.equal(w.makeBackup().lists.length,3);
assert.equal(w.makeBackup().lists[0].items[0].rating,7.5);
assert.equal(w.planRestore(backup).lists.length,0);
assert.throws(()=>w.planRestore({...backup,lists:[{name:'x',items:[{rating:7.2,review:'x',key:a.items[0].key}]}]}));
click('#settings');click('#openTransfer');assert(q('#importFile'));click('#close');
w.parseTransfer(imdb,'Import as watched.csv');click('#alsoSeen');click('#confirmImport');
assert(w.makeBackup().seen.includes(a.items[0].key));
console.log('CSV, Trakt, ratings, matching, safe previews, restore, collision and quota tests OK');
w.close();
