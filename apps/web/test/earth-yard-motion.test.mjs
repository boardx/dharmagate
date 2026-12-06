import assert from 'node:assert/strict';
import test from 'node:test';
import {aimAvatarPose,displayedAvatarPose} from '../src/earth/yard-avatar-motion.mjs';

const pose=(x,z=0,yaw=0)=>({x,z,yaw});

test('renders between samples, retargets continuously and holds the exact final pose during packet loss',()=>{
  const initial=aimAvatarPose(null,pose(0),0);
  const first=aimAvatarPose(initial,pose(.5),100);
  assert.equal(displayedAvatarPose(first,150).x,.2);
  const next=aimAvatarPose(first,pose(.8),150);
  assert.deepEqual(displayedAvatarPose(next,150),displayedAvatarPose(first,150));
  assert.equal(aimAvatarPose(next,pose(.8),200),next);
  for(const t of [275,600,1800])assert.equal(displayedAvatarPose(next,t),next.to);
});

test('takes the shortest heading path and snaps on reconnect, teleport, blocked terrain or direct display',()=>{
  const start=aimAvatarPose(null,pose(4,2,359*Math.PI/180),0);
  const end=pose(4,2,Math.PI/180);
  const turn=aimAvatarPose(start,end,5);
  assert.ok(Math.abs(displayedAvatarPose(turn,67.5).yaw-2*Math.PI)<1e-9);
  assert.equal(aimAvatarPose(start,pose(10),10).from,null);
  assert.equal(aimAvatarPose(null,end,10).from,null);
  assert.equal(aimAvatarPose(start,end,10,true).from,null);
  const blocked=aimAvatarPose(start,pose(5,2),10,false,(_x,_z,nx)=>nx>=4.5&&nx<=4.7);
  assert.equal(blocked.from,null);
});
