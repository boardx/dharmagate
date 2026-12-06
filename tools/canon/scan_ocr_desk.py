"""Operator-local, single-run OCR proofreading desk."""
import hashlib
import html
import io
import json
import secrets
import sqlite3
from argparse import Namespace
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs

from PIL import Image


def escape(value):
    return html.escape(str(value), quote=True)


def serve(db, args, read_run, review, terminology_sample):
    if not args.reviewer.strip():
        raise ValueError('reviewer required')
    token = '/' + secrets.token_urlsafe(32)
    region_script = Path(__file__).with_name('scan_ocr_region.js').read_bytes()

    def pinned_image(row):
        source = json.loads(row['source'])
        if args.image.stat().st_size != source['bytes']:
            raise ValueError('scan no longer matches the catalogue')
        data = args.image.read_bytes()
        if hashlib.sha256(data).hexdigest() != source['sha256']:
            raise ValueError('scan no longer matches the catalogue')
        with Image.open(io.BytesIO(data)) as image:
            mime = {'PNG': 'image/png', 'JPEG': 'image/jpeg'}.get(image.format)
            if not mime:
                raise ValueError('desk requires a PNG or JPEG image')
        return data, mime

    def page(row):
        source, words, settings = (json.loads(row[k]) for k in ('source', 'words', 'settings'))
        latest = db.execute('SELECT revision,text FROM reviews WHERE run=? ORDER BY revision DESC LIMIT 1',
                            (args.run,)).fetchone()
        revision, text = (latest['revision'], latest['text']) if latest else (0, row['text'])
        samples = db.execute('''SELECT t.box,t.revision,t.reference,t.observed,t.mismatch
            FROM term_samples t WHERE t.run=? AND t.revision=(
                SELECT MAX(s.revision) FROM term_samples s WHERE s.run=t.run AND s.box=t.box)
            ORDER BY t.created,t.box''',(args.run,)).fetchall()
        sampled_terms = {sample['reference'] for sample in samples}
        pending_terms = [term for term in settings['terms'] if term not in sampled_terms]
        pending_text = '待核术语 · ' + '、'.join(pending_terms) if pending_terms else (
            '本页指定术语已全部抽检。' if settings['terms'] else '本页没有指定术语。')
        results = []
        for sample in samples:
            box = json.loads(sample['box'])
            location = '全页缺词核对' if isinstance(box,dict) else '原图区域 ' + ', '.join(map(str,box))
            verdict = '有差异' if sample['mismatch'] else '相符'
            observed = sample['observed'] or '未识别到文字'
            results.append(f"<li>{escape(sample['reference'])} · {location} · OCR {escape(observed)}"
                           f" · {verdict} · 修订 {sample['revision']}</li>")
        sample_results = '<h3>各区域最新抽检结果</h3><ul>' + ''.join(results) + '</ul>' if results else ''
        # The form is bound to the sample revisions displayed when the page was loaded.
        revisions = {r['box']: r['revision'] for r in samples}
        region_options = ''.join('<option value="'+escape(','.join(map(str,w['box'])))+'">'+
                                 escape(w['text'])+' · '+escape(round(w['confidence'],1))+'</option>' for w in words)
        low = [w for w in words if w['confidence'] < settings['threshold']]
        flagged = ' '.join('<button type="button" class="word" data-box="'+escape(','.join(map(str,w['box'])))+'">'+
                           escape(w['text'])+'</button>' for w in low)
        return f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>扫描页校对</title><style>body{{font:1rem/1.6 system-ui;margin:1rem}}main{{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(22rem,100%),1fr))}}
