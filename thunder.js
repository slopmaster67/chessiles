import * as T from './lib/three.module.min.js'
const sprite=new T.PlaneGeometry(2,2)
const V=(x,y,z)=>new T.Vector3(x,y,z), sat=x=>Math.min(1,Math.max(0,x)),ease=x=>1-(1-sat(x))**3
export function thunder(x=0,z=0,big=1,duration=.8,seed=37){
 const group=new T.Group(),u={bloomOnly:{value:0},time:{value:0}}
 group.position.set(x,.023,z);group.scale.setScalar(big)
 let state=seed|0
 const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
 const origin=V(0,0,0)
 function polar(a,r,h=0){return V(Math.cos(a)*r,h,Math.sin(a)*r)}
 function strokes(name,max){
  const g=new T.InstancedBufferGeometry()
  g.index=sprite.index;g.setAttribute('position',sprite.attributes.position)
  const attrs=['startP','endP','style','tint'].map(n=>{let a=new T.InstancedBufferAttribute(new Float32Array(max*3),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute(n,a);return a})
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`attribute vec3 startP,endP,style,tint;varying vec2 v;varying vec3 col;varying float intensity;
   void main(){
    float f=.5+.5*position.x;
    vec4 a=modelViewMatrix*vec4(startP,1.),b=modelViewMatrix*vec4(endP,1.);
    vec2 d=b.xy-a.xy;d/=max(.00001,length(d));vec4 p=mix(a,b,f);
    float w=mix(style.x,style.y,f)*length(modelViewMatrix[0].xyz);
    p.xy+=w*(vec2(-d.y,d.x)*position.y*3.4+d*position.x*.16);
    gl_Position=projectionMatrix*p;v=position.xy;col=tint;intensity=style.z;
   }`,
  fragmentShader:`varying vec2 v;varying vec3 col;varying float intensity;
   void main(){
    float d=abs(v.y)*3.4;
    float aa=clamp(fwidth(v.y)*1.9,.04,.87);
    float core=1.-smoothstep(.36-aa,.36+aa,d);
    float rim=1.-smoothstep(.75-aa,.88+aa,d);
    vec3 c=col*(.76*rim+.45*exp(-.53*d*d))+vec3(.97,1.,1.)*core;
    gl_FragColor=vec4(c*intensity,1.);
   }`})
  const obj=new T.Mesh(g,mat);obj.name=name;obj.renderOrder=4;obj.frustumCulled=false;group.add(obj)
  let count=0
  return {line(a,b,w,h,p,c=blue){if(p<.003||count>=max)return
   attrs[0].setXYZ(count,a.x,a.y,a.z);attrs[1].setXYZ(count,b.x,b.y,b.z);attrs[2].setXYZ(count,w,h,p);attrs[3].setXYZ(count,...c);count++},
   upload(){g.instanceCount=count;attrs.forEach(a=>a.needsUpdate=true);count=0}}
 }
 const blue=[.023,.246,1],ice=blue,violet=blue
 const fork=strokes('Forks',480),embers=strokes('Sparks',160)
 function fracture(a,b,rough,n){
  if(!n)return [a,b]
  let m=a.clone().lerp(b,.32+.36*rand()),l=a.distanceTo(b)*rough
  m.add(V((rand()-.5)*l,(rand()-.5)*l*.27,(rand()-.5)*l))
  return fracture(a,m,rough*.86,n-1).slice(0,-1).concat(fracture(m,b,rough*.86,n-1))
 }
 function channel(sign){
  const pts=[[.33,15],[-.23,5.05],[.14,4.37],[-.59,3.13],[.13,3.27],[-.43,2.13],[.31,1.63],[-.36,.86],[.09,.96],[0,0]].map(([x,y])=>y?V(sign*x,y,rand()*.26-.13):origin)
  let path=[pts[0]]
  for(let j=1;j<pts.length;j++)path.push(...fracture(pts[j-1],pts[j],.27,2).slice(1))
  const twigs=[]
  for(let j=0;j<10;j++){
   const id=4+Math.floor(j*3.05),start=path[id].clone(),side=j%2?1:-1
   const end=start.clone().add(V(side*(.38+1.26*rand()),-.33-1.52*rand(),rand()-.5));end.y=Math.max(.01,end.y)
   let points=fracture(start,end,.57,4)
   twigs.push({points,id,w:.014+.022*rand()})
   twigs.push({points:fracture(points[7],points[7].clone().add(V(.35*side,-.53,.35)),.94,3),id:id,w:.013})
  }
  return {path,twigs,rest:path.map(p=>p.clone())}
 }
 const primary=channel(1),secondary=channel(-.81)
 // Advance the original random stream to preserve spark and cube timing.
 for(let i=0;i<620;i++)rand()
 const sparks=Array.from({length:92},(_,i)=>({a:i*2.4,v:.9+rand()*3.8,y:1.3+rand()*5.6,delay:.048+rand()*.049+(i%3===0?.105:0),life:.21+rand()*.38,w:.012+rand()*.024}))
 
 const flecks=sparks.filter((e,i)=>i%4===0).map(e=>({...e,life:e.life*.67,w:e.w*.91,v:e.v*.94,y:e.y*.79}))
 const shock=strokes('Conduction',260);group.children.at(-1).renderOrder=93
 const anchor=V(0,0,0)
 let shell,victim=null,height=1,dx=0,dz=0,rotation=0
 function attach(mesh,kickX=0,kickZ=0){
  dx=kickX;dz=kickZ
  const geo=mesh.geometry
  if(!geo.boundingBox)geo.computeBoundingBox()
  height=geo.boundingBox.max.y
  rotation=mesh.rotation.y
  const color=mesh.material.color.clone().convertLinearToSRGB()
  const mat=new T.ShaderMaterial({uniforms:{time:u.time,tall:{value:height},base:{value:color}},transparent:true,depthWrite:true,
   vertexShader:`varying vec3 N,P;void main(){N=normalMatrix*normal;P=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 N,P;uniform float time,tall;uniform vec3 base;
    float hash(vec3 q){q=fract(q*.1031);q+=dot(q,q.yzx+31.32);return fract((q.x+q.y)*q.z);}
    void main(){
     vec3 n=normalize(N);float y=P.y/tall;
     float rim=pow(1.-max(n.z,0.),2.);
     float key=.29+.62*max(0.,dot(n,normalize(vec3(-.58,.77,.32))));
     vec3 c=base*key+vec3(.14,.16,.22)*rim+.44*pow(max(0.,dot(n,normalize(vec3(-.42,.67,.62)))),24.);
     float tick=floor(time*37.);
     float coal=smoothstep(.38,.456,time+.016*y);
     float edge=1.12-1.27*smoothstep(.458,.68,time)-y;
     if(edge<0.)discard;
     if(time>=.048){
       float live=.67+.33*sin(114.*time+1.6*sin(27.*y+tick));
       float vein=abs(P.x+.5*P.z-.095*sin(12.*y+tick)-.042*sin(46.*y+tick));
       float trace=exp(-105.*vein)*smoothstep(.21,.44,y)*(1.-smoothstep(.73,.92,y));
       vec3 light=vec3(.045,.29,1.);
       c=vec3(.002,.004,.014)+light*(smoothstep(.25,.78,rim)*live+trace*.7);
       if(time<.105)c=vec3(.001,.002,.006)+vec3(.7,.88,1.)*smoothstep(.48,.81,rim);
       c*=1.-coal;
     }
     gl_FragColor=vec4(c,1.);
    }`})
  victim=new T.Mesh(geo,mat);victim.name='Piece';victim.renderOrder=92;victim.raycast=()=>{};group.add(victim)
  shell=new T.Mesh(geo,new T.ShaderMaterial({uniforms:mat.uniforms,side:T.BackSide,transparent:true,depthWrite:false,
    vertexShader:`uniform float time;varying float pulse;
    void main(){
      float k=floor(38.*time);
      pulse=.5+.5*sin(24.*position.y+7.*position.x+k*2.1+sin(70.*position.y+k));
      vec3 p=position+normal*(.022+.028*pulse+.009*sin(96.*time));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`uniform float time;varying float pulse;
    void main(){
      if(time<.048||time>.45)discard;
      vec3 c=mix(vec3(.025,.22,1.),vec3(.65,.82,1.),pow(pulse,4.));
      gl_FragColor=vec4(c,1.-smoothstep(.32,.427,time));
    }`}))
  shell.name='Rim';shell.renderOrder=91;shell.raycast=()=>{};group.add(shell)
 }


 const cubes=new T.InstancedMesh(new T.BoxGeometry(.075,.075,.075),new T.MeshStandardMaterial({color:0x17191c,emissive:0x06070a,roughness:1,metalness:0}),64)
 cubes.name='Cinders';cubes.frustumCulled=false;cubes.renderOrder=7;cubes.raycast=()=>{};group.add(cubes)
 const chip=new T.Object3D()
 const bits=Array.from({length:64},(_,i)=>{
   const a=rand()*6.28,h=rand(),w=(.30-h*.14)*Math.sqrt(rand())
   return {x:Math.cos(a)*w,y:h,z:Math.sin(a)*w,vx:Math.cos(a)*(.4+rand()),vz:Math.sin(a)*(.4+rand()),kick:1+rand()*2,vy:.8+rand()*2.6,s:.5+rand()*.9,spin:4+rand()*10,wait:.458+(1-h)*.165+rand()*.052,ax:V(rand()-.5,rand()-.5,rand()-.5).normalize()}
 })
 function crumble(t){
  cubes.count=victim?64:0
  if(!victim)return
  bits.forEach((b,i)=>{
   const f=sat((t-b.wait)/(1-b.wait)),u=.56*f
   chip.position.set(dx*.72+b.x+(b.vx+dx*b.kick*.28)*u,Math.max(.03,.06+b.y*height+b.vy*u-6.5*u*u),dz*.72+b.z+(b.vz+dz*b.kick*.28)*u)
   chip.quaternion.setFromAxisAngle(b.ax,b.spin*u)
   chip.scale.setScalar(Math.max(.00001,b.s*sat(f*13)*(1-f**3)))
   chip.updateMatrix();cubes.setMatrixAt(i,chip.matrix)
  })
  cubes.instanceMatrix.needsUpdate=true
 }
 function conduct(t){
  const kick=ease(t/.069),live=t>=.048&&t<.47
  const jitter=live?.022*(1-sat((t-.20)/.27)):0
  anchor.set(dx*.72*kick+jitter*Math.sin(t*230),.05*Math.sin(Math.PI*kick)+jitter*.8,dz*.72*kick+jitter*Math.cos(t*209))
  if(!victim)return
  victim.position.copy(anchor);victim.rotation.y=rotation;victim.rotation.z=jitter*1.6*Math.sin(t*216)
  shell.position.copy(anchor);shell.quaternion.copy(victim.quaternion)
  if(!live)return
  const fade=1-sat((t-.21)/.24)
  for(let j=0;j<4;j++){
   let prev
   for(let i=0;i<=12;i++){
    const f=i/12,a=j*1.57+f*2.35+Math.floor(t*31)*.51
    const p=polar(a,.22+.15*Math.sin(f*3.14)+.116*Math.sin(4.72*i+j+Math.floor(t*31)),height*f+.035).add(anchor)
    if(i)shock.line(prev,p,.012+.012*((j+i)%3),.006,fade*(.53+.34*Math.sin(j+t*72)),blue)
    prev=p
   }
  }
 }


 // One continuous ribbon. Width changes at corners and the contact stays attached.
 const ribbon=new T.PlaneGeometry(1,1,36,1)
 const side=new T.BufferAttribute(new Float32Array(74*3),3)
 const weight=new T.BufferAttribute(new Float32Array(74),1)
 ribbon.setAttribute('along',side);ribbon.setAttribute('weight',weight)
 const main=new T.Mesh(ribbon,new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,
  vertexShader:`attribute vec3 along;attribute float weight;varying vec2 v;
  void main(){
   vec4 c=modelViewMatrix*vec4(position,1.);
   vec2 dir=(modelViewMatrix*vec4(along,0.)).xy;dir/=max(.00001,length(dir));
   v=vec2(uv.x,uv.y*2.-1.);
   c.xy+=vec2(-dir.y,dir.x)*weight*v.y*length(modelViewMatrix[0].xyz);
   gl_Position=projectionMatrix*c;
  }`,
  fragmentShader:`uniform float time,bloomOnly;varying vec2 v;
  void main(){
   float x=abs(v.y),t=time;
   if(v.x>min(1.,.61+9.*t)||t>.38)discard;
   bool negative=t>=.048&&t<.105;
   float fire=1.-smoothstep(.12,.36,t);
   float aa=clamp(fwidth(x)*.5,.01,.16);
   float core=1.-smoothstep(.19-aa,.21+aa,x);
   float rim=1.-smoothstep(.29-aa,.32+aa,x);
   float outer=exp(-4.8*x*x)*(1.-smoothstep(.65,1.,x));
   vec3 blue=vec3(.022,.27,1.);
   float a=max(rim,.91*outer);
   vec3 c=mix(blue,vec3(1.),core);
   if(negative){
     c=mix(blue,vec3(.84,.97,1.),rim);
     c=mix(c,vec3(.001,.002,.009),core);
   }
   gl_FragColor=vec4(c,a*fire);
  }`}))
 main.name='Channel';main.frustumCulled=false;main.renderOrder=4.5;group.add(main)
 function drawBolt(t){
  const ch=(t>.127&&t<.18)||t>.23?secondary:primary
  const pulse=t<.105?1:t<.127?.43:t<.18?1:t<.23?.20:.7
  const width=(.31+.69*pulse)*(1-sat((t-.19)/.20))
  for(let j=0;j<37;j++){
   const p=ch.path[j].copy(ch.rest[j]),h=1-sat(p.y/5.8)
   if(victim){p.addScaledVector(anchor,h);p.y+=h*height*.91}
  }
  for(let j=0;j<37;j++){
   const p=ch.path[j],dir=ch.path[Math.min(36,j+1)].clone().sub(ch.path[Math.max(0,j-1)])
   let w=(.25+.066*Math.cos(j*1.43)+.085*Math.sin(j*.67))*(1-.37*j/36)*width
   if(j%4===0)w*=1.45
   for(const k of [j,j+37]){ribbon.attributes.position.setXYZ(k,p.x,p.y,p.z);side.setXYZ(k,dir.x,dir.y,dir.z);weight.setX(k,w)}
  }
  ribbon.attributes.position.needsUpdate=side.needsUpdate=weight.needsUpdate=true
  if(t>.37)return
  for(const twig of ch.twigs){
   let delta=ch.path[twig.id].clone().sub(ch.rest[twig.id])
   stroke(fork,twig.points.map(p=>p.clone().add(delta)),sat((t+.009-twig.id*.0011)*26),twig.w*(.84+pulse),(.41+.39*pulse)*(1-sat((t-.14)/.23)),blue,sat((t-.17)*5))
  }
 }

 const bloom=makeBloom(group,u)
 for(const m of group.children)m.raycast=()=>{}
 function stroke(dst,path,f,width,power,color,tail=0){
  const n=path.length-1
  for(let j=Math.floor(tail*n);j<Math.min(n,f*n);j++){
   const a=path[j],b=path[j+1],r=j/n
   const scale=1+.29*Math.sin(j*13.71)
   dst.line(a,f*n<j+1?a.clone().lerp(b,f*n-j):b,width*scale*(1-.54*r),width*(1-.64*r),power*(1-.31*r),color)
  }
 }
 // Real beats are consecutive powers of the inverse golden ratio.
 const g=(Math.sqrt(5)-1)/2
 const beats=[0,g**6,g**5,g**4,g**3,g**2,g, g+g**4,1]
 const poses=[0,.048,.105,.158,.23,.38,.458,.68,1]
 function atBeat(u){
  for(let i=1;i<beats.length;i++)if(u<=beats[i]){
    const f=sat((u-beats[i-1])/(beats[i]-beats[i-1]))
    return poses[i-1]+f*(poses[i]-poses[i-1])
  }
  return 1
 }
 function tick(s){
  let t=atBeat(s/duration);group.visible=s>=0&&s<duration;u.time.value=t;conduct(t)
  drawBolt(t);crumble(t)
  for(const e of flecks){
   let q=t-e.delay,f=q/e.life;if(f<0||f>=1)continue
   function pos(k){return polar(e.a,e.v*k*(1-.42*k),Math.max(.015,(victim?height*.52:0)+k*(e.y-9.6*k))).add(anchor)}
   embers.line(pos(Math.max(0,q-.029)),pos(q),.001,e.w*(1-f*f),(1.02+.26*Math.sin(61*q+e.a))*(1-f*f),e.v>2?ice:violet)
  }
  for(const o of [fork,embers,shock])o.upload()
  return t<1
 }
 return {group,attach,kind:'bolt',tick,end(){group.removeFromParent();cubes.dispose();bloom.dispose();for(const m of group.children){if(m!==victim&&m!==shell&&m.geometry!==sprite)m.geometry.dispose();m.material.dispose()}}}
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
  return c*mix(1.,smoothstep(.39,.83,brightness),first);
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
    gl_FragColor=vec4(g*vec3(.11,.28,.87),0.);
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



