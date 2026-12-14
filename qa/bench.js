const report=document.querySelector('#report'),frame=document.querySelector('#frame');
let rows=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function test(version){
 report.textContent='Measuring '+version+'…';
 const iframe=document.createElement('iframe');iframe.src=version+'.html?v=16';frame.replaceChildren(iframe);
 await new Promise(resolve=>iframe.onload=resolve);
 const w=iframe.contentWindow,run=code=>w.eval(code),data={version};
 await w.document.fonts.ready;
 await w.catalogReady;
 const paint=()=>new Promise(resolve=>w.requestAnimationFrame(()=>w.requestAnimationFrame(resolve)));
 await paint();
 data.catalogReadyMs=Math.round(w.performance.now());
 data.firstPaintMs=w.performance.getEntriesByType('paint').find(e=>e.name==='first-contentful-paint')?.startTime;
 const requests=w.performance.getEntriesByType('resource');
 data.catalogBytes=requests.filter(r=>r.name.includes('/catalog/fast/')).reduce((sum,r)=>sum+r.encodedBodySize,0);
 async function time(key,code){const t=performance.now();run(code);await paint();data[key]=Math.round(performance.now()-t)}
 await time('firstSearchMs',"$('search').value='matrix';update()");
 await time('filterMs',"clear();$('year').value='2026';$('months').value='2';$('kind').value='calendar';update()");
 await time('alphabeticalMs',"clear();$('order').value='alpha';update()");
 await time('restore1200Ms',"clear();$('order').value='top';render(false,{shown:1200,y:1})");
 data.deepElements=w.document.querySelectorAll('#main *').length;
 await time('scrollDeepMs',"window.scrollTo(0,17000)");
 data.deepPosters=w.document.querySelectorAll('#main img').length;
 await pause(100);
 await time('watchClickMs',"toggleSeen(results[200].n,false)");
 await time('searchDeepMs',"$('search').value='godfather';update()");
 await w.requestWorld();
 await time('worldAlphabeticalMs',"scope='all';clear();$('order').value='alpha';update()");
 await new Promise((resolve,reject)=>{const script=w.document.createElement('script');script.src='qa/'+version+'-transfer.js?v=16';script.onload=resolve;script.onerror=reject;w.document.head.append(script)});
 await time('match1000Ms',"matchFilms(allCatalog.slice(0,1000).map(f=>({imdb:f.id,title:f.t,year:f.year})))");
 rows.push(data);report.textContent=JSON.stringify(rows,null,2);
}
document.querySelector('#before').onclick=()=>test('before').catch(e=>report.textContent=e.stack);
document.querySelector('#after').onclick=()=>test('after').catch(e=>report.textContent=e.stack);
