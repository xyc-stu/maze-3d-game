import {DIRECTIONS, step} from './maze-core.mjs';
const opposite = Object.fromEntries(DIRECTIONS.map(d=>[d.id,d.opposite]));
const compass = ['north','east','south','west'];
// Camera's horizontal forward vector snapped to the closest grid axis.
// 7 degrees of hysteresis prevents directions flickering near a 45-degree boundary.
export function cameraDirections(x,z,previous='north',hysteresis=7*Math.PI/180){
  if(Math.hypot(x,z)<1e-6)x=0,z=-1;
  const yaw=Math.atan2(x,-z), angle=Math.PI/2;
  const old=compass.indexOf(previous);
  const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  const idx=old>=0&&Math.abs(diff(yaw,old*angle))<=angle/2+hysteresis?old:((Math.round(yaw/angle)%4)+4)%4;
  return {forward:compass[idx],right:compass[(idx+1)%4],back:compass[(idx+2)%4],left:compass[(idx+3)%4],up:'up',down:'down'};
}
export function newMotion(node){return {node,edge:null};}
export function availableDirections(maze,state){
  return state.edge?[state.edge.dir,opposite[state.edge.dir]]:Object.keys(maze.cells.get(state.node).links);
}
export function motionPosition(maze,state){
  const a=maze.cells.get(state.node);
  if(!state.edge)return {x:a.x,y:a.y,z:a.z};
  const b=maze.cells.get(state.edge.to),t=state.edge.progress/state.edge.length;
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};
}
// Advance by a physical distance along a linked edge. Release stops immediately;
// reversal is allowed anywhere on an edge, and turns only at a junction.
export function advanceMotion(maze,state,dir,distance,spacing={horizontal:3,vertical:4.15}){
  const arrived=[];let moved=0,remaining=Math.max(0,distance);
  while(remaining>1e-8){
    if(!state.edge){
      const next=step(maze,state.node,dir);if(next===state.node)break;
      const isVertical=dir==='up'||dir==='down';
      state.edge={to:next,dir,progress:0,length:isVertical?spacing.vertical:spacing.horizontal};
    }
    const e=state.edge,forward=dir===e.dir,backward=dir===opposite[e.dir];
    if(!forward&&!backward)break;
    const amount=Math.min(remaining,forward?e.length-e.progress:e.progress);
    e.progress+=forward?amount:-amount;remaining-=amount;moved+=amount;
    if(forward&&e.progress>=e.length-1e-8){
      const old=state.node;state.node=e.to;state.edge=null;arrived.push({from:old,to:state.node,dir});
      if(state.node===maze.goal)break;
    }else if(backward&&e.progress<=1e-8){
      state.edge=null;
    }else break;
  }
  return {arrived,moved};
}
