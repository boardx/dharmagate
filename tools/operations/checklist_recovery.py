"""Check, snapshot and restore the private development receipt with its 437-row flat source export."""
import argparse
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import tempfile
import zipfile

ID_DIGEST = '7c4bd527a2675699b7f71332a2821de443bfa447faf58d641cad5c0a965788a7'
SOURCE_COLUMNS = {
    'id': '清单编号', 'title': '名称及原状态', '本轮开发线': '工作线', '迭代': '轮次',
    '负责人': '原清单负责人', '上级': '上级编号', '阻塞': '原清单阻塞',
    '正式验收': '原清单正式验收状态', '下一步': '原清单下一步', '验收标准': '原清单验收标准',
}
OPTIONAL_SOURCE = {'上级', '阻塞', '正式验收'}
DEVELOPMENT = {'云端开发进展', '待接条件', '开发计数状态', '整项完成证据'}
CROSSWALK = 'verified-artifact-crosswalk.json'
FILES = ('source-export.json', 'development-receipt.csv')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def unique_json(pairs):
    record = {}
    for key, value in pairs:
        if key in record:
            raise ValueError('duplicate JSON property')
        record[key] = value
    return record


def index(rows, column):
    result = {}
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get(column), str):
            raise ValueError('invalid record identifier')
        key = row[column]
        if key in result:
            raise ValueError('duplicate record identifier')
        result[key] = row
    if len(result) != 437 or digest('\n'.join(sorted(result)).encode()) != ID_DIGEST:
        raise ValueError('expected the complete fixed set of 437 original identifiers')
    return result


def match_artifact_references(original, references):
    # A reference can corroborate an existing row without recording the source chat or its text.
    matches = set()
    for identifier, expected, filename in references:
        if identifier not in original or not re.fullmatch('[0-9a-f]{64}', expected):
            raise ValueError('invalid checklist artifact reference')
        checksum = hashlib.sha256()
        try:
            with Path(filename).open('rb') as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                    checksum.update(chunk)
        except OSError:
            raise ValueError(f'{identifier}: reference artifact unavailable') from None
        actual = checksum.hexdigest()
        if actual != expected:
            raise ValueError(f'{identifier}: artifact differs from reference')
        matches.add((identifier, expected))
    return [{'id': identifier, 'sha256': checksum} for identifier, checksum in sorted(matches)]


def reconcile(source, receipt, references=(), *, include_matches=False):
    exported = json.loads(source.decode('utf-8-sig'), object_pairs_hook=unique_json)
    if not isinstance(exported, list):
        raise ValueError('expected a flat source export')
    original = index(exported, 'id')
    reader = csv.DictReader(io.StringIO(receipt.decode('utf-8-sig'), newline=''), strict=True)
    columns = reader.fieldnames or []
    if len(columns) != len(set(columns)) or not (set(SOURCE_COLUMNS.values()) | DEVELOPMENT) <= set(columns):
        raise ValueError('missing or repeated receipt columns')
    rows = index(reader, '清单编号')
    complete = 0
    original_ids = {f'DG-{i:03d}' for i in range(1, 46)}
    site_ids = {f'site:DG-{i:02d}' for i in range(1, 82)}
    groups = {name: {'rows': 0, 'developmentComplete': 0} for name in ('original45', 'sites81')}
    rounds = {}
    for key, prior in original.items():
        row = rows[key]
        if None in row or None in row.values():
            raise ValueError(f'{key}: inconsistent CSV row width')
        for field, column in SOURCE_COLUMNS.items():
            value = prior.get(field, '' if field in OPTIONAL_SOURCE else None)
            if not isinstance(value, str) or row[column] != value:
                raise ValueError(f'{key}: source field differs from receipt ({column})')
        if row['开发计数状态'] not in {'整项开发完成', '整项完成待核'}:
            raise ValueError(f'{key}: unrecognized development status')
        if not row['云端开发进展'].strip():
            raise ValueError(f'{key}: missing development progress')
        done = row['开发计数状态'] == '整项开发完成'
        totals = [rounds.setdefault(row['轮次'], {'rows': 0, 'developmentComplete': 0})]
        if key in original_ids:
            totals.append(groups['original45'])
        if key in site_ids:
            totals.append(groups['sites81'])
        for bucket in totals:
            bucket['rows'] += 1
            bucket['developmentComplete'] += int(done)
        if done:
            if not row['整项完成证据'].strip():
                raise ValueError(f'{key}: missing development completion evidence')
            complete += 1
    report = {'rows': len(rows), 'developmentComplete': complete, 'idSetSHA256': ID_DIGEST,
            'sourceExportSHA256': digest(source), 'receiptSHA256': digest(receipt),
            'sessionUniverseConfirmed': False, 'rounds': rounds, 'subsets': groups}
    if references:
        matches = match_artifact_references(original, references)
        report['artifactCrosscheck'] = {'referencedRows': len({entry['id'] for entry in matches}),
                                      'distinctMatches': len(matches), 'sessionUniverseConfirmed': False}
        if include_matches:
            report['snapshotReferences'] = matches
    return report


