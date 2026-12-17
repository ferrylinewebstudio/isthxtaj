"""Refresh the public catalog in index.html. Keep each last good section on failure."""
import datetime
import html
import json
import re
import sys
import time
import urllib.request
from pathlib import Path
from xml.etree import ElementTree

ARTIST = 1854192834
SC = 'https://soundcloud.com/isthatreallyaj'
YT = 'https://www.youtube.com/@isthxtaj/videos'


def get(url):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; isthxtaj.com catalog updater)', 'Accept-Language':'en-US'})
            with urllib.request.urlopen(req, timeout=18) as r:
                return r.read().decode('utf8')
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def video_label(title):
    for pattern, kind, description in [
        (r'\b(music video|official video|visualizer|lyric video)\b', 'music video', 'Watch the latest music video on the main channel.'),
        (r'\b(breakdown|how i made|making of|behind the beat)\b', 'breakdown', 'See how the track came together.'),
        (r'\b(tutorial|how to|tips|walkthrough|mixing|processing)\b', 'tutorial', 'Watch the latest tutorial from the studio.')]:
        if re.search(pattern, title, re.I):
            return 'Latest ' + kind, description
    return 'Latest upload', 'Watch the latest video from the main channel.'


def youtube():
    page = get(YT)
    cid = re.search(r'"externalId":"(UC[\w-]{22})"|channel/(UC[\w-]{22})/videos|channel_id=(UC[\w-]{22})', page)
    if cid:
        channel = next(v for v in cid.groups() if v)
        try:
            xml = ElementTree.fromstring(get('https://www.youtube.com/feeds/videos.xml?channel_id='+channel))
            entries = [e for e in xml.findall('{*}entry') if '/shorts/' not in e.find('{*}link').get('href','')]
            recent = max(entries, key=lambda e:e.findtext('{*}published'))
            return recent.findtext('{*}videoId'),recent.findtext('{*}title')
        except (OSError, ValueError, ElementTree.ParseError, AttributeError) as exc:
            print('Using channel videos instead of Atom:',exc)
    # The channel Videos tab is newest-first.
    match = re.search(r'"videoRenderer"\s*:\s*\{',page)
    if not match:
        raise ValueError('YouTube returned no channel videos')
    video = json.JSONDecoder().raw_decode(page[match.end()-1:])[0]
    return video['videoId'], ''.join(r['text'] for r in video['title']['runs'])

def lookup(ids):
    url = 'https://itunes.apple.com/lookup?id='+ids+'&country=us'
    return [x for x in json.loads(get(url))['results'] if x.get('kind')=='song']


def song(x):
    tid = str(int(x['trackId']))
    return tid, dict(n=x['trackName'], a=x['artistName'],
        art=x['artworkUrl100'].replace('100x100','200x200'), src=x.get('previewUrl',''),
        url='https://music.apple.com/us/song/'+tid)


def releases():
    tracks = lookup(str(ARTIST)+'&entity=song&limit=200&sort=recent')
    today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    tracks = sorted((x for x in tracks if x['releaseDate'][:10]<=today),
                    key=lambda x:x['releaseDate'],reverse=True)
    seen = set()
    result = {}
    for x in tracks:
        key = x['trackId']
        if key not in seen:
            seen.add(key)
            tid, data = song(x)
            result[tid] = data
        if len(result)==6:
            return result
    raise ValueError('Incomplete artist listing')


def meta(page,key):
    return [html.unescape(v) for v in re.findall(r'<meta property="'+re.escape(key)+r'" content="([^"]+)"',page)]


def playlist(url):
    page = get(url)
    count = int(meta(page,'music:song_count')[0])
    ids = [int(u.split('/')[-1]) for u in meta(page,'music:song')]
    if len(ids)!=count:
        raise ValueError(f'Apple returned {len(ids)} of {count} tracks')
    data = {}
    for start in range(0,len(ids),50):
        data.update(song(x) for x in lookup(','.join(map(str,ids[start:start+50]))))
    cover = meta(page,'og:image')[0].replace('1200x630wp-60','600x600bb')
    return ids, data, cover


