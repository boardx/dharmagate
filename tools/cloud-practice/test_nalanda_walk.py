"""Walk the local Nalanda scene with keyboard events using Chromium's software WebGL renderer."""
import io
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import time
import unittest
from urllib.parse import urlsplit
from PIL import Image, ImageStat
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


class NalandaWalkTest(unittest.TestCase):
    def test_walk_through_m9_gallery_cell_and_northern_temple(self):
        with subprocess.Popen(['node','tools/cloud-practice/preview.mjs'], cwd=ROOT, stdout=subprocess.PIPE,
                              text=True, env={**os.environ,'PORT':'0','HOST':'127.0.0.1'}) as server:
            try:
                address = urlsplit(json.loads(server.stdout.readline())['preview'])
                base = f'{address.scheme}://{address.netloc}'
                with sync_playwright() as driver:
                    browser = driver.chromium.launch(executable_path=shutil.which('chromium'),
                        args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                    try:
                        for quality in ['normal','low']:
                            with self.subTest(quality=quality):
                                self.exercise(browser,base,quality)
                    finally:
                        browser.close()
            finally:
                server.terminate()

    def exercise(self,browser,base,quality):
        page = browser.new_page(viewport={'width':760,'height':560})
        detail = '/monastery/earth/sites/DG-28'
        page.goto(base + detail + '?lang=en&region=asia')
        page.get_by_role('link',name='Enter the ancient Nalanda campus').click()
        expect(page.locator('h1')).to_have_text('Ancient Nalanda campus')
        canvas = page.locator('#campus-canvas')
        expect(canvas).to_be_hidden()
        page.get_by_role('button',name='Start 3D walk').click()
        expect(canvas).to_be_focused()
        page.locator('#campus-quality').select_option(quality)
        canvas.focus()
        width,css_width=canvas.evaluate('c=>[c.width,c.clientWidth]')
        if quality=='low':
            expect(canvas).to_have_js_property('width',round(css_width*.75))
        else:
            self.assertEqual(width,css_width)
        renderer = canvas.evaluate("""canvas => {
          const gl=canvas.getContext('webgl'), ext=gl.getExtension('WEBGL_debug_renderer_info');
          return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        }""")
        self.assertIn('SwiftShader',renderer)
        # Project a point on the northeast corner tower's east face, then sample
        # the actual framebuffer via Chromium's canvas screenshot before moving.
        def camera(key):
            return float(canvas.get_attribute('data-'+key))
        dx,dz=-2.12-camera('x'),5.06-camera('z')
        yaw=camera('yaw')
        depth=dx*math.sin(yaw)-dz*math.cos(yaw)
        right=dx*math.cos(yaw)+dz*math.sin(yaw)
        image=Image.open(io.BytesIO(canvas.screenshot())).convert('RGB')
        w,h=image.size
        px=round(w/2+right*1.46*h/(2*depth))
        py=round(h/2-(2.35-camera('eye'))*1.46*h/(2*depth))
        self.assertTrue(0<px<w/2 and 0<py<h)
        rgb=image.getpixel((px,py))
        fog=depth*.012
        predicted=[255*(c*.9*(1-fog)+sky*fog) for c,sky in zip([.61,.35,.22],[.79,.85,.88])]
        self.assertLess(max(abs(a-b) for a,b in zip(rgb,predicted)),8)
        expect(page.locator('#walk-landmark')).to_contain_text('corner towers ahead on your left')
        print(json.dumps({'entry':'DG-28/campus','viewport':[w,h],'visibleTowerPixel':[px,py],
            'rgb':rgb,'yaw':yaw,'eye':camera('eye'),'worldPoint':[-2.12,2.35,5.06]}))
        def walk(key,axis,finish):
            page.keyboard.down(key)
            try:
                deadline=time.monotonic()+12
                while time.monotonic()<deadline:
                    if finish(float(canvas.get_attribute('data-' + axis))):
                        return
                    page.wait_for_timeout(30)
                self.fail(f'{key} stopped at x={canvas.get_attribute("data-x")}, z={canvas.get_attribute("data-z")}')
            finally:
                page.keyboard.up(key)
        def at(stop):
            expect(canvas).to_have_attribute('data-stop',stop)
            expect(page.locator('#stop-'+stop)).to_have_attribute('data-visited','true')
        evidence=os.environ.get('M9_WALK_EVIDENCE_DIR')
        if evidence:
            evidence=Path(evidence)/quality
            Path(evidence).mkdir(parents=True,exist_ok=True)
        def capture_space(stop,expected):
            # Hold position and compare actual framebuffer pixels on an upward
            # line of sight, preserving the ground-level view as a separate image.
            page.wait_for_timeout(350)
            canvas.scroll_into_view_if_needed()
            rect=canvas.bounding_box()
            cx,cy=rect['x']+rect['width']/2,rect['y']+rect['height']/2
            # Face along the colonnade or back out of the doorway for the
            # horizontal views. Real mouse drags preserve the walking pose.
            turn={'courtyard':125,'gallery':260,'cell':-260}[stop]
            def pan(dx):
                page.mouse.move(cx,cy)
                page.mouse.down()
                page.mouse.move(cx+dx,cy)
                page.mouse.up()
            pan(turn)
            if evidence:
                canvas.screenshot(path=str(Path(evidence)/(stop+'-level.png')))
            if stop=='cell':
                # Looking west through the doorway, dip the view to include its
                # floor edges. Sample real screen pixels at the three known surfaces.
                page.mouse.move(cx,cy)
                page.mouse.down()
                page.mouse.move(cx,cy+85)
                page.mouse.up()
                frame=canvas.screenshot()
                if evidence:(evidence/'cell-exit-sill.png').write_bytes(frame)
                view=Image.open(io.BytesIO(frame)).convert('RGB')
                luminance={}
                for label,wx,wy in [('room',10.4,.16),('sill',10,.25),('gallery',9.5,.17)]:
                    dx,dz=wx-camera('x'),-1.10-camera('z')
                    yaw,pitch=camera('yaw'),camera('pitch')
                    front=dx*math.sin(yaw)-dz*math.cos(yaw)
                    side=dx*math.cos(yaw)+dz*math.sin(yaw)
                    dy=wy-camera('eye')
                    depth=front*math.cos(pitch)+dy*math.sin(pitch)
                    up=dy*math.cos(pitch)-front*math.sin(pitch)
                    px=round(view.width/2+.73*view.height*side/depth)
                    py=round(view.height/2-.73*view.height*up/depth)
                    self.assertTrue(2<=px<view.width-2 and 2<=py<view.height-2,(label,px,py))
                    crop=view.crop((px-2,py-2,px+3,py+3)).convert('L')
                    luminance[label]=ImageStat.Stat(crop).median[0]
                print(json.dumps({'quality':quality,'exitLuminance':luminance}))
                self.assertGreater(abs(luminance['room']-luminance['sill']),10)
                self.assertGreater(abs(luminance['sill']-luminance['gallery']),10)
                page.mouse.move(cx,cy)
                page.mouse.down()
                page.mouse.move(cx,cy-85)
                page.mouse.up()
            pan(-turn)
            page.mouse.move(cx,cy)
            page.mouse.down()
            page.mouse.move(cx,cy-140)
            page.mouse.up()
            self.assertGreater(camera('pitch'),.6)
            frame=canvas.screenshot()
            image=Image.open(io.BytesIO(frame)).convert('RGB')
            px,py=image.width//2,image.height//5
            pixel=ImageStat.Stat(image.crop((px-4,py-4,px+5,py+5))).median
            # R42 wood grain varies within one patch. Keep the roof-tone
            # check distinct from the three more tightly measured exit surfaces.
            self.assertLess(max(abs(a-b) for a,b in zip(pixel,expected)),18,(stop,pixel))
            if evidence:
                (Path(evidence)/(stop+'-overhead.png')).write_bytes(frame)
            print(json.dumps({'quality':quality,'space':stop,'pose':{k:camera(k) for k in ['x','z','eye','pitch']},
                'overheadPixel':pixel,'sample':[image.width//2,image.height//5]}))
            page.mouse.move(cx,cy)
            page.mouse.down()
            page.mouse.move(cx,cy+140)
            page.mouse.up()
            expect(canvas).to_have_attribute('data-pitch','0.000')
        canvas.evaluate('''node=>{
          window.m9Passage=[];
          new MutationObserver(()=>{const d=node.dataset;
            const entry=[+d.x,+d.z,+d.eye];
            const last=window.m9Passage.at(-1);
            if(!last || entry.some((v,i)=>v!==last[i]))window.m9Passage.push(entry);
          }).observe(node,{attributes:true,attributeFilter:['data-x','data-z']})
        }''')
        walk('ArrowUp','z',lambda n:n<7.3)
        at('temple-3')
        walk('ArrowUp','z',lambda n:n<2.15)
        walk('ArrowRight','x',lambda n:n>4.0)
        at('m9-court')
        capture_space('courtyard',[201,217,224])
        walk('ArrowUp','z',lambda n:n<-.87)
        at('gallery')
        capture_space('gallery',[74,50,33])
        walk('ArrowRight','x',lambda n:n>11.25)
        at('cell')
        capture_space('cell',[73,60,49])
        passage=page.evaluate('m9Passage')
        sill=[p for p in passage if 9.8<=p[0]<=10.2]
        self.assertTrue(any(abs(p[2]-1.75)<=.01 for p in sill),sill)
        self.assertTrue(any(2.0<=p[0]<=2.4 and 1.35<p[1]<2.9 for p in passage))
        print(json.dumps({'gateAndSill':'crossed','sillPose':sill[len(sill)//2]}))
        page.get_by_role('link',name='Compare the archaeological plan').click()
        expect(page.locator('#plan')).to_be_in_viewport()
        expect(page.get_by_role('link',name='Open the CA&A labelled plan (new window)')).to_have_attribute(
            'href','https://aims.vmis.in/caa-exhibitions/wp-content/uploads/2023/08/IMG_1629-768x511.jpg')
        at('cell')
        canvas.focus()
        walk('ArrowLeft','x',lambda n:n<4.1)
        walk('ArrowDown','z',lambda n:n>1.8)
        walk('ArrowLeft','x',lambda n:n<.2)
        walk('ArrowUp','z',lambda n:n<-7.2)
        at('temple-14')
        expect(page.locator('#campus-stops [data-visited=true]')).to_have_count(5)
        expect(page.locator('#campus-status')).to_contain_text('5 / 5')
        page.get_by_role('link',name='Return to the Nalanda entry').click()
        self.assertIn('region=asia',page.url)
        self.assertEqual(urlsplit(page.url).path,detail)
        print('Renderer:',renderer,'; 5 stops reached by continuous keyboard walking.')


if __name__ == '__main__':
    unittest.main()
