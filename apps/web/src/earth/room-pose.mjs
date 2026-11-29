// Both clients project the same area's terrain grid into their local scene.
const sceneEdge=.48;
const round=value=>Math.round(value*1e6)/1e6;
const clip=(value,min,max)=>Math.max(min,Math.min(max,value));

export function readRoomPose(value){
  if(!value||!Number.isFinite(value.u)||Math.abs(value.u)>sceneEdge||
    !Number.isFinite(value.v)||Math.abs(value.v)>sceneEdge||
    !Number.isInteger(value.heading)||value.heading<0||value.heading>=360)return null;
  return {u:round(value.u),v:round(value.v),heading:value.heading};
}

export function encodeRoomPose(x,z,yaw,[width,depth]){
  return {
    // Older room workers and clients still read the original x/z fields.
    x:round(clip(x/(width*.45)*9,-9,9)),
    z:round(clip((z/(depth*.9)+.5)*13,0,13)),
    pose:{
      u:round(clip(x/width,-sceneEdge,sceneEdge)),
      v:round(clip(z/depth,-sceneEdge,sceneEdge)),
      heading:(Math.round(yaw*180/Math.PI)%360+360)%360,
    },
  };
}

export function decodeRoomPose(member,[width,depth]){
  if(member.poseReady===false)return null;
  const pose=readRoomPose(member.pose);
  if(pose)return {x:pose.u*width,z:pose.v*depth,yaw:pose.heading*Math.PI/180};
  if(!Number.isFinite(member.x)||!Number.isFinite(member.z))return null;
  return {x:member.x/9*width*.45,z:(member.z/13-.5)*depth*.9};
}
