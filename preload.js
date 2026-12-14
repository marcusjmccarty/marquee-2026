// Build the first row into index.html so image requests can start before
// the main stylesheet and app script arrive. Resume with the last viewed row.
(()=>{
  if(location.protocol==='file:'||location.hash.startsWith('#list='))return;
  let files=FIRST_POSTERS;
  try{
    const key='marquee26-browsing-v1';
    const state=JSON.parse(sessionStorage.getItem(key)||localStorage.getItem(key));
    if(state){
      if(state.scope!==JSON.parse(localStorage.getItem('marquee26-scope')||'"us"'))return;
      if(history.state?.filmView&&history.state.filmView!==state.view)return;
      files=state.posters||[];
    }
  }catch{return}
  const count=innerWidth<=620?2:innerWidth<=760?3:innerWidth<=980?4:5;
  for(const file of files.slice(0,count)){
    if(!/^[a-zA-Z0-9]+\.jpg$/.test(file))continue;
    const link=document.createElement('link');
    link.rel='preload';link.as='image';link.fetchPriority='high';
    link.referrerPolicy='no-referrer';
    link.href='https://image.tmdb.org/t/p/'+(navigator.connection?.saveData?'w185':'w342')+'/'+file;
    document.head.append(link);
  }
})();
