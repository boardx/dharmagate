"""Offline OCR and revisioned proofreading of a licensed, hash-pinned catalogue frame.

Run with --help. The output database is private local editorial material.
"""
import argparse
import csv
import difflib
import hashlib
import io
import json
import math
import re
import sqlite3
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

CATALOGUE = Path(__file__).resolve().parents[2] / "apps/web/data/originals-catalogue.json"


def encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def utc():
    return datetime.now(timezone.utc).isoformat()


def frame_source(catalogue, edition_id, frame_id):
    editions = [edition for edition in catalogue if edition['id'] == edition_id]
    if len(editions) != 1:
        raise ValueError('edition missing or ambiguous')
    edition = editions[0]
    frames = [(index, frame) for index, frame in enumerate(edition['frames'], 1) if frame['id'] == frame_id]
    if len(frames) != 1:
        raise ValueError('frame missing or ambiguous')
    page, frame = frames[0]
    volumes = [v for v in edition['volumes'] if v['startPage'] <= page <= v['endPage']]
    if len(volumes) != 1 or not re.fullmatch(r'[a-f0-9]{64}', frame['sha256']):
        raise ValueError('missing sequence or invalid frame pin')
    return {'edition': edition_id, 'frame': frame_id, 'page': page, 'volume': volumes[0]['id'],
            'version': edition['versionLabel'], 'sourceUrl': edition['sourceUrl'],
            'attribution': edition['attribution'], 'licenseUrl': edition['licenseUrl'],
            'sourceImageUrl': frame['sourceImageUrl'], 'frameLabel': frame['label'],
            'sha256': frame['sha256'], 'bytes': frame['bytes']}


def permission(path, source):
    return check_permission(json.loads(path.read_text()), source)


def check_permission(grant, source):
    for key in ('edition', 'frame', 'sha256', 'sourceUrl', 'licenseUrl'):
        if grant.get(key) != source[key]:
            raise ValueError('permission does not cover current source: ' + key)
    if (grant.get('allowOfflineOcr') is not True or
            not isinstance(grant.get('revision'), str) or not grant['revision'].strip()):
        raise ValueError('current offline OCR derivative permission required')
    return grant


def model_files(lang, psm):
    if not re.fullmatch(r'[A-Za-z0-9_]+(?:\+[A-Za-z0-9_]+)*', lang):
        raise ValueError('invalid Tesseract language selection')
    listing = subprocess.check_output(['tesseract', '--list-langs'], text=True, timeout=15).splitlines()
    location = re.search(r'"(.+)"', listing[0]) if listing else None
    if not location:
        raise ValueError('cannot locate active Tesseract language models')
    names = set(lang.split('+'))
    if psm in (0, 1, 12):
        names.add('osd')
    missing = names.difference(listing[1:])
    if missing:
        raise ValueError('missing Tesseract language model(s): ' + ', '.join(sorted(missing)))
    return {name: Path(location[1]) / (name + '.traineddata') for name in sorted(names)}


def model_hashes(files):
    return {name: digest(path.read_bytes()) for name, path in files.items()}


def recognize(data, lang, psm):
    with tempfile.TemporaryDirectory() as folder:
        target = Path(folder) / 'ocr'
        start = time.monotonic()
        result = subprocess.run(['tesseract', 'stdin', str(target), '-l', lang, '--psm', str(psm),
                                 '-c', 'tessedit_create_txt=1', '-c', 'tessedit_create_tsv=1'],
                                input=data, capture_output=True, timeout=120)
        seconds = time.monotonic() - start
        if result.returncode:
            raise ValueError('Tesseract OCR failed: ' + result.stderr.decode(errors='replace')[-400:])
        words = []
        for row in csv.DictReader(io.StringIO(target.with_suffix('.tsv').read_text()), delimiter='\t', quoting=csv.QUOTE_NONE):
            if row['page_num'] != '1':
                raise ValueError('multi-page OCR input cannot be assigned to one catalogue frame')
            if row['level'] == '5' and row['text'].strip():
                words.append({'text': row['text'], 'confidence': float(row['conf']),
                              'box': [int(row[key]) for key in ('left', 'top', 'width', 'height')]})
        return target.with_suffix('.txt').read_text(), words, seconds


