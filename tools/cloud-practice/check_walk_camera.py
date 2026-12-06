"""Check actual SwiftShader pixels against the closest uploaded scene triangle at camera contacts."""
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from urllib.parse import urlsplit

import numpy as np
from playwright.sync_api import expect, sync_playwright
from check_walk_collisions import Course, DT
from check_walk_motion import ROOT, frames

PROBE=Path(__file__).with_name('walk_mesh_probe.js').read_text() + """
(() => {
  const diagnosticPrograms=new WeakMap();
  function surfaceProgram(gl,scene){
    let program=diagnosticPrograms.get(scene);
    if(program)return program;
    // Reuse the production vertex projection so EQUAL tests the exact stored depth.
    const vertex=gl.getAttachedShaders(scene).find(s=>gl.getShaderParameter(s,gl.SHADER_TYPE)===gl.VERTEX_SHADER);
    const fragment=gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragment,'precision mediump float;varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);}');
    gl.compileShader(fragment);
    program=gl.createProgram();
    gl.attachShader(program,vertex);gl.attachShader(program,fragment);
    for(const name of ['p','color'])gl.bindAttribLocation(program,gl.getAttribLocation(scene,name),name);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.deleteShader(fragment);
    diagnosticPrograms.set(scene,program);
    return program;
  }
  window.onWalkRenderFrame=function(gl,program,mesh,replay){
    const get=name=>gl.getUniform(program,gl.getUniformLocation(program,name));
    const eye=get('eye');
    if(window.trackEye){
      const [x,z]=get('camera');
      let support=-Infinity;
      for(let i=0;i<mesh.length;i+=18){
        const ax=mesh[i],az=mesh[i+2],bx=mesh[i+6],bz=mesh[i+8],cx=mesh[i+12],cz=mesh[i+14];
        const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
        if(det>=-1e-6)continue;
        const b=((x-ax)*(cz-az)-(z-az)*(cx-ax))/det,c=((bx-ax)*(z-az)-(bz-az)*(x-ax))/det;
        if(b<-.000001 || c<-.000001 || b+c>1.000001)continue;
        const height=mesh[i+1]+(mesh[i+7]-mesh[i+1])*b+(mesh[i+13]-mesh[i+1])*c;
        if(height<eye)support=Math.max(support,height);
      }
      window.eyeSamples.push(Number.isFinite(support)?eye-support:null);
    }
    if(!window.captureWalk)return;
    window.captureWalk=false;
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,pixels=[];
    // Isolate face colour only at the depth already produced by the textured draw.
    // A clipped face cannot fill its expected pixels in this pass.
    const flat=surfaceProgram(gl,program);
    const depthTest=gl.getParameter(gl.DEPTH_FUNC),writeDepth=gl.getParameter(gl.DEPTH_WRITEMASK);
    try {
      gl.useProgram(flat);
      for(const name of ['eye','pitch','aspect'])gl.uniform1f(gl.getUniformLocation(flat,name),get(name));
      gl.uniform2fv(gl.getUniformLocation(flat,'clipDepth'),get('clipDepth'));
      gl.uniform3fv(gl.getUniformLocation(flat,'camera'),get('camera'));
      gl.depthFunc(gl.EQUAL);gl.depthMask(false);
      replay();
      for(let y=3;y<h-2;y+=Math.max(1,Math.floor(h/17)))for(let x=3;x<w-2;x+=Math.max(1,Math.floor(w/23))){
        const pixel=new Uint8Array(4);gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        pixels.push([x,y,...pixel.slice(0,3)]);
      }
    }finally{
      gl.useProgram(program);
      replay();
      gl.depthMask(writeDepth);gl.depthFunc(depthTest);
    }
    window.walkCapture={w,h,pixels,mesh:[...mesh],sky:[...gl.getParameter(gl.COLOR_CLEAR_VALUE)].slice(0,3),camera:[...get('camera')],eye,pitch:get('pitch'),clip:[...get('clipDepth')]};
    return;
  };
})();"""


