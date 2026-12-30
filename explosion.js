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


export function explosion(x=0,z=0,big=1,duration=1.5,seed=17,mobile=false){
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
 layer('Light',1,0,`void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`
 void main(){
 float r=length(v),t=time;
 float fall=exp(-r*r*1.65)*smoothstep(.119,.197,t)*(1.-smoothstep(.219,.5,t));
 float f=smoothstep(.119,.168,t)*(1.-smoothstep(.155,.258,t))*.25;
 gl_FragColor=vec4((vec3(1.,.28,.055)*fall*.54+vec3(.85,.59,.38)*f*exp(-2.*r*r)),1.);
 }`,true,new T.PlaneGeometry(5,5).rotateX(-Math.PI/2))
 // Dust front travels across the board, losing its continuity as it expands.
 layer('Pressure',2,0,`void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`
 void main(){
 float t=time-.139;if(t<0.||t>.39)discard;
 float r=length(v);vec2 d=v/max(.001,r);
 vec3 n=field(d*.54+t*.3).rgb;
 float R=1.94*grow(t,10.6);
 float f=r-R-.12*(n.x-.5);
 float lip=bell(f/(.012+.028*n.y))*smoothstep(.39,.69,n.z+.05-1.27*t);
 float sweep=bell((f+.12)/.113)*smoothstep(.48,.69,n.x+.18*(n.y-.5));
 float alpha=(.16*lip+.42*sweep)*(1.-smoothstep(.032,.34,t));
 gl_FragColor=vec4(mix(vec3(.53,.24,.18),vec3(1.,.8,.49),lip),alpha);
 }`,false,new T.PlaneGeometry(5,5).rotateX(-Math.PI/2))
  // Each segment samples one trajectory at an earlier time within the shutter.
 const trail=layer('Sparks',8,mobile?20:34,`
 vec3 path(float t,float k,vec3 velocity){
  float s=(1.-exp(-k*t))/k;
  return vec3(0.,height*.52,0.)+velocity*s+vec3(0.,(s-t)*14.4/k,0.);
 }
 void main(){
  float i=float(gl_InstanceID),j=hash(i+73.),l=hash(i+24.),a=i*2.39996+seed;
  bool hero=i<7.;
  float age=max(0.,time-.101-(hero?.024:.113)*j);
  float drag=hero?3.7+1.2*l:5.7+2.6*l;
  float speed=hero?9.3+3.25*j:5.+6.7*j;
  vec3 velocity=dir(a)*speed+vec3(0.,(hero?2.7:0.)+5.6*hash(i+41.),0.);
  float shutter=hero?.09+.047*l:.016+.031*l;
  float f=max(0.,age-(1.-uv.x)*shutter);
  vec3 p=path(f,drag,velocity);
  vec4 q=modelViewMatrix*vec4(p,1.);
  vec2 vel=(mat3(modelViewMatrix)*(path(f+.001,drag,velocity)-p)).xy;
  vec2 e=normalize(vel+vec2(.0000001));
  float scale=length(modelViewMatrix[0].xyz);
  float width=(hero?.018+.005*j:.009+.007*j);
  float px=max(width*scale,2.1/(projectionMatrix[1][1]*viewportY));
  q.xy+=vec2(-e.y,e.x)*px*position.y;
  v=vec2(uv.x,position.y);
  float life=hero?.54+.19*j:.21+.27*j;
  id=vec3(smoothstep(.0,.12,p.y)*smoothstep(.041,.112,f)*(1.-smoothstep(life*.42,life,age)),age/life,(hero?1.:.67)*min(1.,width*scale/px));
  gl_Position=projectionMatrix*q;
 }`,`
 void main(){
  float a=smoothstep(0.,.87,v.x)*(1.-smoothstep(.916,1.,v.x));
  float k=bell(2.44*v.y)*a*id.x*id.z;
  vec3 col=mix(vec3(1.,.187,.02),vec3(1.,.86,.44),smoothstep(.1,1.,v.x)*(1.-sat(id.y)));
  gl_FragColor=vec4(col*1.29,k);
 }`,true,new T.PlaneGeometry(2,2,16,1))
 trail.material.side=T.DoubleSide;trail.material.forceSinglePass=true
 const sizeY=new T.Vector2()
 trail.onBeforeRender=r=>{u.viewportY.value=r.getDrawingBufferSize(sizeY).y}


 layer('Dust',4,mobile?9:14,card+`
 void main(){
  float i=float(gl_InstanceID),j=hash(i+12.),a=i*2.39996+seed;
  float age=max(.0,time-.146-j*.042);
  float f=sat(age/(.45+.37*j));
  float r=(.48+.255*hash(i+1.))*grow(age,13.);
  vec3 p=dir(a)*(.32+(.66+.53*j)*grow(age,9.));
  p.y=.05+f*(.19+.39*hash(i+4.));
  id=vec3(i,f,j);v=position.xy;
  gl_Position=face(p,v*r*vec2(1.,.53+.31*f));
 }`,`
 void main(){
 float f=id.y;
 vec3 a=field(.28*v+id.x-vec2(0.,.18*f)).rgb;
 vec3 b=field(.76*v+.19*a.xy+id.x*.15).rgb;
 float density=.78-length(v)+.7*(a.r-.5)+.41*(b.g-.5)-.32*f;
 float k=smoothstep(.0,.41,density)*pow(max(.0,1.-f),.73)*.84;
 float fire=(1.-smoothstep(.205,.47,time))*(.6+.4*a.b);
 vec3 c=mix(vec3(.225,.19,.204)+.16*(b.g-.5),vec3(1.,.48,.12),fire);
 gl_FragColor=vec4(c,k);
 }`)
 layer('Vapor',7.5,mobile?8:14,card+`
 void main(){
  float i=float(gl_InstanceID),j=hash(i+9.),k=hash(i+21.),a=seed+2.4*i;
  float age=max(0.,time-.178-.097*k);
  float f=sat(age/(.83+.52*j)),s=grow(age,8.);
  vec3 p=dir(a)*s*(.63+.41*j);
  p.y=.37+s*(.12+1.08*k)+f*f*(.45+.76*k);
  p.x+=f*f*.38;
  id=vec3(f,j,i);v=position.xy;
  gl_Position=face(p,v*(.46+.34*k)*s*(1.+.54*f));
 }`,`
 void main(){
  float f=id.x;
  vec2 p=v*.26+vec2(id.z*.58,-.29*f);
  vec3 n=field(p).rgb;
  vec3 m=field(p*2.32+.17*n.gb-f*.17).rgb;
  float dist=length(v)-.78+.59*(n.x-.5)+.29*(m.z-.5);
  float alpha=(1.-smoothstep(-.42,.12,dist+.46*f*f))*smoothstep(.0,.09,f)*(1.-smoothstep(.31,1.,f));
  vec3 soot=vec3(.24,.207,.225)+.18*(n.g-.5)+.12*(m.g-.5);
  vec3 c=mix(soot,vec3(1.,.345,.06),(.27+.64*n.x)*(1.-smoothstep(.24,.49,time)));
  gl_FragColor=vec4(c,alpha*.35);
 }`)

 const glow=layer('Heat',8.5,0,card+`
 void main(){
 v=position.xy;
 gl_Position=face(vec3(0.,height*.51+.19*max(0.,time-.135),0.),v*1.78);
 }`,`
 void main(){
 vec2 p=v*vec2(1.,1.38);
 vec3 n=field(p*.59-vec2(0.,time*.55)).rgb-.5;
 float d=length(p+vec2(.08,.0)+n.rg*.08);
 float flash=smoothstep(.091,.139,time)*(1.-smoothstep(.146,.24,time));
 float hot=smoothstep(.119,.219,time)*(1.-smoothstep(.236,.49,time));
 float mid=exp(-d*d*3.8)*hot;
 float lip=exp(-18.*pow(abs(d-.41-.12*n.g),2.))*hot;
 float spot=bell(length(p-vec2(.23,.08)+n.rg*.15)*4.5)*hot;
 vec3 c=vec3(1.,.27,.021)*(.143*mid+.047*lip)+vec3(1.,.52,.052)*(.47*spot+.42*exp(-d*d*5.)*flash);
 gl_FragColor=vec4(c*(1.-smoothstep(.75,.97,d)),1.);
 }`,true)
 glow.material.depthTest=false


 // The cloud is a single projected field. Individual lobes never write scene depth.
 const fieldSize=mobile?144:240
 const densityRT=new T.WebGLRenderTarget(fieldSize,fieldSize,{depthBuffer:false,stencilBuffer:false})
 const cloudScene=new T.Scene()
 const accum=new T.ShaderMaterial({uniforms:u,transparent:true,blending:T.CustomBlending,
  blendSrc:T.OneFactor,blendDst:T.OneFactor,depthWrite:false,depthTest:false,
  vertexShader:common+`
 varying vec3 phase;varying vec2 plane;
 void main(){
  float i=float(gl_InstanceID),j=hash(i+7.),k=hash(i+18.),a=i*2.39996+seed;
  bool inner=i<5.;bool high=i>12.;
  float t=max(0.,time-(inner?.082+.006*j:.102+.042*k));
  float spread=grow(t,17.),coast=grow(t,2.94);
  vec3 axis=dir(a);
  float rad=inner?.24:(.46+.32*k);
  vec3 center=axis*rad*(spread+.56*coast);
  center.y=height*.52+(inner?.145*j:(high?.25+.64*j:-.29+.21*j))*spread+coast*t*(.61+1.03*k);
  center.x+=.19*t*t;
  float dissolve=smoothstep(.19,.65+.59*k,t);
  float radius=(inner?.66:.31+.25*j)*grow(t,inner?24.:17.)*(1.+.32*coast);
  float scale=length(modelViewMatrix[0].xyz);
  vec3 q=mat3(modelViewMatrix)*(center-vec3(0.,1.,0.))/scale;
  v=position.xy;
  id=vec3(i,t,dissolve);
  phase=vec3(normalize((mat3(modelViewMatrix)*axis).xy+vec2(.00001)),q.z);
  plane=q.xy+v*radius*1.43;
  gl_Position=vec4(plane/2.15,0.,1.);
 }`,
 fragmentShader:common+`
 varying vec3 phase;varying vec2 plane;
 void main(){
  float f=id.y;
  vec2 p=v*1.39;
  vec2 q=p*.245+id.x*.491+phase.xy*(.19*grow(f,3.)+.095*f)*wind;
  vec3 eddy=field(q).rgb-.5;
  vec3 roll=field(q*2.16+.23*eddy.rg-vec2(0.,.21*f)*wind).rgb-.5;
  vec2 warped=p+.32*eddy.rg+.14*roll.bg;
  float d=length(warped)+.29*eddy.b+.17*roll.g;
  float amp=(1.-smoothstep(.22,1.0,d+.29*id.z))*(1.-smoothstep(.075,.93,id.z));
  float dist=length(plane+vec2(0.,.41));
  float h=1.09-f*1.72-.215*dist-.23*plane.y-.29*phase.z+.21*eddy.r;
  float a=amp*(.73+.39*phase.z);
  gl_FragColor=vec4(a*.224,a*sat(h)*.224,amp*(.28+.17*roll.r)*(.55+.36*phase.z),1.);
 }`})
 const balls=new T.InstancedMesh(sprite,accum,mobile?17:22)
 balls.frustumCulled=false;balls.matrixAutoUpdate=false;cloudScene.add(balls)
 u.cloud={value:densityRT.texture}
 const lobes=layer('Fireball',6,0,card+`
 void main(){v=uv;gl_Position=face(vec3(0.,1.,0.),position.xy*2.15);}`,`
 uniform sampler2D cloud;
 void main(){
  float t=time;
  vec2 p=(v-.5)*4.3;
  vec2 q=p*.33-vec2(.046*t,.36*t)*wind;
  vec3 eddy=field(q+.033*seed).rgb-.5;
  vec3 roll=field(q*2.23+eddy.xy*.22-vec2(0.,.32*t)*wind).rgb-.5;
  vec3 fine=field(q*5.91+roll.xy*.29+eddy.gb*.19).rgb-.5;
  vec2 st=v+(.041*eddy.rg+.019*roll.bg+.003*fine.gb)*wind*smoothstep(.082,.217,t);
  vec3 raw=texture2D(cloud,st).rgb;
  float mass=raw.r*2.12;
  if(mass<.009)discard;
  float swirl=(.53*eddy.g+.33*roll.r+.088*fine.g)*smoothstep(.08,.216,t);
  float density=mass*(1.+1.41*swirl)-.037-.108*smoothstep(.31,.92,t);
  float opacity=smoothstep(.0,.235,density)*smoothstep(.082,.102,t);
  float heat=raw.g/max(raw.r,.023)+swirl*1.19-.298*raw.b-.063*mass+.192*(1.-smoothstep(.107,.206,t))-.058*smoothstep(.14,.219,t);
  float facing=texture2D(cloud,st+vec2(-.014,.026)).r*2.12;
  float key=clamp(.45+1.72*(mass-facing)+1.13*swirl-.13*raw.b,0.,1.);
  heat+=.067*roll.g*smoothstep(.17,.32,t);
  vec3 soot=mix(vec3(.066,.052,.072),vec3(.35,.306,.31),key);
  vec3 c=mix(soot,vec3(.36,.057,.015),smoothstep(.105,.29,heat));
  c=mix(c,vec3(.97,.21,.019),smoothstep(.28,.54,heat));
  c=mix(c,vec3(1.,.61,.062),smoothstep(.53,.76,heat));
  c=mix(c,vec3(1.,.96,.61),smoothstep(.78,1.02,heat));
  c+=vec3(1.,.39,.06)*bell((heat-.51)*4.)*.14;
  if(inspect>.5){c=raw;opacity=1.;}
  gl_FragColor=vec4(c,opacity);
 }`)
 lobes.material.depthTest=false;
 const savedColor=new T.Color()
 lobes.onBeforeRender=(renderer,scene,camera)=>{
  const prev=renderer.getRenderTarget(),auto=renderer.autoClear,alpha=renderer.getClearAlpha()
  renderer.getClearColor(savedColor)
  balls.matrix.copy(lobes.matrixWorld);balls.matrixWorldNeedsUpdate=true
  try{
   renderer.autoClear=true;renderer.setClearColor(0,0);renderer.setRenderTarget(densityRT)
   renderer.render(cloudScene,camera)
  }finally{renderer.setRenderTarget(prev);renderer.setClearColor(savedColor,alpha);renderer.autoClear=auto}
 }


 let victim=null,dx=0,dz=0
 const bloom=makeBloom(group,u,mobile)
 function attach(mesh,kickX=0,kickZ=0){
  dx=kickX;dz=kickZ;const geo=mesh.geometry
  if(!geo.boundingBox)geo.computeBoundingBox()
  u.height.value=geo.boundingBox.max.y;u.ivory.value.copy(mesh.material.color).convertLinearToSRGB()
  victim=layer('Piece',5,0,`void main(){
     float load=smoothstep(.0,.082,time)*(1.-smoothstep(.082,.148,time));
     vec3 p=position;
     p.y*=1.-.086*load;p.xz*=1.+.035*load;
     v=p.xy;id=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,`
   uniform vec3 ivory;
   void main(){
    vec3 n=normalize(id);
    float d=length(vec2(v.x,v.y-height*.52));
    float wave=max(0.,time-.105)*11.3;
    if(d<wave)discard;
    vec3 c=ivory*(.29+.68*max(0.,dot(n,normalize(vec3(-.6,.74,.27)))))+.14*pow(1.-max(n.z,0.),2.);
    float warm=smoothstep(.033,.092,time);c+=vec3(1.,.37,.028)*warm*exp(-d*d/(.002+.031*warm))+.18*vec3(1.,.32,.05)*warm*bell((v.y-height*.52)*9.);
    c+=vec3(1.,.62,.15)*bell((d-wave)*8.)*smoothstep(.084,.122,time);if(bloomOnly>.5)discard;
    gl_FragColor=vec4(c,1.);
   }`,false,geo)
  victim.material.depthWrite=true;victim.rotation.y=mesh.rotation.y
 }
 const windows={Piece:[0,.247],Light:[.102,.52],Pressure:[.139,.529],Sparks:[.101,.9],Vapor:[.178,1.5],Dust:[.146,1.05],Heat:[.091,.5],Fireball:[.082,1.416],Bloom:[.084,.78]}
 return {group,kind:'explosion',attach,uniforms:u,tick(s){
  const t=s/duration;group.visible=t>=0&&t<1;u.time.value=t*1.5
  const k=.87*ease(t/.0557);group.position.set(x+dx*k,.025,z+dz*k)
  for(const m of group.children){const w=windows[m.name];if(w)m.material.visible=(!u.inspect.value||m.name==="Fireball")&&u.time.value>=w[0]&&u.time.value<w[1]}
  return t<1
 },end(){group.removeFromParent();bloom.dispose();balls.dispose();densityRT.dispose();accum.dispose()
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
 const targets=Array.from({length:4},()=>new T.WebGLRenderTarget(2,2,{depthBuffer:false,stencilBuffer:false}))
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
 uniforms.crop={value:new T.Vector4()}
 const final=new T.ShaderMaterial({vertexShader:"uniform vec4 crop;varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(crop.xy+crop.zw*position.xy,0.,1.);}",uniforms,transparent:true,depthTest:false,depthWrite:false,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,fragmentShader:`
  varying vec2 uv0;uniform sampler2D tex0,tex1,tex2;
  void main(){
    vec3 g=.21*texture2D(tex0,uv0).rgb+.24*texture2D(tex1,uv0).rgb+.61*texture2D(tex2,uv0).rgb;
    gl_FragColor=vec4(g*vec3(.56,.304,.13),0.);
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



