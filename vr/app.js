import * as THREE from './three.module.min.js';
// Model units are feet. x: 0 = right wall, 30 = left wall (from the front). z: 0 = front doors, 100 = back wall.
let SIZE=1.15,F=0.3048*SIZE; // SIZE 1 is true scale; above 1 offsets how headsets make rooms feel small
const FT=0.3048,V3=THREE.Vector3;
const canvas=document.getElementById('c');
const R=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
R.setPixelRatio(Math.min(devicePixelRatio,2));R.xr.enabled=true;R.xr.setReferenceSpaceType('local-floor');
const sc=new THREE.Scene();sc.background=new THREE.Color(0xa9cde8);sc.fog=new THREE.Fog(0xa9cde8,120,420);
const cam=new THREE.PerspectiveCamera(70,1,0.08,600);
const rig=new THREE.Group();rig.add(cam);sc.add(rig);cam.position.y=5.6*FT;cam.rotation.order='YXZ';
const world=new THREE.Group();world.scale.setScalar(F);sc.add(world);
const hemi=new THREE.HemisphereLight(0xffffff,0x9a9384,2.3);sc.add(hemi);
const sun=new THREE.DirectionalLight(0xfff4e0,1.5);sun.position.set(-40,80,-50);sc.add(sun);

// ---------- helpers
const mats={};
const mat=(c,o=1)=>mats[c+'_'+o]||(mats[c+'_'+o]=new THREE.MeshLambertMaterial({color:c,transparent:o<1,opacity:o,side:THREE.DoubleSide,depthWrite:o>=1}));
function put(g,geo,m,x,y,z){const q=new THREE.Mesh(geo,m);q.position.set(x,y,z);g.add(q);return q}
const box=(g,w,h,d,x,y,z,c,o)=>put(g,new THREE.BoxGeometry(w,h,d),mat(c,o),x+w/2,y+h/2,z+d/2);
const flat=(g,w,d,x,z,c,y)=>{const m=put(g,new THREE.PlaneGeometry(w,d),mat(c),x+w/2,y,z+d/2);m.rotation.x=-Math.PI/2;return m};
const cylZ=(g,r,l,x,y,z,c)=>{const m=put(g,new THREE.CylinderGeometry(r,r,l,14),mat(c),x,y,z);m.rotation.x=Math.PI/2;return m};
const cylX=(g,r,l,x,y,z,c)=>{const m=put(g,new THREE.CylinderGeometry(r,r,l,14),mat(c),x,y,z);m.rotation.z=Math.PI/2;return m};
const cylY=(g,r,l,x,y,z,c)=>put(g,new THREE.CylinderGeometry(r,r,l,14),mat(c),x,y+l/2,z);
const UP=new V3(0,1,0),BG=new THREE.BoxGeometry(1,1,1);
function beam(g,a,b,t,c){const A=new V3(...a),v=new V3(...b).sub(A),l=v.length();if(l<.01)return;const m=new THREE.Mesh(BG,mat(c));m.position.copy(A).addScaledVector(v,.5);m.scale.set(t,l,t);m.quaternion.setFromUnitVectors(UP,v.divideScalar(l));g.add(m)}
function quad(g,p,m){const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute([p[0],p[1],p[2],p[0],p[2],p[3]].flat(),3));q.computeVertexNormals();const s=new THREE.Mesh(q,m);g.add(s);return s}
function segs(g,a,c){const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(a,3));const l=new THREE.LineSegments(q,new THREE.LineBasicMaterial({color:c}));l.raycast=()=>{};g.add(l)}
function clear(g){g.traverse(o=>{if(o!==g&&o.geometry&&o.geometry!==BG)o.geometry.dispose()});g.clear()}
// Merge every solid mesh in a group into one draw call so the Quest keeps its frame rate.
const bakeMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
function bake(g){g.updateMatrixWorld(true);const inv=g.matrixWorld.clone().invert(),P=[],N=[],C=[],dead=[];const v=new V3(),nm=new THREE.Matrix3(),mx=new THREE.Matrix4();
g.traverse(o=>{if(!o.isMesh||o.userData.keep)return;const ms=[].concat(o.material);if(ms.some(m=>m.transparent||m.map||m.isMeshBasicMaterial))return;
const q=o.geometry.index?o.geometry.toNonIndexed():o.geometry,p=q.attributes.position,n=q.attributes.normal;mx.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(mx);
const gr=Array.isArray(o.material)&&q.groups.length?q.groups:[{start:0,count:p.count,materialIndex:0}];
gr.forEach(k=>{const c=ms[k.materialIndex].color;for(let i=k.start;i<Math.min(p.count,k.start+k.count);i++){v.fromBufferAttribute(p,i).applyMatrix4(mx);P.push(v.x,v.y,v.z);v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();N.push(v.x,v.y,v.z);C.push(c.r,c.g,c.b)}});
dead.push(o)});
dead.forEach(o=>{o.parent.remove(o);if(o.geometry!==BG)o.geometry.dispose()});
if(P.length){const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(P,3));q.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));q.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.add(new THREE.Mesh(q,bakeMat))}}
const grp=(p=world)=>{const g=new THREE.Group();p.add(g);return g};
function textPlane(g,lines,w,h,x,y,z,ry,bg='#13202c',fg='#ffffff'){const cv=document.createElement('canvas');cv.width=1024;cv.height=Math.round(1024*h/w);const k=cv.getContext('2d');k.fillStyle=bg;k.fillRect(0,0,cv.width,cv.height);k.fillStyle=fg;k.textBaseline='middle';const lh=cv.height/(lines.length+.6);
lines.forEach((t,i)=>{let s=lh*(i?.56:.72);k.font=(i?'500 ':'700 ')+s+'px sans-serif';const tw=k.measureText(t).width;if(tw>940){s*=940/tw;k.font=(i?'500 ':'700 ')+s+'px sans-serif'}k.fillText(t,42,lh*(i+.8))});
const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t}));m.position.set(x,y,z);m.rotation.y=ry;g.add(m);return m}

// ---------- state
const S={door:false,pt:true,tr:false,tm:false,pl:false,rk:false,bl:false,cg:false,pa:false,mz:false,pb:false,man:true,siding:true};
const W=18,PITCH=4/12,R2=15*PITCH;let spacing=8,barH=15,turfMode='both';
const top=x=>W+Math.min(x,30-x)*PITCH,bS=x=>W+Math.min(x,30-x)*PITCH/2,doorH=bS(8)-2;
const SB=100-198/12,PX=4.25,BZ=SB+2;

// ---------- outside
(function(){const g=grp();
const gr=new THREE.Mesh(new THREE.CircleGeometry(1300,48),mat(0x6f8f4e));gr.rotation.x=-Math.PI/2;gr.position.set(15,-.35,50);g.add(gr);
box(g,34,.3,104,-2,-.32,-2,0xb9b5aa);box(g,30,.3,54,0,-.33,-56,0xa9a69d);
flat(g,4,50,13,-50,0xc2603f,.03);
let s=11;const rnd=()=>(s=(s*9301+49297)%233280)/233280;
for(let i=0;i<46;i++){const a=i/46*Math.PI*2,r=1050+rnd()*120,h=90+rnd()*150+(i>8&&i<16?170:0);const m=put(g,new THREE.ConeGeometry(130+rnd()*60,h,5),mat(i%2?0x7f93a8:0x8ea2b6),15+Math.cos(a)*r,h/2-8,50+Math.sin(a)*r);m.rotation.y=rnd()*3}
bake(g);g.children.forEach(m=>{if(m.isMesh){m.material=bakeMat.clone();m.material.fog=false}});
textPlane(g,['Teton Vault, 30 x 100 ft','Left stick: walk (squeeze to jog)','Right stick sideways: turn','Right stick forward, let go: jump there','Trigger: open doors, fold gear, press buttons','A, B, X or Y: menu'],8,5,3.2,5,-1.2,Math.PI);
box(g,.25,7.4,.25,-.6,0,-1,0x5f5e5a);box(g,.25,7.4,.25,6.8,0,-1,0x5f5e5a)})();