def edit_distance(original, reference):
    """Unit-cost character edit distance, using a bit vector per reference character."""
    if not reference:
        return len(original)
    masks = {}
    for index, char in enumerate(reference):
        masks[char] = masks.get(char, 0) | (1 << index)
    positive, negative, score = ~0, 0, len(reference)
    last = 1 << (len(reference) - 1)
    for char in original:
        equal = masks.get(char, 0)
        vertical = equal | negative
        horizontal = (((equal & positive) + positive) ^ positive) | equal
        inc = negative | ~(horizontal | positive)
        dec = positive & horizontal
        score += bool(inc & last) - bool(dec & last)
        inc = (inc << 1) | 1
        positive = (dec << 1) | ~(vertical | inc)
        negative = inc & vertical
    return score


def run_scan(db, args):
    def current_source():
        return frame_source(json.loads(args.catalogue.read_text()), args.edition, args.frame)

    def verify_admission():
        if current_source() != source:
            raise ValueError('catalogue frame changed during OCR')
        if permission(args.grant, source) != grant:
            raise ValueError('permission changed during OCR')

    source = current_source()
    grant = permission(args.grant, source)
    if args.image.stat().st_size != source['bytes']:
        raise ValueError('scan size differs from catalogue')
    data = args.image.read_bytes()
    if digest(data) != source['sha256']:
        raise ValueError('scan SHA-256 differs from catalogue')
    if not 0 <= args.threshold <= 100 or (args.usd_per_hour is not None and
            (not math.isfinite(args.usd_per_hour) or args.usd_per_hour < 0)):
        raise ValueError('invalid confidence threshold or cost rate')
    files = model_files(args.language, args.psm)
    settings = {'modelSha256': model_hashes(files), 'language': args.language, 'psm': args.psm, 'threshold': args.threshold,
                'terms': sorted(set(args.term)), 'usdPerHour': args.usd_per_hour,
                'engine': subprocess.run(['tesseract', '--version'], capture_output=True,
                                         text=True, check=True, timeout=15).stdout.splitlines()[0]}
    run_id = digest(encoded([source, settings, grant]).encode())
    db.execute('BEGIN IMMEDIATE')
    existing = db.execute('SELECT text FROM runs WHERE id=?', (run_id,)).fetchone()
    if existing:
        require_single_page_text(existing[0])
        verify_admission()
        return {'run': run_id, 'existing': True}
    text, words, elapsed = recognize(data, args.language, args.psm)
    if model_hashes(files) != settings['modelSha256']:
        raise ValueError('language model changed during OCR')
    low = [i for i, word in enumerate(words) if word['confidence'] < args.threshold]
    expected = {term: text.count(term) for term in settings['terms']}
    flags = ([{'reason':'empty-page'}] if not words else [])
    if low:
        flags.append({'reason':'low-confidence', 'wordIndexes':low})
    if expected:
        flags.append({'reason':'terminology', 'expectedTermCounts':expected})
    verify_admission()
    db.execute('INSERT INTO runs VALUES(?,?,?,?,?,?,?,?,?,?)',
               (run_id, utc(), encoded(source), encoded(grant), encoded(settings), text,
                encoded(words), encoded(flags), elapsed, digest(text.encode())))
    return {'run': run_id, 'page': source['page'], 'flags': flags}


def require_single_page_text(text):
    # Legacy Tesseract output separates TIFF pages with a form feed.
    if '\f' in text:
        raise ValueError('multi-page OCR input cannot be assigned to one catalogue frame')


def read_run(db, args):
    row = db.execute('SELECT * FROM runs WHERE id=?', (args.run,)).fetchone()
    if row is None:
        raise ValueError('unknown OCR run')
    source, saved_grant = json.loads(row['source']), json.loads(row['grant_json'])
    current = frame_source(json.loads(args.catalogue.read_text()), source['edition'], source['frame'])
    if current != source or permission(args.grant, current) != saved_grant:
        raise ValueError('catalogue or rights revision changed; re-admit frame')
    require_single_page_text(row['text'])
    return row


def canonical_lines(text):
    # Native HTML form submission serializes textarea line breaks as CRLF.
    return text.replace('\r\n', '\n').replace('\r', '\n')