def soundcloud():
    # Read the profile's public web client settings on each run. Pins are already ordered.
    data=json.JSONDecoder().raw_decode(get(SC).split('window.__sc_hydration = ',1)[1])[0]
    profile={item['hydratable']:item['data'] for item in data}
    user=int(profile['user']['id'])
    client=profile['apiClient']['id']
    pins=json.loads(get(f'https://api-v2.soundcloud.com/users/{user}/spotlight?client_id={client}'))['collection']
    if not isinstance(pins,list):
        raise ValueError('Invalid SoundCloud Spotlight')
    result={}
    for pin in pins:
        url=pin['permalink_url']
        if not re.fullmatch(re.escape(SC)+r'/(?:sets/)?[\w-]+',url):
            raise ValueError('Unexpected Spotlight URL')
        slug=url[len(SC)+1:]
        art=pin.get('artwork_url') or pin['user']['avatar_url']
        result['sc-'+slug]=dict(n=pin['title'],a='isthxtaj?',art=art.replace('-large.', '-t500x500.'),url=url,src='')
    return result


def replace_one(source,pattern,value):
    changed,n=re.subn(pattern,lambda m:m[1]+value+m[2],source,count=1)
    if n!=1:
        raise ValueError('Missing template field: '+pattern)
    return changed


def feature_video(page):
    vid,title=youtube()
    if not re.fullmatch(r'[a-zA-Z0-9_-]{11}',vid) or not title.strip():
        raise ValueError('Invalid video metadata')
    label,description=video_label(title)
    text=html.escape(title)
    page=replace_one(page,r'(youtube-nocookie.com/embed/)[^"]+" title="[^"]*(" allow=)',vid+'" title="'+text)
    return replace_one(page,r'(<div class="eyebrow">)Latest [^<]+</div><h3>[^<]*</h3><p class="lead">[^<]*(</p></div>)',
                       label+'</div><h3>'+text+'</h3><p class="lead">'+description)


def feature_sc(page,tid,track):
    name=html.escape(track['n'])
    page=replace_one(page,r'(data-l="sc" data-i="0" data-id=")[^"]+(")',tid)
    page=replace_one(page,r'(data-i="0" data-id="sc-[^"]+"><img src=")[^"]+" alt="[^"]*(" loading=)',html.escape(track['art'])+'" alt="'+name+' artwork')
    page=replace_one(page,r'(class="go scp" aria-label="Play )[^"]*(")',name)
    page=replace_one(page,r'(<div class="eyebrow">Spotlight</div><h3>)[^<]*(</h3><p class="lead">Tap to listen)',name)
    return replace_one(page,r'(<a class="btn sm" href="https://soundcloud.com/isthatreallyaj/)[^"]+(")',tid[3:])


def run():
    path=Path('index.html')
    page=path.read_text()
    old=page.split('const DB=',1)[1].split('\n',1)[0]
    raw,order=old[:-1].rsplit(',LISTS=',1)
    db,lists=json.loads(raw),json.loads(order)
    failed=[]
    for source in ['latest','produced','mixed','sc','youtube']:
        try:
            if source=='youtube':
                page=feature_video(page)
            elif source in ('mixed','produced'):
                url=re.search('https://music.apple.com/us/playlist/'+source+'[^"]+',page)[0]
                ids,items,cover=playlist(url)
                if not all(str(i) in items or str(i) in db for i in ids):
                    raise ValueError('Missing song metadata')
                page=replace_one(page,'(<a class="pc" href="'+re.escape(url)+'"[^>]*><img src=")[^"]*(")',html.escape(cover))
                db.update(items)
                lists[source]=ids
            elif source=='latest':
                items=releases()
                db.update(items)
                lists[source]=list(map(int,items))
            else:
                items=soundcloud()
                if items:
                    first=next(iter(items))
                    page=feature_sc(page,first,items[first])
                db.update(items)
                lists[source]=list(items)
            print('Updated',source,len(lists.get(source,[])) if source!='youtube' else '')
        except Exception as exc:
            failed.append(source)
            print('::warning::Retaining previous',source,'listing:',str(exc)[:200])
    db={str(i):db[str(i)] for ids in lists.values() for i in ids}
    for key,t in db.items():
        if key.startswith('sc-'):
            match=next((i for i,v in db.items() if not key.startswith('sc-sets/') and i.isdigit() and v['a'].casefold()=='isthxtaj?' and v['n'].casefold()==t['n'].casefold()),None)
            t['apple']=match
            t['src']=db[match]['src'] if match else ''
    def encode(obj):
        return json.dumps(obj,sort_keys=True).replace('<',r'\u003c')
    page=page.replace('const DB='+old,'const DB='+encode(db)+',LISTS='+encode(lists)+';')
    path.write_text(page)
    if failed:
        print('Unchanged sources:',', '.join(failed))
    if len(failed)==5:
        sys.exit(1)


if __name__=='__main__':
    run()