// ---------- shell and frame
const sidG=grp(),frG=grp(),doorG=grp(),cwG=grp(),fixG=grp();let dL,dR,dPos=0;
const ribT=(()=>{const c=document.createElement('canvas');c.width=128;c.height=8;const k=c.getContext('2d');k.fillStyle='#fff';k.fillRect(0,0,128,8);[['#c9c9c9',0,6],['#f4f4f4',6,8],['#9f9f9f',14,5],['#ececec',62,4]].forEach(([f,x,w])=>{k.fillStyle=f;k.fillRect(x,0,w,8)});const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;return t})();
const wallM=new THREE.MeshLambertMaterial({color:0xf4f2ec,map:ribT,side:THREE.DoubleSide}),roofM=new THREE.MeshLambertMaterial({color:0x6d6f70,map:ribT,side:THREE.DoubleSide}),ceilM=new THREE.MeshLambertMaterial({color:0xffffff,emissive:0x55585a,side:THREE.DoubleSide});
function panel(o,u,v,m){const U=new V3(...u),Vv=new V3(...v),A=new V3(...o),B=A.clone().add(U),C=B.clone().add(Vv),D=A.clone().add(Vv),lu=U.length(),lv=Vv.length();
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([A,B,C,A,C,D].flatMap(p=>[p.x,p.y,p.z]),3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,lu,0,lu,lv,0,0,lu,lv,0,lv],2));g.computeVertexNormals();sidG.add(new THREE.Mesh(g,m))}
function pent(){const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(30,0);s.lineTo(30,W);s.lineTo(15,W+R2);s.lineTo(0,W);s.closePath();return s}
let trussZ=[];
function build(){[sidG,frG,cwG,doorG,fixG].forEach(clear);
const fw=pent(),h=new THREE.Path();h.moveTo(8,.01);h.lineTo(22,.01);h.lineTo(22,doorH);h.lineTo(8,doorH);h.closePath();fw.holes.push(h);
put(sidG,new THREE.ShapeGeometry(fw),wallM,0,0,-.05);put(sidG,new THREE.ShapeGeometry(pent()),wallM,0,0,100.05);
panel([-.05,0,0],[0,0,100],[0,W,0],wallM);panel([30.05,0,0],[0,0,100],[0,W,0],wallM);
panel([-.8,W-.05,-.8],[0,0,101.6],[15.8,R2+.45,0],roofM);panel([30.8,W-.05,-.8],[0,0,101.6],[-15.8,R2+.45,0],roofM);
quad(sidG,[[0,W-.02,0],[15,W+R2+.02,0],[15,W+R2+.02,100],[0,W-.02,100]],ceilM);quad(sidG,[[30,W-.02,0],[15,W+R2+.02,0],[15,W+R2+.02,100],[30,W-.02,100]],ceilM);
// posts and scissor trusses
trussZ=[];for(let z=0;z<100;z+=spacing)trussZ.push(z);trussZ.push(100);
const PO=0x9a6a2f,TR=0xc48f45,GI=0xdcb878,SK=0x6d8a4a;
const truss=(z,gable)=>{const tp=x=>[x,top(x),z],bp=x=>[x,bS(x),z];
beam(frG,[-.5,W-.5*PITCH,z],tp(15),.2,TR);beam(frG,[30.5,W-.5*PITCH,z],tp(15),.2,TR);beam(frG,bp(0),bp(15),.2,TR);beam(frG,bp(15),bp(30),.2,TR);beam(frG,bp(15),tp(15),.14,TR);
if(gable)for(let x=2;x<30;x+=2)beam(frG,bp(x),tp(x),.12,TR);
else[0,1].forEach(m=>{const f=x=>m?30-x:x,xs=[0,3.75,7.5,11.25,15];for(let i=0;i<4;i++){const a=f(xs[i]),b=f(xs[i+1]);i%2?beam(frG,tp(a),bp(b),.12,TR):beam(frG,bp(a),tp(b),.12,TR)}})};
trussZ.forEach(z=>{const zz=Math.min(99.67,Math.max(.33,z));beam(frG,[.33,0,zz],[.33,W,zz],.46,PO);beam(frG,[29.67,0,zz],[29.67,W,zz],.46,PO);truss(zz,z===0||z===100)});
for(let y=2;y<W-.5;y+=2){beam(frG,[.07,y,0],[.07,y,100],.12,GI);beam(frG,[29.93,y,0],[29.93,y,100],.12,GI);beam(frG,[0,y,99.93],[30,y,99.93],.12,GI);
if(y<doorH+.8){beam(frG,[0,y,.07],[8,y,.07],.12,GI);beam(frG,[22,y,.07],[30,y,.07],.12,GI)}else beam(frG,[0,y,.07],[30,y,.07],.12,GI)}
beam(frG,[.07,.4,0],[.07,.4,100],.3,SK);beam(frG,[29.93,.4,0],[29.93,.4,100],.3,SK);
[8,22].forEach(x=>beam(frG,[x+(x<15?-.23:.23),0,.33],[x+(x<15?-.23:.23),bS(x),.33],.46,PO));beam(frG,[8,doorH+.3,.33],[22,doorH+.3,.33],.55,PO);
for(let i=0;i<8;i++){const x=.5+i*2;[x,30-x].forEach(q=>beam(frG,[q,top(q)+.12,0],[q,top(q)+.12,100],.12,GI))}
bake(frG);
// climbing wall
const cw=new THREE.Mesh(new THREE.ShapeGeometry(pent()),mat(0x3f4144));cw.position.z=99.35;cwG.add(cw);
const hc=[0xd85a30,0xef9f27,0x1d9e75,0x378add,0xd4537e,0x7f77dd];let s=7;const rnd=()=>(s=(s*9301+49297)%233280)/233280;
for(let i=0;i<230;i++){const x=.8+rnd()*28.4,y=.8+rnd()*(W+R2-1);if(y>bS(x)-.6||(x>PX&&x<PX+21.5&&y<8.5))continue;if(Math.abs(x-15)<9.7&&Math.abs(y-(W-3))<3)continue;const m=put(cwG,new THREE.IcosahedronGeometry(.17+rnd()*.12,0),mat(hc[i%6]),x,y,99.2);m.rotation.set(rnd()*3,rnd()*3,0)}
box(cwG,21.5,8,.4,PX,0,98.9,0x185fa5);bake(cwG);
const lg=new THREE.Mesh(new THREE.PlaneGeometry(17,17*logoAR),logoM);lg.position.set(15,W-3,99.2);lg.rotation.y=Math.PI;lg.renderOrder=2;cwG.add(lg);logoMesh=lg;
// sliding barn doors
const WH=0xf1efe8,mk=x0=>{const g=grp(doorG);box(g,7,doorH-.05,.15,x0,.05,-.42,0xa32d2d);
[.05,doorH/2-.2,doorH-.4].forEach(y=>[-.5,-.27].forEach(z=>box(g,7,.4,.07,x0,y,z,WH)));[x0,x0+6.6].forEach(x=>[-.5,-.27].forEach(z=>box(g,.4,doorH-.05,.07,x,.05,z,WH)));
[[.45,doorH/2-.2],[doorH/2+.2,doorH-.4]].forEach(([a,b])=>{beam(g,[x0+.4,a,-.52],[x0+6.6,b,-.52],.16,WH);beam(g,[x0+6.6,a,-.52],[x0+.4,b,-.52],.16,WH)});
[-.7,-.2].forEach(z=>box(g,.15,1.5,.15,x0+(x0<15?6.2:.65),3,z,0x2c2c2a));bake(g);g.userData.act='door';return g};
dL=mk(8);dR=mk(15);const tk=grp(doorG);box(tk,28.4,.35,.3,.8,doorH+.4,-.62,0x444441);
// fixed fixtures: LED strips, four infrared tube heaters, pull-up bars, rack platform
for(let z=8;z<78;z+=16)[7.5,22.5].forEach(x=>{const m=new THREE.Mesh(new THREE.BoxGeometry(.5,.15,8),ledM);m.position.set(x,bS(x)-.35,z+4);fixG.add(m)});
[[2,8],[28,30],[2,52],[28,74]].forEach(([x,z])=>{const y=15.6;cylZ(fixG,.17,20,x,y,z+10,0x8a4a32);beam(fixG,[x-.55,y+.1,z],[x-.55,y+.1,z+20],.06,0xc9ccd0);quad(fixG,[[x-.7,y,z],[x,y+.5,z],[x,y+.5,z+20],[x-.7,y,z+20]],mat(0xc9ccd0));quad(fixG,[[x+.7,y,z],[x,y+.5,z],[x,y+.5,z+20],[x+.7,y,z+20]],mat(0xc9ccd0));box(fixG,1.3,1.3,1.8,x-.65,y-.5,z-1.8,0x5f5e5a);[z+1,z+19].forEach(q=>beam(fixG,[x,y+.4,q],[x,bS(x),q],.05,0x8a8a88))});
for(let i=0;i<2;i++){const x0=.6+i*3.7;cylX(fixG,.06,3.4,x0+1.7,8,2.5,0xd3d1c7);[x0,x0+3.25].forEach(x=>box(fixG,.15,.15,2.3,x,7.93,.2,0x2c2c2a))}
bake(fixG);vis()}
const ledM=new THREE.MeshBasicMaterial({color:0xffffff});
let logoAR=256/600,logoMesh=null;const lcv=document.createElement('canvas');lcv.width=1024;lcv.height=437;const logoTex=new THREE.CanvasTexture(lcv);logoTex.anisotropy=8;
const logoM=new THREE.MeshBasicMaterial({map:logoTex,transparent:true,depthWrite:false});
{const k=lcv.getContext('2d');k.fillStyle='#fff';k.textAlign='center';k.font='800 190px sans-serif';k.fillText('TETON',512,190);k.font='800 150px sans-serif';k.fillText('VAULT CO',512,360);
const im=new Image();im.onload=()=>{k.clearRect(0,0,1024,437);k.drawImage(im,0,0,1024,437);const d=k.getImageData(0,0,1024,437);for(let i=0;i<d.data.length;i+=4){const a=d.data[i];d.data[i]=d.data[i+1]=d.data[i+2]=255;d.data[i+3]=a}k.putImageData(d,0,0);logoTex.needsUpdate=true};im.src='logo.png'}
function vis(){sidG.visible=S.siding;man.visible=S.man}

