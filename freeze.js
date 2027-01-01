import * as T from './lib/three.module.min.js'
const sprite=new T.PlaneGeometry(2,2)
const sat=x=>Math.max(0,Math.min(1,x)),ease=x=>1-(1-sat(x))**3
// Tileable multi-frequency flow map (one small shared texture).
const flowTexture=(()=>{
 const N=192,pixels=new Uint8Array(4*N*N)
 let state=791
 function random(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
 function basis(n){
   const a=Array.from({length:n*n},random),val=(i,j)=>a[(i%n)+n*(j%n)]
   return (x,y)=>{
    const i=Math.floor(x*=n),j=Math.floor(y*=n)
    let f=x-i,g=y-j;f*=f*(3-2*f);g*=g*(3-2*g)
    return (1-g)*((1-f)*val(i,j)+f*val(i+1,j))+g*((1-f)*val(i,j+1)+f*val(i+1,j+1))
   }
 }
 for(let c=0;c<4;c++){
   const m=[6,8,11,5][c],a=basis(m),b=basis(m*2),d=basis(m*4)
   for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=i/N,y=j/N
    pixels[4*(i+N*j)+c]=Math.round(255*(.68*a(x,y)+.235*b(x,y)+.085*d(x,y)))
   }
 }
 const tex=new T.DataTexture(pixels,N,N)
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex
})()


// Static triangle meshes in tile units. Reuse the cut surface between captures.
const cuts=new WeakMap(),begun=new WeakMap()
export function carve(geo){ // one step of it, true when there is nothing left to do
 if(cuts.has(geo))return true
 if(!begun.has(geo))begun.set(geo,carving(geo))
 return begun.get(geo).next().done
}
export function prepareIce(geo){while(!carve(geo));return cuts.get(geo)}
function* carving(geo){
 if(!geo.boundingBox)geo.computeBoundingBox()
 const H=geo.boundingBox.max.y,points=geo.attributes.position,normals=geo.attributes.normal
 const verts=Array.from({length:points.count},(_,i)=>({p:new T.Vector3().fromBufferAttribute(points,i),n:new T.Vector3().fromBufferAttribute(normals,i)}))
 const idx=geo.index?.array||verts.map((_,i)=>i)
 // Spread seeds over the surface with farthest-point sampling, then inset slightly.
 const sites=[],D=new Float32Array(verts.length).fill(100)
 let pick=13%verts.length
 for(let i=0;i<36;i++){
  const v=verts[pick],p=v.p.clone().addScaledVector(v.n,-.058)
  p.y=Math.min(H-.02,Math.max(.028,p.y))
  sites.push(p)
  let m=0
  for(let j=0;j<D.length;j++){
   D[j]=Math.min(D[j],verts[j].p.distanceToSquared(p))
   if(D[j]>m){m=D[j];pick=j}
  }
  if(m<.008)break
 }
 yield
 const data=[],tmp=new T.Vector3()
 const planes=sites.map((p,i)=>sites.map((q,j)=>{
  const n=q.clone().sub(p),l=n.length();n.normalize()
  return {j,n,d:n.dot(p)+l*.5,l}
 }).filter(o=>o.j!==i).sort((a,b)=>a.l-b.l))
 function emit(v,k,gap,normal=v.n,inside=0){
  const c=sites[k],p=v.p
  data.push(p.x,p.y,p.z,normal.x,normal.y,normal.z,c.x,c.y,c.z,k,gap,inside)
 }
 for(let ii=0;ii<idx.length;ii+=3){
  if(ii%360===0)yield
  const tri=[verts[idx[ii]],verts[idx[ii+1]],verts[idx[ii+2]]]
  const mid=tmp.copy(tri[0].p).add(tri[1].p).add(tri[2].p).multiplyScalar(1/3)
  let best=Infinity
  for(const p of sites)best=Math.min(best,mid.distanceToSquared(p))
  const reach=Math.sqrt(best)+2*Math.max(...tri.map(x=>mid.distanceTo(x.p)))+.00001
  for(let k=0;k<sites.length;k++){
   if(mid.distanceToSquared(sites[k])>reach*reach)continue
   let poly=tri
   for(const pl of planes[k]){
    let a=poly[poly.length-1],da=pl.d-pl.n.dot(a.p),next=null
    for(let i=0;i<poly.length;i++){
     const b=poly[i],db=pl.d-pl.n.dot(b.p)
     if(db<0||da<0){
      if(!next)next=poly.slice(0,i)
      if((da<0)!==(db<0)){
       const t=da/(da-db)
       next.push({p:a.p.clone().lerp(b.p,t),n:a.n.clone().lerp(b.n,t)})
      }
     }
     if(next&&db>=0)next.push(b)
     a=b;da=db
    }
    if(next)poly=next
    if(poly.length<3)break
   }
   if(poly.length<3)continue
   const gap=poly.map(a=>{
    let g=1
    for(const pl of planes[k])g=Math.min(g,pl.d-pl.n.dot(a.p))
    return Math.max(0,g)
   })
   // Subdivide polygons on cut boundaries to interpolate the fracture distance.
   if(gap.some(x=>x<.00001)){
    const m={p:new T.Vector3(),n:new T.Vector3()}
    for(const a of poly){m.p.add(a.p);m.n.add(a.n)}
    m.p.multiplyScalar(1/poly.length);m.n.normalize()
    let mg=1
    for(const pl of planes[k])mg=Math.min(mg,pl.d-pl.n.dot(m.p))
    for(let j=0;j<poly.length;j++){
     const q=(j+1)%poly.length,a=poly[j],b=poly[q]
     emit(a,k,gap[j]);emit(b,k,gap[q]);emit(m,k,mg)
     if(gap[j]+gap[q]>.00001)continue
     for(const pl of planes[k]){
      if(Math.abs(pl.d-pl.n.dot(a.p))+Math.abs(pl.d-pl.n.dot(b.p))>.00001)continue
      const n=sites[k].clone().sub(a.p).cross(b.p.clone().sub(a.p)).normalize()
      emit(b,k,0,n,1);emit(a,k,0,n,1);emit({p:sites[k]},k,.2,n,1)
      break
     }
    }
   }else for(let j=2;j<poly.length;j++){
    emit(poly[0],k,gap[0]);emit(poly[j-1],k,gap[j-1]);emit(poly[j],k,gap[j])
   }
  }
 }
 const cut=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(new Float32Array(data),12)
 for(const [name,n,offset] of [['position',3,0],['normal',3,3],['pivot',3,6],['part',1,9],['gap',1,10],['inside',1,11]])
  cut.setAttribute(name,new T.InterleavedBufferAttribute(buffer,n,offset))
 cuts.set(geo,cut)
 geo.addEventListener('dispose',function clear(){cut.dispose();cuts.delete(geo);geo.removeEventListener('dispose',clear)})
}

