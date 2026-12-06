"""Inventory versioned publisher metadata without reading or fetching any text objects."""
import argparse
import csv
import json
from pathlib import Path
import re
import subprocess

def export(tree, admissions, output):
    pins = admissions['pins']
    commit = admissions['commit']
    if not re.fullmatch('[0-9a-f]{40}', commit) or any(pin['version'] != commit for pin in pins):
        raise ValueError('Inconsistent edition commit')
    selected = {pin['unit']: pin for pin in pins}
    listing = subprocess.check_output(['git', '-C', str(tree), 'ls-tree', '-r', '-z', commit])
    counts = {}
    found = set()
    with output.open('w', encoding='utf-8', newline='') as sink:
        rows = csv.writer(sink)
        rows.writerow(['edition','source_commit','path','publisher_git_blob','status'])
        for entry in listing.split(b'\0'):
            if not entry:
                continue
            meta, name = entry.decode().split('\t',1)
            mode, kind, blob = meta.split()
            match = re.fullmatch(r'([A-Z]{1,3})/(\1\d{2,3})/(\2n[\w.-]+)\.xml',name)
            if not match or kind != 'blob' or mode != '100644':
                continue
            collection, _, unit = match.groups()
            state = 'metadata-only-pending-edition-and-use-review'
            if unit in selected:
                pin = selected[unit]
                if not pin['sourceURL'].endswith('/'+commit+'/'+name) or pin.get('gitBlob') != blob:
                    raise ValueError('Selected edition does not match upstream Git object')
                found.add(unit)
                state = 'selected-noncommercial-intact-original'
            elif collection in {'Y','TX','LC','YP'}:
                state = 'metadata-only-excluded-from-general-cc-grant'
            counts[state] = counts.get(state,0)+1
            rows.writerow([unit,commit,name,blob,state])
    if found != set(selected):
        raise ValueError('Upstream edition missing')
    return counts

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('metadata_git',type=Path)
    parser.add_argument('admissions',type=Path)
    parser.add_argument('csv',type=Path)
    args=parser.parse_args()
    print(json.dumps(export(args.metadata_git,json.loads(args.admissions.read_text()),args.csv),sort_keys=True))