// ---------- floor
const flG=grp(),turfG=grp(),rwG=grp(),courtG=grp();
flat(flG,30,100,0,0,0xb9b8b0,0);
(function(){const g=courtG;flat(g,20,44,5,20,0x185fa5,.02);flat(g,20,14,5,35,0x1d9e75,.035);const lw=1/6,ln=(w,d,x,z)=>flat(g,w,d,x,z,0xffffff,.055);
ln(lw,44,5-lw/2,20);ln(lw,44,25-lw/2,20);[20,64,35,49].forEach(z=>ln(20,lw,5,z-lw/2));ln(lw,15,15-lw/2,20);ln(lw,15,15-lw/2,49);bake(g)})();
const netG=grp();(function(){[4,26].forEach(x=>box(netG,.2,3,.2,x-.1,0,41.9,0x2c2c2a));quad(netG,[[4,.3,42],[26,.3,42],[26,2.85,42],[4,2.85,42]],mat(0x2c2c2a,.35));const n=[];for(let x=4.5;x<26;x+=.5)n.push(x,.3,42,x,2.85,42);for(let y=.3;y<2.9;y+=.5)n.push(4,y,42,26,y,42);segs(netG,n,0x444441);box(netG,22,.15,.08,4,2.85,41.96,0xf1efe8)})();
const turfT=(()=>{const c=document.createElement('canvas');c.width=256;c.height=1024;const k=c.getContext('2d');[['#4f8a30',0],['#437a28',512]].forEach(([f,y])=>{k.fillStyle=f;k.fillRect(0,y,256,512)});let s=5;const rnd=()=>(s=(s*9301+49297)%233280)/233280;for(let i=0;i<9000;i++){k.fillStyle=rnd()>.5?'rgba(255,255,255,.07)':'rgba(0,0,0,.09)';k.fillRect(rnd()*256,rnd()*1024,2,5)}k.fillStyle='#eef0ea';[0,512].forEach(y=>k.fillRect(0,y,256,11));const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,100/30);t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;return t})();
const turfM=new THREE.MeshLambertMaterial({map:turfT});
const shadeT=(()=>{const c=document.createElement('canvas');c.width=64;c.height=4;const k=c.getContext('2d'),g=k.createLinearGradient(0,0,64,0);g.addColorStop(0,'rgba(0,0,0,.5)');g.addColorStop(.4,'rgba(0,0,0,.16)');g.addColorStop(1,'rgba(0,0,0,0)');k.fillStyle=g;k.fillRect(0,0,64,4);return new THREE.CanvasTexture(c)})();
const shadeM=new THREE.MeshBasicMaterial({map:shadeT,transparent:true,depthWrite:false,side:THREE.DoubleSide});
function shade(g,a,b,c,d){const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute([a,b,c,a,c,d].flat(),3));q.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));const m=new THREE.Mesh(q,shadeM);m.raycast=()=>{};g.add(m)}
{const g=grp(),y=.12;shade(g,[0,y,0],[5,y,0],[5,y,100],[0,y,100]);shade(g,[30,y,0],[25,y,0],[25,y,100],[30,y,100]);shade(g,[0,y,0],[0,y,5],[30,y,5],[30,y,0]);
[[.1,1],[29.9,-1]].forEach(([x])=>{shade(g,[x,0,0],[x,6,0],[x,6,100],[x,0,100]);shade(g,[x,W,0],[x,W-4,0],[x,W-4,100],[x,W,100])})}
function floors(){clear(turfG);clear(rwG);const TC=0x4a7d2c,parts={both:[[0,13],[17,13]],left:[[17,13]],right:[[0,13]],none:[]}[turfMode];
parts.forEach(([x,w])=>{if(S.pb)cylZ(turfG,.75,80,x<15?1.4:28.5,.75,48,TC);else flat(turfG,w,100,x,0,TC,.07).material=turfM});
if(S.pb)cylX(rwG,.9,4,15,.9,70,0xa32d2d);else flat(rwG,4,SB-3.5,13,0,0xa32d2d,.09);
netG.visible=S.pb}