.scan{{position:relative;width:fit-content;max-width:100%}}.scan img{{display:block}}.scan mark{{position:absolute;box-sizing:border-box;background:transparent;outline:2px solid #a12611;box-shadow:0 0 0 3px white;pointer-events:none}}button.word{{display:inline-block}}
img,select,textarea,input{{max-width:100%;box-sizing:border-box}}textarea{{width:100%}}label,button{{display:block;margin:.6rem 0}}:focus-visible{{outline:3px solid #365f91}}</style>
<h1>扫描页校对</h1><p>{escape(source['edition'])} · {escape(source['volume'])} · 第 {source['page']} 页 · {escape(settings['language'])} · {escape(args.reviewer)}</p>
<p>版本 {escape(source['version'])} · 影像 {escape(source['frame'])} · {escape(source['frameLabel'])}</p>
<main><section><h2>原始扫描</h2><a href="{token}/image" target="_blank" rel="noreferrer">查看原始尺寸</a>
<div class="scan"><img id="original" src="{token}/image" alt="第 {source['page']} 页的来源扫描"><mark id="region" aria-hidden="true" hidden></mark></div><p role="status" id="region-status"></p><p>{escape(source['attribution'])}</p></section>
<section><h2>逐页校对</h2><p>低置信度词数 {len(low)} · {flagged}</p>
<form method="post"><input type="hidden" name="action" value="review"><input type="hidden" name="revision" value="{revision}">
<label>校对文本（当前修订 {revision}）<textarea name="text" rows="15">
{escape(text)}</textarea></label><button>保存校对修订</button></form>
<h2>术语抽样</h2><p data-pending-terms>{escape(pending_text)}</p>{sample_results}
<form method="post"><input type="hidden" name="action" value="sample">
<input type="hidden" name="versions" value="{escape(json.dumps(revisions,ensure_ascii=False))}">
<label>OCR 词框与置信度<select name="box"><option value="">自选区域或检查全页缺词</option>{region_options}</select></label>
<label>自选区域（原图像素 x,y,宽,高）<input name="custom"></label>
<label><input type="checkbox" name="absent" value="1"> 核对全页后确认缺词</label>
<label>独立读出的术语<input name="reference" required maxlength="300"></label><button>记录术语抽样</button></form></section></main><script defer src="{token}/region.js"></script></html>'''

    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(5)

        def log_message(self, *_):
            pass  # Never log the capability path, OCR text or operator name.

        def reply(self, status, body=b'', mime='text/plain; charset=utf-8', location=None):
            self.send_response(status)
            self.send_header('Cache-Control', 'private, no-store')
            self.send_header('Content-Type', mime)
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Referrer-Policy', 'same-origin')
            self.send_header('Content-Security-Policy', "default-src 'none'; img-src 'self'; script-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
            if location:
                self.send_header('Location', location)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def handle_page(self):
            if self.headers.get('Host') != authority or self.path not in (token, token+'/image', token+'/region.js'):
                return self.reply(404)
            if self.command == 'POST' and (self.path != token or self.headers.get('Origin') != 'http://'+authority or
                    self.headers.get_content_type() != 'application/x-www-form-urlencoded'):
                return self.reply(403)
            try:
                row = read_run(db, args)
                if self.command == 'GET':
                    if self.path == token+'/region.js':
                        return self.reply(200,region_script,'text/javascript; charset=utf-8')
                    data,mime = pinned_image(row)
                    read_run(db,args)
                    if self.path.endswith('/image'):
                        return self.reply(200,data,mime)
                    return self.reply(200,page(row).encode(),'text/html; charset=utf-8')
                size = int(self.headers.get('Content-Length','0'))
                if not 0 < size <= 1_048_576:
                    return self.reply(413)
                fields = parse_qs(self.rfile.read(size).decode(),keep_blank_values=True,max_num_fields=10)
                if any(len(v)!=1 for v in fields.values()):
                    return self.reply(400)
                values={k:v[0] for k,v in fields.items()}
                with db:
                    pinned_image(read_run(db,args))
                    if values.get('action')=='review' and set(values)=={'action','text','revision'}:
                        options=Namespace(**vars(args),from_revision=int(values['revision']))
                        review(db,options,corrected=values['text'])
                    elif values.get('action')=='sample':
                        reference=values['reference']
                        absent=values.get('absent')=='1'
                        raw=values.get('custom','').strip() or values.get('box','')
                        if absent==bool(raw):
                            raise ValueError('Select a region or confirm absence')
                        box=None if absent else [int(n) for n in raw.split(',')]
                        if box is not None and len(box)!=4:
                            raise ValueError('A pixel region has four coordinates')
                        key=json.dumps(box if box is not None else {'absentOnPage':reference},ensure_ascii=False,sort_keys=True,separators=(',',':'))
                        versions=json.loads(values['versions'])
                        if not isinstance(versions,dict):
                            raise ValueError('Invalid sample revisions')
                        options=Namespace(**vars(args),reference=reference,box=box,from_revision=int(versions.get(key,0)))
                        terminology_sample(db,options)
                    else:
                        return self.reply(400)
                return self.reply(303,location=token)
            except (ValueError,KeyError,OSError,sqlite3.Error) as error:
                status=409 if 'newer revision' in str(error) else 400
                return self.reply(status,'无法读取或保存。请核对当前许可、原图和修订后重新打开页面。'.encode())

        do_GET=handle_page
        do_POST=handle_page

    with HTTPServer(('127.0.0.1',0),Handler) as server:
        authority='127.0.0.1:'+str(server.server_port)
        read_run(db,args)
        print('http://'+authority+token,flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
