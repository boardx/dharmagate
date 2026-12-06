// Test-only view of the position and colour attributes used by the walking draw.
(() => {
  const buffers = new WeakMap();
  const layouts = new WeakMap();
  const prototype = WebGLRenderingContext.prototype;
  const upload = prototype.bufferData;
  prototype.bufferData = function(target, data, ...options) {
    if (target === this.ARRAY_BUFFER && data instanceof Float32Array) {
      const buffer = this.getParameter(this.ARRAY_BUFFER_BINDING);
      buffers.set(buffer, data.slice());
      layouts.delete(buffer);
    }
    return upload.call(this, target, data, ...options);
  };
  window.readWalkMesh = (gl, program) => {
    const pos = gl.getAttribLocation(program, 'p');
    const color = gl.getAttribLocation(program, 'color');
    if (pos < 0 || color < 0) return;
    const buffer = gl.getVertexAttrib(pos, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
    const data = buffers.get(buffer);
    if (!data) return;
    const cached = layouts.get(buffer);
    if (cached?.program === program) return cached.mesh;
    const bytes = Float32Array.BYTES_PER_ELEMENT;
    const stride = gl.getVertexAttrib(pos, gl.VERTEX_ATTRIB_ARRAY_STRIDE) / bytes;
    const start = attr => gl.getVertexAttribOffset(attr, gl.VERTEX_ATTRIB_ARRAY_POINTER) / bytes;
    const p = start(pos), c = start(color);
    if (stride < 6 || data.length % stride || gl.getVertexAttrib(color, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING) !== buffer) {
      throw new Error('Unexpected walk mesh layout');
    }
    const mesh = new Float32Array(data.length / stride * 6);
    for (let i = 0, j = 0; i < data.length; i += stride, j += 6) {
      mesh.set(data.subarray(i + p, i + p + 3), j);
      mesh.set(data.subarray(i + c, i + c + 3), j + 3);
    }
    layouts.set(buffer, {program, mesh});
    return mesh;
  };
})();

// Deliver one complete scene frame spanning every draw between a clear and the
// renderer releasing its last array-buffer binding. Capture the submitted ranges
// and their actual bindings so the depth-comparison probe can replay all chunks.
(() => {
  const proto=WebGLRenderingContext.prototype;
  const {clear,drawArrays,bindBuffer}=proto;
  const batches=new WeakMap();
  proto.clear=function(mask){
    if(this.canvas.id==='campus-canvas')batches.set(this,[]);
    return clear.call(this,mask);
  };
  proto.drawArrays=function(mode,start,count){
    const result=drawArrays.call(this,mode,start,count),batch=batches.get(this);
    if(!batch)return result;
    const program=this.getParameter(this.CURRENT_PROGRAM);
    const mesh=window.readWalkMesh(this,program);
    if(!mesh)return result;
    const buffer=this.getParameter(this.ARRAY_BUFFER_BINDING);
    const texture=this.getParameter(this.TEXTURE_BINDING_2D);
    const layout=['p','color','surface'].map(name=>this.getAttribLocation(program,name)).filter(loc=>loc>=0)
      .map(loc=>[loc,this.getVertexAttrib(loc,this.VERTEX_ATTRIB_ARRAY_STRIDE),this.getVertexAttribOffset(loc,this.VERTEX_ATTRIB_ARRAY_POINTER)]);
    batch.push({mesh:mesh.subarray(start*6,(start+count)*6),buffer,texture,layout,mode,start,count});
    return result;
  };
  proto.bindBuffer=function(target,buffer){
    const batch=batches.get(this);
    if(target===this.ARRAY_BUFFER&&buffer===null&&batch?.length){
      batches.delete(this);
      const mesh=new Float32Array(batch.reduce((len,row)=>len+row.mesh.length,0));
      let offset=0;
      for(const row of batch){mesh.set(row.mesh,offset);offset+=row.mesh.length;}
      const replay=()=>{
        for(const row of batch){
          bindBuffer.call(this,target,row.buffer);
          for(const [loc,stride,byte] of row.layout)this.vertexAttribPointer(loc,3,this.FLOAT,false,stride,byte);
          this.bindTexture(this.TEXTURE_2D,row.texture);
          drawArrays.call(this,row.mode,row.start,row.count);
        }
      };
      window.onWalkRenderFrame?.(this,this.getParameter(this.CURRENT_PROGRAM),mesh,replay);
    }
    return bindBuffer.call(this,target,buffer);
  };
})();
