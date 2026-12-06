"""Check that a real WebGL draw reports only the submitted position range."""
from pathlib import Path
import json
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),
                               args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page()
    page.set_content('<canvas id="campus-canvas"></canvas>')
    page.add_script_tag(path=str(Path(__file__).with_name('nalanda_landmark_probe.js')))
    results=page.evaluate("""()=>{
      const gl=document.querySelector('canvas').getContext('webgl');
      const program=gl.createProgram();
      for(const [type,source] of [[gl.VERTEX_SHADER,'attribute vec3 p;void main(){gl_Position=vec4(p*.1,1.);gl_PointSize=1.;}'],
        [gl.FRAGMENT_SHADER,'precision mediump float;void main(){gl_FragColor=vec4(1.);}']]){
        const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);gl.attachShader(program,s);
      }
      gl.linkProgram(program);gl.useProgram(program);
      const p=gl.getAttribLocation(program,'p'), data=[];
      for(const x of [1.21,1.79])for(const y of [.58,.71])for(const z of [3.41,3.59])data.push(x,y,z);
      data.push(0,0,0);
      const source=gl.createBuffer(), other=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,source);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(p,3,gl.FLOAT,false,12,0);gl.enableVertexAttribArray(p);
      function draw(start,count){gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.POINTS,start,count);
        if(gl.getError()!==gl.NO_ERROR)throw Error('invalid fixture draw');return walkLandmarkCorners().lowerBlueBar||0;}
      const full=draw(0,8),outside=draw(8,1),single=draw(0,1);
      gl.bindBuffer(gl.ARRAY_BUFFER,other);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(27),gl.STATIC_DRAW);
      const separatelyBound=draw(0,8);
      gl.bindBuffer(gl.ARRAY_BUFFER,source);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(3));
      const updated=draw(0,8);
      gl.vertexAttribPointer(p,3,gl.FLOAT,false,0,0);
      const packed=draw(0,8);
      return {full,outside,single,separatelyBound,updated,packed};
    }""")
    browser.close()
print(json.dumps(results))
assert results=={'full':255,'outside':0,'single':1,'separatelyBound':255,'updated':254,'packed':254}
