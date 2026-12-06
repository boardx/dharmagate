"""Reconcile EARTH R11–R19 development receipts against a frozen ledger and local artifacts."""
import argparse
import csv
from datetime import date, datetime, timezone
import hashlib
import json
from pathlib import Path
import re

EXPECTED = [f'EARTH-{r}.{s:02d}' for r in range(11,20) for s in range(1,11)]
# Partial records may cite the original requirement without naming a local counterpart.
SUPPLEMENTS = {
    '11.10': ['tools/cloud-practice/test_directory_history.py', 'earth-11.07-r64/gate-room.log'],
    '12.02': ['earth-12.02-r66/integrated-intersections.json'],
    '12.10': ['tools/cloud-practice/test_directory_history.py'],
    '13.10': ['directory-register-r56/register.json'],
    '14.09': ['apps/web/test/earth-steward.test.mjs','tools/cloud-practice/steward-visibility-matrix.cjs'],
    '15.10': ['tools/cloud-practice/steward-queue-browser.cjs','steward-language-r54/earth29-08-final-browser.log'],
    '16.01': ['earth-16.01-r68/development.json'],
    '18.07': ['walk-index-r58/source-fingerprints.json','tools/cloud-practice/test_first_visit.py'],
    '18.10': ['walk-index-r58/index.json'],
    '19.05': ['earth-19.05-r68/48-final.json'],
    '19.10': ['capacity-r53/earth19-10-browser.json'],
}
REFERENCE=re.compile(r'[\w./-]+\.(?:mjs|cjs|py|json|log|csv|zip|png)(?![\w/])',re.ASCII)

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def reconcile(ledger, repo, shared, as_of):
    roots={'repository':repo.resolve(),'shared':shared.resolve()}
    sources={}
    rows={}
    with ledger.open(encoding='utf-8-sig',newline='') as stream:
        reader=csv.DictReader(stream)
        for row in reader:
            key=row['清单编号']
            if key not in EXPECTED:continue
            if key in rows:raise ValueError(f'Duplicate identifier {key}')
            basis=row['整项完成证据']
            locators=[]
            references=list(REFERENCE.findall(basis+' '+row['云端开发进展']))+SUPPLEMENTS.get(key[6:],[])
            for name in dict.fromkeys(references):
                relative=name.removeprefix('/workspace/shared/')
                choices=[('shared',shared/relative)] if name.startswith('/workspace/shared/') else [
                    ('repository',repo/name),('repository',repo/'tools/cloud-practice/baselines'/name),
                    ('repository',repo/'tools/cloud-practice'/name),('shared',shared/'downloads'/name)]
                for origin,path in choices:
                    path=path.resolve()
                    if not path.is_relative_to(roots[origin]) or not path.is_file():continue
                    locator=f'{origin}/{path.relative_to(roots[origin])}'
                    if locator not in locators:locators.append(locator)
                    if locator not in sources:
                        sources[locator]={'sha256':sha(path),'bytes':path.stat().st_size,
                            'kind':'implementation-or-test' if path.suffix in ('.py','.mjs','.cjs') else 'archived-artifact'}
                    break
            if not locators:raise ValueError(f'{key}: no local evidence located')
            if not row['云端开发进展'] or not row['原清单验收标准']:raise ValueError(f'{key}: missing finding or criterion')
            if row['开发计数状态']!='整项开发完成' and not row['待接条件']:raise ValueError(f'{key}: missing dependency')
            rows[key]={'id':key,'asOfUtc':as_of,'ledgerLineEnd':reader.line_num,
                'criterion':row['原清单验收标准'],'developmentStatus':row['开发计数状态'],'finding':row['云端开发进展'],
                'dependency':row['待接条件'],'recordedBasis':basis,'locators':locators}
    if set(rows)!=set(EXPECTED):raise ValueError(f'Missing identifiers: {sorted(set(EXPECTED)-set(rows))}')
    return {'scope':'R11–R19 isolated development; formal acceptance is paused','asOfUtc':as_of,
        'ledger':{'name':ledger.name,'sha256':sha(ledger)},'rows':[rows[k] for k in EXPECTED],'sourceFiles':sources}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for key in ('ledger','repo','shared','output'):parser.add_argument(key,type=Path)
    parser.add_argument('--as-of',type=date.fromisoformat,default=datetime.now(timezone.utc).date())
    args=parser.parse_args()
    args.output.write_text(json.dumps(reconcile(args.ledger,args.repo,args.shared,args.as_of.isoformat()),
                                      ensure_ascii=False,indent=2)+'\n')