// ---------- equipment
const G={};['pt','tr','tm','pl','rk','bl','cg','pa','mz'].forEach(k=>{G[k]=grp();G[k].userData.act=k});
const RD=mat(0xa32d2d),BL=mat(0x185fa5),pm=[BL,RD];
function arc(a,cx,cy,r,d0,d1,n=14){for(let i=0;i<=n;i++){const t=(d0+(d1-d0)*i/n)*Math.PI/180;a.push([cx+r*Math.cos(t),cy+r*Math.sin(t)])}}
const ext=(g,pts,h)=>{const m=new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(PX+y/12,x/12-100))),{depth:h,bevelEnabled:false}),pm);m.rotation.x=-Math.PI/2;g.add(m)};
const pad=(g,w,h,d,x,y,z)=>put(g,new THREE.BoxGeometry(w,h,d),[RD,RD,BL,RD,RD,RD],x+w/2,y+h/2,z+d/2);
const rear=[];arc(rear,79,179,79,180,90);rear.push([132,258],[132,0]);arc(rear,79,79,79,270,180);
const front=[[210,258]];arc(front,222,179,79,90,0);front.push([301,169.5],[210,152.2],[210,105.9],[301,88.6]);arc(front,222,79,79,0,-90);front.push([210,0]);
const fn={
pt(g){if(S.pt){ext(g,rear,2.5);ext(g,front,17/12);
const wg=new THREE.BoxGeometry(21.5,2.5,6.5),pa=wg.attributes.position;for(let i=0;i<pa.count;i++)if(pa.getY(i)>0&&pa.getZ(i)<0)pa.setY(i,17/12-1.25);wg.computeVertexNormals();put(g,wg,[RD,RD,BL,RD,RD,RD],15,1.25,100-171/12);
box(g,2,.12,3.5,14,0,SB-3.5,0x444441);
[7.35,22.35].forEach(x=>{box(g,.3,18,.3,x,0,BZ-.15,0xd9dce0);box(g,2.2,.35,3,x-.95,0,BZ-1.5,0x2c2c2a);box(g,.5,.12,.5,x-.1,barH-.14,BZ-.25,0x2c2c2a)});
cylX(g,.05,15,15,barH,BZ,0xef9f27);
box(g,4.25,1,6,0,0,93,0x185fa5);box(g,4.25,1,6,25.75,0,93,0x185fa5)}
else{[0,1,2].forEach(i=>pad(g,17.5,2.5,7.17,.6,i*2.5,91.6));[0,1].forEach(i=>pad(g,7.6,1.42,7.6,21.8,i*1.42,91.1));box(g,2,.12,3.5,14,0,SB-3.5,0x5f5e5a)}},
tr(g){if(S.tr){const x=19.4,z=3;box(g,10,.5,17,x,2.3,z,0x0f6e56);box(g,7.4,.1,14.4,x+1.3,2.78,z+1.3,0x1c1c1c);[[0,0],[9.7,0],[0,16.7],[9.7,16.7],[0,8.3],[9.7,8.3]].forEach(([a,b])=>box(g,.3,2.3,.3,x+a,0,z+b,0x8a8a88))}
else{box(g,1.7,8.8,10,27.4,.3,3,0x0f6e56);box(g,.1,7.6,8.8,27.32,.9,3.6,0x1c1c1c);[4,12].forEach(z=>cylX(g,.3,.4,28.2,.3,z,0x2c2c2a))}},
tm(g){const z=S.tm?6:1,s=new THREE.Shape();s.moveTo(0,0);s.lineTo(6.2,0);s.lineTo(6.2,1.3);s.quadraticCurveTo(3.1,.2,0,1.3);s.closePath();put(g,new THREE.ExtrudeGeometry(s,{depth:2.5,bevelEnabled:false}),[mat(0x2c2c2a),mat(0x5f5e5a)],1,0,z);
[z+.05,z+2.3].forEach(q=>box(g,.15,3.8,.15,6.9,0,q,0x444441));cylZ(g,.07,2.5,6.97,3.8,z+1.25,0x444441);box(g,.1,.7,1.1,6.9,3.8,z+.7,0x13202c)},
pl(g){const PC=[0xd85a30,0xef9f27,0x1d9e75,0x378add],PH=[1,1.5,2,2.5];if(S.pl)PH.forEach((h,i)=>box(g,2,h,2.5,1+i*2.7,0,12,PC[i]));else{let y=0;[3,2,1,0].forEach(i=>{box(g,2,PH[i],2.5,.7,y,12,PC[i]);y+=PH[i]})}},
rk(g){if(!S.pb)box(g,6,.25,8,23.4,0,31,0x444441);const fx=S.rk?26.2:28.7;[33.2,36.6].forEach(z=>{box(g,.25,7.5,.25,29,.25,z,0x2c2c2a);box(g,.25,7.5,.25,fx,.25,z,0x2c2c2a);if(S.rk)box(g,3,.25,.25,26.2,7.6,z,0x2c2c2a)});
if(S.rk){cylZ(g,.05,7.2,26,4.5,35,0xd3d1c7);[31.75,31.95,38.05,38.25].forEach(z=>cylZ(g,.74,.16,26,4.5,z,0x1c1c1c));box(g,.9,.35,4,24.6,1.2,33,0x2c2c2a);[33.3,36.4].forEach(z=>box(g,.6,1.2,.2,24.75,.25,z,0x5f5e5a))}},
bl(g){const D=S.bl?1.95:.18;[0,1,2].forEach(i=>{const x=.6+(2-i)*D+(S.bl?0:.1),y=i,L=16,z=54;if(S.bl)box(g,1.95,.14,L,x,y===0?.09:y-.14,z,0xc98f45);
box(g,.85,.14,L,x-(S.bl?.02:0),y+1.4,z,0xe0ad62);for(let k=0;k<=4;k++)box(g,.15,y+1.4,.15,x+.3,0,z+k*(L-.15)/4,0x7a5122)});if(S.bl)[54,70].forEach(z=>{beam(g,[.7,5.4,z],[4.6,3.4,z],.12,0x444441);beam(g,[4.6,0,z],[4.6,3.4,z],.12,0x444441);beam(g,[.7,0,z],[.7,5.4,z],.12,0x444441)})},
pa(g){if(!S.pa)return;[44,51,58].forEach(z=>{box(g,8,.12,2.5,19.3,2.35,z,0xf1efe8);[19.8,26.6].forEach(x=>box(g,.12,2.35,2,x,0,z+.25,0x8a8a88));for(let i=0;i<4;i++)[[z-1.6,-1],[z+2.7,1]].forEach(([q,d])=>{const x=19.7+i*1.95;box(g,1.35,.1,1.3,x,1.45,q,0x2f3b46);box(g,1.35,1.3,.1,x,1.55,d<0?q:q+1.2,0x2f3b46);[x+.05,x+1.2].forEach(a=>[q+.05,q+1.15].forEach(b=>box(g,.08,1.45,.08,a,0,b,0x8a8a88)))})});
// inflatable foam pit
box(g,8,1,8,20.5,0,64.5,0x378add);[[19.9,1,64],[29,1,64]].forEach(([x])=>{const a=x===29?28.6:20.4;cylZ(g,.75,9.4,a,.75,68.5,0xd85a30);cylZ(g,.75,9.4,a,2,68.5,0xd85a30)});[64.2,72.8].forEach(z=>{cylX(g,.75,8.6,24.5,.75,z,0xef9f27);cylX(g,.75,8.6,24.5,2,z,0xef9f27)});
let s=3;const rnd=()=>(s=(s*9301+49297)%233280)/233280;for(let i=0;i<110;i++){const m=box(g,.55,.55,.55,21+rnd()*6.6,1+rnd()*.9,65+rnd()*6.6,[0x378add,0xef9f27,0x1d9e75,0xd4537e][i%4]);m.rotation.set(rnd()*3,rnd()*3,0)}},
cg(g){if(!S.cg)return;const a=9,b=21,z0=S.mz?21:3,z1=73,H=12,n=[],m=mat(0x2c2c2a,.1);quad(g,[[a,0,z0],[a,0,z1],[a,H,z1],[a,H,z0]],m);quad(g,[[b,0,z0],[b,0,z1],[b,H,z1],[b,H,z0]],m);quad(g,[[a,H,z0],[b,H,z0],[b,H,z1],[a,H,z1]],m);
for(let z=z0;z<=z1;z+=1){n.push(a,0,z,a,H,z,b,0,z,b,H,z,a,H,z,b,H,z)}for(let y=0;y<=H;y++)n.push(a,y,z0,a,y,z1,b,y,z0,b,y,z1,a,y,z1,b,y,z1);for(let x=a;x<=b;x++)n.push(x,H,z0,x,H,z1,x,0,z1,x,H,z1);segs(g,n,0x33352f);
for(let z=z0;z<=z1;z+=14)[a,b].forEach(x=>beam(g,[x,H,z],[x,bS(x),z],.05,0x8a8a88));
const hp=put(g,new THREE.CircleGeometry(.75,5),mat(0xf1efe8),15,.13,z0+5);hp.rotation.x=-Math.PI/2;box(g,1.6,3.6,2,14.2,0,62,0x378add)},
mz(g){if(!S.mz)return;const DK=0xd8c08f,J=0xc48f45,PO=0x9a6a2f,RL=0x444441;box(g,28.8,.12,19.6,.6,9.88,.4,DK);for(let x=1.4;x<29.4;x+=2)box(g,.15,.88,19.25,x,9,.4,J);box(g,28.8,1,.35,.6,9,19.65,PO);[10,20].forEach(x=>box(g,.46,9,.46,x-.23,0,19.6,PO));
beam(g,[4.1,13.5,20.05],[29.4,13.5,20.05],.15,RL);for(let x=4.1;x<=29.5;x+=.42)beam(g,[x,10,20.05],[x,13.5,20.05],.05,RL);
for(let i=0;i<14;i++)box(g,3.5,.15,.875,.6,(i+1)*10/15-.15,32.25-i*.875-.875,J);[.6,4.1].forEach(x=>beam(g,[x,0,32.6],[x,10,20.2],.2,PO));beam(g,[4.1,3.3,32.3],[4.1,13.1,20.2],.12,RL);beam(g,[4.1,0,32.3],[4.1,3.3,32.3],.12,RL)}};
function redo(k){clear(G[k]);fn[k](G[k]);bake(G[k])}

// ---------- 6 ft person for scale
const man=grp();(function(){const g=man,x=19,z=72,sk=0xc98f6b,sh=0x5a52b8;[-.3,.3].forEach(d=>cylY(g,.18,2.9,x+d,0,z,0x2c2c2a));box(g,1.3,2.1,.7,x-.65,2.8,z-.35,sh);[-.82,.82].forEach(d=>{cylY(g,.13,2.3,x+d,2.6,z,sh);put(g,new THREE.SphereGeometry(.15,10,8),mat(sk),x+d,2.5,z)});cylY(g,.15,.4,x,4.85,z,sk);put(g,new THREE.SphereGeometry(.42,16,12),mat(sk),x,5.58,z);bake(g)})();

