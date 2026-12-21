// The maze is a spanning tree of a rectangular 3D lattice, not a flat map.
export const DIRECTIONS = Object.freeze([
  {id:'north', dx:0, dy:0, dz:-1, opposite:'south', label:'北 ↑', key:'W'},
  {id:'east', dx:1, dy:0, dz:0, opposite:'west', label:'东 →', key:'D'},
  {id:'south', dx:0, dy:0, dz:1, opposite:'north', label:'南 ↓', key:'S'},
  {id:'west', dx:-1, dy:0, dz:0, opposite:'east', label:'西 ←', key:'A'},
  {id:'up', dx:0, dy:1, dz:0, opposite:'down', label:'上一层', key:'E'},
  {id:'down', dx:0, dy:-1, dz:0, opposite:'up', label:'下一层', key:'Q'}
]);
export const LEVELS = {easy:{x:4,y:3,z:4},normal:{x:5,y:4,z:5},hard:{x:6,y:5,z:6}};
export const idOf = (x,y,z) => [x,y,z].join(',');
export function rng(seed) {
  let a=seed>>>0; return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
}
export function createMaze(dim, seed) {
  const random=rng(seed), cells=new Map(), edges=[];
  for(let y=0;y<dim.y;y++)for(let z=0;z<dim.z;z++)for(let x=0;x<dim.x;x++){
    const id=idOf(x,y,z);cells.set(id,{id,x,y,z,links:{}});
  }
  const start=idOf(0,0,0), visited=new Set([start]), stack=[start];
  while(stack.length){
    const current=cells.get(stack.at(-1));
    const options=DIRECTIONS.map(d=>({d,n:cells.get(idOf(current.x+d.dx,current.y+d.dy,current.z+d.dz))})).filter(({n})=>n&&!visited.has(n.id));
    if(!options.length){stack.pop();continue;}
    const {d,n}=options[Math.floor(random()*options.length)];
    current.links[d.id]=n.id;n.links[d.opposite]=current.id;
    edges.push({a:current.id,b:n.id,vertical:d.dy!==0});visited.add(n.id);stack.push(n.id);
  }
  const maze={dim:{...dim},seed:seed>>>0,cells,edges,start};
  const distances=distanceMap(maze,start);
  // The exit is the farthest cell on the top level, so a solution necessarily changes floors.
  maze.goal=[...cells.values()].filter(c=>c.y===dim.y-1).sort((a,b)=>distances.get(b.id)-distances.get(a.id))[0].id;
  maze.distance=distances.get(maze.goal);return maze;
}
export function distanceMap(maze,start) {
  const queue=[start], d=new Map([[start,0]]);
  for(let i=0;i<queue.length;i++)for(const next of Object.values(maze.cells.get(queue[i]).links))if(!d.has(next)){d.set(next,d.get(queue[i])+1);queue.push(next);}
  return d;
}
export function shortestPath(maze,start,goal=maze.goal) {
  const queue=[start], previous=new Map([[start,null]]);
  for(let i=0;i<queue.length;i++){
    const cur=queue[i];if(cur===goal)break;
    for(const [dir,next] of Object.entries(maze.cells.get(cur).links)){
      if(!previous.has(next)){previous.set(next,{cur,dir});queue.push(next);}
    }
  }
  if(!previous.has(goal))return null;
  const moves=[];let cur=goal;
  while(cur!==start){const p=previous.get(cur);moves.push(p.dir);cur=p.cur;}
  return moves.reverse();
}
export function step(maze, current, direction) {
  return maze.cells.get(current)?.links[direction]??current;
}
