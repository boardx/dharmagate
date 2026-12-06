"""Replay a pinned scanned page and a separately generated vertical Traditional Chinese sheet."""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from scan_ocr import digest

UPSTREAM = 'https://github.com/scikit-image/scikit-image/blob/v0.24.0/'
SCAN = '341a6f0a61557662b02734a9b6e56ec33a915b2c41886b97509dedf2a43b47a3'
LICENSE = '51f15344f59759ed5d8ddb6dad48e8b994bdd45b050a80fe58a419bd0f98aed0'
ENGLISH_REFERENCE = """Region-based segmentation

Let us first determine markers of the coins and the
background. These markers are pixels that we can label
unambiguously as either object or background. Here,
the markers are found at the two extreme parts of the
histogram of grey values:

>>> markers = np.zeros_like(coins)
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--scan', type=Path, required=True)
    parser.add_argument('--license-file', type=Path, required=True)
    parser.add_argument('--vertical-model-dir', type=Path, required=True)
    parser.add_argument('--font', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    if digest(args.scan.read_bytes()) != SCAN or digest(args.license_file.read_bytes()) != LICENSE:
        parser.error('expected the unchanged upstream v0.24.0 page and licence')
    args.out.mkdir(parents=True, exist_ok=True)
    db = args.out / 'samples.sqlite'
    if db.exists():
        parser.error('use a fresh output directory to preserve previous review revisions')
    cjk = args.out / 'development-vertical.png'
    image = Image.new('L', (180, 500), 255)
    draw, font = ImageDraw.Draw(image), ImageFont.truetype(str(args.font), 64)
    for i, char in enumerate('智慧慈悲'):
        draw.text((55, 30+i*105), char, font=font, fill=0)
    image.save(cjk)
    data = []
    def add(id, file, origin, license, attribution, label):
        b = file.read_bytes()
        data.append({'id':id,'versionLabel':'v1','sourceUrl':origin,'licenseUrl':license,
            'attribution':attribution,'volumes':[{'id':'sheet','startPage':1,'endPage':1}],
            'frames':[{'id':'page-1','sha256':digest(b),'bytes':len(b),'sourceImageUrl':origin,'label':label}]})
    add('printed-scan', args.scan, UPSTREAM+'skimage/data/page.png', UPSTREAM+'LICENSE.txt',
        'scikit-image team, BSD-3-Clause, v0.24.0', 'scanned printed excerpt')
    add('vertical-fixture', cjk, 'urn:dg:vertical-development-sheet', 'urn:dg:local-development',
        'generated development page', 'generated vertical glyphs')
    catalogue = args.out / 'catalogue.json'
    catalogue.write_text(json.dumps(data,ensure_ascii=False))
    def cli(*params, env=None):
        result = subprocess.run([sys.executable,str(Path(__file__).with_name('scan_ocr.py')),'--db',str(db),
            '--catalogue',str(catalogue),*map(str,params)],check=True,capture_output=True,text=True,env=env)
        return json.loads(result.stdout)
    receipts = []
    for edition, image, lang, psm, reference, regions in [
        (data[0],args.scan,'eng',6,ENGLISH_REFERENCE,[('Region-based',(0,0,149,35)),('segmentation',(149,0,160,35))]),
        (data[1],cjk,'chi_tra_vert',5,'智慧慈悲\n',[('智慧',(40,20,110,210)),('慈悲',(40,230,110,210))])]:
        frame = edition['frames'][0]
        grant = args.out / (edition['id']+'-grant.json')
        grant.write_text(json.dumps({'edition':edition['id'],'frame':frame['id'],'sha256':frame['sha256'],
            'sourceUrl':edition['sourceUrl'],'licenseUrl':edition['licenseUrl'],'revision':'pinned-development-replay-v1',
            'allowOfflineOcr':True}))
        env = {**os.environ,'TESSDATA_PREFIX':str(args.vertical_model_dir)} if lang=='chi_tra_vert' else None
        options = ['--term',regions[0][0],'--usd-per-hour','0.10','--psm',psm]
        run = cli('scan','--grant',grant,'--edition',edition['id'],'--frame',frame['id'],'--image',image,'--language',lang,*options,env=env)
        details = ['--grant',grant,'--run',run['run']]
        queue = cli('queue')
        sampled = [cli('sample',*details,'--reviewer','development-reference','--from-revision',0,'--image',image,
            '--reference',term,'--box',*box) for term,box in regions]
        corrected = args.out / (edition['id']+'-dev-reference.txt')
        corrected.write_text(reference)
        review = cli('review',*details,'--reviewer','development-reference','--from-revision',0,'--text',corrected)
        assert digest(image.read_bytes()) == frame['sha256']
        receipts.append({'edition':edition['id'],'originalSHA256':frame['sha256'],'sourceType':frame['label'],
            'page':run['page'],'flags':run['flags'],'queued':any(q['run']==run['run'] for q in queue),
            'run':run['run'],'termSamples':sampled,'developmentReferenceRevision':review['revision']})
    report={'pages':receipts,'stats':cli('stats'),'referenceType':'development reference, no human approval',
        'computeRate':'illustrative local USD 0.10/hour; no billed service','tessdataSHA256':digest((args.vertical_model_dir/'chi_tra_vert.traineddata').read_bytes())}
    (args.out/'result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(report['stats'],ensure_ascii=False,indent=2))


if __name__ == '__main__':
    main()
