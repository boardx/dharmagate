import * as THREE from 'three';

// Keep the depth as well as the colour of the stationary view. Moving visitors still
// depth-test against the actual courtyard and each other on every displayed frame.
export function stationaryYardRender(renderer,scene,camera,visitors,staticRoots){
  const size=new THREE.Vector2(),world=new THREE.Matrix4(),projection=new THREE.Matrix4();
  const quadScene=new THREE.Scene(),quadCamera=new THREE.Camera();
  const copy=new THREE.ShaderMaterial({
    uniforms:{colour:{value:null},depth:{value:null}},depthFunc:THREE.AlwaysDepth,
    vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D colour,depth; varying vec2 coord;
      void main(){
        gl_FragColor=texture2D(colour,coord);
        gl_FragDepth=texture2D(depth,coord).r;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),copy);
  quad.frustumCulled=false;quadScene.add(quad);
  let target,revision;
  function release(){
    if(target){
      target.dispose();quad.geometry.dispose();copy.dispose();
      target=undefined;
    }
    revision=undefined;
    copy.uniforms.colour.value=null;copy.uniforms.depth.value=null;
  }
  function draw(version){
    renderer.getDrawingBufferSize(size);
    camera.updateMatrixWorld();
    if(!target||target.width!==size.x||target.height!==size.y){
      release();
      target=new THREE.WebGLRenderTarget(size.x,size.y,{
        depthTexture:new THREE.DepthTexture(size.x,size.y,THREE.UnsignedIntType),
        minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,
        type:renderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType,
      });
      copy.uniforms.colour.value=target.texture;
      copy.uniforms.depth.value=target.depthTexture;
    }
    if(revision!==version||!world.equals(camera.matrixWorld)||!projection.equals(camera.projectionMatrix)){
      visitors.visible=false;
      try{
        renderer.setRenderTarget(target);
        renderer.render(scene,camera);
      }finally{renderer.setRenderTarget(null);visitors.visible=true;}
      world.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);revision=version;
    }
    renderer.render(quadScene,quadCamera);
    const background=scene.background,autoClear=renderer.autoClear;
    const visible=staticRoots.map(root=>root.visible);
    try{
      renderer.autoClear=false;scene.background=null;
      for(const root of staticRoots)root.visible=false;
      renderer.render(scene,camera);
    }finally{
      staticRoots.forEach((root,index)=>{root.visible=visible[index];});
      scene.background=background;renderer.autoClear=autoClear;
    }
  }
  return {draw,release};
}
