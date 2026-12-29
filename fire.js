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


export function fire(x=0,z=0,big=1,duration=1.5,seed=37){
 const group=new T.Group(),u={time:{value:0},seed:{value:seed%127},bloomOnly:{value:0},height:{value:1},ivory:{value:new T.Color()}}
 group.position.set(x,.025,z);group.scale.setScalar(big)
 const common=`uniform float time,seed,bloomOnly,height;
 varying vec2 v;varying vec3 id;
 float hash(float a){return fract(sin(a*41.73+seed)*4321.76);}
 float sat(float a){return clamp(a,0.,1.);}
 float pop(float x){float a=sat(x);return 1.-pow(1.-a,3.)+.18*sin(a*3.14159);}
 `
 function layer(name,order,count,vert,frag,add=false,geo=sprite){
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,toneMapped:false,
   vertexShader:common+vert,fragmentShader:common+frag,blending:add?T.AdditiveBlending:T.NormalBlending})
  const m=count?new T.InstancedMesh(geo,mat,count):new T.Mesh(geo,mat)
  m.name=name;m.frustumCulled=false;m.raycast=()=>{};m.renderOrder=order;group.add(m);return m
 }
 const card=`
 vec4 billboard(vec3 center,vec2 offset){
   vec4 p=modelViewMatrix*vec4(center,1.);
   p.xy+=offset*length(modelViewMatrix[0].xyz);
   return projectionMatrix*p;
 }`
 // Periodic flow texture, authored once per module. R and G are independent
 // warp fields, B carries finer breakup, A is reserved.
 u.flow={value:flowTexture}
 u.wind={value:1};u.heat={value:1};u.inspect={value:0}
 const field=`uniform sampler2D flow;
 uniform float wind,heat,inspect;
 vec4 flowAt(vec2 uv){return texture2D(flow,uv);}
 float bell(float x){return exp(-x*x);}
 `
 layer('Light',2,0,`void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 `void main(){
 float a=smoothstep(.01,.14,time)*(1.-smoothstep(.49,.82,time));
 float r=dot(v,v);
 vec3 c=vec3(.07,.26,1.)*exp(-8.*r)*.235+vec3(1.,.32,.04)*exp(-2.9*r)*.176;
 gl_FragColor=vec4(c*a*(.91+.09*sin(time*21.)),1.);}`,true,new T.PlaneGeometry(4,4).rotateX(-Math.PI/2))
 layer('Flecks',7,7,card+`
 void main(){
  float i=float(gl_InstanceID),k=hash(i),l=hash(i+7.);
  float f=sat((time-.065-.535*k)/(.192+.144*l));
  float size=(.015+.048*hash(i+22.))*pow(max(.0,sin(f*3.14159)),.9);
  float a=i*2.4+f*1.05;
  vec2 p=vec2((.38+.41*l)*sin(a)+.18*f,.11+(1.22+1.11*l)*f);
  v=position.xy;id=vec3(f,k,l);
  gl_Position=billboard(vec3(0.,.09,0.),p+vec2(v.x-.24*v.y,v.y*1.96)*size);
 }`,`void main(){
  vec2 q=v;q.x+=.18*sin(4.*v.y+id.y*7.);
  float r=length(q*vec2(1.+v.y*.41,1.));
  float a=1.-smoothstep(.16,.73,r);
  gl_FragColor=vec4(mix(vec3(.11,.4,1.),vec3(1.,.48,.058),smoothstep(.02,.34,id.x))*a,1.);
 }`,true)
 layer('Wisp',3,1,card+`void main(){
   float f=sat((time-.69)/.31);id=vec3(f,0.,0.);
   v=position.xy;gl_Position=billboard(vec3(0.,.38+f*.9,0.),v*vec2(.56,.69));}`,
 field+`void main(){
   float y=v.y*.5+.5;
   vec2 n=flowAt(vec2(v.x*.22,y*.35-time*.8)).rg-.5;
   float d=v.x+.48*y*sin(y*6.-time*12.)+n.x*.28;
   float a=bell(d/(.043+.26*y)) * smoothstep(.0,.32,y)*(1.-smoothstep(.38,.97,y))*.30*sin(id.x*3.14159);
   gl_FragColor=vec4(vec3(.45,.47,.62),max(0.,a));}`)
 let victim=null,dx=0,dz=0
 const rt=new T.WebGLRenderTarget(384,512,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const silhouette=new T.Scene(),crop=new T.Vector4(),bg=new T.Color()
 const ink=new T.ShaderMaterial({uniforms:{crop:{value:crop},height:u.height},
 vertexShader:`uniform vec4 crop;uniform float height;varying float level;
 void main(){vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
 p.xy=(p.xy-crop.xy*p.w)/crop.zw;
 gl_Position=p;level=position.y/height;}`,
 fragmentShader:`varying float level;void main(){gl_FragColor=vec4(1.,level,0.,1.);}`})
 u.stand={value:new T.Vector3(0,0,-1)} // Chessiles: depth of an upright sheet just in front of the victim, z = stand.x*x + stand.y*y + stand.z on screen
 u.maskView={value:0};u.body={value:rt.texture};u.crop={value:crop}
 const bodyField=field+`
 uniform sampler2D body;uniform float maskView;
 vec3 front(vec2 p,float lod){
   vec2 raw=textureLod(body,p,lod).rg;
   float level=raw.g/max(.001,raw.r);
   float nearEdge=1.-smoothstep(.48,1.,textureLod(body,p,4.45).r);
   float edge=1.-smoothstep(.39,.99,textureLod(body,p,5.35).r);
   vec2 q=p*vec2(1.,1.333);
   float jitter=.105*(flowAt(q*.95+seed*.04).r-.5)+.042*(flowAt(q*2.2).g-.5);
   float start=max(.018,.157+.238*(1.-level)-.119*edge-.031*nearEdge+jitter);
   return vec3(raw.r,time-start,nearEdge);
 }`
 const flame=layer('Flame',6,0,`uniform vec4 crop;uniform vec3 stand;
 void main(){
   v=position.xy*vec2(.98,1.79)+vec2(0.,1.28);
   gl_Position=vec4(crop.xy+crop.zw*(v-vec2(0.,.78))/vec2(.99,1.32),0.,1.);gl_Position.z=clamp(dot(stand,vec3(gl_Position.xy,1.)),-1.,1.);
 }`,bodyField+`
 void main(){
   if(time<.04||time>.98||maskView>.5)discard;
   // Trace the rising gas back to the burning surface at its emission time.
   float clock=time*wind;
   vec2 q=vec2(v.x,v.y-5.2*clock);
   vec3 eddy=flowAt(q*vec2(.44,.24)+vec2(seed*.013,clock*.19)).rgb-.5;
   vec3 roll=flowAt(q*vec2(.89,.47)+eddy.xy*.125+vec2(.31,-clock*.36)).rgb-.5;
   vec3 fine=flowAt(q*vec2(1.63,.84)+roll.xy*.12+vec2(.11,-clock*.54)).rgb-.5;
   float bend=wind*(.46*eddy.r+.205*roll.g+.064*fine.b+.067*sin(v.y*6.-clock*26.));
   float turbulence=wind*(.74*eddy.g+.44*roll.r+.17*fine.g);
   float mass=0.,rise=0.,peak=0.;
   for(int i=0;i<25;i++){
     float age=(float(i)+.5)*.015;
     float h=age*(4.1+age*4.8);
     float x=(v.x-bend*h)*(.92+.56*h*h);
     vec2 src=vec2(x,v.y-h-.78-.19*h*turbulence)/vec2(1.98,2.64)+.5;
     if(src.y<.01||src.y>.94||abs(src.x-.5)>.36)continue;
     vec3 b=front(src,4.55+age*4.2);
     float phase=b.y-age;
     float feed=smoothstep(.016,.103,phase)*(1.-smoothstep(.173,.247,phase));
     float a=b.x*feed*(.58+.42*smoothstep(.045,.25,time-age));
     mass+=a;rise+=a*h;peak=max(peak,a);
   }
   if(mass<.012)discard;
   float h=rise/mass;
   float coverage=peak*.21+.94*(1.-exp(-mass*.39));
   float density=coverage-.17-.39*h*h+turbulence*(.36+1.17*h);
   float gas=smoothstep(-.098,.20,density);
   float warm=smoothstep(.12,.48,h+.14*turbulence+.065*v.x);
   float core=smoothstep(.28,.74,density+.14*roll.b)*smoothstep(.24,.69,h);
   float rim=bell((density-.066)*9.);
   vec3 blue=vec3(.065,.29,1.)*(.09+.44*rim+.14*peak);
   vec3 fire=mix(vec3(1.,.125,.016),vec3(1.,.47,.065),smoothstep(.0,.33,density));
   fire=mix(fire,vec3(1.28,1.03,.49),core);
   vec3 c=mix(blue,fire,warm)*gas;
   c+=vec3(.29,.22,.12)*rim*gas*(.7+roll.g);
   float alpha=gas*mix(.075,.78,warm);
   if(inspect>.5){c=vec3(peak,gas,core);alpha=gas;}
   gl_FragColor=vec4(c,alpha);
 }`)
 flame.material.blending=T.CustomBlending;flame.material.blendSrc=T.OneFactor;flame.material.blendDst=T.OneMinusSrcAlphaFactor


 const tongues=layer('Contour',5,0,`uniform vec4 crop;uniform vec3 stand;
 void main(){v=position.xy*.5+.5;gl_Position=vec4(crop.xy+position.xy*crop.zw,0.,1.);gl_Position.z=clamp(dot(stand,vec3(gl_Position.xy,1.)),-1.,1.);}`,bodyField+`
 void main(){
   if(time>.71||maskView>.5)discard;
   vec2 p=v*vec2(1.,1.333);
   vec2 noise=flowAt(p*.89-vec2(0.,time*.79*wind)).rg-.5;
   vec2 fine=flowAt(p*2.3-vec2(0.,time*1.38*wind)+.1*noise).bg-.5;
   float warp=(noise.x+.45*fine.x)*wind;
   float len=.14+.29*noise.y+.143*fine.y;
   float fire=0.,core=0.;
   for(int i=0;i<13;i++){
     float f=float(i)/12.;
     vec2 uv=v-vec2((.006+.24*f)*warp,f*.186);
     vec3 b=front(uv,3.25+1.25*f);
     float age=b.y-.084*f;
     float a=b.x*smoothstep(-.036,.042,age)*(1.-smoothstep(.145,.213,age));
     float k=a*(.53+.47*b.z)*(1.-smoothstep(.0,max(.015,len),f*.186));
     fire=max(fire,k);
     core=max(core,k*(1.-smoothstep(.0,.35,f)));
   }
   vec3 here=front(v,0.);
   float fringe=here.x*here.z*smoothstep(-.025,.02,here.y)*(1.-smoothstep(.13,.183,here.y));
   float hot=smoothstep(.18,.72,fire);
   vec3 c=mix(vec3(.085,.29,1.),vec3(1.,.26,.018),smoothstep(.21,.49,v.y+noise.y*.106));
   c*=fire*.91+hot*.41;
   c+=vec3(1.,.63,.16)*smoothstep(.53,.97,core)*.76+vec3(.18,.24,.32)*fringe;
   gl_FragColor=vec4(c,fire*.34);
 }`)
 tongues.material.blending=T.CustomBlending;tongues.material.blendSrc=T.OneFactor;tongues.material.blendDst=T.OneMinusSrcAlphaFactor
 const bloom=makeBloom(group,u)
 function attach(mesh,kickX=0,kickZ=0){
  dx=kickX;dz=kickZ;const geo=mesh.geometry
  if(!geo.boundingBox)geo.computeBoundingBox()
  u.height.value=geo.boundingBox.max.y;u.ivory.value.copy(mesh.material.color).convertLinearToSRGB()
  const proxy=new T.Mesh(geo,ink);proxy.matrixAutoUpdate=false;proxy.frustumCulled=false;silhouette.add(proxy)
  victim=layer('Piece',4,0,`uniform vec4 crop;varying vec3 coord;
   void main(){id=normalMatrix*normal;
   vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
   coord=vec3((p.xy-crop.xy*p.w)/crop.zw,p.w);gl_Position=p;}`,bodyField+`
   varying vec3 coord;uniform vec3 ivory;
   void main(){
    vec2 uv=.5+.5*coord.xy/coord.z;
    vec3 b=front(uv,0.);
    if(maskView>.5){gl_FragColor=vec4(vec3(b.x),1.);return;}
    float age=b.y;
    if(age>.18)discard;
    vec3 n=normalize(id);
    float key=.27+.64*max(0.,dot(n,normalize(vec3(-.58,.77,.32))));
    vec3 c=ivory*key+.13*pow(1.-max(n.z,0.),2.);
    c=mix(c,vec3(.036,.017,.037),smoothstep(-.045,.044,age));
    c+=vec3(.98,.144,.018)*bell((age-.046)*17.)*(.4+.52*b.z);
    c+=vec3(1.,.54,.08)*smoothstep(.123,.18,age);
    gl_FragColor=vec4(c,1.);}`,false,geo)
  victim.material.depthWrite=true;victim.rotation.y=mesh.rotation.y
  const center=new T.Vector4()
  tongues.onBeforeRender=(...args)=>{if(!victim.visible)victim.onBeforeRender(...args)}
  flame.onBeforeRender=(...args)=>{if(!victim.visible&&!tongues.visible)victim.onBeforeRender(...args)}
  victim.onBeforeRender=(renderer,scene,camera)=>{
   const prev=renderer.getRenderTarget(),auto=renderer.autoClear,alpha=renderer.getClearAlpha()
   renderer.getClearColor(bg)
   proxy.matrix.copy(victim.matrixWorld);proxy.matrixWorldNeedsUpdate=true
   center.set(0,0,0,1).applyMatrix4(proxy.matrix).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
   const sx=big*camera.projectionMatrix.elements[0]/center.w,sy=big*camera.projectionMatrix.elements[5]/center.w
   crop.set(center.x/center.w,center.y/center.w+.78*sy,.99*sx,1.32*sy)
   const e=camera.matrixWorld.elements,far=Math.max(.001,Math.hypot(e[8],e[10])),fx=e[8]/far,fz=e[10]/far
   const spot=(up,side)=>new T.Vector3(fx*.5+fz*side,up,fz*.5-fx*side).multiplyScalar(big).add(new T.Vector3().setFromMatrixPosition(victim.matrixWorld)).project(camera)
   const a=spot(0,0),b=spot(1,0).sub(a),c=spot(0,1).sub(a),det=b.x*c.y-c.x*b.y||1,kx=(b.z*c.y-c.z*b.y)/det,ky=(b.x*c.z-c.x*b.z)/det
   u.stand.value.set(kx,ky,a.z-kx*a.x-ky*a.y)
   try{renderer.autoClear=true;renderer.setClearColor(0,0);renderer.setRenderTarget(rt);renderer.render(silhouette,camera)}
   finally{renderer.setRenderTarget(prev);renderer.setClearColor(bg,alpha);renderer.autoClear=auto}
  }
 }

 return {group,kind:'fire',attach,uniforms:u,tick(s){
  const t=s/duration;group.visible=t>=0&&t<1;u.time.value=t
  const k=.74*ease(t/.15);group.position.set(x+dx*k,.025,z+dz*k)
  return t<1
 },end(){group.removeFromParent();bloom.dispose();ink.dispose();rt.dispose()
  for(const m of group.children){if(m!==victim&&m.geometry!==sprite)m.geometry.dispose();if(m.isInstancedMesh)m.dispose();m.material.dispose()}
 }}
}






function makeBloom(group,u){
 const cam=new T.OrthographicCamera(-1,1,1,-1,.1,10)
 cam.position.z=1
 const emission=new T.Scene(), quadScene=new T.Scene()
 const clones=group.children.map(m=>{
   const o=m.isInstancedMesh?new T.InstancedMesh(m.geometry,m.material,m.count):new T.Mesh(m.geometry,m.material)
   o.frustumCulled=false;o.matrixAutoUpdate=false;o.renderOrder=m.renderOrder;emission.add(o);return o
 })
 const targets=Array.from({length:5},()=>new T.WebGLRenderTarget(2,2,{depthBuffer:false,stencilBuffer:false}))
 const vertexShader='varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}'
 const stepU={src:{value:null},pixel:{value:new T.Vector2()},first:{value:0}}
 const filter=new T.ShaderMaterial({uniforms:stepU,vertexShader,depthTest:false,depthWrite:false,fragmentShader:`
 varying vec2 uv0;uniform sampler2D src;uniform vec2 pixel;uniform float first;
 vec3 tap(vec2 o){
  vec3 c=texture2D(src,uv0+o*pixel).rgb;
  float brightness=c.r*.46+c.g*.45+c.b*.09;
  return c*mix(1.,smoothstep(.17,.71,brightness),first);
 }
 void main(){
  vec3 c=tap(vec2(0.))*.25;
  c+=.125*(tap(vec2(1.,0.))+tap(vec2(-1.,0.))+tap(vec2(0.,1.))+tap(vec2(0.,-1.)));
  c+=.0625*(tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,-1.)));
  gl_FragColor=vec4(c,1.);
 }`})
 quadScene.add(new T.Mesh(sprite,filter))
 const uniforms=Object.fromEntries(targets.slice(1).map((rt,i)=>['tex'+i,{value:rt.texture}]))
 const final=new T.ShaderMaterial({vertexShader,uniforms,transparent:true,depthTest:false,depthWrite:false,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,fragmentShader:`
  varying vec2 uv0;uniform sampler2D tex0,tex1,tex2,tex3;
  void main(){
    vec3 g=.21*texture2D(tex0,uv0).rgb+.24*texture2D(tex1,uv0).rgb+.34*texture2D(tex2,uv0).rgb+.54*texture2D(tex3,uv0).rgb;
    gl_FragColor=vec4(g*vec3(.36,.205,.17),0.);
  }`})
 const pass=new T.Mesh(sprite,final)
 pass.frustumCulled=false;pass.raycast=()=>{};pass.renderOrder=90;pass.name='Bloom'
 const size=new T.Vector2(),bg=new T.Color()
 pass.onBeforeRender=(renderer,scene,camera)=>{
  const prev=renderer.getRenderTarget(),auto=renderer.autoClear,alpha=renderer.getClearAlpha()
  renderer.getClearColor(bg)
  if(prev)size.set(prev.width,prev.height);else renderer.getDrawingBufferSize(size)
  let scale=Math.min(.8,1440/Math.max(size.x,size.y))
  for(const rt of targets){
    rt.setSize(Math.max(2,Math.round(size.x*scale)),Math.max(2,Math.round(size.y*scale)))
    scale*=.5
  }
  clones.forEach((o,i)=>{const m=group.children[i];o.visible=m.visible&&m.name!=="Cinders";o.matrix.copy(m.matrixWorld);o.matrixWorldNeedsUpdate=true})
  try{
   renderer.autoClear=true;renderer.setClearColor(0,0)
   renderer.setRenderTarget(targets[0]);u.bloomOnly.value=1;renderer.render(emission,camera)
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



