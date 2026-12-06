"""Sample the live Nalanda framebuffer from reachable positions on the public walk."""
import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path
import shutil
import statistics
import subprocess

from PIL import Image, ImageStat
from playwright.sync_api import expect, sync_playwright
from check_walk_motion import ROOT, CLOCK, frames

PATH = '/monastery/earth/sites/DG-28/campus?lang=en&from=map&arrival=stop#stop-'


def sample(browser, base, output):
    page = browser.new_page(viewport={'width': 1000, 'height': 700}, reduced_motion='reduce')
    canvas = page.locator('#campus-canvas')
    report = {}

    def arrive(stop):
        page.goto('about:blank')
        page.goto(base + PATH + stop)
        expect(canvas).to_be_visible()
        expect(canvas).to_have_attribute('data-stop', stop)
        canvas.focus()
        page.wait_for_timeout(150)
        page.evaluate(CLOCK)

    def pose():
        return canvas.evaluate("""c=>{
          const g=c.getContext('webgl'),p=g.getParameter(g.CURRENT_PROGRAM);
          const read=n=>g.getUniform(p,g.getUniformLocation(p,n));
          const [x,z,yaw]=read('camera');return {x,z,yaw,pitch:read('pitch'),eye:read('eye')};
        }""")

    def face(yaw, pitch=0):
        before = pose()
        dx = round(math.remainder(yaw-before['yaw'], 2*math.pi)/.006)
        dy = round((before['pitch']-pitch)/.006)
        rect = canvas.bounding_box()
        while dx or dy:
            x = rect['x'] + rect['width']/2
            y = rect['y'] + rect['height']/2
            sx, sy = max(-180,min(180,dx)), max(-80,min(80,dy))
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x+sx,y+sy)
            page.mouse.up()
            frames(page,2,17)
            dx -= sx
            dy -= sy

    def walk(key, axis, target):
        start = pose()[axis]
        page.keyboard.down(key)
        try:
            for _ in range(120):
                frames(page,4,1000/60)
                if (pose()[axis]-target)*(target-start)>=0:
                    break
            else:
                raise AssertionError(('walk blocked',key,axis,target,pose()))
        finally:
            page.keyboard.up(key)
            frames(page,12,1000/60)

    def capture(name, halfwidth=34, halfheight=26):
        png = canvas.screenshot()
        image = Image.open(io.BytesIO(png)).convert('RGB')
        w,h = image.size
        crop = image.crop((w//2-halfwidth,h//2-halfheight,w//2+halfwidth,h//2+halfheight))
        file = output/(name+'.png')
        file.write_bytes(png)
        luminance = crop.convert('L')
        rows = [ImageStat.Stat(luminance.crop((0,y,crop.width,y+1))).mean[0] for y in range(crop.height)]
        image_std = ImageStat.Stat(luminance).stddev[0]
        report[name] = {'pose': pose(), 'viewport': [w,h], 'file':file.name,
                        'sha256':hashlib.sha256(png).hexdigest(), 'patch': [crop.width,crop.height],
                        'centrePatchLuminanceStdDev':image_std}
        return rows

    def brick_face(name, distance):
        # The farther wall is framed by the cell jamb on the left and sky above.
        rows = capture(name, halfwidth=20, halfheight=8 if distance>6 else 26)
        h = report[name]['viewport'][1]
        projected_course = h*.73*.08/distance
        # The mortar traverses this central, front-facing patch. Use the repeat in
        # row-mean luminance to measure its width independently of the UV code.
        if projected_course>4:
            peaks = [i for i in range(1,len(rows)-1) if rows[i]>=rows[i-1] and rows[i]>rows[i+1]
                     and rows[i]>statistics.mean(rows)+3]
            gaps = [b-a for a,b in zip(peaks,peaks[1:]) if b-a>2]
            assert gaps,(name,rows)
            observed = statistics.median(gaps)
            assert abs(observed-projected_course)<max(1.5,.14*projected_course),(name,observed,projected_course)
            report[name]['observedCoursePixels'] = observed
        report[name].update(distanceSceneUnits=distance, expectedCoursePixels=projected_course)

    try:
        arrive('m9-court')
        face(math.pi/2)
        # The east perimeter wall is uninterrupted at the west gate's latitude.
        walk('s','x',3.45)
        brick_face('east-wall-far',12.925-pose()['x'])
        walk('w','x',11.65)
        brick_face('east-wall-near',12.925-pose()['x'])
        assert report['east-wall-far']['centrePatchLuminanceStdDev']<report['east-wall-near']['centrePatchLuminanceStdDev']
        arrive('m9-court')
        face(math.pi)
        walk('w','z',3.52)
        brick_face('south-wall-near',4.775-pose()['z'])
        face(math.pi,-1.1)
        capture('courtyard-paving')
        arrive('gallery')
        p = pose()
        face(math.atan2(5.5-p['x'],p['z']-.05))
        capture('gallery-post',6,26)
        for name in ['courtyard-paving','gallery-post']:
            assert report[name]['centrePatchLuminanceStdDev']>2,(name,report[name])
        report['sampler'] = canvas.evaluate("""c=>{
          const g=c.getContext('webgl'), param=name=>g.getTexParameter(g.TEXTURE_2D,g[name]);
          return {renderer:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
            mipmapped:param('TEXTURE_MIN_FILTER')===g.LINEAR_MIPMAP_LINEAR,
            repeatBoth:param('TEXTURE_WRAP_S')===g.REPEAT&&param('TEXTURE_WRAP_T')===g.REPEAT};
        }""")
        assert report['sampler']['mipmapped'] and report['sampler']['repeatBoth']
    finally:
        page.close()
    return report


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir',required=True,type=Path)
    output=parser.parse_args().output_dir
    output.mkdir(parents=True,exist_ok=True)
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,
                            text=True,env={**os.environ,'HOST':'127.0.0.1','PORT':'0'})
    try:
        from urllib.parse import urlsplit
        origin='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                result=sample(browser,origin,output)
            finally:
                browser.close()
        (output/'summary.json').write_text(json.dumps(result,indent=2)+'\n')
    finally:
        server.terminate()
        server.wait()


if __name__=='__main__':
    main()
