import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMaze, LEVELS, DIRECTIONS, distanceMap, shortestPath, step} from '../maze-core.mjs';
for(const [level,dim] of Object.entries(LEVELS)){
  test(level+' 1000 seeded 3D mazes: connectivity, mutual adjacency, path and determinism',()=>{
    for(let seed=0;seed<1000;seed++){
      const maze=createMaze(dim,seed);const n=dim.x*dim.y*dim.z;
      assert.equal(maze.cells.size,n);assert.equal(maze.edges.length,n-1);assert.equal(distanceMap(maze,maze.start).size,n);
      let vertical=0;
      for(const c of maze.cells.values()){
        for(const d of DIRECTIONS){
          const dest=step(maze,c.id,d.id);
          if(!c.links[d.id]){assert.equal(dest,c.id);continue;}
          const b=maze.cells.get(dest);assert.equal(b.links[d.opposite],c.id);assert.equal(b.x-c.x,d.dx);assert.equal(b.y-c.y,d.dy);assert.equal(b.z-c.z,d.dz);
          if(d.id==='up')vertical++;
        }
      }
      assert.ok(vertical>=dim.y-1);assert.equal(maze.cells.get(maze.goal).y,dim.y-1);
      const path=shortestPath(maze,maze.start);assert.equal(path.length,maze.distance);
      let pos=maze.start,changes=0;for(const d of path){const next=step(maze,pos,d);assert.notEqual(next,pos);pos=next;if(d==='up'||d==='down')changes++;}assert.equal(pos,maze.goal);assert.ok(changes>=dim.y-1);
      if(seed<5)assert.deepEqual(createMaze(dim,seed).edges,maze.edges);
    }
  });
}