class Receiver:
    def __init__(self, browser, wide):
        self.browser=browser
        self.wide=wide

    def new_page(self, **options):
        if self.wide:options['viewport']={'width':1100,'height':420}
        page=self.browser.new_page(**options,reduced_motion='reduce')
        page.add_init_script(script=PROBE)
        return page


def verify_pixels(shot,targets):
    """Independent nearest-ray intersection, including interpolated triangle shading and clear sky."""
    w,h=shot['w'],shot['h']
    x,z,yaw=shot['camera'];eye=shot['eye'];pitch=shot['pitch']
    theta=np.array([math.sin(yaw),0,-math.cos(yaw)])
    up=np.array([0,1,0])
    forward=theta*math.cos(pitch)+up*math.sin(pitch)
    vertical=up*math.cos(pitch)-theta*math.sin(pitch)
    right=np.array([math.cos(yaw),0,math.sin(yaw)])
    origin=np.array([x,eye,z])
    mesh=np.array(shot['mesh']).reshape(-1,3,6)
    vertices=mesh[:,:,:3];a,b,c=vertices.transpose(1,0,2)
    blocks=vertices.reshape(-1,36,3)
    centers=(blocks.max(axis=1)+blocks.min(axis=1))/2
    target_indices=set()
    for tx,tz,min_y in targets:
        target_indices.update(i for i,center in enumerate(centers)
                              if abs(center[0]-tx)<.015 and abs(center[2]-tz)<.015 and center[1]>min_y)
    assert target_indices,targets
    e1=b-a;e2=c-a;v=origin-a
    q=np.cross(v,e1)
    depth=(vertices-origin)@theta
    fog=np.clip(depth*.012,0,.55)[:,:,None]
    colors=mesh[:,:,3:]*(1-fog)+fog*np.array(shot['sky'])
    compared=matched=foreground=0
    observed=[]
    def first_hit(px,py):
        ray=forward+right*((2*px/w-1)*w/h/1.46)+vertical*((2*py/h-1)/1.46)
        cross=np.cross(ray,e2)
        det=np.sum(e1*cross,axis=1)
        inverse=np.divide(1,det,out=np.zeros_like(det),where=np.abs(det)>1e-9)
        u=np.sum(v*cross,axis=1)*inverse
        t=np.sum(e2*q,axis=1)*inverse
        vv=(q@ray)*inverse
        hits=(np.abs(det)>1e-9)&(t>0)&(u>=0)&(vv>=0)&(u+vv<=1)
        indices=np.flatnonzero(hits)
        idx=indices[np.argmin(t[indices])] if len(indices) else -1
        return idx,ray,t,u,vv

    for px,py,*rgb in shot['pixels']:
        idx,ray,t,u,vv=first_hit(px+.5,py+.5)
        if idx<0:continue
        if idx//12 not in target_indices:continue
        # Avoid MSAA silhouettes and coincident mesh seams.
        weights=np.array([1-u[idx]-vv[idx],u[idx],vv[idx]])
        if min(weights)<.035:continue
        # Foreground silhouettes can cross a pixel even inside a large back triangle.
        # Keep only samples whose entire pixel lies on that nearest face.
        if any(first_hit(px+dx,py+dy)[0]!=idx for dx,dy in [(0,0),(0,1),(1,0),(1,1)]):continue
        expected=(weights@colors[idx])*255
        point=origin+ray*t[idx]
        if min(point[0]+7.94,14.24-point[0],point[2]+11.94,13.34-point[2])<.25:continue
        compared+=1
        error=max(abs(expected-np.array(rgb)))
        if error<=3:matched+=1
        else:observed.append((px,py,list(rgb),expected.round().astype(int).tolist()))
        foreground+=int(t[idx]<2)
    assert compared>=8 and foreground>=4,(compared,foreground,targets,shot['camera'],pitch)
    assert matched==compared,(matched,compared,observed[:5],targets,shot['camera'],pitch)
    near=shot['clip'][1]/(1+shot['clip'][0])
    radius=near*math.sqrt(1+(1+(w/h)**2)/1.46**2)
    assert radius<=.18001,radius
    return {'gpuPixelsCompared':compared,'matchingFirstSurfacePixels':matched,'nearFacePixels':foreground,
            'eye':round(eye,4),'yaw':round(yaw,3),'pitch':round(pitch,3),'xz':[round(x,2),round(z,2)],
            'canvas':[w,h],'nearPlaneCornerRadius':round(radius,5)}