def snapshot(source, receipt, output, references=(), *, keep_crosswalk=False):
    if keep_crosswalk and not references:
        raise ValueError('retaining verified references requires at least one artifact reference')
    report = reconcile(source, receipt, references, include_matches=keep_crosswalk)
    # Publish only after the zip has closed. A concurrent writer cannot replace an existing snapshot.
    with tempfile.NamedTemporaryFile(dir=output.parent) as staging:
        with zipfile.ZipFile(staging, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
            for name, data in zip(FILES, (source, receipt)):
                archive.writestr(name, data)
            if keep_crosswalk:
                archive.writestr(CROSSWALK, json.dumps(report['snapshotReferences']).encode())
        staging.flush()
        staging.seek(0)
        report['bundleSHA256'] = digest(staging.read())
        os.link(staging.name, output)
    return report


def restore(bundle, expected, destination, references=()):
    if not re.fullmatch('[0-9a-f]{64}', expected) or digest(bundle) != expected:
        raise ValueError('bundle does not match supplied SHA-256')
    with zipfile.ZipFile(io.BytesIO(bundle)) as archive:
        names = (*FILES, CROSSWALK) if CROSSWALK in archive.namelist() else FILES
        if sorted(archive.namelist()) != sorted(names):
            raise ValueError('unexpected bundle members')
        contents = [archive.read(name) for name in names]
    report = reconcile(*contents[:2], references=references)
    if CROSSWALK in names:
        matches = json.loads(contents[2], object_pairs_hook=unique_json)
        ids = {row['id'] for row in json.loads(contents[0].decode('utf-8-sig'))}
        if not isinstance(matches, list) or not matches:
            raise ValueError('invalid saved artifact crosswalk')
        pairs = set()
        for entry in matches:
            if (not isinstance(entry, dict) or set(entry) != {'id', 'sha256'}
                    or not isinstance(entry['id'], str) or entry['id'] not in ids
                    or not isinstance(entry['sha256'], str) or not re.fullmatch('[0-9a-f]{64}', entry['sha256'])):
                raise ValueError('invalid saved artifact crosswalk entry')
            pairs.add((entry['id'], entry['sha256']))
        if len(pairs) != len(matches):
            raise ValueError('duplicate saved artifact crosswalk entry')
        report['snapshotReferences'] = matches
    destination.mkdir(mode=0o700)
    created = []
    try:
        for name, data in zip(names, contents):
            target = destination / name
            with target.open('xb') as stream:
                created.append(target)
                stream.write(data)
    except BaseException:
        for target in created:
            target.unlink(missing_ok=True)
        destination.rmdir()
        raise
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest='action', required=True)
    check = subs.add_parser('check', help='compare original fields by ID without changing files')
    save = subs.add_parser('snapshot', help='save the exact two input files to a new private bundle')
    for command in (check, save):
        command.add_argument('source_export', type=Path)
        command.add_argument('receipt', type=Path)
    save.add_argument('output', type=Path)
    save.add_argument('--keep-verified-crosswalk', action='store_true',
                      help='include only verified row IDs and digests in the private bundle for the next session')
    load = subs.add_parser('restore', help='verify a trusted digest and restore both files in a new directory')
    load.add_argument('bundle', type=Path)
    load.add_argument('sha256')
    load.add_argument('destination', type=Path)
    for command in (check, save, load):
        command.add_argument('--artifact-reference', nargs=3, metavar=('ID','EXPECTED_SHA256','LOCAL_FILE'),
                             action='append', default=[], help='cross-check a cited artifact without copying its content into the receipt or backup')
    args = parser.parse_args()
    try:
        if args.action == 'restore':
            report = restore(args.bundle.read_bytes(), args.sha256, args.destination, args.artifact_reference)
        else:
            source, receipt = args.source_export.read_bytes(), args.receipt.read_bytes()
            report = snapshot(source, receipt, args.output, args.artifact_reference,
                              keep_crosswalk=args.keep_verified_crosswalk) if args.action == 'snapshot' else reconcile(source, receipt, args.artifact_reference)
    except (ValueError, OSError, csv.Error, zipfile.BadZipFile) as error:
        parser.exit(1, f'{error}\n')
    print(json.dumps(report, sort_keys=True))


if __name__ == '__main__':
    main()