// A shared frost atlas. R carries the crystalline core, G its feathery fringe.
// B stores the path distance from the root of each branch.
const fern=(()=>{
 const n=256,bytes=new Uint8Array(n*n*4)
 let state=14729
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 function stem(x,y,a,len,w,delay,order){
  const dx=Math.cos(a),dy=Math.sin(a),steps=Math.ceil(len*1.65)
  const radius=Math.ceil(w*2.6)
  for(let k=0;k<=steps;k++){
   const t=k/steps,u=x+dx*t*len,v=y+dy*t*len,b=w*(1-.72*t)
   for(let j=Math.floor(v)-radius;j<=Math.ceil(v)+radius;j++)
    for(let i=Math.floor(u)-radius;i<=Math.ceil(u)+radius;i++){
     if(i<0||i>=n||j<0||j>=n)continue
     const r=(i-u)**2+(j-v)**2,o=4*(i+j*n)
     const value=Math.floor(255*Math.exp(-r/(b*b+.11))*Math.min(1,.47+order*.22)*(1-.31*t))
     if(value>bytes[o]){bytes[o]=value;bytes[o+2]=Math.min(255,Math.round(255*(delay+t*len)/108))}
     bytes[o+1]=Math.max(bytes[o+1],Math.floor(255*Math.exp(-r/(5*b*b+.54))*(1-t*.7)*(.37+.19*order)))
     bytes[o+3]=255
    }
  }
  if(!order)return
  for(const sign of [-1,1]){
   for(let t=.09+rand()*.1;t<.91;t+=.078+.064*rand()){
    if(rand()<.19)continue
    stem(x+dx*t*len,y+dy*t*len,a+sign*(.79+.3*rand()),len*(.19+.24*rand())*(1-t*.8),w*.52,delay+t*len,order-1)
   }
  }
 }
 for(const [a,len] of [[.24,57],[.62,35],[1.64,43],[2.47,67],[2.99,28],[3.71,42],[4.05,65],[5.25,29],[5.64,55]]){
  const r=30+rand()*9
  stem(128+r*Math.cos(a),128+r*Math.sin(a),a+(rand()-.5)*.54,len,1.34,rand()*15,2)
 }
 const tex=new T.DataTexture(bytes,n,n)
 tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true
 return tex
})()