def turn(course,yaw,pitch):
    canvas=course.canvas;page=course.page
    delta=yaw-float(canvas.get_attribute('data-yaw'))
    if abs(delta)>.002:
        key='e' if delta>0 else 'q';duration=abs(delta)/1.6
        n=max(1,math.ceil(duration/.045))
        page.keyboard.down(key);frames(page,1,0);frames(page,n,duration*1000/n)
        page.keyboard.up(key);frames(page,2,DT)
    canvas.scroll_into_view_if_needed()
    r=canvas.bounding_box();px=r['x']+r['width']/2;py=r['y']+r['height']/2
    delta=pitch-float(canvas.get_attribute('data-pitch'))
    n=max(1,math.ceil(abs(delta)/.36))
    for _ in range(n):
        page.mouse.move(px,py);page.mouse.down();page.mouse.move(px,py-delta/(n*.006),steps=3);page.mouse.up()
        frames(page,2,DT)


def inspect(course,yaw,pitch,targets):
    turn(course,yaw,pitch)
    page=course.page
    page.evaluate("window.captureWalk=true;dispatchEvent(new Event('resize'));stepWalkFrame(16.667)")
    return verify_pixels(page.evaluate('window.walkCapture'),targets)


def exercise(browser,base,site,wide):
    campus=site=='nalanda'
    path='DG-28/campus?lang=en' if campus else 'DG-01?lang=en&point=baoguo#first-walk'
    course=Course(Receiver(browser,wide),base+path)
    try:
        page=course.page;checkbox=page.locator('#walk-camera-motion')
        expect(checkbox).to_be_disabled()
        page.evaluate('window.eyeSamples=[];window.trackEye=true;')
        report={}
        if campus:
            course.to('z',2);course.to('x',4);course.to('z',-.95);course.to('x',9.45)
            report['look up at cell lintel']=inspect(course,math.pi/2,.75,[(10,-.9,2)])
            turn(course,0,0);course.to('x',8.65);course.to('z',.94)
            course.hit('cell wall contact',['d'],'wall')
            for yaw,pitch in [(1.25,.14),(1.57,.42),(2.0,.55)]:
                report[f'cell wall turn {yaw}']=inspect(course,yaw,pitch,[(10,.65,.3)])
        else:
            course.to('z',-7.35)
            report['look up at gate lintel']=inspect(course,0,.94,[(0,-8,3)])
            turn(course,0,0);course.to('z',-9.3);course.hit('east wall contact',['d'],'wall')
            for yaw,pitch in [(1.3,-.85),(1.57,-.95),(2.1,-.90)]:
                report[f'gate wall turn {yaw}']=inspect(course,yaw,pitch,[(1.7,-9.15,1)])
        samples=page.evaluate('window.eyeSamples')
        assert samples and None not in samples,'Eye has no supporting triangle'
        error=max(abs(value-1.5) for value in samples)
        assert error<.0001,error
        report['reduced-motion walking and turning']={'frames':len(samples),'maxEyeOffsetError':round(error,7)}
        return report
    finally:course.page.close()


def main():
    server=subprocess.Popen(['node','tools/cloud-practice/preview.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
        env={**os.environ,'PORT':'0','HOST':'127.0.0.1'})
    try:
        base='http://'+urlsplit(json.loads(server.stdout.readline())['preview']).netloc
        with sync_playwright() as driver:
            browser=driver.chromium.launch(executable_path=shutil.which('chromium'),
                args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                result={}
                for site in ['nalanda','emei']:
                    for wide in [False,True]:
                        result[site+(' wide' if wide else ' mobile')]=exercise(browser,base+'/monastery/earth/sites/',site,wide)
                print(json.dumps(result,indent=2))
            finally:browser.close()
    finally:server.terminate();server.wait()


if __name__=='__main__':main()
