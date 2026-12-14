"""Resolve the dated Marquee list against public poster metadata.
The source files are processed in a temporary directory. We retain only the
public film identifiers and artwork references for titles on the calendar.
"""
import csv, json, re, unicodedata, pathlib, tempfile, zipfile, io, shutil, time
from collections import defaultdict
import requests
from concurrent.futures import ThreadPoolExecutor

out=pathlib.Path('data')
out.mkdir(exist_ok=True)
read=lambda f: json.loads(pathlib.Path(f).read_text())
def save(name,data):
    (out/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
def key(s):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',s.lower().replace('&',' and ')).encode('ascii','ignore').decode())
def names(s):
    if not s:return set()
    return {key(s),key(re.sub('^(?:a|the|an) ','',s,flags=re.I))}-{''}
calendar=read('calendar.json')
wanted=defaultdict(set)
for i,m in enumerate(calendar):
    for n in names(m['t'])|names(m.get('alt')):
        wanted[n].add(i)
cand=defaultdict(list)
stats={}
def tmdb():
    url='https://www.kaggle.com/api/v1/datasets/download/asaniczka/tmdb-movies-dataset-2023-930k-movies'
    with requests.get(url,stream=True,timeout=80) as r, tempfile.TemporaryFile() as f:
        r.raise_for_status()
        for part in r.iter_content(1024*1024):f.write(part)
        stats['tmdb_size']=f.tell()
        z=zipfile.ZipFile(f)
        fp=io.TextIOWrapper(z.open(next(x for x in z.namelist() if x.endswith('.csv'))),encoding='utf-8-sig',errors='replace')
        reader=csv.DictReader(fp)
        stats['columns']=reader.fieldnames
        csv.field_size_limit(5000000)
        for row in reader:
            if row.get('adult','').lower()=='true' or not row.get('release_date'):continue
            ix=set()
            for n in names(row['title'])|names(row.get('original_title')):
                if n in wanted:ix.update(wanted[n])
            if not ix:continue
            year=int(row['release_date'][:4])
            votes=int(float(row['vote_count'] or 0))
            dur=int(float(row['runtime'] or 0))
            for i in ix:
                m=calendar[i]
                if m.get('y') and abs(m['y']-year)>1:continue
                if not m.get('y'):
                    if m['k']=='Reissue' and year>=2026:continue
                    if m['k']=='Carryover' and not int(m['d'][:4])-4<=year<=2025:continue
                    if m['k'] not in ['Reissue','Carryover'] and not 2023<=year<=2026:continue
                if 0<dur<45:continue
                if row.get('poster_path') and m.get('p') and row['poster_path'].strip('/')==m['p']:match=20
                else:match=0
                if m.get('y')==year:match+=5
                if key(row['title']) in [key(m['t']),key(m.get('alt',''))]:match+=4
                if votes>10:match+=2
                if votes>100:match+=1
                if dur>=65:match+=2
                if year==int(m['d'][:4]):match+=2
                if year==int(m['d'][:4])-1:match+=1
                cand[i].append((match,votes,{k:v for k,v in dict(id=row['imdb_id'],p=(row['poster_path'] or '').strip('/'),year=year,tm=row['id'],runtime=dur,genre=row.get('genres'),title=row['title']).items() if v}))
try:tmdb()
except Exception as e:stats['tmdb_error']=str(e).split('?')[0][:110]
print(stats)
matched={}
for i,lst in cand.items():
    m=calendar[i]
    lst.sort(key=lambda c:c[:2],reverse=True)
    score,votes,obj=lst[0]
    if len(lst)>1 and lst[1][0]>=score-1 and votes<5*max(1,lst[1][1]):continue
    if len(key(m['t']))<5 and votes<3 and score<10:continue
    if not m.get('y') and score<6 and votes<5:continue
    if not m.get('y') and obj['year']<2025 and m['k'] not in ['Reissue','Carryover'] and votes<2:continue
    matched[m['t']]=obj
stats['matched']=len(matched)
print(stats)
save('matches.json',matched)
save('counts.json',stats)
def rating(obj):
    id=obj.get('id')
    if not id or not re.fullmatch(r'tt\d+',id):return
    try:
        r=requests.get('https://v3-cinemeta.strem.io/meta/movie/'+id+'.json',timeout=8)
        if r.ok:
            m=r.json()['meta']
            if m.get('imdbRating') and 0<float(m['imdbRating'])<=10:obj['i']=float(m['imdbRating'])
            if m.get('director'):obj['a']=m['director'][0] if isinstance(m['director'],list) else m['director']
        time.sleep(.45)
    except (KeyError,ValueError,requests.RequestException,IndexError,TypeError):
        return
with ThreadPoolExecutor(5) as pool:
    list(pool.map(rating,[o for t,o in matched.items() if not next(m.get('i') for m in calendar if m['t']==t)]))
stats['extra_ratings']=sum(1 for m in matched.values() if 'i' in m)
save('matches.json',matched)
save('counts.json',stats)
