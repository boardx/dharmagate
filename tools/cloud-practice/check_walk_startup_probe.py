"""Check empty and unrelated WebGL submissions against the walk startup timing markers."""
from pathlib import Path
import json,shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page()
    page.set_content('<button id="campus-start">Walk</button><canvas id="campus-canvas" tabindex="0"></canvas>')
    page.add_script_tag(path=str(Path(__file__).with_name('walk_startup_probe.js')))
    page.evaluate("""()=>{
      const gl=document.querySelector('canvas').getContext('webgl');
      function program(withCamera){
        const p=gl.createProgram();
        for(const [kind,source] of [[gl.VERTEX_SHADER,withCamera?
          'uniform vec3 camera;void main(){gl_Position=vec4(camera,1.);gl_PointSize=1.;}':
          'void main(){gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}'],
          [gl.FRAGMENT_SHADER,'precision mediump float;void main(){gl_FragColor=vec4(1.);}']]){
          const shader=gl.createShader(kind);gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(p,shader);
        }
        gl.linkProgram(p);return p;
      }
      const walk=program(true),other=program(false),location=gl.getUniformLocation(walk,'camera');
      window.submit=(camera,count,x)=>{gl.useProgram(camera?walk:other);if(camera)gl.uniform3f(location,x,0,0);
        try{gl.drawArrays(gl.POINTS,0,count);return 'ok';}catch(e){return e.name;}};
    }""")
    page.locator('#campus-start').click()
    def draw(with_camera,count,x):
        return page.evaluate("a=>({result:submit(...a),first:!!coldWalkStats.firstFrameMs,motion:!!coldWalkStats.motionMs})",[with_camera,count,x])
    rows={'unrelated':draw(False,1,0),'emptyFirst':draw(True,0,0),'realFirst':draw(True,1,0)}
    page.locator('canvas').focus()
    page.keyboard.down('w')
    rows['emptyMoving']=draw(True,0,.5)
    rows['realMoving']=draw(True,1,.5)
    page.keyboard.up('w')
    browser.close()
print(json.dumps(rows))
assert all(row['result']=='ok' for row in rows.values())
assert not rows['emptyFirst']['first'] and not rows['unrelated']['first'] and rows['realFirst']['first']
assert not rows['emptyMoving']['motion'] and rows['realMoving']['motion']
