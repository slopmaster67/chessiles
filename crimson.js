import * as T from './lib/three.module.min.js'
import { RAINBOW } from './colors.js'

// One shared geometry per layer. All positions are in board squares.
const disk = new T.PlaneGeometry(4.6,4.6).rotateX(-Math.PI/2)
const sprite = new T.PlaneGeometry(2,2)
const common = 'uniform float age,phase,fade; varying vec2 v;\n'
// The beam was painted in crimson. This turns its red into the colour of whoever strikes: only the hue, always at full strength; whites stay white
const DYE='uniform vec3 tint;uniform float many;vec3 dyed(vec3 c,float at){vec3 t=many>.5?.55+.5*cos(6.28318*(at+vec3(0.,.67,.33))):tint;float w=min(c.g,c.b);return vec3(w)+max(c.r-w,0.)*t;}\n'
function vivid(hex){const c=new T.Color(hex||'#ff0000'),h=c.getHSL({},T.SRGBColorSpace);return h.s<.14?new T.Color(1,.02,.06):new T.Color().setHSL(h.h,1,.5+.1*Math.max(0,Math.cos((h.h-.66)*6.283)),T.SRGBColorSpace)}
const brush=`
float rnd(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
float grain(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),mix(rnd(i+vec2(0.,1.)),rnd(i+1.),f.x),f.y);
}
float ink(vec2 p){return grain(p)*.56+grain(p*2.23+3.)*.29+grain(p*5.1-4.)*.15;}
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
const pillar=new T.CylinderGeometry(.55,.55,7,72,28,true).translate(0,3.5,0)
const ribbon=new T.PlaneGeometry(1,1,96,6)
const extra=`
float sat(float x){return clamp(x,0.,1.);}
float rise(float a,float b,float x){return smoothstep(a,b,x);}
float edge(float d){float w=max(.0008,fwidth(d)*.65);return 1.-smoothstep(-w,w,d);}
vec3 overlay(vec3 base,vec3 paint){
 return mix(2.*base*paint,1.-2.*(1.-base)*(1.-paint),step(vec3(.5),base));
}
`
export const BEAM_TIME=.7
export function beam(x=0,z=0,big=1,seed=1.23,by=''){
 const group=new T.Group()
 const u={age:{value:0},phase:{value:seed},fade:{value:1},power:{value:0},spin:{value:0},widthK:{value:1},tint:{value:vivid(by)},many:{value:by===RAINBOW?1:0}}
 group.position.set(x,.019,z);group.scale.setScalar(big)
 const add=(name,shape,count,order,vs,fs)=>{
   layer(group,shape,count,order,u,'uniform float power,spin,widthK;\n'+vs,'uniform float power,spin,widthK;\n'+extra+fs)
   group.children.at(-1).name=name
 }
 add('Impact',disk,0,3,`
 void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,`
 void main(){
  float r=length(v),a=atan(v.y,v.x+.00001);
  vec2 dir=v/max(.001,r);
  float j=ink(dir*5.+phase);
  float split=grain(dir*17.+8.4);
  float kick=1.-rise(.07,.51,age);
  float echo=exp(-pow((age-2.54)*6.,2.));
  float d=r+.14*(j-.5)+.08*(split-.5);
  float reach=.62+.74*pow(j,2.)+.62*pow(split,5.)+.24*kick;
  float star=edge(d-reach);
  float seam=edge(abs(d-reach+.033)-.017)*rise(.32,.76,j);
  float pulse=.23+1.79*(1.-exp(-age*6.));
  float arc=sin(3.*a-2.*age+7.*r)*.17+grain(dir*7.-age);
  float wave=edge(abs(d-pulse)-(.009+.073*kick*rise(.03,.82,arc)))*rise(.18,.5,arc)*kick;
  float wake=edge(abs(d-pulse*.82)-.013)*rise(.49,.76,arc)*kick;
  float blast=pow(max(0.,1.-age/.18),2.);
  float core=1.-rise(.27,.75,d);
  float spokes=pow(max(0.,sin(a*15.+j*7.)),12.)*kick*(1.-rise(.8,2.05,r));
  float streak=pow(max(0.,sin(a*26.+j*13.)),21.)*kick*rise(.45,1.,r)*(1.-rise(1.03,2.23,r+split*.26));
  float scorched=exp(-2.*r*r);
  vec3 c=vec3(.116,.003,.028)*star+vec3(.31,.012,.045)*scorched;
  c+=vec3(1.,.23,.115)*(seam*(.54+kick)+.74*core*power+spokes+streak*1.7);
  c+=vec3(1.,.44,.31)*(wave+wake*.62+blast*1.7*exp(-1.15*r*r));
  c+=vec3(1.,.13,.09)*edge(abs(d-.68-.12*sin(a*3.+spin))-.033)*(.34+echo);
  float k=1.-rise(3.12,4.7,age);
  gl_FragColor=vec4(c,max(max(star,scorched*.74),wave))*k;
 }`)
 add('Smoke',sprite,22,4,`
 varying float id,life;
 void main(){
  float i=float(gl_InstanceID);id=i;v=position.xy;
  float h=fract(i*.38197+.03),a=i*2.39996+phase;
  float t=max(0.,age-(i<14.?0.:.42+1.47*h));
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
  p.x+=.12*sin(3.*p.y+age+id);
  float n=ink(p*2.35+vec2(id*7.,-age*.71));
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
 varying float facing;
 void main(){
  vec3 p=position;v=uv;
  vec3 up=normalize(normalMatrix*vec3(0,1,0));
  facing=dot(normalize(normalMatrix*normal),normalize(vec3(0.,0.,1.)-up*up.z+vec3(.00001,0.,0.)));
  p.xz*=widthK*(1.+.025*sin(7.*p.y+spin*3.)+.019*cos(19.*uv.x+spin*7.));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,`
 varying float facing;
 void main(){
  if(!gl_FrontFacing)discard;
  float a=v.x*6.283185,y=v.y*7.;
  float h=pow(sat(facing*1.019),3.1);
  float flow=spin*1.93-y;
  float marks=ink(vec2(16.*sin(a)+cos(a)*8.+.17*sin(y*2.+spin),flow*.6));
  float pen=grain(vec2(69.*sin(a)+cos(a)*37.,flow*1.14));
  float core=rise(.46,1.06,h+marks*.11+.075*power);
  vec3 c=mix(vec3(.51,.01,.127),vec3(1.,.29,.34),rise(.02,.51,h));
  c=mix(c,vec3(1.,.735,.604),core);
  float stripe=rise(.56,.66,marks+pen*.154-h*.17);
  c=mix(c,vec3(.253,.004,.07),stripe*.83);
  c*=1.-.55*rise(.76,.91,pen)*rise(.32,.58,marks);
  float surge=pow(max(0.,cos(flow*1.35+.65*sin(a*4.))),8.);
  c+=vec3(.19,.13,.103)*(surge+.72*power*power)*h;
  c+=vec3(1.,.31,.21)*rise(.73,.88,marks+.11*pen);
  float foot=.17+.7*(1.-h)+.23*sin(a*8.-spin*3.)+.63*(marks-.5);
  c=mix(vec3(.123,.001,.024),c,rise(foot,foot+.09,y));
  c+=vec3(1.,.81,.6)*(1.-rise(.014,.099,age));
  float alpha=fade*(1.-rise(5.,7.,y));
  gl_FragColor=vec4(c*alpha,alpha);
 }`)
 add('Flames',ribbon,17,6,`
 varying float id,side,weight;
 void main(){
  float i=float(gl_InstanceID),s=uv.x;id=i;v=uv;
  float rand=fract(i*.618034);
  bool base=i<8.;
  float flight=(age-.011-(i-8.)*.254)/1.84;
  float f=clamp(flight,0.,1.);
  weight=base?1.:smoothstep(.0,.13,f)*(1.-smoothstep(.75,1.,f));
  float wave=sin(i*5.+spin*2.3-s*7.);
  float a=i*2.39996+phase+spin*(base?.82:1.12)-s*(base?1.51:2.64)+.14*wave;
  float r=base?.425+s*(.39+.35*rand)+.09*wave*s:.585+.31*s+.092*wave;
  float h=base?(.065+pow(s,1.52)*(1.0+.72*rand+.24*sin(spin*2.+i))):(.1+3.72*f+1.41*s);
  h+=.078*sin(s*11.-spin*3.+i)*s+.068*wave;
  float wide=base?1.09:.92;
  h+=(uv.y-.5)*wide;
  r+=.11*(uv.y-.5);
  vec3 p=vec3(cos(a)*r*widthK,max(.013,h),sin(a)*r*widthK);
  vec3 rel=mat3(modelViewMatrix)*p;
  side=max(abs(rel.x)/length(modelViewMatrix[0].xyz)-.54*widthK,(normalMatrix*vec3(cos(a),0.,sin(a))).z);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,`
 varying float id,side,weight;
 void main(){
  if(side<0.||weight<.002)discard;
  float s=v.x, y=v.y-.5;
  float run=spin*1.75+id;
  float warp=ink(vec2(s*4.6-run,y*3.1+id));
  float ember=grain(vec2(s*7.3-run*2.,y*10.+id));
  float bend=.08*sin(s*9.-run*1.3)+.19*(warp-.5);
  y-=bend;
  float envelope=pow(1.-s,.68)*(id<8.?1.:rise(.0,.18,s));
  float width=(.345+.115*sin(s*9.-run)+.21*(warp-.5))*envelope;
  float d=abs(y)-width;
  // Two smaller pointed tongues peel away from the main flame.
  float b=s+.075*sin(run);
  float off=sin((b-.18)*5.)*.236;
  float tongue=abs(y-off-.074)-.114*rise(.07,.31,b)*(1.-rise(.32,.78,b));
  float fork=abs(y+.12+.064*cos(7.*s-run))-.078*rise(.12,.38,s)*(1.-rise(.38,.74,s));
  if(b>.1&&b<.78)d=min(d,tongue);
  if(s>.14&&s<.74)d=min(d,fork);
  d+=.057*(ember-.47)*envelope;
  float slit=abs(y-.048*sin(s*7.+run)-.033)-.032*rise(.34,.58,b)*(1.-rise(.68,.94,b));
  if(b>.36&&b<.94)d=max(d,-slit);
  float coverage=edge(d)*weight*fade;
  float border=1.-rise(.003,.023+.7*fwidth(d),abs(d+.01));
  float heat=sat(.06+s*.83+.24*warp+.095*power);
  vec3 pigment=mix(vec3(.07,.002,.022),vec3(.68,.022,.115),rise(.21,.93,heat+.5*y));
  vec3 c=mix(pigment,overlay(pigment,vec3(.97,.19,.37)),.74);
  c=mix(c,vec3(.079,.002,.024),rise(.02,.14,-d)*(1.-rise(.4,.95,s)));
  c+=vec3(1.,.29,.113)*pow(s,3.);
  c+=vec3(1.19,.61,.37)*border*(.54+.5*warp+.41*s);
  gl_FragColor=vec4(c*coverage,coverage);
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
   // Retain the launch shock for 60 ms and accelerate into the column peak.
   const t=u.age.value=sec<.06?sec*4:sec<.48?.24+(sec-.06)*8:3.6+(sec-.48)*10.91
   const force=u.power.value=ramp(t/2.58)
   u.widthK.value=(.63+.64*Math.exp(-t*7)+.51*force+.15*Math.exp(-((t-2.55)**2)/.031)+.027*Math.sin(13*t))*(1-.984*ramp((t-2.72)/.78))
   u.spin.value=5.2*sec+10.6*sec*sec+.26*(1-Math.exp(-t*6))
   u.fade.value=1-ramp((t-3.02)/.54)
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
  let scale=Math.min(.8,1440/Math.max(size.x,size.y))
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