def review(db, args, corrected=None):
    db.execute('BEGIN IMMEDIATE')
    row = read_run(db, args)
    previous = db.execute('SELECT * FROM reviews WHERE run=? ORDER BY revision DESC LIMIT 1',
                          (args.run,)).fetchone()
    base = previous['revision'] if previous else 0
    if base != args.from_revision:
        raise ValueError('review has a newer revision; inspect run before editing')
    if not args.reviewer.strip():
        raise ValueError('reviewer required')
    updated = args.text.read_text() if corrected is None else canonical_lines(corrected)
    require_single_page_text(updated)
    old = canonical_lines(previous['text']) if previous else row['text']
    diff = list(difflib.unified_diff(old.splitlines(keepends=True), updated.splitlines(keepends=True),
                                    fromfile=str(base), tofile=str(base + 1)))
    terms = json.loads(row['settings'])['terms']
    counts = {term: {'ocr': row['text'].count(term), 'reviewed': updated.count(term)} for term in terms}
    edits = edit_distance(row['text'], updated)
    read_run(db, args)
    db.execute('INSERT INTO reviews VALUES(?,?,?,?,?,?,?,?,?,?)', (args.run, base+1, utc(), args.reviewer,
               updated, digest(updated.encode()), encoded(diff), edits, len(updated), encoded(counts)))
    return {'run':args.run, 'revision':base+1, 'characterEditsFromOcr':edits, 'termCounts':counts, 'diff':diff}


def terminology_sample(db, args):
    """Compare the observed OCR in one original-image region with an independent reading."""
    from PIL import Image
    db.execute('BEGIN IMMEDIATE')
    row = read_run(db, args)
    source = json.loads(row['source'])
    data = args.image.read_bytes()
    if len(data) != source['bytes'] or digest(data) != source['sha256']:
        raise ValueError('term sample requires the original pinned image')
    if args.box is None and args.reference not in json.loads(row['settings'])['terms']:
        raise ValueError('absence check requires a requested terminology item')
    if args.box is None:
        x = y = 0
        with Image.open(io.BytesIO(data)) as image:
            width, height = image.size
    else:
        x, y, width, height = args.box
    with Image.open(io.BytesIO(data)) as image:
        if min(x, y) < 0 or min(width, height) <= 0 or x + width > image.width or y + height > image.height:
            raise ValueError('term sample box outside the original page')
    if not args.reviewer.strip() or not args.reference.strip() or len(args.reference) > 300:
        raise ValueError('reviewer and reference terminology required')
    region = encoded(args.box if args.box is not None else {'absentOnPage':args.reference})
    previous = db.execute('SELECT MAX(revision) FROM term_samples WHERE run=? AND box=?',
                          (args.run, region)).fetchone()[0] or 0
    if previous != args.from_revision:
        raise ValueError('term sample has a newer revision')
    words = []
    for word in json.loads(row['words']):
        left, top, w, h = word['box']
        if x <= left + w/2 < x + width and y <= top + h/2 < y + height:
            words.append(word['text'])
    # Token boxes follow Tesseract's reading order. Ignore segmentation spaces,
    # keeping every substantive character, punctuation mark and case distinction.
    observed = ' '.join(words)
    expected = ''.join(args.reference.split())
    if args.box is None:
        # A reviewer examined the whole source and found no such term. Only
        # actual OCR matches for that term count as erroneous insertions.
        observed = args.reference * ''.join(observed.split()).count(expected)
        expected = ''
    edits = edit_distance(''.join(observed.split()), expected)
    read_run(db, args)
    db.execute('INSERT INTO term_samples VALUES(?,?,?,?,?,?,?,?,?,?)',
               (args.run,region,previous+1,utc(),args.reviewer,args.reference,observed,edits,len(expected),int(edits>0)))
    return {'run':args.run,'box':args.box,'revision':previous+1,'page':source['page'],
            'reference':args.reference,'observed':observed,'characterEdits':edits,'mismatch':bool(edits),
            'absentOnSourcePage':args.box is None}