// ---------- animated vaulter
const VG=grp();const SKIN=0xc98f6b;
const limb=(r,c)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,1,10),mat(c));VG.add(m);return m};
function place(m,a,b){const d=new V3().subVectors(b,a),l=Math.max(.001,d.length());m.position.copy(a).addScaledVector(d,.5);m.scale.set(1,l,1);m.quaternion.setFromUnitVectors(UP,d.divideScalar(l))}
const torso=limb(.36,0xd85a30),head=put(VG,new THREE.SphereGeometry(.42,16,12),mat(SKIN),0,0,0),armL=limb(.12,SKIN),armR=limb(.12,SKIN),thL=limb(.19,0x2c2c2a),thR=limb(.19,0x2c2c2a),shL=limb(.14,SKIN),shR=limb(.14,SKIN);let poleMesh=null;
const PL=13,TIPZ=SB,TIPY=.1,TK=10.1,H0=[TIPZ-TK,TIPY+Math.sqrt(PL*PL-TK*TK)],T1=6.2,T2=6.45,T3=7.75,T4=8.95,T5=11.5,RZ=2;
const P3=(p,dx=0)=>new V3(15+dx,p[1],p[0]),add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k],bh=p=>[Math.sin(p),Math.cos(p)],ssf=x=>x<=0?0:x>=1?1:x*x*(3-2*x),lp=(a,b,t)=>a+(b-a)*t;
function frame(t){
if(t<T1){const q=t/T1,z=RZ+(72.6-RZ)*(.45*q+.55*q*q),ph=(z-RZ)*.62,s=Math.sin(ph),hip=[z,2.95+.15*Math.abs(s)],al=lp(1,.15,q),dir=[Math.cos(al),Math.sin(al)],hTop=[z-.4,hip[1]+.3];
return{hip,phi:.12,ns:1,legL:[.7*s,.5+.6*Math.max(0,-s)],legR:[-.7*s,.5+.6*Math.max(0,s)],hTop,hBot:add(hTop,dir,1.8),pole:{a:add(hTop,dir,-.4),b:add(hTop,dir,PL),bend:0}}}
if(t<T2){const k=ssf((t-T1)/(T2-T1)),ct=[72.2,3.25],dir=[Math.cos(.15),Math.sin(.15)],ctip=add(ct,dir,PL),hTop=[lp(ct[0],H0[0],k),lp(ct[1],H0[1],k)],tip=[lp(ctip[0],TIPZ,k),lp(ctip[1],TIPY,k)],d=[hTop[0]-tip[0],hTop[1]-tip[1]],dl=Math.hypot(...d);
return{hip:[lp(72.6,H0[0],k),lp(3,H0[1]-4.5,k)],phi:lp(.12,0,k),ns:1,legL:[lp(0,1.2,k),lp(.5,1.4,k)],legR:[lp(0,-.3,k),lp(.5,.2,k)],hTop,hBot:add(hTop,[d[0]/dl,d[1]/dl],-1.8),pole:{a:tip,b:hTop,bend:0}}}
if(t<T3){const u=(t-T2)/(T3-T2),th=Math.atan2(TK,H0[1]-TIPY)*(1-ssf(u)),sn=Math.sin(Math.PI*u),c=PL*(1-.28*sn),hTop=[TIPZ-c*Math.sin(th),TIPY+c*Math.cos(th)],phi=-Math.PI*Math.pow(ssf(u),1.3),up=Math.min(1,u*2.5),tk=1.3*sn,kb=.9*sn;
return{hip:add(hTop,bh(phi),-4.5),phi,ns:1,legL:[lp(1.2,tk,up),lp(1.4,0,up)+kb],legR:[lp(-.3,tk,up),lp(.2,0,up)+kb],hTop,hBot:null,pole:{a:[TIPZ,TIPY],b:hTop,bend:.32*sn}}}
if(t<T4){const u=(t-T3)/(T4-T3),p0=[TIPZ,TIPY+PL+4.5],p1=[86.8,21.5],p2=[93,3],a=(1-u)*(1-u),b=2*u*(1-u),c=u*u,L=.3*Math.sin(Math.PI*u);
return{hip:[a*p0[0]+b*p1[0]+c*p2[0],a*p0[1]+b*p1[1]+c*p2[1]],phi:-Math.PI-Math.PI/2*ssf(u),ns:Math.cos(Math.PI*ssf(Math.min(1,u/.35))),legL:[L,.1],legR:[L,.1],arms:1,pole:{fall:Math.pow(Math.min(1,u*1.2),2)}}}
return{hip:[93,2.95],phi:-1.5*Math.PI,ns:-1,legL:[.45,.3],legR:[.4,.2],arms:1,pole:{fall:1}}}
function draw(f){const b=bh(f.phi),ns=f.ns,n=[ns*Math.cos(f.phi),-ns*Math.sin(f.phi)],hip=f.hip,shp=add(hip,b,2.2);
place(torso,P3(add(hip,b,-.1)),P3(add(hip,b,2.3)));head.position.copy(P3(add(hip,b,2.85)));
[[thL,shL,f.legL,.25],[thR,shR,f.legR,-.25]].forEach(([th,sn,lg,dx])=>{const a=lg[0],c=lg[0]-lg[1],td=[-b[0]*Math.cos(a)+n[0]*Math.sin(a),-b[1]*Math.cos(a)+n[1]*Math.sin(a)],sd=[-b[0]*Math.cos(c)+n[0]*Math.sin(c),-b[1]*Math.cos(c)+n[1]*Math.sin(c)],kn=add(hip,td,1.5),ft=add(kn,sd,1.5),x=dx*ns;place(th,P3(hip,x),P3(kn,x));place(sn,P3(kn,x),P3(ft,x))});
let pa,pb,bend=0;if(f.pole.fall!==undefined){const g=1.45*f.pole.fall;pa=[TIPZ,TIPY];pb=[TIPZ-PL*Math.sin(g),TIPY+PL*Math.cos(g)]}else{pa=f.pole.a;pb=f.pole.b;bend=f.pole.bend}
const mid=[(pa[0]+pb[0])/2,(pa[1]+pb[1])/2],dd=[pb[0]-pa[0],pb[1]-pa[1]],l=Math.hypot(...dd)||1,curve=new THREE.QuadraticBezierCurve3(P3(pa),P3(add(mid,[dd[1]/l,-dd[0]/l],bend*PL)),P3(pb));
const tg=new THREE.TubeGeometry(curve,20,.06,6,false);if(poleMesh){poleMesh.geometry.dispose();poleMesh.geometry=tg}else{poleMesh=new THREE.Mesh(tg,mat(0x378add));VG.add(poleMesh)}
let hR,hL;if(f.arms)hR=hL=add(shp,b,2.3);else{hR=f.hTop;if(f.hBot)hL=f.hBot;else{const q=curve.getPoint(.86);hL=[q.z,q.y]}}
place(armR,P3(shp,-.42*ns),P3(hR,f.arms?-.5*ns:-.08));place(armL,P3(shp,.42*ns),P3(hL,f.arms?.5*ns:.08))}
let vPlay=true,vT=0,slow=false;
VG.traverse(o=>{o.frustumCulled=false});

