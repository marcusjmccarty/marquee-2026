"""Collect public film index data for this non-commercial calendar."""
import json, pathlib, requests, bs4
from urllib.parse import unquote

out = pathlib.Path("data")
out.mkdir(exist_ok=True)
def fetch(url):
    r = requests.get(url, timeout=35)
    r.raise_for_status()
    return bs4.BeautifulSoup(r.content, "html.parser")

def save(name, data):
    (out/name).write_text(json.dumps(data, ensure_ascii=False, separators=(',',':'))+'\n')

def charts():
    films = {}
    for chart in ['imdb','letterboxd','metacritic','rottenTomatoes','domestic']:
        try:
            doc = fetch('https://filmdraft.co/charts?all=1&chart='+chart+'&season=2026')
            for img in doc.select('img[src*="tmdb.org"],img[src*="tmdb%2Eorg"]'):
                path = unquote(img["src"]).split('?')[0].split('/')[-1]
                if not path.endswith('.jpg'): continue
                parent = img.parent
                while parent and len(parent.get_text(strip=True))<8:
                    parent = parent.parent
                if not parent:continue
                texts = list(parent.stripped_strings)
                if len(texts)>28:continue
                films[path]=texts[:4]
            print(chart,len(films))
        except Exception as e:
            print(str(e))
    if films: save('posters.json',films)
    save('counts.json',{'posters':len(films)})
if __name__ == "__main__":
    charts()
