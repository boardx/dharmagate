"""Compare depth occlusion and visible colours on real WebGL2 before and after a stationary update."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
from threading import Thread
import unittest

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[2]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def do_GET(self):
        if self.path!='/probe':
            return super().do_GET()
        html=b'<script type="importmap">{"imports":{"three":"/apps/web/node_modules/three/build/three.module.js"}}</script>'
        self.send_response(200)
        self.send_header('Content-Type','text/html')
        self.end_headers()
        self.wfile.write(html)


class StationaryDepth(unittest.TestCase):
    def test_remote_body_passes_behind_solid_wall_and_emerges(self):
        server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=ROOT))
        thread=Thread(target=server.serve_forever,daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page()
            page.goto('http://127.0.0.1:'+str(server.server_port)+'/probe')
            rows=page.evaluate("""async()=>{
              const T=await import('three');
              const {stationaryYardRender}=await import('/apps/web/src/earth/yard-stationary-render.mjs');
              const r=new T.WebGLRenderer({antialias:true}),scene=new T.Scene();
              document.body.append(r.domElement);r.setSize(96,96);r.toneMapping=T.ACESFilmicToneMapping;
              const camera=new T.PerspectiveCamera(45,1,.1,20);
              camera.position.z=5;
              const solid=new T.Mesh(new T.BoxGeometry(2,2,.2),new T.MeshBasicMaterial({color:0x218541}));
              const visitors=new T.Group();
              const peer=new T.Mesh(new T.BoxGeometry(.8,.8,.4),new T.MeshBasicMaterial({color:0xd62d26}));
              visitors.add(peer);scene.add(solid,visitors);
              const pass=stationaryYardRender(r,scene,camera,visitors,[solid]),gl=r.getContext();
              const sample=()=>{
                const bytes=new Uint8Array(4);
                gl.readPixels(gl.drawingBufferWidth>>1,gl.drawingBufferHeight>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
                return [...bytes];
              };
              const rows=[];
              for(const z of [-1,1,-1]){
                peer.position.z=z;r.render(scene,camera);const normal=sample();
                pass.draw(1);rows.push({z,normal,cached:sample()});
              }
              pass.release();r.dispose();return rows;
            }""")
            browser.close()
        for row in rows:
            r,g,b,_=row['cached']
            self.assertTrue(r>g if row['z']>0 else g>r,row)
            self.assertLessEqual(max(abs(a-b) for a,b in zip(row['normal'],row['cached'])),4,row)


if __name__=='__main__':
    unittest.main()