// ---------- actions (shared by the headset menu, the page menu and pointing at gear)
let autoDoor=true;const GEAR=['tr','tm','pl','rk','bl','cg','pa'];
function setSize(k){const h=headFt(),y=feet;SIZE=k;F=FT*k;world.scale.setScalar(F);man.scale.setScalar(1/k);man.position.set(19-19/k,0,72-72/k);world.updateMatrixWorld(true);goTo(h[0],h[1],y);if(menu.visible)openMenu()}
function set(k,v){if(S[k]===v)return;S[k]=v;if(fn[k])redo(k)}
function toggle(k){
if(k==='door'){autoDoor=false;S.door=!S.door}
else if(k==='man'||k==='siding'){S[k]=!S[k];vis()}
else if(k==='pb'){S.pb=!S.pb;if(S.pb){vPlay=false;GEAR.forEach(q=>set(q,false))}redo('rk');floors()}
else{const v=!S[k];if(v&&S.pb&&k!=='pt'&&k!=='mz'){S.pb=false;redo('rk');floors()}
if(k==='cg'&&v){vPlay=false;set('pa',false)}if(k==='mz'&&v)set('tr',false);if(k==='tr'&&v)set('mz',false);if(k==='pt'&&!v)vPlay=false;set(k,v);if(k==='mz'&&S.cg)redo('cg')}
menuDirty=true}
function playVault(){if(vPlay)vPlay=false;else{if(S.pb)toggle('pb');set('pt',true);set('cg',false);vPlay=true}menuDirty=true}
const go=(x,z,yaw,y=0)=>()=>{goTo(x,z,y,yaw);closeMenu()};
const A=[
['Vaulter',()=>vPlay?'Pause vaulter':'Play vaulter',()=>vPlay,playVault],
['',()=>'Slow motion',()=>slow,()=>{slow=!slow}],
['',()=>S.door?'Close barn doors':'Open barn doors',()=>S.door,()=>toggle('door')],
['',()=>'Bar down 6 in',()=>0,()=>{barH=Math.max(7,barH-.5);redo('pt')}],
['',()=>'Bar up 6 in',()=>0,()=>{barH=Math.min(17,barH+.5);redo('pt')}],
['',()=>'Bar: '+Math.floor(barH)+' ft'+(barH%1?' 6 in':''),()=>0,()=>{barH=15;redo('pt')}],
['',()=>S.pt?'Stack the pit':'Set up the pit',()=>S.pt,()=>toggle('pt')],
['',()=>S.tr?'Fold trampoline':'Unfold trampoline',()=>S.tr,()=>toggle('tr')],
['',()=>S.rk?'Fold squat rack':'Unfold squat rack',()=>S.rk,()=>toggle('rk')],
['',()=>S.bl?'Close bleachers':'Open bleachers',()=>S.bl,()=>toggle('bl')],
['',()=>S.pl?'Stack plyo boxes':'Spread plyo boxes',()=>S.pl,()=>toggle('pl')],
['',()=>S.tm?'Park treadmill':'Roll out treadmill',()=>S.tm,()=>toggle('tm')],
['',()=>'Party setup',()=>S.pa,()=>toggle('pa')],
['',()=>'Pickleball',()=>S.pb,()=>toggle('pb')],
['',()=>'Batting cage',()=>S.cg,()=>toggle('cg')],
['',()=>'Mezzanine',()=>S.mz,()=>toggle('mz')],
['',()=>'Turf: '+turfMode,()=>0,()=>{turfMode={both:'left',left:'right',right:'none',none:'both'}[turfMode];floors()}],
['',()=>'Trusses: '+spacing+' ft',()=>0,()=>{spacing=spacing===8?10:8;build()}],
['',()=>S.siding?'See through walls':'Put walls back',()=>!S.siding,()=>toggle('siding')],
['',()=>'6 ft person',()=>S.man,()=>toggle('man')],
['',()=>SIZE>1?'Size: feels real':'Size: exact',()=>SIZE>1,()=>setSize(SIZE>1?1:1.15)],
['',()=>'Clear the floor',()=>0,()=>GEAR.forEach(q=>set(q,false))],
['',()=>'Set up all gear',()=>0,()=>{if(S.pb)toggle('pb');set('mz',false);set('cg',false);['tr','tm','pl','rk','bl'].forEach(q=>set(q,true))}],
['',()=>'Jump scare: '+(boo.on?'on':'off'),()=>boo.on,()=>{boo.on=!boo.on;boo.t=0;boo.wait=12+Math.random()*28;sound();if(!boo.on)endBoo()}],
['',()=>'Go outside',()=>0,go(15,-30,0)],
['',()=>'Go to runway',()=>0,go(11,30,-.15)],
['',()=>'Go to the pit',()=>0,go(8,72,-.5)],
['',()=>'Go up top',()=>0,()=>{set('tr',false);set('mz',true);goTo(15,17,10,0);closeMenu()}]];

// ---------- moving around. Everything below is in feet unless noted.
const tmp=new V3(),dirV=new V3();
function headFt(){cam.getWorldPosition(tmp);return[tmp.x/F,tmp.z/F]}
function platforms(x,z){const o=[0];
if(S.pt&&x>PX&&x<PX+21.5&&z>75.2&&z<99&&!(z<82.5&&Math.abs(x-15)<1.6+(82.5-z)*.25))o.push(z>89?2.5:z<82.6?1.42:1.42+(z-82.6)/6.4*1.08);
if(S.tr&&x>19.4&&x<29.4&&z>3&&z<20)o.push(2.85);
if(S.mz){if(x>.4&&x<29.6&&z>.3&&z<20.05)o.push(10);if(x>.5&&x<4.2&&z>=20.05&&z<32.3)o.push((32.3-z)/12.25*10)}
if(S.bl&&z>54&&z<70&&x>.5&&x<6.45)o.push(x<2.55?2:x<4.5?1:.16);
return o}
let feet=0;
function floorAt(x,z,y){let b=0;platforms(x,z).forEach(h=>{if(h<=y+1.6&&h>b)b=h});return b}
function wallHit(x0,z0,x1,z1){const m=.8,ins=(x,z)=>x>0&&x<30&&z>0&&z<100;
const a=ins(x0,z0),b=ins(x1,z1);const dg=x=>x>8.5&&x<21.5&&dPos>.4&&Math.abs(x-15)<7*dPos;
if(a){if(x1<m||x1>30-m||z1>99-m+.4)return true;if(z1<m&&!dg(x1))return true}
else{if(x1>-m&&x1<30+m&&z1>-m-.6&&z1<100+m&&!(dg(x1)&&z1<m+1)&&!(x0>-m&&x0<30+m&&z0>-m-.6&&z0<100+m&&!b))return true;if(b&&!dg(x1))return true}
return false}
function shift(dx,dz){rig.position.x+=dx*F;rig.position.z+=dz*F}
function walk(dx,dz){const[x,z]=headFt();const ok=(a,b)=>!wallHit(x,z,x+a,z+b)&&feet-floorAt(x+a,z+b,feet)<3;
if(ok(dx,dz))shift(dx,dz);else if(ok(dx,0))shift(dx,0);else if(ok(0,dz))shift(0,dz)}
function turn(a){cam.getWorldPosition(tmp);const p=rig.position.clone().sub(new V3(tmp.x,rig.position.y,tmp.z)).applyAxisAngle(UP,a);rig.position.set(tmp.x+p.x,rig.position.y,tmp.z+p.z);rig.rotation.y+=a;rig.updateMatrixWorld(true)}
function heading(){cam.getWorldDirection(dirV);return Math.atan2(dirV.x,dirV.z)}
// yaw 0 looks toward the pit
function goTo(x,z,y,yaw){rig.updateMatrixWorld(true);if(yaw!==undefined)turn(yaw-heading());const h=headFt();shift(x-h[0],z-h[1]);feet=y;rig.position.y=y*F;rig.updateMatrixWorld(true)}

// ---------- headset menu
const MW=1.25,MH=1.25,mcv=document.createElement('canvas');mcv.width=1200;mcv.height=1200;const mk=mcv.getContext('2d'),mtex=new THREE.CanvasTexture(mcv);mtex.colorSpace=THREE.SRGBColorSpace;mtex.anisotropy=8;
const menu=new THREE.Mesh(new THREE.PlaneGeometry(MW,MH),new THREE.MeshBasicMaterial({map:mtex,fog:false,depthTest:false,transparent:true}));menu.renderOrder=10;menu.visible=false;sc.add(menu);
let menuDirty=true,hot=-1;const cell=i=>({x:24+(i%3)*388,y:112+Math.floor(i/3)*107,w:376,h:97});
function paint(){mk.clearRect(0,0,1200,1200);mk.fillStyle='#13202c';mk.beginPath();mk.roundRect(0,0,1200,1200,36);mk.fill();mk.fillStyle='#fff';mk.textBaseline='middle';mk.textAlign='left';mk.font='700 46px sans-serif';mk.fillText('Point and pull the trigger',32,58);
A.forEach((a,i)=>{const c=cell(i);mk.fillStyle=i===hot?'#ef9f27':a[2]()?'#a32d2d':'#2d4053';mk.beginPath();mk.roundRect(c.x,c.y,c.w,c.h,18);mk.fill();mk.fillStyle=i===hot?'#13202c':'#fff';mk.textAlign='center';mk.font='600 38px sans-serif';mk.fillText(a[1](),c.x+c.w/2,c.y+c.h/2,c.w-20)});mtex.needsUpdate=true}
function openMenu(){cam.getWorldPosition(tmp);cam.getWorldDirection(dirV);dirV.y=0;dirV.normalize();menu.position.copy(tmp).addScaledVector(dirV,1.35);menu.position.y=tmp.y-.1;menu.lookAt(tmp.x,menu.position.y,tmp.z);menu.visible=true;menuDirty=true}
function closeMenu(){menu.visible=false}

