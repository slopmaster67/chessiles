import * as T from './lib/three.module.min.js'

// One shared geometry per layer. All positions are in board squares.
const disk = new T.PlaneGeometry(4.6,4.6).rotateX(-Math.PI/2)
const strips = new T.PlaneGeometry(1,1,48,1)
const sprite = new T.PlaneGeometry(2,2)
const common = 'uniform float seconds,seal,tail,age,phase,fade,clock,inflow,collapse,stage,bloomOnly; varying vec2 v;\n'
const brush=`
float rnd(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
float grain(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),mix(rnd(i+vec2(0.,1.)),rnd(i+1.),f.x),f.y);
}
float ink(vec2 p){return grain(p)*.56+grain(p*2.23+3.)*.29+grain(p*5.1-4.)*.15;}
`
const orb=new T.SphereGeometry(.194,36,20)
function layer(group, geometry, count, order, uniforms, vertex, fragment) {
  const mat = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, toneMapped:false,
    side:T.DoubleSide, forceSinglePass:true, blending:T.CustomBlending,
    blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:common+vertex, fragmentShader:common+brush+fragment
  })
  const mesh = count ? new T.InstancedMesh(geometry,mat,count) : new T.Mesh(geometry,mat)
  mesh.frustumCulled=false
  mesh.raycast=()=>{}
  mesh.renderOrder=order
  group.add(mesh)
}
export function vortex(x,z,big=1,duration=2,phase=Math.random()*6.283185,study=false) {
  const group=new T.Group()
  const u={seconds:{value:0},seal:{value:0},tail:{value:0},clock:{value:0},inflow:{value:0},collapse:{value:0},stage:{value:8},bloomOnly:{value:0},age:{value:0},phase:{value:phase},fade:{value:0}}
  group.position.set(x,.015,z)
  // Copy a bounded patch only while the vortex is on screen.
  let buffer=null
  const size=new T.Vector2(),at=new T.Vector2(),center=new T.Vector3()
  u.origin={value:new T.Vector2()};u.grab={value:null};u.region={value:new T.Vector4()}
  layer(group,disk,0,3,u,`
    void main(){
      float burst=smoothstep(.035,.163,seconds)+.12*exp(-pow(abs((seconds-.159)/.046),2.));
      v=position.xz/max(.075,burst*(1.-.96*seal));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,`
    uniform vec2 origin;uniform sampler2D grab; uniform vec4 region;
    float hash(vec2 p){
      vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
      h+=dot(h,h.yzx+19.19);
      return fract((h.x+h.y)*h.z);
    }
    float noise(vec2 p){
      vec2 a=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),
                 mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
    }
    vec2 spin(float a){return vec2(cos(a),sin(a));}
    void main(){
      vec2 xy=vec2(dot(v,vec2(.848,.53)),dot(v,vec2(-.53,.848)));
      float R=length(v);
      xy.y+=.12*xy.x*smoothstep(.17,.72,R);
      xy.y*=.91;float r=length(xy), a=atan(v.y,v.x+.00001);
      float t=age*3.42+phase;
      float fog=ink(v*3.1+vec2(.9,-.43)*age);
      float p=a-t+2.35*log(.22+r)+.36*(fog-.5);
      float n=grain(spin(p)*2.1+r+age*.6);
      float m=grain(spin(p)*5.6+n+age*1.4);
      float broad=grain(spin(p)*1.68+r*.44+age*.42);
      float d=r+.24*(n-.5)+.06*(m-.5)+.12*(fog-.5);
      float f=.51+.14*sin(3.*p+age)+.62*(broad-.5)+.11*(m-.5);
      // Vary widths along every arc, thinning to points at each end.
      float b=p+.22*(n-.5)+.08*(m-.5);
      float split=sin(6.*b+1.6*sin(2.*b+age)+r*2.);
      float fine=sin(11.*p+1.9*sin(b*3.)-age*.8);
      float vein=max(smoothstep(.54,.81,split+.62*(m-.5)+.27*sin(9.*r+2.*b)),
         smoothstep(.84,1.04,fine+.56*(n-.5)-.08));
      float tear=grain(spin(p+.13*(fog-.5))*6.1+age*.65+r*.75);
      vein=max(vein,smoothstep(.64,.79,tear+.13*(m-.5)+.08*sin(13.*r+age)));
      if(stage<3.5){f=.52;d=r;vein=0.;}
      float mass=smoothstep(.03,.22,f+.42-d*.74);
      float cut=smoothstep(.15,.24,f+.078-d*.28);
      float light=clamp(1.26-d*1.055+.49*(f-.5),0.,1.);
      vec3 col=mix(vec3(.045,.007,.33),vec3(.24,.068,.72),smoothstep(.08,.48,light));
      col=mix(col,vec3(.76,.64,.99),smoothstep(.44,.81,light));
      col=mix(col,vec3(1.,.99,1.),smoothstep(.8,.99,light));
      float cloud=mass*(.07+.93*cut)*(1.-smoothstep(.65,1.47,d));
      cloud*=1.-.94*vein*smoothstep(.203,.37,r);
      float inner=1.-smoothstep(.32,.81,d-.34*(f-.5));
      col=mix(col,vec3(1.,.93,1.),inner);
      float halo=exp(-1.04*r*r)*(1.-smoothstep(1.02,1.82,r));
      vec3 rgb=col*cloud+vec3(.15,.129,.395)*halo*(.71+fog);
      rgb+=vec3(.08,.021,.38)*smoothstep(.49,.76,broad+.15*m)*exp(-1.2*d*d);
      rgb+=vec3(.08,.065,.16)*exp(-5.*r*r)*(1.-vein);
      rgb*=1.-.73*smoothstep(.73,1.44,r);
      float opacity=max(cloud*(1.-smoothstep(.83,1.41,r)),.39*halo);
      float edge=r+.017*(m-.5);
      float eye=1.-smoothstep(.164,.243,edge);
      rgb+=vec3(.65,.78,1.)*exp(-18.*abs(edge-.239));
      rgb=mix(rgb,vec3(.067,.021,.32)+vec3(.25,.12,.59)*pow(min(r/.21,1.),3.),eye);
      float alpha=max(eye,opacity);rgb+=vec3(.065,.05,.18)*exp(-2.*r*r);
      rgb*=vec3(.89,.88,.96);float front=smoothstep(.0,.25,xy.y);
      rgb+=vec3(.17,.14,.28)*front*exp(-130.*pow(abs(r-.255),2.));
      
      float lit=smoothstep(.025,.075,seconds)*(1.-smoothstep(.86,1.,seal));
      rgb*=lit;alpha*=lit;
      float d0=length(v)*max(.075,(smoothstep(.035,.163,seconds)+.12*exp(-pow(abs((seconds-.159)/.046),2.)))*(1.-.96*seal));
      float shock=exp(-55.*abs(d0-(1.12-1.02*inflow)))*(1.-inflow);
      float pinch=exp(-55.*d0*d0)*(exp(-pow(abs((seconds-.095)/.041),2.))+exp(-pow(abs((seal-.83)/.12),2.)));
      rgb+=vec3(.54,.34,1.)*shock+vec3(.88,.67,1.)*pinch*(1.-step(.999,seal));
      if(stage<2.5){rgb=vec3(0.);alpha=0.;}
      vec2 local=gl_FragCoord.xy-region.xy;
      vec2 warp=gl_FragCoord.xy-origin;
      vec2 delta=warp*inflow*(1.-seal)*(.15+.17*fog+.028*(m-.5))*smoothstep(.4,1.1,r)*(1.-smoothstep(1.18,2.27,r));
      float edgePx=min(min(local.x,local.y),region.z-max(local.x,local.y));
      float mask=smoothstep(1.,25.,edgePx)*(1.-smoothstep(1.75,2.28,r));
      vec3 behind=texture2D(grab,clamp((local+delta*mask)/max(1.,region.z),.001,.999)).rgb;
      if(bloomOnly>.5 || region.z<1.)mask=0.;rgb+=behind*mask*(1.-alpha);
      gl_FragColor=vec4(rgb,alpha+mask*(1.-alpha))*fade;
    }`)
  group.children[0].onBeforeRender=(renderer,scene,camera)=>{
    if(renderer.getRenderTarget()){u.region.value.z=0;return}
    renderer.getDrawingBufferSize(size)
    const n=Math.min(Math.max(640,Math.ceil(size.y*.6)),1600,size.x,size.y) // Chessiles draws at double size: 640 would cut the bent ring off
    if(!buffer||buffer.image.width!==n){
      buffer?.dispose();buffer=new T.FramebufferTexture(n,n)
      buffer.magFilter=buffer.minFilter=T.LinearFilter;u.grab.value=buffer
    }
    center.setFromMatrixPosition(group.matrixWorld).project(camera)
    at.set(Math.floor(Math.min(size.x-n,Math.max(0,(center.x+1)*size.x*.5-n*.5))),Math.floor(Math.min(size.y-n,Math.max(0,(center.y+1)*size.y*.5-n*.5))))
    u.origin.value.set((center.x+1)*size.x*.5,(center.y+1)*size.y*.5)
    renderer.copyFramebufferToTexture(buffer,at)
    u.region.value.set(at.x,at.y,n,0)
  }
  layer(group,strips,12,4,u,`
    varying float power;
    void main(){
      float i=float(gl_InstanceID), j=mod(i,4.)-1.5, k=floor(i/4.);
      float s=uv.x;
      float wave=(clock-1.29)/1.115;
      float h=fract(wave+.5)-.5;
      float side=step(.5,k);
      float beat=exp(-pow(abs(h-.16*side)*5.2,2.));
      float rise=beat*(.78+.22*sin(clock*5.-k))*smoothstep(.4,.95,clock);
      float root=.59+.19*sin(clock*4.+k);
      float a=.16-2.6*h-side*1.08;
      vec2 base=root*vec2(cos(a),sin(a)*.56);
      vec2 c1=vec2(1.14-side*1.54,.42);
      vec2 c2=vec2(.54-side*.49,1.27);
      vec2 tip=vec2(-.84+side*1.68,1.27+.23*sin(age*4.+j));
      float u=1.-s;
      vec2 q=u*u*u*base+3.*u*u*s*c1+3.*u*s*s*c2+s*s*s*tip;
      vec2 dir=normalize(u*u*(c1-base)+2.*u*s*(c2-c1)+s*s*(tip-c2));
      float width=(.25-.068*abs(j))*(1.-s*.83);
      q+=vec2(-dir.y,dir.x)*(j*(.035+.065*s)+position.y*width+.032*sin(10.*s+age*8.+j)+.011*sin(24.*s+age*6.+j));
      power=1.21*rise*inflow*(1.-collapse);
      if(k>1.5){
        float angle=age*3.+j*.09-2.63*s;
        q=vec2(cos(angle),.62*sin(angle))*(.48+s*.98+position.y*.13);
        power=.38*inflow*(1.-collapse);
      }
      vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
      center.xy+=length(modelViewMatrix[0].xyz)*q;
      center.z+=.06;
      v=uv;gl_Position=projectionMatrix*center;
    }`,`
    varying float power;
    void main(){
      float s=v.x;
      float k=sin(v.y*3.14159)*smoothstep(0.,.18,s)*(1.-smoothstep(.49,1.,s));
      k*=smoothstep(.29,.59,ink(vec2(s*6.+age*3.,v.y*2.+age)));
      k*=1.-smoothstep(.05,.96,seal);gl_FragColor=vec4(mix(vec3(.44,.29,.93),vec3(.18,.026,.77),smoothstep(.1,.79,s)),.5)*k*power*fade;
    }`)
  layer(group,sprite,57,91,u,`
    varying vec4 shape;
    void main(){
      float i=float(gl_InstanceID);
      float h=fract(sin(i*23.48+1.)*1234.45);
      float cycle=i*.618034+age*(.33+.19*h);
      float l=fract(cycle);
      float leftover=step(floor(cycle),floor(cycle-(age-(seconds-tail*.26))*(.33+.19*h)));
      float stop=smoothstep(.16+.25*h,.72+.28*h,tail);
      float flicker=.77+.23*sin(seconds*(34.+19.*h)+i*3.7);
      float r=(2.65-2.44*pow(l,.50))*(1.+.68*(1.-inflow))*(1.+.045*collapse);
      float a=i*1.8387+phase+l*(1.04+3.48*l)+age;
      vec3 p=vec3(r*cos(a),.055+.29*h*sin(l*3.14159),r*sin(a));
      vec4 c=modelViewMatrix*vec4(p,1.);
      vec2 tangent=normalize((modelViewMatrix*vec4(-sin(a),.07,cos(a),0.)).xy);
      float scale=length(modelViewMatrix[0].xyz)*(.62+.61*h)*pow(max(0.,sin(3.14159*l)),.74)*(1.-stop)*leftover*mix(1.,flicker,smoothstep(0.,.25,tail))*smoothstep(.04,.48,inflow)*smoothstep(.04,.34,clock+.21*h);

      float seed=fract(71.17*h+.381*i);
      float crack=smoothstep(.44,.67,seed);
      float pulse=pow(.5+.5*sin(seconds*(13.+12.*h)+i*7.81),4.);
      float shear=.24*sin(47.*i+age*3.)+.09*collapse;
      vec2 normal=vec2(-tangent.y,tangent.x);
      tangent=normalize(tangent+shear*normal);
      normal=vec2(-tangent.y,tangent.x);
      float len=(.121+.069*l)*(1.-.4*tail*tail)*(.63+.59*seed+.39*pulse);
      float width=.116*(.72+.36*h+.18*pulse);
      c.xy+=scale*(tangent*position.x*len+normal*position.y*width);
      shape=vec4(crack*(1.-smoothstep(.1,.59,tail)),seed,pulse,l);
      v=position.xy;
      gl_Position=projectionMatrix*c;
    }`,`
    varying vec4 shape;
    void main(){
      float crack=shape.x, seed=shape.y, pulse=shape.z;
      float x=v.x, ax=abs(x), hot=.82+.41*pulse+.24*shape.w;
      float flip=sign(fract(seed*11.)-.5);
      float bend=flip*(.36*x*x+.085*abs(x+.12)-.042*sin(8.*x+age*6.+seed*25.));
      float y=v.y-bend*crack;
      float t=abs(x+.07)/(x<-.07?.83:.69);
      float tap=max(0.,1.-t);
      float w=mix(.067,.232,crack)*pow(tap,1.36)*(1.+.23*sin(12.*x+seed*31.+age*8.));
      float aa=clamp(fwidth(y)*.58,.023,.22);
      float dist=abs(y)-w;
      float tip=1.-smoothstep(.51,1.,t);
      float core=(1.-smoothstep(-aa,aa,dist))*tip*crack;
      float rim=(1.-smoothstep(-aa,aa,dist-.11*tap-.041))*tip;
      float flare=exp(-11.*x*x);
      float shine=flare*(.68+.48*pulse+.24*flip*sign(y));
      vec3 edge=mix(vec3(.40,.015,1.),vec3(1.,.88,1.),clamp(shine,0.,1.));
      vec3 rgb=edge*rim;
      float aura=exp(-max(0.,dist)*6.6-3.8*x*x)*(1.-smoothstep(.65,1.,abs(v.y)));
      rgb+=vec3(.33,.059,1.)*aura*(1.+.55*crack);
      float crosslight=0.;
      rgb+=vec3(1.,.87,1.)*(flare*exp(-7.*abs(y))+crosslight)*(1.-crack);
      float sliver=abs(y-flip*(.30-.17*x+.25*x*x));
      rgb+=vec3(.68,.43,1.)*(1.-smoothstep(.012,.012+aa,sliver))*exp(-19.*(x+.22)*(x+.22))*crack*pulse;
      float glint=exp(-56.*x*x-34.*abs(y-flip*w));
      rgb+=vec3(1.,.88,1.)*glint*crack;
      rgb=mix(rgb*hot,vec3(.007,.001,.019),core);
      gl_FragColor=vec4(rgb,max(core,rim))*fade;
    }`)
  layer(group,orb,0,6,u,`
    varying vec3 face;
    void main(){
      face=normalMatrix*normal;v=uv;
      vec3 p=position*(1.+.066*sin(19.*position.y+age*8.)+.036*sin(age*17.+position.x*12.))*(1.-seal)*(smoothstep(.025,.118,seconds)+.17*exp(-pow(abs((seconds-.119)/.034),2.)));
      p.y+=.036+.013*sin(12.*age);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,`
    varying vec3 face;
    void main(){
      if(!gl_FrontFacing)discard;
      float edge=pow(1.-clamp(normalize(face).z,0.,1.),1.15);
      float f=ink(face.xy*2.+age);
      vec3 c=mix(vec3(.073,.005,.49),vec3(.24,.054,.91),f*f);
      c+=edge*mix(vec3(.55,.65,1.),vec3(1.,.41,.48),smoothstep(.1,.85,-face.y));
      float bite=-face.y+.1*sin(8.*age)+.11*sin(face.x*5.+age*8.)+.10*sin(age*14.);
      c+=vec3(.35,.44,.87)*smoothstep(.33,.84,bite);
      c+=vec3(.46,.87,.94)*exp(-25.*distance(face.xy,vec2(.6*sin(age*8.),-.54)));
      gl_FragColor=vec4(c,.98)*fade*(1.-smoothstep(.44,.72,bite))*(1.-smoothstep(.88,1.,seal));
    }`)
  // Sample the same orbit backwards over a short exposure. Local Y is board up.
  layer(group,strips,34,8,u,`
    varying float light;
    vec3 path(float f,float theta,float seed,float k){
      float r=mix(1.42,2.22,seed)*(1.-.18*f-.69*f*f);
      float a=theta+(.72+.74*k)*f+.94*f*f;
      float y=.015+(.19+.69*k)*(1.-f*f)+.12*f*(1.-f);
      return vec3(r*cos(a),y,r*sin(a));
    }
    void main(){
      float i=float(gl_InstanceID),seed=fract(sin(i*47.85+2.)*987.58);
      float k=fract(i*.39589+seed*2.13);
      float rate=1.09+.63*k;
      float cycle=age*rate+i*.61803;
      float head=fract(cycle);
      float theta=phase+i*2.39996+floor(cycle)*1.79;
      float shutter=(.024+.026*seed)*rate*(1.-.8*tail*tail);
      float f=head-(1.-uv.x)*shutter;
      vec4 c=modelViewMatrix*vec4(path(f,theta,seed,k),1.);
      vec2 velocity=(modelViewMatrix*vec4(path(f+.003,theta,seed,k)-path(f-.003,theta,seed,k),0.)).xy;
      vec2 n=vec2(-velocity.y,velocity.x)/max(.00001,length(velocity));
      float width=(.014+.012*seed)*(.63+.37*uv.x);
      c.xy+=n*(2.*position.y)*width*length(modelViewMatrix[0].xyz);
      float alive=step(floor(cycle),floor(cycle-(age-(seconds-tail*.26))*rate));
      float twinkle=(.74+.26*sin(36.*head+seed*15.))*alive;
      twinkle*=mix(1.,.81+.52*sin(seconds*(33.+18.*seed)+i),smoothstep(.0,.22,tail));
      light=smoothstep(.02,.17,head)*(1.-smoothstep(.64,.94,head))*twinkle*(.48+.47*k)*inflow*(1.-smoothstep(.25+.32*k,.74+.26*k,tail));
      v=vec2(uv.x,2.*position.y);
      gl_Position=projectionMatrix*c;
    }`,`
    varying float light;
    void main(){
      float x=v.x,y=v.y;
      float trail=pow(x,1.43)*(1.-smoothstep(.88,1.,x));
      float hot=exp(-135.*(x-.85)*(x-.85));
      float blur=exp(-4.*y*y);
      float hair=exp(-24.*y*y);
      vec3 rgb=vec3(.42,.18,.92)*blur*trail+vec3(.95,.77,1.)*hair*(trail+.43*hot);
      gl_FragColor=vec4(rgb*light*fade,0.);
    }`)
  const bloom=makeBloom(group,u)
  function setStage(n){
    u.stage.value=n
    group.children.forEach((m,i)=>m.visible=n>=[1,5,6,2,7,8][i])
  }
  return {group,setStage,kind:'hole',tick(s){
    const sat=x=>Math.max(0,Math.min(1,x)),ease=x=>x*x*(3-2*x)
    const start=sat(s/.19), seal=ease(sat((s-duration+.42)/.16))
    const tail=sat((s-duration+.26)/.26)
    // Integral of velocity 1 - 0.8 * tail². Leave the shimmer clock running.
    const motion=Math.min(s,duration-.26)+.26*(tail-.8*tail**3/3)
    u.seconds.value=s;u.tail.value=tail;u.seal.value=seal
    u.inflow.value=ease(start);u.collapse.value=ease(tail)
    u.age.value=motion;u.clock.value=motion
    u.fade.value=ease(sat(s/.028))*(1-ease(sat((tail-.94)/.06)))
    group.scale.setScalar(big)
    return s<duration
  },end(){
    bloom.dispose();buffer?.dispose();group.removeFromParent()
    for(const m of group.children){ m.material.dispose(); if(m.isInstancedMesh)m.dispose() }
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
    gl_FragColor=vec4(g*vec3(.18,.21,.44),0.);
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