export function freeze(x=0,z=0,big=1,duration=1.5,seed=17,mobile=false){
 const group=new T.Group(),u={viewportY:{value:800},time:{value:0},seed:{value:seed%127},bloomOnly:{value:0},height:{value:1},ivory:{value:new T.Color()},flow:{value:flowTexture},inspect:{value:0},wind:{value:1}}
 group.position.set(x,.025,z);group.scale.setScalar(big)
 const common=`uniform float viewportY,time,seed,bloomOnly,height,inspect,wind;
 uniform sampler2D flow;
 varying vec2 v;varying vec3 id;
 float hash(float a){return fract(sin(a*41.73+seed)*4321.76);}
 float sat(float a){return clamp(a,0.,1.);}
 float bell(float x){return exp(-x*x);}
 float grow(float t,float k){return 1.-exp(-max(t,0.)*k);}
 vec4 field(vec2 p){return texture2D(flow,p);}
 vec3 dir(float a){return vec3(cos(a),0.,sin(a));}
 `
 function layer(name,order,count,vert,frag,add=false,geo=sprite){
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,toneMapped:false,
   vertexShader:common+vert,fragmentShader:common+frag,blending:add?T.AdditiveBlending:T.NormalBlending})
  const m=count?new T.InstancedMesh(geo,mat,count):new T.Mesh(geo,mat)
  m.name=name;m.frustumCulled=false;m.raycast=()=>{};m.renderOrder=order;group.add(m);return m
 }
 const card=`vec4 face(vec3 c,vec2 p){vec4 q=modelViewMatrix*vec4(c,1.);q.xy+=p*length(modelViewMatrix[0].xyz);return projectionMatrix*q;}`
 let victim=null,bloom=null,dx=0,dz=0
 u.fern={value:fern}
 layer('Frost',1,0,`void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`
 uniform sampler2D fern;
 void main(){
  float t=time;
  vec3 noise=field(v*.81).rgb-.5;
  vec3 f=texture2D(fern,.5+v/1.84+noise.rg*.005).rgb;
  float r=length(v);
  float edge=r+.139*noise.g+.073*noise.b;
  float skin=1.-smoothstep(.27,.51,edge);
  float advance=smoothstep(.017,.333,t);
  float path=.56*f.b+.44*smoothstep(.19,.77,r);
  float reach=smoothstep(-.016,.069,advance-path);
  float melt=1.-smoothstep(.71,1.18,t+.18*noise.r+.19*r);
  float catchLight=bell((path-advance+.069)*17.)+bell((t-.703)*39.);
  float a=(.24*skin+.31*f.g+.48*f.r)*reach*melt;
  vec3 c=mix(vec3(.18,.41,.65),vec3(.83,.97,1.),min(1.,f.r*1.55+catchLight*.52));
  gl_FragColor=vec4(c,a);
 }`,false,new T.PlaneGeometry(1.84,1.84).rotateX(-Math.PI/2))
 // One low sheet over the board. Flow is sampled in tile space rather than on camera-facing sprites.
 layer('Mist',2,0,`void main(){
  v=position.xz;
  vec3 p=position;p.y+=.027+.044*field(v*.46+time*.14).r;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,`
 void main(){
  float t=time;
  float burst=max(0.,t-.708);
  float stretch=grow(burst,6.);
  vec2 p=v/(1.+.71*stretch)-vec2(.08,-.03)*burst;
  vec2 drift=vec2(.24,-.096)*t;
  vec3 n=field(p*.46-drift).rgb-.5;
  vec3 m=field(p*.92+.23*n.rg+vec2(.061*t,.22*t)).rgb-.5;
  vec2 turn=vec2(n.y+.31*m.x,-n.x-.31*m.g);
  vec2 q=p+.235*turn;
  float r=length(q);
  float fieldA=field(q*.67-drift+.07*m.rb).r;
  float body=smoothstep(.17,.31,r)*(1.-smoothstep(.39,.84,r+.14*n.z));
  float curl=bell((fieldA+.19*m.g-.56)*8.)*.44;
  float veil=smoothstep(.32,.78,fieldA+.32*m.g);
  float fill=body*(.05+.52*veil+curl);
  float lock=smoothstep(.044,.21,t)*(1.-smoothstep(.32,.633,t));
  float tail=smoothstep(.0,.085,burst)*(1.-smoothstep(.08,.6,burst+.12*m.g));
  vec3 c=mix(vec3(.22,.42,.63),vec3(.73,.91,1.),sat(.47+n.r+.23*m.g));
  gl_FragColor=vec4(c,fill*(.34*lock+.49*tail));
 }`,false,new T.PlaneGeometry(2.98,2.98,10,10).rotateX(-Math.PI/2))

 const shared=`varying vec3 rest,axisN;
 varying vec4 detail;
 varying vec2 cut;
 `
 function attach(mesh,kickX=0,kickZ=0){
  dx=kickX;dz=kickZ
  const geom=prepareIce(mesh.geometry)
  u.height.value=mesh.geometry.boundingBox.max.y
  u.ivory.value.copy(mesh.material.color).convertLinearToSRGB()
  victim=layer('Ice',4,0,shared+`
   attribute vec3 pivot;
   attribute float part,gap,inside;
   vec3 rotateAt(vec3 p,vec3 axis,float angle){
    return p*cos(angle)+cross(axis,p)*sin(angle)+axis*dot(axis,p)*(1.-cos(angle));
   }
   void main(){
    float k=hash(part+21.),j=hash(part+43.),h=pivot.y/height;
    float age=max(0.,time-.708-.021*k-.016*(1.-h));
    float live=1.-smoothstep(.402+.115*j,.619+.121*j,age);
    float release=1.-exp(-4.42*age);
    vec3 axis=normalize(vec3(j-.5,k-.5,hash(part+88.)-.5));
    float spin=(k-.5)*(12.*age+2.8*release);
    vec3 outward=normalize(vec3(pivot.x,.0,pivot.z)+.09*dir(part*2.4));
    vec3 center=pivot+outward*(.42+1.28*j)*release;
    float launch=.25+1.82*k+.53*h;
    float floorY=min(pivot.y,.103+.048*k);float landing=(launch+sqrt(launch*launch+32.*max(.0,pivot.y-floorY)))/16.;
    float after=max(.0,age-landing);
    center.y=age<landing?pivot.y+age*(launch-8.*age):floorY*live+max(0.,after*(.82+1.11*j-9.*after));
    vec3 p=center+rotateAt(position-pivot,axis,spin)*live;
    float tighten=smoothstep(.573,.696,time)*(1.-smoothstep(.706,.752,time));
    p.xz*=1.-.041*tighten;p.y*=1.-.029*tighten;
    if(age>.0&&p.y<.012)p.y=.012+.042*(.012-p.y);
    axisN=normalMatrix*rotateAt(normal,axis,spin);
    rest=position;detail=vec4(k,j,age,live);cut=vec2(gap,inside);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,shared+`
   uniform vec3 ivory;
   void main(){
    if(detail.w<.001||(cut.y>.5&&detail.z<.001))discard;
    vec3 n=normalize(axisN);
    if(!gl_FrontFacing)n=-n;
    float y=rest.y/height;
    vec2 plane=vec2(rest.x+.44*rest.z,rest.y-.25*rest.z);
    vec3 grain=field(plane*.86+seed*.04).rgb-.5;
    float fiber=field(plane*vec2(3.4,.91)+.22*grain.rg).b-.5;
    float d=1.29*smoothstep(.036,.385,time)-y-.116-.207*grain.r-.111*fiber-.09*rest.x;
    float frozen=smoothstep(-.028,.021,d);
    float rim=pow(1.-abs(n.z),1.75);
    vec3 light=normalize(vec3(-.57,.8,.42));
    float key=dot(n,light);
    vec3 base=ivory*(.29+.66*max(0.,key))+.14*rim;
    float p=plane.x*.72+plane.y*.89+.079*n.x-.051*n.z;
    float sweep=.87*min(time,.354)+.21*smoothstep(.354,.56,time)+.91*max(0.,time-.708);float band=fract(p*2.06-sweep+.05*grain.g);
    float reflection=smoothstep(.72,.74,band)*(1.-smoothstep(.87,.89,band));
    float glint=bell((band-.936)*126.);
    float speck=smoothstep(.18,.31,grain.b+.49*fiber);
    float facet=.48+.33*key+.16*sin(12.*p+2.7*n.z)+.19*grain.g;
    float flash=bell((time-.711)*62.);
    float tension=smoothstep(.527,.704,time);
    float variations=(detail.x-.5)*(.12+.29*tension);
    vec3 ice=mix(vec3(.021,.086,.38),vec3(.074,.63,.97),smoothstep(.02,.88,facet+variations));
    ice=mix(ice,vec3(.57,.92,1.),smoothstep(.67,.93,facet+variations)*.86);
    ice+=vec3(.24,.38,.44)*(reflection*.77+glint*.8+speck*.77);
    ice+=vec3(.67,.92,1.)*(rim+.45*pow(max(0.,key),12.));
    ice+=vec3(.43,.77,1.)*bell((y-.94)*11.)*.49;
    if(cut.y>.5){
     float side=.5+.5*dot(n,normalize(vec3(.67,.62,.4)));
     ice=mix(vec3(.024,.14,.52),vec3(.55,.97,1.),side);
     ice+=vec3(.37,.65,.86)*pow(side,7.);
    }
    float line=max(.0006,.66*fwidth(cut.x));
    float crack=1.-smoothstep(.0007,.0017+line,cut.x);
    float white=1.-smoothstep(.001,.005+line,cut.x);
    float advance=.22*smoothstep(.50,.574,time)+1.08*smoothstep(.566,.695,time);
    float front=advance-y*.76-.27*detail.y-.096*grain.b-.101;
    float lock=smoothstep(-.024,.052,front)*smoothstep(.49,.53,time);
    float seam=white*lock;
    ice*=1.-crack*lock*.85;
    ice+=vec3(.29,.9,1.)*seam*(.34+1.32*bell(front*7.)+.68*flash);
    ice+=vec3(.49,.84,1.)*flash*(.32+rim+seam);
    vec3 c=mix(base,ice,frozen);
    c+=vec3(.66,1.,1.)*bell(d*13.)*smoothstep(.026,.067,time);
    if(inspect>.5)c=vec3(frozen*.16,lock*white,frozen*.29+crack*.5);
    if(bloomOnly>.5)c*=frozen*.62+.38*bell(d*13.);
    gl_FragColor=vec4(c,1.);
   }`,false,geom)
  victim.rotation.y=mesh.rotation.y
  victim.material.side=T.DoubleSide;victim.material.forceSinglePass=true;victim.material.depthWrite=true
  bloom=makeBloom(group,u,mobile)
 }



 layer('Splinters',6,mobile?28:54,`
 void main(){
  float i=float(gl_InstanceID),j=hash(i+74.),k=hash(i+15.);
  float t=max(0.,time-.708-.038*k);
  float life=sat(t/(.27+.31*j));
  vec3 a=dir(i*2.4+seed);
  vec3 p=a*(.11+grow(t,5.2)*(.66+1.37*k));
  p.y=height*(.24+.61*j)+t*(.74+2.26*hash(i+17.)-9.5*t);
  float w=(.009+.032*hash(i+35.))*smoothstep(0.,.021,t)*(1.-life*life);
  float ang=5.*i+(11.+17.*j)*t;
  vec3 d=cos(ang)*a+sin(ang)*vec3(0.,1.,0.);
  vec3 e=cross(a,vec3(0.,1.,0.));
  mat3 m=mat3(e,d,cross(e,d));
  id=normalMatrix*m*normal;v=vec2(p.y,life);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p+w*m*(position*vec3(1.,2.1+1.45*j,.62)),1.);
 }`,`void main(){
  if(v.x<.0||v.y>=.999)discard;
  float shine=dot(normalize(id),normalize(vec3(.2,.7,.64)));
  gl_FragColor=vec4(mix(vec3(.08,.42,.98),vec3(1.),smoothstep(-.4,.72,shine)),1.);
 }`,false,new T.OctahedronGeometry(1))
 layer('Glints',7,mobile?18:34,card+`
 void main(){
  float i=float(gl_InstanceID),j=hash(i+8.),k=hash(i+42.);
  bool first=i<10.;
  float f=sat((time-(first?.08+.295*j:.71+.185*j))/(first?.224:.51));
  float s=pow(max(0.,sin(f*3.14159)),2.);
  vec3 p=dir(2.4*i+seed)*(first?.29+.09*f:.32+(.31+1.28*k)*grow(f,3.1));
  p.y=first?height*(j+.12*f):.13+.94*k+.86*f-.91*f*f;
  float size=(.049+.105*hash(i+61.))*s*(.83+.17*sin(f*19.));
  v=position.xy;id=vec3(f,k,j);
  gl_Position=face(p,vec2(v.x*.74,v.y)*size);
 }`,`void main(){
  vec2 a=abs(v);
  float r=length(v);
  float h=exp(-52.*r*r)+exp(-76.*a.x*a.y-3.6*r);
  gl_FragColor=vec4(mix(vec3(.17,.75,1.),vec3(1.),h),min(1.,h));
 }`,true)
 const windows={Ice:[0,1.5],Frost:[.017,1.19],Mist:[.044,1.38],Glints:[.08,1.41],Splinters:[.708,1.35],Bloom:[.035,1.4]}
 return {group,kind:'freeze',attach,uniforms:u,tick(s){
  const t=s/duration;group.visible=t>=0&&t<1;u.time.value=t*1.5
  const k=.89*ease(t/.065);group.position.set(x+dx*k,.025,z+dz*k)
  for(const m of group.children){const w=windows[m.name];if(w)m.material.visible=(!u.inspect.value||m.name==='Ice')&&u.time.value>=w[0]&&u.time.value<w[1]}
  return t<1
 },end(){group.removeFromParent();bloom?.dispose()
  for(const m of group.children){if(m!==victim&&m.geometry!==sprite)m.geometry.dispose();if(m.isInstancedMesh)m.dispose();m.material.dispose()}
 }}
}

function makeBloom(group,u,mobile){
 const cam=new T.OrthographicCamera(-1,1,1,-1,.1,10)
 cam.position.z=1
 const emission=new T.Scene(), quadScene=new T.Scene()
 const clones=group.children.map(m=>{
   const o=m.isInstancedMesh?new T.InstancedMesh(m.geometry,m.material,m.count):new T.Mesh(m.geometry,m.material)
   o.frustumCulled=false;o.matrixAutoUpdate=false;o.renderOrder=m.renderOrder;emission.add(o);return o
 })
 const targets=Array.from({length:4},()=>new T.WebGLRenderTarget(2,2,{depthBuffer:true,stencilBuffer:false}))
 const vertexShader='varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}'
 const stepU={src:{value:null},pixel:{value:new T.Vector2()},first:{value:0}}
 const filter=new T.ShaderMaterial({uniforms:stepU,vertexShader,depthTest:false,depthWrite:false,fragmentShader:`
 varying vec2 uv0;uniform sampler2D src;uniform vec2 pixel;uniform float first;
 vec3 tap(vec2 o){
  vec3 c=texture2D(src,uv0+o*pixel).rgb;
  float brightness=c.r*.46+c.g*.45+c.b*.09;
  return c*mix(1.,smoothstep(.41,.83,brightness),first);
 }
 void main(){
  vec3 c=tap(vec2(0.))*.25;
  c+=.125*(tap(vec2(1.,0.))+tap(vec2(-1.,0.))+tap(vec2(0.,1.))+tap(vec2(0.,-1.)));
  c+=.0625*(tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,-1.)));
  gl_FragColor=vec4(c,1.);
 }`})
 quadScene.add(new T.Mesh(sprite,filter))
 const uniforms=Object.fromEntries(targets.slice(1).map((rt,i)=>['tex'+i,{value:rt.texture}]))
 uniforms.crop={value:new T.Vector4()}
 const final=new T.ShaderMaterial({vertexShader:"uniform vec4 crop;varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(crop.xy+crop.zw*position.xy,0.,1.);}",uniforms,transparent:true,depthTest:false,depthWrite:false,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,fragmentShader:`
  varying vec2 uv0;uniform sampler2D tex0,tex1,tex2;
  void main(){
    vec3 g=.21*texture2D(tex0,uv0).rgb+.24*texture2D(tex1,uv0).rgb+.61*texture2D(tex2,uv0).rgb;
    gl_FragColor=vec4(g*vec3(.19,.44,.76),0.);
  }`})
 const pass=new T.Mesh(sprite,final)
 pass.frustumCulled=false;pass.raycast=()=>{};pass.renderOrder=90;pass.name='Bloom'
 const size=new T.Vector2(),bg=new T.Color()
 const local=new T.Camera(),center=new T.Vector4(),clip=new T.Matrix4()
 pass.onBeforeRender=(renderer,scene,camera)=>{
  const prev=renderer.getRenderTarget(),auto=renderer.autoClear,alpha=renderer.getClearAlpha()
  renderer.getClearColor(bg)
  if(prev)size.set(prev.width,prev.height);else renderer.getDrawingBufferSize(size)
  center.set(0,1.,0,1).applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
  const k=2.86*Math.hypot(group.matrixWorld.elements[0],group.matrixWorld.elements[1],group.matrixWorld.elements[2])/center.w
  const sx=Math.abs(k*camera.projectionMatrix.elements[0]),sy=Math.abs(k*camera.projectionMatrix.elements[5])
  const cx=center.x/center.w,cy=center.y/center.w
  uniforms.crop.value.set(cx,cy,sx,sy)
  clip.set(1/sx,0,0,-cx/sx,0,1/sy,0,-cy/sy,0,0,1,0,0,0,0,1)
  local.matrixAutoUpdate=false;local.matrixWorldAutoUpdate=false
  local.matrixWorld.copy(camera.matrixWorld);local.matrixWorldInverse.copy(camera.matrixWorldInverse)
  local.projectionMatrix.multiplyMatrices(clip,camera.projectionMatrix)
  local.projectionMatrixInverse.copy(local.projectionMatrix).invert()
  let res=mobile?128:224
  for(const rt of targets){rt.setSize(res,res);res>>=1}

  clones.forEach((o,i)=>{const m=group.children[i];o.visible=m.visible&&m.name!=="Cinders";o.matrix.copy(m.matrixWorld);o.matrixWorldNeedsUpdate=true})
  try{
   renderer.autoClear=true;renderer.setClearColor(0,0)
   renderer.setRenderTarget(targets[0]);u.bloomOnly.value=1;renderer.render(emission,local)
   for(let i=1;i<targets.length;i++){
     const src=targets[i-1]
     stepU.first.value=i===1?1:0;stepU.src.value=src.texture
     stepU.pixel.value.set(1.18/src.width,1.18/src.height)
     renderer.setRenderTarget(targets[i]);renderer.render(quadScene,cam)
   }
  }finally{u.bloomOnly.value=0;
   renderer.setRenderTarget(prev);renderer.setClearColor(bg,alpha);renderer.autoClear=auto
  }
 }
 group.add(pass)
 return {dispose(){for(const rt of targets)rt.dispose();filter.dispose();for(const m of clones)if(m.isInstancedMesh)m.dispose()}}
}