// ---------- controllers
const ray=new THREE.Raycaster(),ctrls=[0,1].map(i=>{const c=R.xr.getController(i);rig.add(c);
const h=new THREE.Mesh(new THREE.CylinderGeometry(.014,.019,.11,12),new THREE.MeshLambertMaterial({color:0x2c3a47}));h.rotation.x=Math.PI/2.4;h.position.z=.03;c.add(h);
const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(),new V3(0,0,-1)]),new THREE.LineBasicMaterial({color:0xffffff,fog:false,transparent:true,depthTest:false}));l.scale.z=4;l.renderOrder=11;c.add(l);c.userData.line=l;c.visible=false;
c.addEventListener('connected',e=>{c.userData.src=e.data;c.visible=true});c.addEventListener('disconnected',()=>{c.userData.src=null;c.visible=false});c.addEventListener('selectstart',()=>press(aim(c)));return c});
const m4=new THREE.Matrix4();
function setRay(c){m4.extractRotation(c.matrixWorld);ray.ray.origin.setFromMatrixPosition(c.matrixWorld);ray.ray.direction.set(0,0,-1).applyMatrix4(m4)}
function pick(){ // uses the current ray
if(menu.visible){const h=ray.intersectObject(menu,false)[0];if(h){const x=h.uv.x*1200,y=(1-h.uv.y)*1200;const i=A.findIndex((_,k)=>{const c=cell(k);return x>c.x&&x<c.x+c.w&&y>c.y&&y<c.y+c.h});return{d:h.distance,i}}}
ray.far=18;const h=ray.intersectObjects([doorG,...Object.values(G).filter(g=>g.children.length)],true)[0];ray.far=Infinity;
if(h){let o=h.object;while(o&&!o.userData.act)o=o.parent;if(o&&o.userData.act!=='mz')return{d:h.distance,act:o.userData.act}}
return{d:4}}
function aim(c){setRay(c);return pick()}
function press(p){if(p.i>=0){A[p.i][3]();menuDirty=true}else if(p.i===undefined&&p.act)toggle(p.act)}
// teleport arc
const tpLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xef9f27,fog:false}));tpLine.frustumCulled=false;tpLine.visible=false;sc.add(tpLine);
const tpRing=new THREE.Mesh(new THREE.RingGeometry(.28,.38,32),new THREE.MeshBasicMaterial({color:0xef9f27,side:THREE.DoubleSide,fog:false}));tpRing.rotation.x=-Math.PI/2;tpRing.visible=false;sc.add(tpRing);let tp=null,tpOn=false;
function teleArc(c){setRay(c);const p=ray.ray.origin.clone(),v=ray.ray.direction.clone().multiplyScalar(9),pts=[p.clone()];tp=null;const h=headFt();let bad=wallHit(h[0],h[1],p.x/F,p.z/F);
for(let i=0;i<90&&!tp&&!bad;i++){const q=p.clone();v.y-=9.8*.025;p.addScaledVector(v,.025);if(wallHit(q.x/F,q.z/F,p.x/F,p.z/F)){bad=true;break}pts.push(p.clone());
for(const f of platforms(p.x/F,p.z/F))if(q.y>=f*F&&p.y<=f*F){tp=[p.x/F,p.z/F,f];break}if(p.y<-1)break}
tpLine.geometry.dispose();tpLine.geometry=new THREE.BufferGeometry().setFromPoints(pts);tpLine.visible=true;tpRing.visible=!!tp;if(tp)tpRing.position.set(tp[0]*F,tp[2]*F+.04,tp[1]*F)}
let snap=false;const wasBtn=[false,false];
function xrInput(dt){ctrls.forEach((c,i)=>{const s=c.userData.src,gp=s&&s.gamepad;if(!gp)return;const ax=gp.axes,x=ax[2]??ax[0]??0,y=ax[3]??ax[1]??0;
const b=!!(gp.buttons[4]?.pressed||gp.buttons[5]?.pressed);if(b&&!wasBtn[i])menu.visible?closeMenu():openMenu();wasBtn[i]=b;
if(s.handedness==='left'){if(Math.hypot(x,y)>.15){const a=heading(),sp=(gp.buttons[1]?.pressed?13:6)/SIZE*dt,f=-y*sp,r=x*sp;walk(Math.sin(a)*f-Math.cos(a)*r,Math.cos(a)*f+Math.sin(a)*r)}}
else{if(Math.abs(x)>.7&&!tpOn){if(!snap){turn(x>0?-Math.PI/6:Math.PI/6);snap=true}}else if(Math.abs(x)<.35)snap=false;
if(y<-.7&&Math.abs(x)<.5)tpOn=true;if(tpOn){if(Math.hypot(x,y)>.35)teleArc(c);else{tpOn=false;tpLine.visible=tpRing.visible=false;if(tp){goTo(tp[0],tp[1],tp[2]);tp=null}}}}});
let nh=-1;ctrls.forEach(c=>{if(!c.visible)return;const p=aim(c);c.userData.line.scale.z=p.d;c.userData.line.material.color.setHex(p.act||p.i>=0?0xef9f27:0xffffff);if(p.i>=0)nh=p.i});if(nh!==hot){hot=nh;menuDirty=true}}

