import * as T from './lib/three.module.min.js'
import { RAINBOW } from './colors.js'

// One shared geometry per layer. All positions are in board squares.
const disk = new T.PlaneGeometry(4.6,4.6).rotateX(-Math.PI/2)
const sprite = new T.PlaneGeometry(2,2)
const common = 'uniform float age,slow,phase,fade; varying vec2 v;\n'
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


const brush=`
uniform sampler2D flow;
float rnd(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
float grain(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),mix(rnd(i+vec2(0.,1.)),rnd(i+1.),f.x),f.y);
}
float ink(vec2 p){return grain(p)*.56+grain(p*2.23+3.)*.29+grain(p*5.1-4.)*.15;}
vec3 curl(vec2 p,float t){
 vec3 e=texture2D(flow,p+vec2(.17*t,0.)).rgb-.5;
 vec3 r=texture2D(flow,p*2.+e.xy*.125+vec2(.31,-t*.36)).rgb-.5;
 vec3 f=texture2D(flow,p*4.+r.xy*.12+vec2(.11,-t*.54)).rgb-.5;
 return vec3(e.r+.43*r.g+.14*f.b,e.g+.57*r.r+.22*f.g,f.b);
}
`
function layer(group, geometry, count, order, uniforms, vertex, fragment) {
  const mat = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, toneMapped:false,
    side:T.DoubleSide, forceSinglePass:true, blending:T.CustomBlending,
    blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:common+vertex, fragmentShader:common+DYE+brush+fragment.replace(/gl_FragColor=([^;]+);/g,'gl_FragColor=$1;gl_FragColor.rgb=dyed(gl_FragColor.rgb,v.y*.3+age*.35+phase);')
  })
  const mesh = count ? new T.InstancedMesh(geometry,mat,count) : new T.Mesh(geometry,mat)
  mesh.frustumCulled=false
  mesh.raycast=()=>{}
  mesh.renderOrder=order
  group.add(mesh)
}
const pillar=new T.CylinderGeometry(.55,.55,7,48,28,true).translate(0,3.5,0)
const ribbon=new T.PlaneGeometry(1,1,58,4)
const extra=`
float sat(float x){return clamp(x,0.,1.);}
float rise(float a,float b,float x){return smoothstep(a,b,x);}
float edge(float d){float w=max(.0008,fwidth(d)*.65);return 1.-smoothstep(-w,w,d);}
vec3 overlay(vec3 base,vec3 paint){
 return mix(2.*base*paint,1.-2.*(1.-base)*(1.-paint),step(vec3(.5),base));
}
`
// The beam was painted in crimson. This turns its red into the colour of whoever strikes: only the hue, always at full strength; whites stay white
const DYE='uniform vec3 tint;uniform float many;vec3 dyed(vec3 c,float at){vec3 t=many>.5?.55+.5*cos(6.28318*(at+vec3(0.,.67,.33))):tint;float w=min(c.g,c.b);return vec3(w)+max(c.r-w,0.)*t;}\n'
function vivid(hex){const c=new T.Color(hex||'#ff0000'),h=c.getHSL({},T.SRGBColorSpace);return h.s<.14?new T.Color(1,.02,.06):new T.Color().setHSL(h.h,1,.5+.1*Math.max(0,Math.cos((h.h-.66)*6.283)),T.SRGBColorSpace)}
export const BEAM_TIME=.7
export function beam(x=0,z=0,big=1,seed=1.23,by=''){
 const group=new T.Group()
 const u={flow:{value:flowTexture},age:{value:0},slow:{value:0},phase:{value:seed},fade:{value:1},power:{value:0},spin:{value:0},widthK:{value:1},tint:{value:vivid(by)},many:{value:by===RAINBOW?1:0}}
 group.position.set(x,.019,z);group.scale.setScalar(big)
 const add=(name,shape,count,order,vs,fs)=>{
   const clock=name==='Stars'?'':'uniform float sec;\n';layer(group,shape,count,order,u,clock+'uniform float power,spin,widthK;\n'+vs,clock+'uniform float power,spin,widthK;\n'+extra+fs)
   group.children.at(-1).name=name
 }
 add('Impact',disk,0,3,`
 void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,`
 void main(){
  float r=length(v);
  vec2 dir=v/max(.01,r);
  vec3 f=curl(dir*.28+vec2(.13*r-.32*sec,phase),sec);
  float k=exp(-13.*sec),hit=exp(-abs(sec-.267)*28.);
  float d=r+.23*f.g+.14*f.b;
  float toe=1.-rise(.24,.75*widthK+.22,d);
  float spread=.18+1.39*(1.-exp(-14.*sec));
  float sweep=(1.-rise(.018,.085,abs(d-spread)))*rise(-.16,.2,f.r)*(1.-rise(.05,.206,sec));
  float ash=rise(.01,.26,f.r+.42*f.g+.35-.51*r+.19*power)*(1.-rise(.28,.48,sec));
  float emission=(.54+1.4*k+.58*hit)*exp(-r*r*2.4)+sweep;
  vec3 c=vec3(.112,.002,.022)*ash+vec3(1.,.066,.035)*emission+vec3(1.,.49,.18)*toe;
  gl_FragColor=vec4(c,.67*ash+.29*toe)*rise(.0,.014,sec)*(1.-rise(.355,.495,sec));
 }`)
 add('Smoke',sprite,22,4,`
 varying float id,life;
 void main(){
  float i=float(gl_InstanceID);id=i;v=position.xy;
  float h=fract(i*.38197+.03),a=i*2.39996+phase;
  float t=max(0.,slow-(i<14.?0.:.42+1.47*h));
  float f=1.-exp(-t*(2.6+2.1*h));
  float r=.21+(.55+.65*h)*f+.1*t;
  a+=.35*f+.13*t;
  life=smoothstep(.0,.14,t)*(1.-smoothstep(.51+h,2.6+1.15*h,t));
  vec4 p=modelViewMatrix*vec4(r*cos(a),.05+(.08+.19*h)*t,r*sin(a),1.);
  p.xy+=v*vec2(.81,.52)*(.52+.49*fract(i*.17)+t*.08)*length(modelViewMatrix[0].xyz);
  gl_Position=projectionMatrix*p;
 }`,`
 varying float id,life;
 void main(){
  vec2 p=v;
  p.x+=.12*sin(3.*p.y+slow+id);
  float n=ink(p*2.35+vec2(id*7.,-slow*.71));
  float lobe=min(length(p-vec2(.29,-.09))-.39,min(length(p+vec2(.27,.08))-.355,length(p-vec2(.0,.14))-.44));
  float d=lobe+.46*(n-.46)+.1*(1.-life);
  float shadow=1.-rise(-.02,.31,d);
  float body=1.-rise(-.04,.026,d);
  float lip=edge(abs(d+.066)-.025)*rise(.42,.65,n)*rise(-.4,.55,p.y);
  vec3 c=mix(vec3(.041,.009,.027),vec3(.242,.016,.053),rise(.31,.58,n+.14*p.y));
  c+=vec3(.42,.041,.039)*lip;
  float coverage=(.41*shadow+.49*body)*life;
  gl_FragColor=vec4(c*coverage,coverage);
 }`)
 add('Column',pillar,0,5,`
 varying float face;
 void main(){
  vec3 p=position;v=uv;
  vec3 up=normalize(normalMatrix*vec3(0,1,0));
  face=dot(normalize(normalMatrix*normal),normalize(vec3(.00001,0.,1.)-up*up.z));
  float y=p.y;
  float pulse=sec-y*.014;
  float surge=exp(-pow(abs(pulse-.267)*23.,2.));
  p.xz*=widthK*(.98+.28*surge+.38*exp(-y*3.)+.035*sin(y*4.-spin*3.+uv.x*18.85));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,`
 varying float face;
 void main(){
  if(!gl_FrontFacing||fade<.002)discard;
  float y=v.y*7.,a=v.x*6.283185;
  float t=sec-.014*y;
  vec2 coord=vec2(v.x*2.-spin*.052,y*.108-sec*1.61);
  vec3 f=curl(coord,sec);
  float band=.5+.5*sin(11.*a-2.1*y+spin*2.+f.r*4.);
  float d=face-.21+.37*f.r+.19*f.b+.073*band;
  float burst=exp(-abs(t-.267)*28.);
  float front=rise(-.024,.012,t)*(1.-rise(.325,.408,t+.047*f.g));
  float flutes=rise(.52,.91,band)*rise(-.13,.14,f.g+.17*f.r);
  float density=d+.022*power+.115*burst-.39*(1.-front)-flutes*.31;
  density-=.22*exp(-y*1.45)*(.6+.4*sin(7.*a+spin*2.));
  density=mix(density,.82+.12*f.g+.12*burst,.72*rise(.933,1.,face)*front);float edgeMask=rise(-.07,.061,density);
  float core=rise(.682,.84,density+.18*f.g);
  vec3 c=mix(vec3(.26,.001,.051),vec3(.97,.028,.086),rise(.08,.46,density));
  c=mix(c,vec3(1.04,.323,.196),rise(.41,.725,density));
  c=mix(c,vec3(1.15,.856,.675),core);
  c+=vec3(.66,.23,.104)*(exp(-abs(density-.10)*17.)+.39*burst+rise(.92,.99,band)*.34);
  c=mix(c,vec3(.25,.002,.043),flutes*.47*(1.-rise(.90,1.,face)));float alpha=rise(-.012,.105,y+.072*f.r)*edgeMask*front*(1.-rise(5.6,7.,y));
  gl_FragColor=vec4(c*alpha,alpha);
 }`)
 add('Flames',ribbon,11,6,`
 varying float id,side,weight;
 void main(){
  float i=float(gl_InstanceID),s=uv.x;id=i;v=uv;
  float h=fract(.618*i+.14);
  bool root=i<6.;
  float birth=root?.009+.026*h:.052+.044*(i-6.);
  float t=sec-birth;
  float travel=t-s*(root?.078:.058);
  float feed=smoothstep(-.025,.022,travel)*(1.-smoothstep(root?.284:.113,root?.387:.201,travel));
  weight=feed*smoothstep(.0,.024,sec);
  float wave=sin(7.*s-22.*sec+i);
  float a=i*2.4+phase+spin*(root?.49:.73)-s*(root?1.56:2.81)+.092*wave;
  float r=(root?.27:.49)+s*(root?.47+.62*h:.36)+.066*wave+.32*max(.0,t);
  float y=root?.11+pow(s,1.46)*(.97+1.36*h):.29+max(0.,t)*14.7+s*1.65;
  y+=.13*s*wave;
  float b=(uv.y-.5)*(root?1.48:1.16);
  y+=b*(.86-.43*s);r-=b*(.18+.61*s);
  vec3 p=vec3(cos(a)*r,max(.014,y),sin(a)*r);
  vec3 rel=mat3(modelViewMatrix)*p;
  side=max(abs(rel.x)/length(modelViewMatrix[0].xyz)-.51*widthK,(normalMatrix*vec3(cos(a),0.,sin(a))).z);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,`
 varying float id,side,weight;
 void main(){
  if(side<0.||weight<.005)discard;
  float s=v.x,y=v.y-.5;
  vec3 f=curl(vec2(s*.46-sec*1.29,id*.34+y*.33),sec);
  float bend=(.31*f.r+.135*f.g+.051*sin(s*10.-sec*28.+id))*(.37+s);
  y-=bend;
  float shape=pow(max(0.,1.-s),.72)*(id<6.?1.:rise(.0,.26,s));
  float mass=(.303+.075*sin(8.*s-sec*19.+id)+.19*f.g)*shape;
  float d=mass-abs(y)+(.053*f.b+.10*f.g)*s;
  float branch=rise(.12,.42,s)*(1.-rise(.42,.84,s));
  float fork=.073*branch-abs(y+.198*branch+.087*f.g);
  if(branch>.12)d=max(d,fork);
  float cut=abs(y-.077-.08*f.r)-.042*rise(.14,.46,s)*(1.-rise(.47,.89,s));
  if(s>.17&&s<.88)d=min(d,cut);
  d-=.112*(1.-weight);
  float aa=clamp(fwidth(d)*.63,.003,.047);
  float gas=rise(-aa,aa,d)*rise(.0,.04,1.-s)*rise(.0,.074,.5-abs(v.y-.5));
  float rim=1.-rise(.002,.021+aa,abs(d-.005));
  float heat=rise(.16,.95,s+.26*f.r+.17*f.g);
  vec3 base=mix(vec3(.075,.001,.024),vec3(.98,.078,.046),heat);
  vec3 c=mix(base,overlay(base,vec3(.96,.24,.25)),.62);
  c+=vec3(.76,.064,.037)*(1.-rise(.02,.105,d));
  c+=vec3(1.23,.65,.32)*rim*(.56+.78*heat+.56*f.b);
  c+=vec3(1.,.35,.065)*heat*heat;
  float alpha=gas*weight;
  gl_FragColor=vec4(c*alpha,alpha);
 }`)



 // A curved triangle fan. Each of the four arcs joins two independently animated tips.
 const points=[0,0,0],indices=[]
 for(let n=0;n<48;n++){points.push(n/12,1,0);indices.push(0,n+1,(n+1)%48+1)}
 const starShape=new T.BufferGeometry()
 starShape.setAttribute('position',new T.Float32BufferAttribute(points,3));starShape.setIndex(indices)
 u.sec={value:0}
 add('Stars',starShape,39,7,`
 uniform float sec;
 float hash1(float q){return fract(sin(q*41.37+13.7)*3751.4);}
 vec2 tip(float n, float t, float seed, float rate, float body){
  float a=n*1.57079633;
  float beat=.5+.5*sin(rate*(1.+.043*n)*t+seed+n*1.24);
  float reach=mix(.45,.99,beat*beat);
  float axis=mod(n,2.)<.5?.77:1.18;
  return vec2(cos(a),sin(a))*(body+axis*reach);
 }
 void main(){
  float i=float(gl_InstanceID),h=hash1(i+6.),j=hash1(i+51.),k=hash1(i+83.);
  float t=max(0.,sec-.012*k);
  float pop=1.-exp(-t*(17.+11.*h));
  float a=i*2.39996+phase;
  float r=.22+pop*(.75+1.48*k)+t*.43;
  float y=.018+pop*(.56+2.9*h)+t*(.68+.99*j);
  vec4 p=modelViewMatrix*vec4(r*cos(a),y,r*sin(a),1.);
  float seed=23.*h+12.*k;
  float body=.141+.139*(.5+.5*sin((32.+8.*k)*t+seed+2.));
  float glint=.5+.5*sin((42.+11.*j)*t+seed+.57*sin(17.*t));
  float death=.548+.152*k;
  float size=(.062+.142*j*j+.036*step(.94,h))*(.64+.56*glint+.36*exp(-t*12.));
  size*=smoothstep(0.,.027,t)*(1.-smoothstep(.305+.13*j,death,sec));
  float n=floor(position.x),s=fract(position.x);
  vec2 first=tip(n,t,seed,39.+10.*h,body);
  vec2 next=tip(mod(n+1.,4.),t,seed,39.+10.*h,body);
  vec2 ctrlA=normalize(first)*body*1.37,ctrlB=normalize(next)*body*1.37;
  float q=1.-s; vec2 shape=(q*q*q*first+3.*q*q*s*ctrlA+3.*q*s*s*ctrlB+s*s*s*next)*position.y;
  p.xy+=shape*size*length(modelViewMatrix[0].xyz);
  v=shape;gl_Position=projectionMatrix*p;
 }`,`
 void main(){gl_FragColor=vec4(1.,.957,.868,1.);
 }`)

 const bloom=makeBloom(group,u)
 const sat=n=>Math.min(1,Math.max(0,n))
 const ramp=n=>sat(n)**2*(3-2*sat(n))
 return {group,kind:'beam',tick(seconds){
   const sec=u.sec.value=Math.max(0,Math.min(BEAM_TIME,seconds))
   const t=u.age.value=sec
   u.slow.value=sec<.06?sec*4:sec<.48?.24+(sec-.06)*8:3.6+(sec-.48)*10.91 // the dark base keeps the slow-motion clock it was painted on
   const force=u.power.value=ramp(sec/.267)
   u.widthK.value=(.59+.39*Math.exp(-sec*30)+.52*force+.225*Math.exp(-((sec-.267)**2)/.0011))*(1-.985*ramp((sec-.306)/.182))
   u.spin.value=6.1*sec+8.4*sec*sec+.19*(1-Math.exp(-sec*33))
   u.fade.value=1-ramp((sec-.385)/.12)
   group.visible=seconds>=0&&seconds<BEAM_TIME
   return seconds<BEAM_TIME
 },end(){
   group.removeFromParent();bloom.dispose();starShape.dispose()
   for(const o of group.children){o.material.dispose();if(o.isInstancedMesh)o.dispose()}
 }}
}

// Selective screen-space bloom. Re-render just the luminous effect to a
// transparent target, then apply a soft threshold and downsample at four scales.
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
  float brightness=max(c.r,max(c.g,c.b))*.6+min(c.r,min(c.g,c.b))*.4;
  return c*mix(1.,smoothstep(.39,.83,brightness),first);
 }
 void main(){
  vec3 c=tap(vec2(0.))*.25;
  c+=.125*(tap(vec2(1.,0.))+tap(vec2(-1.,0.))+tap(vec2(0.,1.))+tap(vec2(0.,-1.)));
  c+=.0625*(tap(vec2(1.,1.))+tap(vec2(-1.,1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,-1.)));
  gl_FragColor=vec4(c,1.);
 }`})
 quadScene.add(new T.Mesh(sprite,filter))
 const uniforms={tint:u.tint,many:u.many,...Object.fromEntries(targets.slice(1).map((rt,i)=>['tex'+i,{value:rt.texture}]))}
 const final=new T.ShaderMaterial({vertexShader,uniforms,transparent:true,depthTest:false,depthWrite:false,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,fragmentShader:`
  ${DYE}varying vec2 uv0;uniform sampler2D tex0,tex1,tex2,tex3;
  void main(){
    vec3 g=.21*texture2D(tex0,uv0).rgb+.24*texture2D(tex1,uv0).rgb+.34*texture2D(tex2,uv0).rgb+.54*texture2D(tex3,uv0).rgb;
    vec3 t=many>.5?vec3(1.):tint;gl_FragColor=vec4(g*(.25+.49*t),0.);
  }`})
 const pass=new T.Mesh(sprite,final)
 pass.frustumCulled=false;pass.raycast=()=>{};pass.renderOrder=90;pass.name='Bloom'
 const size=new T.Vector2(),bg=new T.Color()
 pass.onBeforeRender=(renderer,scene,camera)=>{
  const prev=renderer.getRenderTarget(),auto=renderer.autoClear,alpha=renderer.getClearAlpha()
  renderer.getClearColor(bg)
  if(prev)size.set(prev.width,prev.height);else renderer.getDrawingBufferSize(size)
  let scale=Math.min(.60,960/Math.max(size.x,size.y))
  for(const rt of targets){
    rt.setSize(Math.max(2,Math.round(size.x*scale)),Math.max(2,Math.round(size.y*scale)))
    scale*=.5
  }
  clones.forEach((o,i)=>{const m=group.children[i];o.visible=m.visible;o.matrix.copy(m.matrixWorld);o.matrixWorldNeedsUpdate=true})
  try{
   renderer.autoClear=true;renderer.setClearColor(0,0)
   renderer.setRenderTarget(targets[0]);renderer.render(emission,camera)
   for(let i=1;i<targets.length;i++){
     const src=targets[i-1]
     stepU.first.value=i===1?1:0;stepU.src.value=src.texture
     stepU.pixel.value.set(1.18/src.width,1.18/src.height)
     renderer.setRenderTarget(targets[i]);renderer.render(quadScene,cam)
   }
  }finally{
   renderer.setRenderTarget(prev);renderer.setClearColor(bg,alpha);renderer.autoClear=auto
  }
 }
 group.add(pass)
 return {dispose(){for(const rt of targets)rt.dispose();filter.dispose();for(const m of clones)if(m.isInstancedMesh)m.dispose()}}
}
