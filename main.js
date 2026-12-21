import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createMaze, LEVELS, DIRECTIONS, shortestPath, step, idOf} from './maze-core.mjs';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const C={space:3.0,height:4.15,colors:[0x68b6c0,0x859bc8,0xad93cf,0xb6be83,0xdca87d]};
let scene,camera,renderer,orbit,world,player,goalMesh,trailGroup,maze,cell,visited,mode='all',viewFloor=0,moves=0,startTime=null,endTime=null,won=false,historyOpen=false,motion=null,hint=null;
let platforms=new Map(), edgeMeshes=[], indicators=[], gridMeshes=[], trailMarkers=new Map();
const historyKey='spatial-maze-v2-records';
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const target=new THREE.Vector3();
function worldPos(c){return new THREE.Vector3((c.x-(maze.dim.x-1)/2)*C.space,c.y*C.height,(c.z-(maze.dim.z-1)/2)*C.space);}
function mat(color,extra={}){return new THREE.MeshStandardMaterial({color,roughness:.65,metalness:.12,...extra});}
function box(w,h,d,material){return new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);}
function cylinder(r1,r2,h,material,seg=8){return new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,seg),material);}
function addBox(group,w,h,d,material,x,y,z){const m=box(w,h,d,material);m.position.set(x,y,z);group.add(m);return m;}
function setOpacity(group,opacity){
  group.traverse(o=>{if(!o.isMesh)return;const materials=Array.isArray(o.material)?o.material:[o.material];for(const m of materials){if(m.userData.baseOpacity===undefined)m.userData.baseOpacity=m.opacity;const alpha=m.userData.baseOpacity*opacity;m.opacity=alpha;m.transparent=alpha<.999;m.depthWrite=alpha>.96;}});
}
function disposeWorld(){if(!world)return;world.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{if(m.map)m.map.dispose();m.dispose();});}});scene.remove(world);}
function label(text,color='#91b5bb',size=0.58){
  const c=document.createElement('canvas');c.width=256;c.height=96;const ctx=c.getContext('2d');ctx.font='bold 42px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(text,128,48);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));s.scale.set(size*2.5,size,1);return s;
}
function init(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x101e29);scene.fog=new THREE.Fog(0x101e29,65,145);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;$('#viewport').append(renderer.domElement);renderer.domElement.setAttribute('aria-label','可旋转的三维迷宫');
  camera=new THREE.PerspectiveCamera(42,1,.1,250);
  orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.dampingFactor=.075;orbit.minDistance=5;orbit.maxDistance=95;orbit.maxPolarAngle=Math.PI*.94;
  scene.add(new THREE.HemisphereLight(0xc1e4ff,0x46504c,2.4));const sun=new THREE.DirectionalLight(0xffe0b5,2.1);sun.position.set(18,28,13);scene.add(sun);const fill=new THREE.DirectionalLight(0xa3c4ff,1.1);fill.position.set(-22,10,-14);scene.add(fill);
  new ResizeObserver(resize).observe($('#viewport'));resize();$('#loading').remove();
  renderer.setAnimationLoop(animate);
}
function resize(){if(!renderer)return;const v=$('#viewport');if(v.clientWidth&&v.clientHeight){renderer.setSize(v.clientWidth,v.clientHeight);camera.aspect=v.clientWidth/v.clientHeight;camera.updateProjectionMatrix();}}
function buildScene(){
  disposeWorld();world=new THREE.Group();scene.add(world);platforms=new Map();edgeMeshes=[];indicators=[];trailMarkers=new Map();gridMeshes=[];trailGroup=new THREE.Group();world.add(trailGroup);
  // Small platforms mark cells. A bridge exists if and only if the graph has that edge.
  for(const c of maze.cells.values()){
    const p=worldPos(c),g=new THREE.Group(),color=C.colors[c.y];g.position.copy(p);
    addBox(g,1.46,.22,1.46,mat(color,{emissive:color,emissiveIntensity:.09}),0,-.12,0);
    addBox(g,1.05,.035,1.05,mat(0xcde9e9,{emissive:0x324e55,emissiveIntensity:.22}),0,.015,0);
    if(c.links.up||c.links.down){
      const mark=new THREE.Mesh(new THREE.RingGeometry(.38,.49,24),new THREE.MeshBasicMaterial({color:0xe9bc76,side:THREE.DoubleSide}));mark.rotation.x=-Math.PI/2;mark.position.y=.055;g.add(mark);
    }
    if(c.id===maze.start){const startRing=new THREE.Mesh(new THREE.RingGeometry(.63,.72,32),new THREE.MeshBasicMaterial({color:0x80e0d4,side:THREE.DoubleSide}));startRing.rotation.x=-Math.PI/2;startRing.position.y=.06;g.add(startRing);}
    world.add(g);platforms.set(c.id,g);
  }
  for(const e of maze.edges){
    const a=maze.cells.get(e.a),b=maze.cells.get(e.b),p=worldPos(a),q=worldPos(b),g=new THREE.Group(),mid=p.clone().add(q).multiplyScalar(.5);g.position.copy(mid);
    if(e.vertical){
      const color=0xe9bc76,rodMat=mat(color,{emissive:0x7f5126,emissiveIntensity:.26});
      for(const x of [-.42,.42]){const rod=cylinder(.045,.045,C.height,rodMat);rod.position.set(x,0,0);g.add(rod);}
      for(let i=-3;i<=3;i++){addBox(g,.9,.055,.08,rodMat,0,i*C.height/8,0);}
      const shaft=cylinder(.12,.12,C.height,mat(0xf7ce84,{transparent:true,opacity:.18,emissive:0xe9bc76,emissiveIntensity:.3}),12);g.add(shaft);
      // Vertical links have short, unmistakable ladder stubs if one end is outside the cut.
      for(const endpoint of [a,b]){
        const s=new THREE.Group();s.position.copy(worldPos(endpoint));const sign=endpoint.y===Math.min(a.y,b.y)?1:-1;
        for(const x of [-.42,.42]){const r=cylinder(.045,.045,.75,mat(0xe9bc76));r.position.set(x,sign*.375,0);s.add(r);}
        addBox(s,.9,.05,.07,mat(0xe9bc76),0,sign*.3,0);
        const tip=label(sign===1?'↑':'↓','#f3c780',.43);tip.position.set(0,sign===1?1.04:.23,.65);s.add(tip);
        world.add(s);indicators.push({node:endpoint.id,other:endpoint.id===a.id?b.id:a.id,mesh:s});
      }
    }else{
      const floor=C.colors[a.y],alongX=a.x!==b.x;
      addBox(g,alongX?C.space-1.37:.66,.16,alongX?.66:C.space-1.37,mat(floor,{emissive:floor,emissiveIntensity:.07}),0,-.09,0);
      addBox(g,alongX?C.space-1.37:.045,.028,alongX?.045:C.space-1.37,mat(0xc1e0e1,{emissive:0x638b90,emissiveIntensity:.45}),0,.015,0);
    }
    world.add(g);edgeMeshes.push({a:e.a,b:e.b,mesh:g,vertical:e.vertical});
  }
  for(let y=0;y<maze.dim.y;y++){
    const layer=new THREE.Group();layer.position.y=y*C.height-.25;const size=(Math.max(maze.dim.x,maze.dim.z)-1)*C.space+3;
    const grid=new THREE.GridHelper(size,Math.max(maze.dim.x,maze.dim.z)*2,0x3c5c66,0x263d48);
    grid.material.transparent=true;grid.material.opacity=.2;layer.add(grid);
    const l=label('L'+(y+1),'#90aeb2',.62);l.position.set(-((maze.dim.x-1)*C.space/2)-1.45,.15,-((maze.dim.z-1)*C.space/2)-.9);layer.add(l);world.add(layer);gridMeshes.push(layer);
  }
  const north=label('北 N','#a7c1c4',.66);north.position.set(0,-.15,-(maze.dim.z-1)*C.space/2-2.2);world.add(north);const east=label('东 E','#a7c1c4',.66);east.position.set((maze.dim.x-1)*C.space/2+2.1,-.15,0);world.add(east);
  // The exit beacon never aliases a corridor below it.
  goalMesh=new THREE.Group();goalMesh.position.copy(worldPos(maze.cells.get(maze.goal)));
  const beam=cylinder(.31,.54,1.7,mat(0xff785e,{transparent:true,opacity:.3,emissive:0xff442a,emissiveIntensity:.65}),16);beam.position.y=.85;goalMesh.add(beam);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.64,.07,10,32),new THREE.MeshBasicMaterial({color:0xff8672}));ring.rotation.x=Math.PI/2;ring.position.y=.14;goalMesh.add(ring);
  const gl=label('出口','#ffb09d',.64);gl.position.y=1.95;goalMesh.add(gl);world.add(goalMesh);
  player=new THREE.Group();const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.45,2),mat(0x7ce1d4,{emissive:0x1b9f90,emissiveIntensity:1.2,roughness:.42}));orb.position.y=.48;orb.material.depthTest=false;orb.renderOrder=20;player.add(orb);
  const playerRing=new THREE.Mesh(new THREE.TorusGeometry(.58,.045,8,28),new THREE.MeshBasicMaterial({color:0x8af6e6}));playerRing.rotation.x=Math.PI/2;playerRing.position.y=.10;playerRing.material.depthTest=false;playerRing.renderOrder=20;player.add(playerRing);
  const pl=label('你','#a8fff2',.52);pl.position.y=1.32;pl.renderOrder=21;pl.scale.multiplyScalar(1.4);player.add(pl);world.add(player);player.position.copy(worldPos(maze.cells.get(cell)));
  refreshVisibility();resetCamera();
}
function resetCamera(top=false){
  const width=Math.max(maze.dim.x,maze.dim.z)*C.space, height=(maze.dim.y-1)*C.height;
  const center=mode==='all'?height/2:mode==='single'?viewFloor*C.height:viewFloor*C.height/2;
  target.set(0,center,0);orbit.target.copy(target);
  const extent=Math.max(width, height*(mode==='all'?1:.8));
  if(top){camera.position.set(0,center+extent*2.2,.04);}else{camera.position.set(extent*1.36,center+extent*1.13,extent*1.45);}
  camera.lookAt(target);orbit.update();
}
function layerVisible(y){return mode==='all'||(mode==='cut'?y<=viewFloor:y===viewFloor);}
function layerOpacity(y){return mode==='all'?(y===maze.cells.get(cell).y?1:.52):mode==='cut'?(y===viewFloor?1:.46):1;}
function refreshVisibility(){
  for(const c of maze.cells.values()){const mesh=platforms.get(c.id);mesh.visible=layerVisible(c.y);if(mesh.visible)setOpacity(mesh,layerOpacity(c.y));}
  for(const edge of edgeMeshes){const a=maze.cells.get(edge.a),b=maze.cells.get(edge.b);edge.mesh.visible=layerVisible(a.y)&&layerVisible(b.y);if(edge.mesh.visible)setOpacity(edge.mesh,Math.max(layerOpacity(a.y),layerOpacity(b.y)));}
  for(const ind of indicators){const a=maze.cells.get(ind.node),b=maze.cells.get(ind.other);ind.mesh.visible=layerVisible(a.y)&&!layerVisible(b.y);}
  gridMeshes.forEach((m,y)=>{m.visible=layerVisible(y);});
  // In a slice of another floor, the player/exit is intentionally absent; the sidebar states the true floor.
  player.visible=layerVisible(maze.cells.get(cell).y);goalMesh.visible=layerVisible(maze.cells.get(maze.goal).y);
  for(const [id,m] of trailMarkers){m.visible=layerVisible(maze.cells.get(id).y);}
}
function markVisit(id){
  if(trailMarkers.has(id))return;
  const m=new THREE.Mesh(new THREE.RingGeometry(.33,.40,16),new THREE.MeshBasicMaterial({color:0x93a7ed,side:THREE.DoubleSide,transparent:true,opacity:.75}));m.rotation.x=-Math.PI/2;m.position.copy(worldPos(maze.cells.get(id)));m.position.y=.07;trailGroup.add(m);trailMarkers.set(id,m);
}
function seed32(){return crypto.getRandomValues(new Uint32Array(1))[0];}
function newMaze(s=seed32()){
  maze=createMaze(LEVELS[$('#difficulty').value],s);cell=maze.start;visited=new Set([cell]);moves=0;startTime=null;endTime=null;won=false;motion=null;hint=null;viewFloor=0;
  $('#follow').checked=true;$('#slice').max=maze.dim.y;$('#win').hidden=true;$('#status').textContent='探索中';
  buildScene();markVisit(cell);updateUI();$('#move-note').textContent='亮起的按键代表当前位置可通行的方向。';
}
function formatTime(ms){const total=Math.max(0,Math.floor(ms/1000));return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');}
function elapsed(){return startTime===null?0:(endTime??performance.now())-startTime;}
function tryMove(dir){
  if(!maze||won||motion)return;
  const next=step(maze,cell,dir);
  if(next===cell){$('#move-note').textContent='此方向没有连接通道。';return;}
  if(startTime===null)startTime=performance.now();
  const previous=cell;cell=next;moves++;hint=null;visited.add(cell);markVisit(previous);markVisit(cell);
  const newFloor=maze.cells.get(cell).y;
  if($('#follow').checked)viewFloor=newFloor;
  const from=player.position.clone(),to=worldPos(maze.cells.get(cell));
  motion={from,to,start:performance.now(),duration:reduceMotion?0:(maze.cells.get(previous).y!==newFloor?300:160)};
  refreshVisibility();updateUI();$('#move-note').textContent=newFloor!==maze.cells.get(previous).y?'已通过竖梯，进入第 '+(newFloor+1)+' 层。':'已移动到相邻平台。';
  if(cell===maze.goal){won=true;endTime=performance.now();updateUI();finish();}
}
function getHistory(){try{const x=JSON.parse(localStorage.getItem(historyKey)||'[]');return Array.isArray(x)?x:[];}catch{return [];}}
function finish(){
  const actual=Math.round(elapsed()/1000),record={seed:maze.seed,difficulty:$('#difficulty').value,seconds:actual,moves,date:new Date().toISOString()};const records=getHistory();records.unshift(record);try{localStorage.setItem(historyKey,JSON.stringify(records.slice(0,30)));}catch{}
  $('#status').textContent='已完成';$('#win-summary').textContent='用时 '+formatTime(elapsed())+' · '+moves+' 步 · 最短路径 '+maze.distance+' 步';$('#win').hidden=false;renderHistory();
}
function renderHistory(){
  const h=$('#history');h.replaceChildren();const records=getHistory();
  if(!records.length){h.textContent='暂无新版本的通关记录。';return;}
  for(const r of records.slice(0,5)){const d=document.createElement('div');d.textContent=(new Date(r.date).toLocaleDateString('zh-CN'))+' · '+({easy:'入门',normal:'标准',hard:'挑战'}[r.difficulty]??'')+' · '+formatTime(r.seconds*1000)+' · '+r.moves+'步';h.append(d);}
}
function updateUI(){
  const c=maze.cells.get(cell);$('#moves').textContent=moves;$('#timer').textContent=formatTime(elapsed());$('#floor').textContent=(c.y+1)+'/'+maze.dim.y;$('#position').textContent='('+(c.x+1)+','+(c.y+1)+','+(c.z+1)+')';$('#seed').textContent=maze.seed.toString(36).toUpperCase();
  $('#slice').value=viewFloor+1;$('#slice-label').textContent=viewFloor+1;$('#map-floor').textContent='L'+(viewFloor+1);
  $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  $$('[data-move]').forEach(b=>{const active=Boolean(c.links[b.dataset.move])&&!won;b.disabled=!active;b.classList.toggle('available',active);b.classList.toggle('hinted',hint===b.dataset.move);});
  $('#view-note').textContent=mode==='all'?'全景显示全部楼层，玩家所在层高亮。':mode==='cut'?'切片隐藏观察层上方的结构。':'仅保留观察层及跨层梯口。';
  if(viewFloor!==c.y)$('#view-note').textContent+=' 玩家位于 L'+(c.y+1)+'。';
  drawMap();
}
function drawMap(){
  const canvas=$('#map'),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#11232c';ctx.fillRect(0,0,w,h);
  const pad=39,unit=Math.min((w-2*pad)/(maze.dim.x-1),(h-2*pad)/(maze.dim.z-1));const xy=c=>[pad+c.x*unit,pad+c.z*unit];
  ctx.font='13px system-ui';ctx.fillStyle='#9ab7bb';ctx.textAlign='center';ctx.fillText('北 N',w/2,20);ctx.textAlign='right';ctx.fillText('E',w-9,h/2);
  const layer=[...maze.cells.values()].filter(c=>c.y===viewFloor);
  ctx.lineCap='round';for(const c of layer){let [x,y]=xy(c);for(const dir of ['east','south'])if(c.links[dir]){const [xx,yy]=xy(maze.cells.get(c.links[dir]));ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.strokeStyle='#5d858e';ctx.lineWidth=4;ctx.stroke();}}
  for(const c of layer){let [x,y]=xy(c);ctx.beginPath();ctx.arc(x,y,c.id===cell?9:visited.has(c.id)?5.5:4,0,Math.PI*2);ctx.fillStyle=c.id===cell?'#82efd9':c.id===maze.goal?'#ff876e':visited.has(c.id)?'#a1b7ee':'#78939c';ctx.fill();
    if(c.links.up||c.links.down){ctx.font='bold 13px system-ui';ctx.fillStyle='#e9bc76';ctx.textAlign='center';ctx.fillText(c.links.up&&c.links.down?'↕':c.links.up?'↑':'↓',x,y-11);}
    if(c.id===maze.goal){ctx.font='bold 11px system-ui';ctx.fillStyle='#ff9d8b';ctx.textAlign='center';ctx.fillText('出口',x,y+17);}
  }
}
function changeMode(m){mode=m;refreshVisibility();updateUI();resetCamera();}
function moveHint(){if(won)return;const path=shortestPath(maze,cell);if(path?.length){hint=path[0];updateUI();const d=DIRECTIONS.find(d=>d.id===hint);$('#move-note').textContent='下一步提示：'+d.label+'（'+d.key+'）。';}}
function animate(){
  if(!renderer||!maze)return;
  if(motion){const t=motion.duration?Math.min(1,(performance.now()-motion.start)/motion.duration):1;player.position.lerpVectors(motion.from,motion.to,t*t*(3-2*t));if(t>=1)motion=null;}
  if(startTime!==null&&!won)$('#timer').textContent=formatTime(elapsed());orbit.update();renderer.render(scene,camera);
}
const keyMap={w:'north',a:'west',s:'south',d:'east',arrowup:'north',arrowleft:'west',arrowdown:'south',arrowright:'east',e:'up',q:'down'};
window.addEventListener('keydown',e=>{if(e.ctrlKey||e.altKey||e.metaKey||['SELECT','INPUT','TEXTAREA'].includes(e.target.tagName))return;const d=keyMap[e.key.toLowerCase()];if(d){e.preventDefault();tryMove(d);}});
$$('[data-move]').forEach(b=>b.addEventListener('click',()=>tryMove(b.dataset.move)));
$$('[data-mode]').forEach(b=>b.addEventListener('click',()=>changeMode(b.dataset.mode)));
$('#slice').addEventListener('input',e=>{$('#follow').checked=false;viewFloor=Number(e.target.value)-1;if(mode==='all')mode='cut';refreshVisibility();updateUI();});
$('#follow').addEventListener('change',e=>{if(e.target.checked){viewFloor=maze.cells.get(cell).y;refreshVisibility();updateUI();}});
$('#hint').addEventListener('click',moveHint);$('#reset-camera').addEventListener('click',()=>resetCamera());$('#top-view').addEventListener('click',()=>resetCamera(true));
$('#new-maze').addEventListener('click',()=>newMaze());$('#difficulty').addEventListener('change',()=>newMaze());$('#restart').addEventListener('click',()=>newMaze(maze.seed));$('#win-restart').addEventListener('click',()=>newMaze(maze.seed));$('#win-next').addEventListener('click',()=>newMaze());
$('#history-toggle').addEventListener('click',()=>{historyOpen=!historyOpen;$('#history').hidden=!historyOpen;if(historyOpen)renderHistory();});
try{init();newMaze();}catch(e){console.error(e);const el=$('#loading')||document.createElement('div');el.className='load';el.textContent='无法初始化 3D 图形，请检查浏览器 WebGL 支持或网络连接。';if(!el.parentElement)$('#viewport').append(el);}
