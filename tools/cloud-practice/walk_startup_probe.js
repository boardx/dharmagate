(() => {
 const stats={},draw=WebGLRenderingContext.prototype.drawArrays;
 let startPose=null;
 document.addEventListener('click',e=>{
   if(e.target.closest('#campus-start')){
     stats.startInteractionMs=performance.now();
     stats.startPointer=e.pointerType;
   }
 },true);
 function input(e){
   if(stats.firstFrameMs&&!stats.inputMs&&
      (e.code==='KeyW'||e.target.closest('[data-action="forward"]')))stats.inputMs=performance.now();
 }
 document.addEventListener('keydown',input,true);document.addEventListener('pointerdown',input,true);
 WebGLRenderingContext.prototype.drawArrays=function(...args){
   const result=draw.apply(this,args);
   if(this.canvas.id==='campus-canvas'&&args[2]>0&&(!startPose||(stats.inputMs&&!stats.motionMs))){
     const time=performance.now(),p=this.getParameter(this.CURRENT_PROGRAM);
     const camera=p&&this.getUniformLocation(p,'camera');
     if(!camera)return result;
     const pose=this.getUniform(p,camera);
     if(!startPose){startPose=Array.from(pose);stats.firstFrameMs=time;}
     else if(Math.hypot(pose[0]-startPose[0],pose[1]-startPose[1])>.00001)stats.motionMs=time;
   }
   return result;
 };
 window.coldWalkStats=stats;
 window.coldWalkResources=()=>[...performance.getEntriesByType('navigation'),
   ...performance.getEntriesByType('resource')].filter(r=>r.name.startsWith(location.origin+'/')).map(r=>({
   path:new URL(r.name).pathname,type:r.initiatorType,bodyBytes:r.decodedBodySize,wireBytes:r.transferSize,
   startMs:Math.round(r.startTime),responseEndMs:Math.round(r.responseEnd)}));
})();
