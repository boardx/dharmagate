// Local test probe. Read the camera uniforms that actually reach the drawing
// program; leave the application's input handlers and WebGL draw call intact.
(() => {
  const frames = [], inputs = [], marks = [];
  let phase = "arrival", tick = null, elapsed = 0, pending = null, renderer = null;
  const last = () => frames.at(-1);
  function finishDraw() {
    if (!pending) return;
    const {row, canvas} = pending;
    row.contact = canvas.dataset.obstruction || "";
    row.stop = canvas.dataset.stop || "";
    pending = null;
  }
  function enter(name) {
    finishDraw();
    phase = name;
    marks.push({phase, frame: last()?.frame ?? null, input: inputs.length, tick, elapsed});
  }
  function snapshot() {
    finishDraw();
    return {path: location.pathname + location.search + location.hash, renderer, frames, inputs, marks};
  }
  for (const type of ["keydown","keyup","pointerdown","pointermove","pointerup","pointercancel","click"]) {
    document.addEventListener(type, e => {
      if (type === "pointermove" && !e.buttons) return;
      finishDraw();
      const link = e.target.closest?.("a[href]");
      const destination = link && new URL(link.href);
      inputs.push({seq: inputs.length + 1, type, trusted: e.isTrusted, phase, tick, elapsed,
        afterFrame: last()?.frame ?? null, target: e.target.id || link?.id || e.target.tagName,
        ...(destination ? {href:destination.pathname + destination.search + destination.hash} : {}),
        ...(e.code ? {code:e.code} : {}),
        ...(e.pointerType ? {pointer:e.pointerId, device:e.pointerType, client:[e.clientX,e.clientY]} : {})});
      if (type === "click" && link?.hasAttribute("data-return-stop")) {
        sessionStorage.setItem("dg-local-walk-trace-return-input", JSON.stringify(inputs.at(-1)));
      }
      if (type === "click" && link?.id === "route-text-link") {
        sessionStorage.setItem("dg-local-walk-trace-before-notes", JSON.stringify(snapshot()));
      }
    }, true);
  }
  const clear=WebGLRenderingContext.prototype.clear;
  let sceneDraw=false;
  WebGLRenderingContext.prototype.clear=function(mask){
    if(this.canvas.id==='campus-canvas'){finishDraw();sceneDraw=false;}
    return clear.call(this,mask);
  };
  const draw = WebGLRenderingContext.prototype.drawArrays;
  WebGLRenderingContext.prototype.drawArrays = function (...args) {
    const result = draw.apply(this, args);
    if (this.canvas.id !== "campus-canvas"||sceneDraw) return result;
    sceneDraw=true;
    const program = this.getParameter(this.CURRENT_PROGRAM);
    const uniform = name => this.getUniform(program, this.getUniformLocation(program, name));
    const [x,z,yaw] = uniform("camera");
    if (!renderer) {
      const info = this.getExtension("WEBGL_debug_renderer_info");
      renderer = info && this.getParameter(info.UNMASKED_RENDERER_WEBGL);
    }
    const row = {frame:frames.length + 1, phase, tick, elapsed, input:inputs.length,
      pose:{x,z,eye:uniform("eye"),yaw,pitch:uniform("pitch")}, ground:Number(this.canvas.dataset.ground)};
    frames.push(row);
    pending = {row,canvas:this.canvas};
    // The scene publishes stop/contact after drawArrays returns. A multi-tick
    // test batch flushes at each step; native draws flush after the handler.
    queueMicrotask(finishDraw);
    return result;
  };
  window.walkTrace = {enter,snapshot,attachClock() {
    const step = window.stepWalkFrame;
    tick = 0;
    window.stepWalkFrame = dt => {tick++; elapsed += dt; const count = step(dt); finishDraw(); return count;};
  }, checkpoint(label) {
    finishDraw();
    const point = {label, phase, frame:last()?.frame ?? null, input:inputs.length,tick,elapsed,
      pose:last()?.pose ?? null};
    marks.push(point);
    return point;
  }};
})();
