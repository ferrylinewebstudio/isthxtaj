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
    return 'Latest upload', 'Watch the newest upload from isthxtaj?.'.replace('?.','?')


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

if __name__ == '__main__':
    for url in [YT,SC+'/tracks','https://itunes.apple.com/lookup?id=1854192834&entity=song&limit=200&sort=recent&country=us','https://music.apple.com/us/playlist/produced-by-isthxtaj/pl.u-AkAm82bcE26AD4']:
        try: print(url,youtube() if url==YT else len(get(url)))
        except Exception as exc: print(url,exc)