def usage(db):
    totals = {}
    for row in db.execute('''SELECT runs.*,reviews.edits,reviews.characters,reviews.text AS reviewed_text FROM runs LEFT JOIN reviews
            ON runs.id=reviews.run AND reviews.revision=(SELECT MAX(revision) FROM reviews WHERE reviews.run=runs.id)'''):
        settings = json.loads(row['settings'])
        group = totals.setdefault(settings['language'], {'runs':0, 'inputBytes':0, 'engineSeconds':0,
            'pricedRuns':0, 'estimatedUsdForPricedRuns':0, 'reviewedRuns':0, 'characterEdits':0, 'referenceCharacters':0})
        group['runs'] += 1
        group['inputBytes'] += json.loads(row['source'])['bytes']
        group['engineSeconds'] += row['seconds']
        rate = settings['usdPerHour']
        if rate is not None:
            group['pricedRuns'] += 1
            group['estimatedUsdForPricedRuns'] += row['seconds'] * rate / 3600
        if '\f' in row['text']:
            group['multiPageRunsExcludedFromReview'] = group.get('multiPageRunsExcludedFromReview', 0) + 1
            continue
        if row['reviewed_text'] is not None and '\f' in row['reviewed_text']:
            group['multiPageReviewsExcluded'] = group.get('multiPageReviewsExcluded', 0) + 1
            continue
        if row['edits'] is not None:
            group['reviewedRuns'] += 1
            edits, characters = row['edits'], row['characters']
            if '\r' in row['reviewed_text']:
                # Preserve old signed-off revisions while reporting comparable character counts.
                reference = canonical_lines(row['reviewed_text'])
                edits, characters = edit_distance(row['text'], reference), len(reference)
            group['characterEdits'] += edits
            group['referenceCharacters'] += characters
    samples = db.execute('''SELECT runs.settings,t.box,t.mismatch,t.edits,t.characters FROM term_samples t
        JOIN runs ON runs.id=t.run WHERE instr(runs.text,char(12))=0 AND t.revision=(
            SELECT MAX(s.revision) FROM term_samples s WHERE s.run=t.run AND s.box=t.box)''')
    for group in totals.values():
        group.update(terminologySamples=0, terminologyErrors=0, terminologyEdits=0, terminologyCharacters=0,
                     absenceChecks=0, falsePositiveAbsenceChecks=0)
    for sample in samples:
        group = totals[json.loads(sample['settings'])['language']]
        if isinstance(json.loads(sample['box']),dict):
            group['absenceChecks'] += 1
            group['falsePositiveAbsenceChecks'] += sample['mismatch']
            continue
        group['terminologySamples'] += 1
        group['terminologyErrors'] += sample['mismatch']
        group['terminologyEdits'] += sample['edits']
        group['terminologyCharacters'] += sample['characters']
    for group in totals.values():
        group['sampledTermErrorRate'] = group['terminologyErrors']/group['terminologySamples'] if group['terminologySamples'] else None
        n = group['referenceCharacters']
        group['reviewedCharacterErrorRate'] = group['characterEdits'] / n if n else None
    return totals


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--db', required=True, type=Path)
    parser.add_argument('--catalogue', type=Path, default=CATALOGUE)
    commands = parser.add_subparsers(dest='action', required=True)
    scan = commands.add_parser('scan', help='run Tesseract on local, pinned image bytes')
    for key in ('edition','frame','language'):
        scan.add_argument('--' + key, required=True)
    scan.add_argument('--image', type=Path, required=True)
    scan.add_argument('--psm', type=int, choices=range(1,14), default=3)
    scan.add_argument('--threshold', type=float, default=75)
    scan.add_argument('--term', action='append', default=[], help='expected term to audit on this page')
    scan.add_argument('--usd-per-hour', type=float, help='optional local compute rate; measured engine wall time')
    show = commands.add_parser('show', help='inspect OCR, word boxes, review flags and revision history')
    proof = commands.add_parser('review', help='append a human-corrected full-page UTF-8 transcription')
    desk = commands.add_parser('desk', help='open a private loopback page for side-by-side proofreading')
    desk.add_argument('--image', type=Path, required=True)
    desk.add_argument('--reviewer', required=True)
    sample = commands.add_parser('sample', help='record an independently read term in original pixel coordinates')
    sample.add_argument('--image', type=Path, required=True)
    location = sample.add_mutually_exclusive_group(required=True)
    location.add_argument('--box', type=int, nargs=4, metavar=('X', 'Y', 'WIDTH', 'HEIGHT'))
    location.add_argument('--absent-on-page', action='store_true', help='reviewer found no such term on the entire source page')
    sample.add_argument('--reference', required=True)
    for command in (scan, show, proof, sample, desk):
        command.add_argument('--grant', type=Path, required=True)
    for command in (show, proof, sample, desk):
        command.add_argument('--run', required=True)
    for command in (proof, sample):
        command.add_argument('--reviewer', required=True)
        command.add_argument('--from-revision', type=int, required=True)
    proof.add_argument('--text', type=Path, required=True)
    queue = commands.add_parser('queue', help='pending low-confidence, empty and terminology samples (metadata only)')
    queue.add_argument('--grant', type=Path, help='limit the queue to runs admitted under this current page grant')
    queue.add_argument('--terms', action='store_true', help='outstanding requested terms independent of full-page proofreading')
    commands.add_parser('stats', help='local processing usage and reviewed character error by language')
    args = parser.parse_args()
    with sqlite3.connect(args.db, timeout=130) as db:
        db.row_factory = sqlite3.Row
        db.executescript('''CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,created TEXT,source TEXT,
            grant_json TEXT,settings TEXT,text TEXT,words TEXT,flags TEXT,seconds REAL,text_sha256 TEXT);
            CREATE TABLE IF NOT EXISTS reviews(run TEXT,revision INTEGER,created TEXT,reviewer TEXT,text TEXT,
            sha256 TEXT,diff TEXT,edits INTEGER,characters INTEGER,term_counts TEXT,PRIMARY KEY(run,revision));
            CREATE TABLE IF NOT EXISTS term_samples(run TEXT,box TEXT,revision INTEGER,created TEXT,reviewer TEXT,
            reference TEXT,observed TEXT,edits INTEGER,characters INTEGER,mismatch INTEGER,PRIMARY KEY(run,box,revision));''')
        if args.action == 'desk':
            from scan_ocr_desk import serve
            serve(db, args, read_run, review, terminology_sample)
            return
        if args.action == 'scan':
            result = run_scan(db, args)
        elif args.action == 'review':
            result = review(db, args)
        elif args.action == 'sample':
            result = terminology_sample(db, args)
        elif args.action == 'show':
            row = read_run(db, args)
            result = dict(row)
            for field in ('source','grant_json','settings','words','flags'):
                result[field] = json.loads(result[field])
            result['reviews'] = [dict(r) for r in db.execute('SELECT * FROM reviews WHERE run=? ORDER BY revision',
                                                            (args.run,))]
            result['termSamples'] = [{**dict(r), 'box':json.loads(r['box'])} for r in db.execute(
                'SELECT * FROM term_samples WHERE run=? ORDER BY box,revision',(args.run,))]
            for item in result['reviews']:
                for key in ('diff','term_counts'):
                    item[key] = json.loads(item[key])
        elif args.action == 'queue':
            result = []
            catalogue = json.loads(args.catalogue.read_text())
            grant = json.loads(args.grant.read_text()) if args.grant else None
            for row in db.execute('''SELECT runs.*, r.text AS latest_review FROM runs LEFT JOIN reviews r
                    ON r.run=runs.id AND r.revision=(SELECT MAX(revision) FROM reviews WHERE run=runs.id)
                    WHERE instr(runs.text,char(12))=0 AND (runs.flags!='[]' OR instr(r.text,char(12))>0)
                    ORDER BY runs.created,runs.id'''):
                source = json.loads(row['source'])
                try:
                    current = frame_source(catalogue, source['edition'], source['frame'])
                    if args.grant and check_permission(grant, current) != json.loads(row['grant_json']):
                        continue
                except ValueError:
                    continue
                if current != source:
                    continue
                settings = json.loads(row['settings'])
                reasons = [flag['reason'] for flag in json.loads(row['flags'])]
                if args.terms:
                    sampled = {s[0] for s in db.execute('''SELECT reference FROM term_samples t WHERE run=?
                        AND revision=(SELECT MAX(s.revision) FROM term_samples s WHERE s.run=t.run AND s.box=t.box)''',(row['id'],))}
                    pending = set(settings['terms']).difference(sampled)
                    if not pending:
                        continue
                    reasons = ['terminology']
                elif row['latest_review'] is not None and '\f' in row['latest_review']:
                    reasons.append('multi-page-review')
                elif row['latest_review'] is not None:
                    continue
                result.append({'run':row['id'], 'edition':source['edition'], 'frame':source['frame'],
                               'page':source['page'], 'volume':source['volume'], 'version':source['version'],
                               'language':settings['language'],'reasons':reasons,
                               **({'remainingTerms':len(pending)} if args.terms else {})})
        else:
            result = usage(db)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError, sqlite3.Error, subprocess.SubprocessError) as error:
        sys.exit(str(error))
