import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cameraDirections,newMotion,advanceMotion,motionPosition,availableDirections} from '../motion-core.mjs';
import {createMaze,LEVELS,shortestPath} from '../maze-core.mjs';
test('four cardinal views, rotations and hysteresis',()=>{
  for(const [x,z,fwd,right] of [[0,-1,'north','east'],[1,0,'east','south'],[0,1,'south','west'],[-1,0,'west','north']]){
    const m=cameraDirections(x,z,'north');assert.equal(m.forward,fwd);assert.equal(m.right,right);
  }
  assert.equal(cameraDirections(.75,-.66,'north').forward,'north');
  assert.equal(cameraDirections(.9,-.43,'north').forward,'east');
  assert.equal(cameraDirections(.66,-.75,'east').forward,'east');
});
test('continuous progress, stop, reverse, illegal turn and correct traversal',()=>{
  for(let seed=0;seed<300;seed++){
    const maze=createMaze(LEVELS.easy,seed),state=newMotion(maze.start),path=shortestPath(maze,maze.start);
    const dir=path[0],opp={north:'south',south:'north',east:'west',west:'east',up:'down',down:'up'}[dir];
    const start=motionPosition(maze,state);const moved=advanceMotion(maze,state,dir,.7);
    assert.equal(moved.arrived.length,0);assert.ok(state.edge.progress>.69);assert.notDeepEqual(motionPosition(maze,state),start);
    const before=motionPosition(maze,state);advanceMotion(maze,state,dir,0);assert.deepEqual(motionPosition(maze,state),before);
    const perpendicular=['north','east','south','west','up','down'].find(d=>!availableDirections(maze,state).includes(d));
    assert.equal(advanceMotion(maze,state,perpendicular,20).moved,0);assert.deepEqual(motionPosition(maze,state),before);
    advanceMotion(maze,state,opp,.7);assert.equal(state.edge,null);assert.deepEqual(motionPosition(maze,state),start);
    for(const d of path){
      const length=['up','down'].includes(d)?4.15:3;
      for(let i=0;i<10;i++)advanceMotion(maze,state,d,length/10);
      assert.equal(state.edge,null);
    }
    assert.equal(state.node,maze.goal);
  }
});
