"""Build the R21-R30 development handoff from the sole ledger and pinned local evidence."""
import argparse
from collections import Counter
import csv
from datetime import date, datetime, timezone
from hashlib import sha256
import json
import re
from pathlib import Path

EVIDENCE = {
    21: ['five-tracks-r52/DG-71-intro-walk-touch.json','five-tracks-r52/DG-71-intro-walk-desktop.json'],
    22: ['earth-walk-motion-r29.json','earth-walk-ground-r30.json'],
    23: ['earth-nalanda-component-evidence-r39.json','earth-nalanda-quality-r47/summary.json'],
    24: ['earth-nalanda-register-r48.json','nalanda-route-r61/rechecked-desktop.json','nalanda-route-r61/rechecked-touch.json'],
    25: ['earth-25.01-r66/field-inventory.json','six-routes-r62/integrated-sources.json'],
    26: ['ten-index-r59/index.json','five-sources-r60/field-routes.json'],
    27: ['four-party-r62/integrated-comparison.json'],
    28: ['earth-28.10-r66/review.json'],
    29: ['earth-29.09-r69/integrated.json','directory-register-r56/sites.csv'],
    30: ['earth-30.01-r68/phase-summary.json','earth-19.05-r68/48-final.json'],
}
B='tools/cloud-practice/baselines/'

def build(ledger, repo, as_of):
    with ledger.open(encoding='utf-8-sig',newline='') as stream:
        rows=list(csv.DictReader(stream))
    pins={}
    def read(path):
        raw=(repo/path).read_bytes()
        pins[path]=sha256(raw).hexdigest()
        return raw
    rounds=[]
    for number,paths in EVIDENCE.items():
        group=[r for r in rows if r['清单编号'].startswith(f'EARTH-{number}.')]
        expected=[f'EARTH-{number}.{i:02d}' for i in range(1,11)]
        if sorted(r['清单编号'] for r in group)!=expected:raise ValueError(f'Incomplete or duplicated R{number} ledger')
        group.sort(key=lambda r:r['清单编号'])
        items=[]
        for r in group:
            owner=r['原清单负责人']
            if not owner or not r['云端开发进展'] or not r['开发计数状态']:raise ValueError(r['清单编号'])
            pending=r['开发计数状态']!='整项开发完成'
            if pending and not r['待接条件']:raise ValueError(f"Missing dependency for {r['清单编号']}")
            items.append({'id':r['清单编号'],'owner':owner,'developmentStatus':r['开发计数状态'],
                          'finding':r['云端开发进展'],'dependency':r['待接条件'],'ledgerEvidence':r['整项完成证据'],
                          'originalTitle':r['名称及原状态'],'originalFormalStatus':r['原清单正式验收状态']})
        locators=[B+p for p in paths]
        for path in locators:read(path)
        rounds.append({'round':number,'developmentCounts':dict(Counter(x['developmentStatus'] for x in items)),
                       'owners':sorted({x['owner'] for x in items}),'evidence':locators,'items':items,
                       'releaseStatus':'正式验收及发布暂停；未核对该轮正式域名、部署版本与候选内容的对应关系。'})
    index=json.loads(read(B+'ten-index-r59/index.json'))
    catalog={r['编号']:r for r in csv.DictReader(read(B+'directory-register-r56/sites.csv').decode('utf-8-sig').splitlines())}
    if len(index)!=10:raise ValueError('Expected ten named stations')
    stations=[]
    for key,entry in index.items():
        row=catalog[key];rec=entry['R57-plus-26.06'];path=B+'ten-index-r59/'+rec['record'];read(path)
        stations.append({'id':key,'zh':row['中文名'],'en':row['英文名'],'route':row['已核对的路由'],
                         'hasWalkInRecordedVersion':rec['hasWalk'],'record':path})
    register=json.loads(read(B+'earth-nalanda-register-r48.json'))['languages']['zh']['records']
    # Preserve the precision class for each feature and any limits on upper structures.
    nalanda=[{k:r[k] for k in ('id','map','upperAndAccess','planReferences')} for r in register]
    cap_path='apps/web/src/earth/capacity-evidence.json'
    cap=json.loads(read(cap_path))
    measurement=cap['roomMeasurement']
    ref=B+measurement['sourceReport'];read(ref)
    if pins[ref]!=measurement['sourceReportSha256']:raise ValueError('Capacity report fingerprint mismatch')
    origin_doc='tools/evidence-search/README.md'
    origin_match=re.search(r'The production origin remains `(https://[^/`]+)`',read(origin_doc).decode())
    if not origin_match:raise ValueError('Recorded production origin missing')
    origin=origin_match[1]
    paths=['/monastery/earth','/preview/globe','/monastery/earth/sites/DG-28']
    return {'asOfUtc':as_of,'ledger':{'name':ledger.name,'sha256':sha256(ledger.read_bytes()).hexdigest()},
            'rounds':rounds,'tenStations':stations,'nalanda':{'register':nalanda,
            'accuracyCounts':dict(Counter(x['map'] for x in nalanda)),'surveyToleranceMetres':None},
            'capacity':{'scope':cap['scope'],'archivedLocalRuns':measurement['runs'],
            'productionCapacity':cap['productionCapacity'],'source':cap_path,'rawLocalMeasurement':ref},
            'formalLinks':{'recordedOrigin':origin,'originReference':origin_doc,'confirmedDeployedUrls':[],
                           'referenceUrls':[origin+path for path in paths],
            'note':'地址用仓内记载的正式主机名与本地路由拼成，供定位。缺少各轮同版部署证明，本轮未访问线上。'},
            'sourceSha256':pins}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for field in ('ledger','repo','output'):parser.add_argument(field,type=Path)
    parser.add_argument('--as-of',type=date.fromisoformat,default=datetime.now(timezone.utc).date())
    a=parser.parse_args()
    a.output.write_text(json.dumps(build(a.ledger,a.repo,a.as_of.isoformat()),ensure_ascii=False,indent=2)+'\n')
