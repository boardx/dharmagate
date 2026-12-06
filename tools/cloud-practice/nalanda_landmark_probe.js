// Only the unclocked low-quality route uses this probe. Record corner positions
// from buffers actually submitted to WebGL for the most recent scene frame.
(() => {
  const proto=WebGLRenderingContext.prototype,source=new WeakMap(),cache=new WeakMap();
  const {bufferData,bufferSubData,clear,drawArrays}=proto;
  let hits={};
  const bounds={
    lowerBlueBar:[[1.21,1.79],[.58,.71],[3.41,3.59]],
    upperBlueBar:[[1.21,1.79],[.83,.96],[3.41,3.59]],
    westLintel:[[1.925,2.475],[2.05,2.29],[.875,3.375]]
  };
  proto.bufferData=function(target,data,...rest){
    if(this.canvas.id==='campus-canvas'&&target===this.ARRAY_BUFFER){
      const buffer=this.getParameter(this.ARRAY_BUFFER_BINDING);
      if(buffer){
        if(data instanceof Float32Array)source.set(buffer,data.slice());else source.delete(buffer);
        cache.delete(buffer);
      }
    }
    return bufferData.call(this,target,data,...rest);
  };
  proto.bufferSubData=function(target,offset,data){
    const result=bufferSubData.call(this,target,offset,data);
    if(this.canvas.id==='campus-canvas'&&target===this.ARRAY_BUFFER){
      const buffer=this.getParameter(this.ARRAY_BUFFER_BINDING),positions=source.get(buffer);
      if(positions){
        const bytes=ArrayBuffer.isView(data)?new Uint8Array(data.buffer,data.byteOffset,data.byteLength):new Uint8Array(data);
        if(offset>=0&&offset+bytes.length<=positions.byteLength)new Uint8Array(positions.buffer).set(bytes,offset);
        cache.delete(buffer);
      }
    }
    return result;
  };
  proto.clear=function(mask){if(this.canvas.id==='campus-canvas')hits={};return clear.call(this,mask);};
  proto.drawArrays=function(mode,start,count){
    const result=drawArrays.call(this,mode,start,count);
    if(this.canvas.id!=='campus-canvas')return result;
    const pos=this.getAttribLocation(this.getParameter(this.CURRENT_PROGRAM),'p');
    if(pos<0||!this.getVertexAttrib(pos,this.VERTEX_ATTRIB_ARRAY_ENABLED)||
        this.getVertexAttrib(pos,this.VERTEX_ATTRIB_ARRAY_TYPE)!==this.FLOAT)return result;
    const buffer=this.getVertexAttrib(pos,this.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING),data=source.get(buffer);
    if(!data)return result;
    const size=this.getVertexAttrib(pos,this.VERTEX_ATTRIB_ARRAY_SIZE);
    if(size<3)return result;
    const stride=this.getVertexAttrib(pos,this.VERTEX_ATTRIB_ARRAY_STRIDE)/4||size;
    const offset=this.getVertexAttribOffset(pos,this.VERTEX_ATTRIB_ARRAY_POINTER)/4;
    const range=[start,count,stride,offset].join(':');
    let ranges=cache.get(buffer);
    if(!ranges){ranges=new Map();cache.set(buffer,ranges);}
    let corners=ranges.get(range);
    if(!corners){
      corners={};
      for(const [name,edges] of Object.entries(bounds)){
        let bits=0;
        for(let v=start;v<start+count;v++){
          const j=v*stride+offset;
          const ix=edges.map(([a,b],k)=>Math.abs(data[j+k]-a)<.001?0:Math.abs(data[j+k]-b)<.001?1:-1);
          if(ix.every(n=>n>=0))bits|=1<<(ix[0]+2*ix[1]+4*ix[2]);
        }
        corners[name]=bits;
      }
      ranges.set(range,corners);
    }
    for(const [k,bits] of Object.entries(corners))hits[k]=(hits[k]||0)|bits;
    return result;
  };
  window.walkLandmarkCorners=()=>({...hits});
})();
