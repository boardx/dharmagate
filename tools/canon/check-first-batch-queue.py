"""Replay exact offline first-batch XML through the existing development SQLite intake."""
import json
from pathlib import Path
import sqlite3
import sys
from bounded_intake import Intake

source_dir, admissions_file = map(Path, sys.argv[1:])
pins = json.loads(admissions_file.read_text())['pins']
by_url = {p['sourceURL']: p for p in pins}
reads = []
def fetch(url, **limits):
    p = by_url[url]
    reads.append(p['unit'])
    return 200, {}, (source_dir / (p['unit']+'.xml')).read_bytes()

with sqlite3.connect(':memory:') as db:
    queue = Intake(db, hosts=['raw.githubusercontent.com'], fetch=fetch, clock=lambda:1,
                   admit=lambda p:p == by_url.get(p['sourceURL']))
    for p in pins:
        rev=queue.enqueue(p)
        assert queue.step(p['unit'],rev)=='verified'
    original = pins[0]
    del by_url[original['sourceURL']]
    assert queue.step(original['unit'],1)=='blocked'
    unknown = {**original,'unit':'T00n9999'}
    queue.enqueue(unknown)
    assert queue.step(unknown['unit'],1)=='blocked'
    assert len(reads)==12
    print(json.dumps({'offlineOriginalsVerified':reads,'revokedOriginal':'blocked','unknownVersion':'blocked-before-read'}))
