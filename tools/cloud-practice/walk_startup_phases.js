// Optional development profiler. Record synchronous browser work only until the first submitted frame.
(() => {
  const events=[];
  const timing=(name,fn,receiver,args)=>{
    const stats=window.coldWalkStats;
    if(!stats?.startInteractionMs||stats.firstFrameMs)return fn.apply(receiver,args);
    const start=performance.now();
    try{return fn.apply(receiver,args);}
    finally{events.push({name,start,end:performance.now()});}
  };
  const canvas=HTMLCanvasElement.prototype;
  const context=canvas.getContext;
  canvas.getContext=function(...args){
    if(this.id!=='campus-canvas'||args[0]!=='webgl')return context.apply(this,args);
    return timing('getContext',context,this,args);
  };
  for(const [prototype,key,member] of [[Element.prototype,'clientWidth','get'],[Element.prototype,'clientHeight','get'],
      [canvas,'width','set'],[canvas,'height','set']]){
    const descriptor=Object.getOwnPropertyDescriptor(prototype,key);
    const native=descriptor[member];
    Object.defineProperty(prototype,key,{...descriptor,[member]:function(...args){
      if(this.id!=='campus-canvas')return native.apply(this,args);
      return timing(key,native,this,args);
    }});
  }
  const proto=WebGLRenderingContext.prototype;
  for(const method of ['createProgram','createShader','shaderSource','compileShader','getShaderParameter',
      'attachShader','deleteShader','linkProgram','getProgramParameter','useProgram','getUniformLocation',
      'getAttribLocation','bufferData','texImage2D','generateMipmap','getError','viewport','clear','drawArrays']){
    const native=proto[method];
    proto[method]=function(...args){return timing(method,native,this,args);};
  }
  window.coldWalkPhases=events;
})();

// Parsing and painting the directory can finish at different times on a touch viewport.
window.startupLongTasks=[];
if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
  new PerformanceObserver(list=>{
    for(const task of list.getEntries())window.startupLongTasks.push([task.startTime,task.duration]);
  }).observe({type:'longtask',buffered:true});
}
if(location.pathname==='/monastery/earth'){
  const firstResult=new MutationObserver(()=>{
    if(document.querySelector('#directory-results li a')){
      window.firstLinkSeen=performance.now();
      firstResult.disconnect();
    }
  });
  firstResult.observe(document,{subtree:true,childList:true});
}
