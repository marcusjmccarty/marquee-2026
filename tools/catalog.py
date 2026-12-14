"""Resolve US release titles to deep links, then look up public poster metadata.
The temporary files are discarded after each run. Only use this personal
calendar non-commercially. See README for source credits and methodology.
"""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import gzip, json, os, pathlib, re, tempfile, time, unicodedata, requests
from urllib.parse import quote
out=pathlib.Path('data')
out.mkdir(exist_ok=True)
def save(name,data):
    (out/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
def read(path):
    return json.loads(pathlib.Path(path).read_text())
def key(s):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',s.lower().replace('&',' and ')).encode('ascii','ignore').decode())
def names(s):
    if not s:return set()
    return {key(s),key(re.sub('^(?:a|the|an) ','',s,flags=re.I))}-{''}
calendar=read('calendar.json')
existing=read('data/matches.json') if (out/'matches.json').exists() else {}
wanted=defaultdict(set)
for i,m in enumerate(calendar):
    for n in names(m['t'])|names(m.get('alt')):
        wanted[n].add(i)
def records(table):
    url='https://datasets.imdbws.com/title.'+table+'.tsv.gz'
    with requests.get(url,stream=True,timeout=80) as r, tempfile.TemporaryFile() as f:
        r.raise_for_status()
        for part in r.iter_content(1024*1024):f.write(part)
        f.seek(0)
        with gzip.open(f,'rt',encoding='utf8') as data:
            next(data)
            for l in data:
                yield l.rstrip('\n').split('\t')
def yearOK(m,y):
    if m.get('y'):return y==m['y']
    if m['k']=='Reissue':return y<2026
    if m['k']=='Carryover':return int(m['d'][:4])-4<=y<=int(m['d'][:4])
    return 2023<=y<=2026
def ids():
    choices=defaultdict(list)
    votes={}
    for c in records('basics'):
        if len(c)<9 or c[1] not in ('movie','tvMovie','tvSpecial','video') or c[4]=='1' or not c[5].isdigit():continue
        if c[7].isdigit() and int(c[7])<42:continue
        indices=set()
        for n in names(c[2])|names(c[3]):
            if n in wanted:indices.update(wanted[n])
        for i in indices:
            if yearOK(calendar[i],int(c[5])):
                choices[i].append((c[0],int(c[5]),c[2],c[1],c[7]))
                votes[c[0]]=0
    for id,rating,count in records('ratings'):
        if id in votes:votes[id]=int(count)
    result={}
    for i,items in choices.items():
        m=calendar[i]
        def score(item):
            id,year,name,kind,mins=item
            value=(4 if year==int(m['d'][:4]) else 3 if year==int(m['d'][:4])-1 else 0)
            if kind=='movie':value+=2
            if mins.isdigit():value+=2
            if key(name) in (key(m['t']),key(m.get('alt',''))):value+=5
            if m['k']=='Reissue' and existing.get(m['t'],{}).get('id')==id:value+=7
            return value+sum(votes[id]>=t for t in [3,30,100,300,1000,3000,10000,30000,100000,300000])
        items.sort(key=score,reverse=True)
        id,year,name,kind,mins=items[0]
        if not m.get('y') and m['k'] not in ['Reissue','Carryover'] and year<2025 and len(key(name))<10:continue
        if len(items)>1 and score(items[0])-score(items[1])<2 and not m.get('y') and len(key(m['t']))<10:continue
        if votes[id]<10 and len(key(m['t']))<6 and not m.get('y'):continue
        result[m['t']]={'id':id,'year':year,'name':name}
    return result
def fetch(path):
    try:
        resp=requests.get('https://v3-cinemeta.strem.io/'+path+'.json',timeout=9)
        if resp.ok:return resp.json()
    except (ValueError,requests.RequestException):pass
    finally:time.sleep(.55)
    return {}
def enrich(m):
    title=m['t']
    obj=links.get(title,{})
    if m.get('p') and m.get('i'):return
    if obj.get('id'):
        r=fetch('meta/movie/'+obj['id']).get('meta',{})
    else:
        rows=fetch('catalog/movie/top/search='+quote(m.get('alt',title),safe='')).get('metas',[])
        r=next((x for x in rows if (key(x.get('name','')) in (key(title),key(m.get('alt',title)))) and yearOK(m,int(str(x.get('releaseInfo') or '0000')[:4] or '0'))),{})
    if not r or not re.fullmatch('tt[0-9]+',r.get('id','')):return
    y=str(r.get('releaseInfo') or r.get('year') or '')[:4]
    obj.update({'id':r['id'],'name':r.get('name',obj.get('name'))})
    if y.isdigit():obj['year']=int(y)
    if r.get('poster','') and r['poster'].startswith('https://'):obj['poster']=r['poster']
    if r.get('imdbRating') and re.fullmatch('[0-9]+[.]?[0-9]*',str(r['imdbRating'])) and 0<float(r['imdbRating'])<=10:obj['i']=float(r['imdbRating'])
    if r.get('director'):obj['a']=r['director'][0] if isinstance(r['director'],list) else r['director']
    if r.get('runtime'):obj['runtime']=r['runtime']
    if r.get('genres'):obj['genre']=', '.join(r['genres'])
    links[title]=obj
stats={}
try:links=ids()
except Exception as e:
    stats['error']=str(e).split('?')[0][:120];links={}
stats['links']=len(links)
print(stats)
def safe(m):
    try:enrich(m)
    except Exception as e:print(m['t'],type(e).__name__)
with ThreadPoolExecutor(7) as pool:
    list(pool.map(safe,calendar))
stats.update({k:sum(1 for o in links.values() if k in o) for k in ('id','i','poster')})
save('counts.json',stats)
save('links.json',links)