// ---------- jump scare. Off unless switched on in the menu, or the link ends in ?boo
const boo={on:/[?&]boo/.test(location.search),t:0,wait:15+Math.random()*25,phase:0,from:new V3(),dir:new V3()};
const ghost=new THREE.Group();ghost.visible=false;sc.add(ghost);
(function(){const dk=new THREE.MeshBasicMaterial({color:0x07070a,fog:false}),ey=new THREE.MeshBasicMaterial({color:0xff2a12,fog:false}),wh=new THREE.MeshBasicMaterial({color:0xe9e2c8,fog:false}),rd=new THREE.MeshBasicMaterial({color:0x5a0606,fog:false}),fc=new THREE.MeshBasicMaterial({color:0x24242b,fog:false});
const a=(g,m,x,y,z,sx=1,sy=1,sz=1,rz=0)=>{const q=new THREE.Mesh(g,m);q.position.set(x,y,z);q.scale.set(sx,sy,sz);q.rotation.z=rz;ghost.add(q);return q},sp=new THREE.SphereGeometry(1,20,14),cn=new THREE.ConeGeometry(1,1,6),cy=new THREE.CylinderGeometry(1,1,1,8);
// origin is between the eyes, facing +z
a(sp,fc,0,-.04,-.12,.155,.23,.16);[-1,1].forEach(i=>{a(sp,dk,i*.06,.03,.015,.047,.055,.03);const e=a(sp,ey,i*.06,.03,.04,.021,.021,.014);e.name='eye'});
a(sp,rd,0,-.14,.0,.09,.085,.045);for(let i=-3;i<=3;i++){a(cn,wh,i*.022,-.085-Math.abs(i)*.004,.043,.011,.045,.008,Math.PI);a(cn,wh,i*.02,-.2+Math.abs(i)*.007,.04,.01,.04,.008)}
a(cy,dk,0,-.33,-.12,.05,.2,.05);a(sp,dk,0,-.75,-.16,.26,.45,.15);[-1,1].forEach(i=>{a(cy,dk,i*.36,-.42,.02,.04,.42,.04,i*1.15);a(cy,dk,i*.52,-.2,.12,.032,.42,.032,-i*.25);for(let k=-2;k<=2;k++)a(cn,dk,i*.47+k*.028,.06,.14,.011,.17,.011,-k*.16);a(cy,dk,i*.12,-1.4,-.16,.06,.95,.06)})})();
let ac=null;function sound(){try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch{}}
addEventListener('pointerdown',()=>{if(boo.on)sound()});
function noise(d){const b=ac.createBuffer(1,ac.sampleRate*d,ac.sampleRate),x=b.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1;const n=ac.createBufferSource();n.buffer=b;return n}
function play(kind){if(!ac||ac.state!=='running')return;const t=ac.currentTime,out=ac.createGain(),lim=ac.createDynamicsCompressor();out.connect(lim);lim.connect(ac.destination);
if(kind==='dark'){out.gain.setValueAtTime(.5,t);const n=noise(.25),f=ac.createBiquadFilter(),g=ac.createGain();f.type='lowpass';f.frequency.value=700;g.gain.setValueAtTime(.9,t);g.gain.exponentialRampToValueAtTime(.001,t+.25);n.connect(f).connect(g).connect(out);n.start(t);
[41,43.5].forEach(q=>{const o=ac.createOscillator(),h=ac.createGain();o.type='sawtooth';o.frequency.value=q;const l=ac.createBiquadFilter();l.type='lowpass';l.frequency.value=160;h.gain.setValueAtTime(0,t);h.gain.linearRampToValueAtTime(.5,t+3);h.gain.linearRampToValueAtTime(0,t+3.4);o.connect(l).connect(h).connect(out);o.start(t);o.stop(t+3.5)})}
else{out.gain.setValueAtTime(.55,t);out.gain.setValueAtTime(.55,t+.75);out.gain.exponentialRampToValueAtTime(.001,t+1.35);[620,655,930,1240].forEach((q,i)=>{const o=ac.createOscillator(),g=ac.createGain();o.type=i%2?'square':'sawtooth';o.frequency.setValueAtTime(q*.6,t);o.frequency.exponentialRampToValueAtTime(q*1.6,t+.18);o.frequency.exponentialRampToValueAtTime(q*.7,t+1.3);g.gain.value=.16;o.connect(g).connect(out);o.start(t);o.stop(t+1.4)});
const n=noise(1.4),f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=2200;f.Q.value=.7;n.connect(f).connect(out);n.start(t);const b=ac.createOscillator(),bg=ac.createGain();b.frequency.setValueAtTime(110,t);b.frequency.exponentialRampToValueAtTime(35,t+.5);bg.gain.setValueAtTime(.9,t);bg.gain.exponentialRampToValueAtTime(.001,t+.6);b.connect(bg).connect(out);b.start(t);b.stop(t+.6)}}
const buzz=(p,ms)=>ctrls.forEach(c=>{try{c.userData.src?.gamepad?.hapticActuators?.[0]?.pulse(p,ms)}catch{}});
function dim(k){hemi.intensity=2.3*k;sun.intensity=1.5*k;const m=(c,h)=>c.setHex(h).multiplyScalar(k);m(sc.background,0xa9cde8);m(sc.fog.color,0xa9cde8);m(ledM.color,0xffffff);m(logoM.color,0xffffff);ceilM.emissiveIntensity=k}
function endBoo(){boo.phase=0;boo.t=0;boo.wait=60+Math.random()*90;ghost.visible=false;dim(1)}
const flatDir=()=>{cam.getWorldDirection(dirV);dirV.y=0;return dirV.normalize()};
function scare(dt){if(!boo.on)return;const[x,z]=headFt(),inside=x>0&&x<30&&z>2&&z<98;
if(!boo.phase){if(inside&&!menu.visible)boo.t+=dt;if(boo.t>boo.wait){boo.phase=1;boo.t=0;closeMenu();play('dark');buzz(.3,120);dim(.035)}return}
boo.t+=dt;cam.getWorldPosition(tmp);const hx=tmp.x,hy=tmp.y,hz=tmp.z;
if(boo.phase===1){if(boo.t<1.3)return; // eyes open somewhere ahead of you
if(!ghost.visible){flatDir();boo.dir.copy(dirV);let d=1.6;for(let q=1.6;q<7.5;q+=.4){const X=(hx+dirV.x*q)/F,Z=(hz+dirV.z*q)/F;if(X<1.2||X>28.8||Z<1.5||Z>97)break;d=q}boo.from.set(hx+dirV.x*d,hy+.25,hz+dirV.z*d);ghost.visible=true}
ghost.position.copy(boo.from);ghost.lookAt(hx,boo.from.y,hz);const bl=boo.t>2&&boo.t<2.15;ghost.children.forEach(c=>{if(c.name==='eye'){c.visible=!bl;c.scale.set(.04,.04,.03)}});
if(boo.t>3.1){boo.phase=2;boo.t=0;play('scream');buzz(1,900)}}
else if(boo.phase===2){dim(.3);ghost.children.forEach(c=>{if(c.name==='eye'){c.visible=true;c.scale.set(.021,.021,.014)}});flatDir();const k=Math.min(1,boo.t/.32),e=k*k,end=new V3(hx+dirV.x*.62,hy-.02,hz+dirV.z*.62);ghost.position.copy(boo.from).lerp(end,e);if(k===1){ghost.position.x+=(Math.random()-.5)*.03;ghost.position.y+=(Math.random()-.5)*.03}ghost.lookAt(hx,ghost.position.y,hz);
if(boo.t>1.15){boo.phase=3;boo.t=0;ghost.visible=false;dim(.035)}}
else{const k=Math.min(1,Math.max(0,(boo.t-.5)/1.2));dim(.035+.965*k);if(k===1)endBoo()}}

// ---------- page controls (phone and computer)
const keys={};let padM=0,pitchA=.02,yawA=0;
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=1});addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=0});addEventListener('blur',()=>{for(const k in keys)keys[k]=0;padM=0});
let drag=null;canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,m:0,id:e.pointerId};canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;drag.m+=Math.abs(dx)+Math.abs(dy);cam.rotation.y+=dx*.004;cam.rotation.x=Math.max(-1.4,Math.min(1.4,cam.rotation.x+dy*.004))});
canvas.addEventListener('pointerup',e=>{if(drag&&drag.m<6){ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),cam);press(pick())}drag=null});canvas.addEventListener('pointercancel',()=>{drag=null});
document.querySelectorAll('#pad button').forEach(b=>{b.onpointerdown=e=>{padM=+b.dataset.m;b.setPointerCapture(e.pointerId)};b.onpointerup=b.onpointercancel=()=>{padM=0};b.oncontextmenu=e=>e.preventDefault()});
const md=document.getElementById('menu'),mb=document.getElementById('mb');mb.onclick=()=>{const on=md.classList.toggle('on');mb.setAttribute('aria-expanded',on);mb.textContent=on?'Close menu':'Menu'};
const hb=A.map((a,i)=>{const b=document.createElement('button');b.onclick=()=>{A[i][3]();menuDirty=true};md.append(b);return b});
function pageInput(dt){const f=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0)+padM,r=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);if(!f&&!r)return;const a=heading(),sp=(keys.shift?16:8)*dt;walk((Math.sin(a)*f-Math.cos(a)*r)*sp,(Math.cos(a)*f+Math.sin(a)*r)*sp)}

// ---------- start VR
const eb=document.getElementById('enter');
(async()=>{let ok=false;try{ok=!!navigator.xr&&await navigator.xr.isSessionSupported('immersive-vr')}catch{}
if(!ok){eb.textContent='Open this page in the Quest browser for VR';return}
eb.disabled=false;eb.textContent='Enter VR';eb.onclick=async()=>{sound();try{const s=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']});R.xr.setFoveation(1);await R.xr.setSession(s)}catch(e){eb.textContent='VR did not start. Tap to try again'}}})();
R.xr.addEventListener('sessionstart',()=>{const h=headFt(),y=feet,a=heading();cam.rotation.set(0,0,0);started=2;startAt=[h[0],h[1],y,a]});
R.xr.addEventListener('sessionend',()=>{const h=startAt||[15,-30,0,0];closeMenu();tpLine.visible=tpRing.visible=false;cam.position.set(0,5.6*FT,0);cam.rotation.set(0,0,0);rig.updateMatrixWorld(true);goTo(h[0],h[1],h[2],h[3]);eb.textContent='Enter VR'});
let started=0,startAt=null;
function size(){if(R.xr.isPresenting)return;R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}addEventListener('resize',size);

world.updateMatrixWorld(true);build();floors();Object.keys(fn).forEach(redo);size();goTo(15,-30,0,0);setSize(1.15);
let last=performance.now();
function tick(now){const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
if(R.xr.isPresenting){if(started&&--started===0)goTo(startAt[0],startAt[1],startAt[2],startAt[3]);xrInput(dt)}else pageInput(dt);
const[x,z]=headFt();if(autoDoor){const near=Math.abs(z)<26&&Math.abs(x-15)<22;if(near!==S.door){S.door=near;menuDirty=true}}
const tg=S.door?1:0;if(dPos!==tg)dPos=tg>dPos?Math.min(1,dPos+dt*.5):Math.max(0,dPos-dt*.5);dL.position.x=-7*dPos;dR.position.x=7*dPos;
const fl=floorAt(x,z,feet);feet+=(fl-feet)*Math.min(1,dt*10);if(Math.abs(fl-feet)<.01)feet=fl;rig.position.y=feet*F;
if(vPlay){vT+=dt*(slow?.3:1);if(vT>T5)vT=0}VG.visible=S.pt&&!S.pb&&!S.cg;if(VG.visible)draw(frame(vT));
scare(dt);if(menuDirty){if(menu.visible)paint();hb.forEach((b,i)=>{b.textContent=A[i][1]();b.classList.toggle('on',!!A[i][2]())});menuDirty=false}
R.render(sc,cam)}
R.setAnimationLoop(tick);
window.__vr={goTo,S,toggle,set,headFt,get feet(){return feet},cam,R,openMenu,menu,setSize,boo,ghost,setT:t=>{vT=t},stop:()=>R.setAnimationLoop(null),tick,A,build};
