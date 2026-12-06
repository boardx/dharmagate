// Development probe counts actual draw calls and outstanding application timers.
(() => {
  const probe=window.sceneProbe={draws:0,intervals:new Map(),timeouts:new Map()};
  for(const type of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
    if(!type)continue;
    for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const original=type.prototype[name];
      if(original)type.prototype[name]=function(...args){probe.draws++;return original.apply(this,args);};
    }
  }
  const setI=window.setInterval,clearI=window.clearInterval,setT=window.setTimeout,clearT=window.clearTimeout;
  window.setInterval=(fn,delay,...args)=>{const id=setI(fn,delay,...args);probe.intervals.set(id,delay);return id;};
  window.clearInterval=id=>{probe.intervals.delete(id);clearI(id);};
  window.setTimeout=(fn,delay,...args)=>{
    const id=setT(()=>{probe.timeouts.delete(id);fn(...args);},delay);probe.timeouts.set(id,delay);return id;
  };
  window.clearTimeout=id=>{probe.timeouts.delete(id);clearT(id);};
  probe.visibility=hidden=>{
    Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  };
})();
