"""Cross-check bilingual, script-free local observation links against the shipped walk modules."""
import argparse
import json
import os
import subprocess
from pathlib import Path
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import urlopen
from lxml import html

ROOT = Path(__file__).resolve().parents[2]


def read(url):
    with urlopen(url, timeout=20) as response:
        return response.read().decode('utf-8')


def audit(origin):
    register = html.fromstring(read(origin + '/monastery/earth/sites/DG-28/campus?lang=en&q=DG-28&region=asia'))
    result = []
    pending=[(entry.get('href'),'register') for entry in register.xpath('//*[@data-building-record]//a[@href]')
             if any(key.startswith('data-') and key.endswith('-walk') for key in entry.attrib)]
    seen=set()
    while pending:
        href,kind=pending.pop(0)
        path=urljoin(origin,href)
        route_id=urlsplit(path).path
        if route_id in seen:continue
        seen.add(route_id)
        route=html.fromstring(read(path))
        for related in route.xpath('//*[@data-related-walk]/@href'):
            pending.append((urljoin(path,related),'optional'))
        script = read(urljoin(origin, route.xpath('//*[@id="walk-geometry"]/@src')[0]))
        start = script.rindex(',[{"id":', 0, script.rindex(',function walkTerrain(')) + 1
        stops, _ = json.JSONDecoder().raw_decode(script[start:])
        by_id = {s['id']:s for s in stops}
        links = route.xpath('//*[@data-direct-observation]')
        assert len(links) == len(stops), path
        for link in links:
            href = urljoin(origin, link.get('href'))
            stop_id = parse_qs(urlsplit(href).query)['note'][0]
            spec = by_id[stop_id]
            titles, sources = [], None
            for index, lang in [(1,'en'),(0,'zh')]:
                doc = html.fromstring(read(href))
                card = doc.get_element_by_id('observation-title')
                title = card.xpath('./h2')[0].text_content()
                assert title == spec['name'][index] and card.xpath('./p')[0].text_content() == spec['note'][index]
                titles.append(title)
                reference = doc.get_element_by_id('evidence')
                sources = reference.xpath('.//a/@href')
                assert sources and len(reference.xpath('./p')) >= 2
                back = card.xpath('./a[@data-return-stop]/@href')[0]
                target = urlsplit(back)
                query = parse_qs(target.query)
                assert target.path == urlsplit(path).path and target.fragment == 'stop-' + stop_id
                assert query['lang']==[lang] and query['q']==['DG-28'] and query['region']==['asia']
                state = html.fromstring(read(urljoin(origin,back)))
                assert state.get_element_by_id(target.fragment) is not None
                href = urljoin(origin, card.xpath('./a[@data-observation-language]/@href')[0])
                assert parse_qs(urlsplit(href).query)['note']==[stop_id]
            result.append({'route':urlsplit(path).path,'entry':kind,'stop':stop_id,'bounds':spec['bounds'],
                           'title':titles,'sources':sources})
    assert len({row['route'] for row in result}) >= 9
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,text=True,stdout=subprocess.PIPE,
                          env={**os.environ,'HOST':'127.0.0.1','PORT':'0'}) as server:
        try:
            result=audit('http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc)
            args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
            print(len(result),'local observations in',len({r['route'] for r in result}),'local walks')
        finally:
            server.terminate()
