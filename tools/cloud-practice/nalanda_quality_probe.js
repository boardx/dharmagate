// Measure the native preview. Only active during cold input or the fixed-view redraw sample.
(() => {
  const proto=WebGLRenderingContext.prototype, sizes=new Map(),tiles=new Map();
  const startup={};
  const wrap=(name,after)=>{
    const original=proto[name];
    proto[name]=function(...args){const result=original.apply(this,args);after.call(this,...args);return result;};
  };
  wrap('bufferData',function(target,data){
    if(target===this.ARRAY_BUFFER)sizes.set(this.getParameter(this.ARRAY_BUFFER_BINDING),data.byteLength??data);
  });
  wrap('deleteBuffer',b=>sizes.delete(b));
  wrap('texImage2D',function(target,level,internal,width,height,border,format,type){
    if(target!==this.TEXTURE_2D||level!==0)return;
    if(type!==this.UNSIGNED_BYTE||![this.RGBA,this.LUMINANCE].includes(format))throw Error('Unmeasured image format');
    const channels=format===this.RGBA?4:1;
    tiles.set(this.getParameter(this.TEXTURE_BINDING_2D),{width,height,channels,mips:false});
  });
  wrap('generateMipmap',function(target){
    const tile=tiles.get(this.getParameter(this.TEXTURE_BINDING_2D));if(tile)tile.mips=true;
  });
  wrap('deleteTexture',t=>tiles.delete(t));
  let firstPose,expectMotion=false,active=null,draws=0;
  addEventListener('keydown',e=>{if(e.code==='KeyW'&&!startup.input){startup.input=performance.now();expectMotion=true;}},true);
  wrap('drawArrays',function(){
    if(this.canvas.id!=='campus-canvas')return;
    draws++;
    if(!firstPose||expectMotion){
      const p=this.getParameter(this.CURRENT_PROGRAM),camera=this.getUniform(p,this.getUniformLocation(p,'camera'));
      if(!firstPose){firstPose=Array.from(camera);startup.firstDraw=performance.now();}
      if(expectMotion&&Math.hypot(camera[0]-firstPose[0],camera[1]-firstPose[1])>.00001){
        startup.firstMove=performance.now();expectMotion=false;
      }
    }
  });
  function geometry(){
    const gl=document.querySelector('#campus-canvas').getContext('webgl'),p=gl.getParameter(gl.CURRENT_PROGRAM);
    const uniform=name=>gl.getUniform(p,gl.getUniformLocation(p,name));
    const counts=[...tiles.values()].map(({width,height,channels,mips})=>{
      let bytes=width*height*channels;
      while(mips&&(width>1||height>1)){
        width=Math.max(1,Math.floor(width/2));height=Math.max(1,Math.floor(height/2));bytes+=width*height*channels;
      }
      return bytes;
    });
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {pose:[...uniform('camera'),uniform('pitch'),uniform('eye')],css:[gl.canvas.clientWidth,gl.canvas.clientHeight],
      buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],geometryBytes:[...sizes.values()].reduce((a,b)=>a+b,0),
      textureBytes:counts.reduce((a,b)=>a+b,0),textures:counts.length,buffers:sizes.size,
      renderer:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)};
  }
  const raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>raf(stamp=>{
    const before=draws,t=performance.now();
    callback(stamp);
    if(active&&before!==draws)active.push({t,submit:performance.now()-t,draws:draws-before});
  });
  window.campusQualityProbe={startup,geometry,async frames(count){
    const rows=[];active=rows;
    // An idle walk schedules no draws. The ordinary resize handler requests a
    // real redraw of the exact stationary camera at native browser refresh times.
    try{
      let spins=0;
      while(rows.length<count){
        if(++spins>count*5)throw Error('Campus redraw stalled');
        dispatchEvent(new Event('resize'));
        await new Promise(resolve=>raf(resolve));
      }
    }finally{active=null;}
    return rows;
  }};
})();
