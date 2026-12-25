// Design studio, the still picture: the same room, the same lights and materials as on the screen, but every ray of light is followed for real, through the
// triangles themselves (strom.js) instead of the coarse map. The first thing a ray meets is drawn as on the screen, once for every sample with the camera moved
// a little within one point of the picture and within the lens; from there light is gathered: straight from lamps, windows and the sun, and from ray to ray up
// to eight times off other surfaces. What is left of the noise at the end is smoothed along surfaces, less the longer the picture has been worked on.
import { U, SIDE, SKIES, PIECE, PATTERN, OUT, FULL, SHOW } from './shadery.js?v=17';
import { eye } from './svetlo.js?v=18';

const NONE = '0xffffffffu', SEEN = 1, SOLID = 2; // for whom a triangle is there: for the eye and for mirrored rays; for light on its way

const LOOK = `// ---- what a mirrored ray meets, with its pictures and patterns ----
struct Mat { c:vec3f, r:f32, F0:vec3f, m:f32, e:vec3f, mir:bool, n:vec3f, g:vec3f };
fn look(h:Hit,p:vec3f,d:vec3f,foot:f32)->Mat{ let j=rn.geo.x+h.k*3u; let who=geo[j].w&0xffffffu; let layer=i32(geo[j+1u].w&0xffffu)-1; let D=draws[who]; let e1=gf(j+1u).xyz; let e2=gf(j+2u).xyz; let a=rn.geo.y+h.k*3u; let N=geo[a]; let t0=gf(a+1u); let t1=gf(a+2u); let w=1-h.u-h.v; let uv=t0.xy*w+t0.zw*h.u+t1.xy*h.v;
  var g=normalize(cross(e1,e2)); if(dot(g,d)>0){ g=-g; } var n=normalize(oct(N.x)*w+oct(N.y)*h.u+oct(N.z)*h.v); if(dot(n,g)<0){ n=-n; } if((D.ids.w&4u)!=0u||dot(n,g)<.75){ n=g; }
  var gi=D.ids.x; var l0=vec3f(0); if((D.ids.w&128u)!=0u){ let z=laid(gi,p); gi=u32(z.w); l0=z.xyz; } let P=pal[gi]; var tx=vec3f(1); let px=foot/max(-dot(g,d),.15); if(layer>=0){ let du=t0.zw-t0.xy; let dv=t1.xy-t0.xy; let den=sqrt(max(abs(du.x*dv.y-du.y*dv.x)/max(length(cross(e1,e2)),1e-12),1e-12)); tx=textureSampleLevel(pics,wsm,uv,layer,log2(max(den*px*f32(rn.m.x),1.))).rgb; }
  var c=D.col.rgb; if((D.ids.w&1u)!=0u){ c*=tx; } let M4=objs[D.ids.y]; let R=mat3x3f(M4[0].xyz,M4[1].xyz,M4[2].xyz); let vl=(p-M4[3].xyz)*R-l0; let an=abs(n); let q=select(select(vl.xy,vl.zy,an.x>an.z),vl.xz,an.y>.7); var r=D.col.w; let M=i32(floor(P.ov.x+.001)); let ly=i32(round(fract(P.ov.x+.001)*64))-1; var pic=vec3f(1);
  if(ly>=0){ var g2=q; var k=1/max(P.ov.y,.001); var turn=false; if(M==2||M==3||M==4){ k=1/1.6; let id=floor(q/vec2f(P.ov.y*abs(P.c2.w),P.ov.y)); g2=q+vec2f(h2(id),h2(id+5))*7.3; } if(M==12){ k=1/.4; } if(M==14){ k=1/.8; g2=q+vec2f(0,h2(vec2f(floor(q.x/P.ov.y),3))*5.); turn=true; } if(M==20&&P.c2.w<0){ turn=true; } if(turn){ g2=g2.yx; }
    let U2=vec2f(g2.x,-g2.y)*k; pic=textureSampleLevel(mcol,wsm,U2,ly,log2(max(px*k*f32(textureDimensions(mcol).x),1.))).rgb/max(textureSampleLevel(mcol,wsm,U2,ly,12.).rgb,vec3f(.002)); }
  if(P.ov.x>0){ let wl=log2(max(px/2.6*f32(textureDimensions(wood).x),1.));
    if(M==8){ let w8=P.ov.y; let h8=herring(q,w8); let id=h8.zw; let e=min(min(h8.y,1-h8.y),min(h8.x,5-h8.x))*w8; let jn=(1-smoothstep(.0008-px,.0008+px,e))*.55; c=textureSampleLevel(wood,wsm,vec2f(h8.y*.09+h2(id)*.9,(h8.x*w8)/2.6+h2(id+4)),wl).rgb*P.c2.rgb*(1+(h2(id+7)-.5)*.35)*(1-jn); r=P.col.w; }
    else if(M==20){ c=P.col.rgb*pic; r=P.col.w; } else if(M==10){ c=P.col.rgb*clamp(dot(c,vec3f(.21,.72,.07))*P.c2.x,.25,2.2); r=P.col.w; }
    else if(M==14){ let z=P.ov.y; let f=abs(fract(q.x/z)-.5)*z; let jn=smoothstep(z*.36-px,z*.36+px,f); c=mix(P.col.rgb*pic*(1-.3*smoothstep(z*.24,z*.37,f)),vec3f(.012),jn); r=mix(P.col.w,.95,jn); }
    else if(M==9){ c=textureSampleLevel(wood,wsm,q.yx/2.6,wl).rgb*P.c2.rgb; r=P.col.w; }
    else { let s=surface(P,q,tx,px); c=s.c; r=s.r; if(ly>=0&&M<=4){ let sz=vec2f(P.ov.y*abs(P.c2.w),P.ov.y); c*=mix(pic,vec3f(1),joint(fract(q/sz),sz,P.ov.z,px)); } if(M==12){ c*=pic; } } }
  let m=select(D.emi.w,P.ov.w,M==10||M==1||M==20); var e=D.emi.rgb; if((D.ids.w&2u)!=0u){ e*=tx*pow(u.R.w,-.7); } if((D.ids.w&8u)!=0u){ e+=u.day.rgb; } if((D.ids.w&16u)!=0u){ e*=u.day.w; } if((D.ids.w&32u)!=0u){ e*=u.k.y; }
  return Mat(c,clamp(r,.02,1),mix(vec3f(.08*D.emi2.x),c,m),m,min(e,vec3f(32)),(D.ids.w&64u)!=0u,n,g); }`;

// the light that comes along a ray to a matt surface: from there on every surface is matt and has its mean colour
const ROUND = `fn follow(o0:vec3f,d0:vec3f,pb0:f32,p0:vec3f,n0:vec3f)->vec3f{ var o=o0; var d=d0; var T=vec3f(1); var L=vec3f(0); var pb=pb0; var lp=p0; var ln=n0; let most=i32(rn.k.w);
  for(var b=0;b<most;b++){ let h=walk(o,d,1e4,${SOLID}u,0u,false); let g=meets(o,d,h.t); if(g.i>=0){ weigh(lp,ln); let pl=W[g.i]/max(WS,1e-9)*max(g.s*g.s,.0025)/(max(g.c,1e-3)*lt[g.i].u.w); L+=cap(T*g.L*pb/(pb+pl),rn.k.x); break; } if(h.k==${NONE}){ break; }
    let p=o+d*h.t; if(outside(p)){ break; } var n=flat3(h.k); if(dot(n,d)>0){ n=-n; } let D=draws[geo[rn.geo.x+h.k*3u].w&0xffffffu]; var gi=D.ids.x; if((D.ids.w&128u)!=0u){ gi=u32(laid(gi,p).w); } let P=pal[gi]; let c=P.col.rgb*P.emi.w; L+=T*P.emi.rgb; let S=direct(p,n,n,-d,1.,vec3f(0),false); L+=cap(T*c*S.d,rn.k.x); T*=c; lp=p; ln=n; o=p+n*8e-4; d=cosdir(n,rnd()); pb=max(dot(n,d),1e-4)/PI;
    if(b>1){ let q=min(max(T.x,max(T.y,T.z))*1.6,1.); if(q<1){ if(rnd().x>=q){ break; } T/=q; } } } return L; }`;
// and to one that mirrors. chain: the ray has only met what mirrors so far, so what it meets is drawn with its pictures and may mirror on; pb: how likely this way was (0: the only one); p0, n0: from where; blur: how rough the roughest mirror was
const CHAIN = `fn follow(o0:vec3f,d0:vec3f,chain0:bool,pb0:f32,p0:vec3f,n0:vec3f,far0:f32,blur0:f32)->vec3f{ var o=o0; var d=d0; var T=vec3f(1); var L=vec3f(0); var chain=chain0; var pb=pb0; var lp=p0; var ln=n0; var far=far0; var blur=blur0; let most=i32(rn.k.w);
  for(var b=0;b<most;b++){ var h=walk(o,d,1e4,select(${SOLID}u,${SEEN}u,chain),0u,false); var pane=false; if(chain&&rn.geo.w!=${NONE}){ let q=walk(o,d,h.t,255u,rn.geo.w,false); if(q.k!=${NONE}){ var n=flat3(q.k); let c=abs(dot(n,d)); let w=draws[geo[rn.geo.x+q.k*3u].w&0xffffffu].col.w; let f=.04+.96*pow(1-c,5.); let F=2*f/(1+f); let keep=select(clamp(w*.6,0.,.6),0.,w<0); let x=rnd().x; if(x<F){ far+=q.t; if(dot(n,d)>0){ n=-n; } o=o+d*q.t+n*8e-4; d=reflect(d,n); pb=0.; continue; } if(x<F+(1-F)*keep){ h=q; pane=true; } } }
    if(!pane){ let g=meets(o,d,h.t); if(g.i>=0){ if(blur<.1&&lt[g.i].c.w<.5&&h.k==${NONE}){ L+=T*beyond(o,d); break; } var w=1.; if(pb>0){ weigh(lp,ln); let pl=W[g.i]/max(WS,1e-9)*max(g.s*g.s,.0025)/(max(g.c,1e-3)*lt[g.i].u.w); w=pb/(pb+pl); } L+=cap(T*g.L*w,rn.k.x*select(1.,4.,chain)); break; } }
    if(h.k==${NONE}){ if(chain){ L+=T*beyond(o,d); } break; } let p=o+d*h.t; far+=h.t; let V=-d; var n=vec3f(0); var g=vec3f(0); var r=1.; var F0=vec3f(0); var kd=vec3f(0); var ps=0.; let deep=chain&&!pane;
    if(deep){ let M=look(h,p,d,far*rn.k.z+h.t*blur*.35); L+=T*M.e; if(M.mir){ T*=M.c; d=reflect(d,M.n); o=p+M.g*8e-4; pb=0.; continue; } if(outside(p)){ L+=T*M.c*sky(normalize(vec3f(d.x,.6,d.z)))*.055; break; } n=M.n; g=M.g; r=M.r; F0=M.F0; if(dot(n,V)<.02){ n=g; } let F=env(F0,r,max(dot(n,V),1e-3)); kd=(M.c+rn.k.y)*(1-M.m)*(1-F); ps=clamp(lum(F)/(lum(F)+lum(kd)+1e-5),.08,.95); }
    else { let D=draws[geo[rn.geo.x+h.k*3u].w&0xffffffu]; n=flat3(h.k); if(dot(n,d)>0){ n=-n; } g=n; if(pane){ kd=D.col.rgb; } else { if(outside(p)){ break; } var gi=D.ids.x; if((D.ids.w&128u)!=0u){ gi=u32(laid(gi,p).w); } let P=pal[gi]; kd=P.col.rgb*P.emi.w; L+=T*P.emi.rgb; } }
    let S=direct(p,n,g,V,r,F0,deep); L+=cap(T*(kd*S.d+S.s),rn.k.x*select(1.,2.,deep)); lp=p; ln=g; o=p+g*8e-4; let x=rnd();
    if(x.x<ps){ let nv=max(dot(n,V),1e-3); let H=half1(n,V,r,rnd()); d=reflect(-V,H); if(dot(d,g)<=1e-4||dot(d,n)<=0){ break; } let a2=pow(max(r*r,.0006),2.); let lv=lam(nv,a2); T*=(F0+(1-F0)*pow(1-max(dot(V,H),0.),5.))*(1+lv)/(1+lv+lam(dot(n,d),a2))/ps; pb=shiny(n,V,d,r,F0).w; blur=max(blur,r); chain=r<.45; }
    else { d=cosdir(n,rnd()); if(dot(d,g)<=1e-4){ break; } T*=kd/(1-ps); pb=max(dot(n,d),1e-4)/PI; chain=false; blur=1.; }
    if(b>1){ let q=min(max(T.x,max(T.y,T.z))*1.6,1.); if(q<1){ if(rnd().x>=q){ break; } T/=q; } }
  } return L; }`;
/** shine: the program for what is mirrored; without it the one for light on matt surfaces. Two short ones start sooner and run faster than one that does both */
const CORE = (r, shine) => `${U}
struct Rn { size:vec4u, geo:vec4u, k:vec4f, m:vec4u }; // size: width, height, number of the sample, seed; geo: where triangles, their looks and the lights seen from places start, root of the tree of glass; k: strongest light a path may bring, lift, size of a point a metre away, most bounces; m: pictures of the model: size of a layer
${PIECE}
@group(0) @binding(0) var<uniform> u:Un;
@group(0) @binding(1) var<uniform> lt:array<Lt,${r.nl}>;
@group(0) @binding(2) var<storage,read> pal:array<Pal>;
@group(0) @binding(3) var<storage,read> draws:array<Draw>;
@group(0) @binding(4) var<storage,read> zones:array<Zn>;
@group(0) @binding(5) var<storage,read> objs:array<mat4x4f>;
@group(0) @binding(6) var<storage,read> geo:array<vec4u>;
@group(0) @binding(7) var skt:texture_2d<f32>;
@group(0) @binding(8) var views:texture_2d_array<f32>;
@group(0) @binding(9) var<uniform> vw:array<View,4>;
@group(0) @binding(10) var smp:sampler;
@group(0) @binding(11) var wsm:sampler;
@group(0) @binding(12) var pics:texture_2d_array<f32>;
@group(0) @binding(13) var mcol:texture_2d_array<f32>;
@group(0) @binding(14) var wood:texture_2d<f32>;
@group(0) @binding(15) var<uniform> rn:Rn;
@group(1) @binding(0) var gAlb:texture_2d<f32>;
@group(1) @binding(1) var gNrm:texture_2d<f32>;
@group(1) @binding(2) var gEmi:texture_2d<f32>;
@group(1) @binding(3) var gId:texture_2d<u32>;
@group(1) @binding(4) var gDet:texture_2d<f32>;
@group(1) @binding(5) var gDep:texture_depth_2d;
@group(1) @binding(6) var<storage,read_write> cd:array<vec4f>; // light on what the eye sees, with its colour; w: squares, to know how much noise is left
@group(1) @binding(7) var<storage,read_write> cs:array<vec4f>; // what shines, mirrors and what is seen from the windows
@group(1) @binding(8) var<storage,read_write> ft:array<vec4u>; // what is seen there: colour, lean, how far: for smoothing
${shine ? '@group(1) @binding(9) var half0:texture_2d<f32>;' : '@group(1) @binding(9) var half0:texture_storage_2d<rgba16float,write>;'} // what shines and is mirrored straight from the lamps: worked out by the first program, noted by the second
@group(2) @binding(0) var<uniform> tile:vec4u;
const LO=vec3f(${r.lo}); const N3=vec3f(${r.n}); const VOX=${r.vox}; const PI=3.14159265; const NC=vec3i(${r.nc});
${SKIES}
${SIDE}
${PATTERN}
${OUT(r)}
// numbers that fill their squares evenly however many samples are taken: Sobol points, shuffled and scrambled by Owen's way for every point of the picture and every question
var<private> pxs:u32; var<private> dim:u32;
fn hash(a:u32)->u32{ var x=a; x^=x>>16u; x*=0x7feb352du; x^=x>>15u; x*=0x846ca68bu; x^=x>>16u; return x; }
fn lk(a:u32,s:u32)->u32{ var x=a+s; x^=x*0x6c50b47cu; x^=x*0xb82f1e52u; x^=x*0xc7afe638u; x^=x*0x8d22f6e6u; return x; }
fn rnd()->vec2f{ let s=hash(pxs^(dim*0x9e3779b9u)); dim+=1u; let a=lk(reverseBits(rn.size.z),s); var b=a; b^=b<<16u; b^=(b&0x00ff00ffu)<<8u; b^=(b&0x0f0f0f0fu)<<4u; b^=(b&0x33333333u)<<2u; b^=(b&0x55555555u)<<1u; return vec2f(f32(reverseBits(lk(reverseBits(a),hash(s^0x51633e2du)))>>8u),f32(reverseBits(lk(reverseBits(b),hash(s^0x68bc21ebu)))>>8u))*5.9604645e-8; }
fn lum(c:vec3f)->f32{ return dot(c,vec3f(.2126,.7152,.0722)); }
fn cap(c:vec3f,m:f32)->vec3f{ let l=max(c.x,max(c.y,c.z)); return select(c,c*(m/l),l>m); }

// ---- the nearest triangle on a way ----
fn gf(i:u32)->vec4f{ return bitcast<vec4f>(geo[i]); }
struct Hit { t:f32, k:u32, u:f32, v:f32 };
fn walk(o:vec3f,d0:vec3f,far:f32,who:u32,root:u32,any1:bool)->Hit{ var h=Hit(far,${NONE},0.,0.); if(root==${NONE}){ return h; } let d=select(d0,select(vec3f(-1e-9),vec3f(1e-9),d0>=vec3f(0)),abs(d0)<vec3f(1e-9)); let inv=1/d; let oi=o*inv; var st:array<u32,48>; var sp=0; var c=root;
  for(var go=0;go<6000;go++){
    if((c&0x80000000u)!=0u){ let s=c&0x0fffffffu; let e=s+((c>>28u)&7u)+1u;
      for(var i=s;i<e;i++){ let j=rn.geo.x+i*3u; let A4=geo[j]; if(((A4.w>>24u)&who)==0u){ continue; } let A=bitcast<vec3f>(A4.xyz); let B=bitcast<vec3f>(geo[j+1u].xyz); let C=bitcast<vec3f>(geo[j+2u].xyz); let p=cross(d,C); let det=dot(B,p); if(abs(det)<1e-13){ continue; } let q=1/det; let s0=o-A; let a=dot(s0,p)*q; if(a<0||a>1){ continue; } let r=cross(s0,B); let b=dot(d,r)*q; if(b<0||a+b>1){ continue; } let t=dot(C,r)*q; if(t>0&&t<h.t){ h=Hit(t,i,a,b); if(any1){ return h; } } }
      if(sp==0){ break; } sp--; c=st[sp]; continue; }
    let j=c*4u; let a=geo[j]; let b=geo[j+1u]; let e=geo[j+2u]; let f=geo[j+3u]; let a0=bitcast<vec3f>(a.xyz)*inv-oi; let a1=bitcast<vec3f>(b.xyz)*inv-oi; let b0=bitcast<vec3f>(e.xyz)*inv-oi; let b1=bitcast<vec3f>(f.xyz)*inv-oi; let al=min(a0,a1); let ah=max(a0,a1); let bl=min(b0,b1); let bh=max(b0,b1);
    let an=max(max(al.x,al.y),max(al.z,0.)); let bn=max(max(bl.x,bl.y),max(bl.z,0.)); let ia=an<=min(min(ah.x,ah.y),min(ah.z,h.t))*1.0000004; let ib=bn<=min(min(bh.x,bh.y),min(bh.z,h.t))*1.0000004; let ka=a.w; let kb=e.w;
    if(ia&&ib){ let near=an<=bn; if(sp<48){ st[sp]=select(ka,kb,near); sp++; } c=select(kb,ka,near); } else if(ia){ c=ka; } else if(ib){ c=kb; } else { if(sp==0){ break; } sp--; c=st[sp]; }
  } return h; }
fn dark(o:vec3f,d:vec3f,far:f32)->bool{ return walk(o,d,far,${SOLID}u,0u,true).k!=${NONE}; }
fn flat3(k:u32)->vec3f{ let j=rn.geo.x+k*3u; return normalize(cross(gf(j+1u).xyz,gf(j+2u).xyz)); }
fn oct(v:u32)->vec3f{ let e=unpack2x16snorm(v); var n=vec3f(e,1-abs(e.x)-abs(e.y)); let t=max(-n.z,0.); n=vec3f(n.xy+select(vec2f(t),vec2f(-t),n.xy>=vec2f(0)),n.z); return normalize(n); }

${shine ? LOOK : ''}
fn outside(p:vec3f)->bool{ for(var i=0;i<${r.ns};i++){ let q=p-lt[i].c.xyz; let s=dot(q,lt[i].n.xyz); if(s<-.02&&s>-.5&&abs(dot(q,lt[i].u.xyz))<1.4*dot(lt[i].u.xyz,lt[i].u.xyz)&&abs(dot(q,lt[i].v.xyz))<1.4*dot(lt[i].v.xyz,lt[i].v.xyz)){ return true; } } return false; }

// ---- lights: one of them is asked, the likely ones more often ----
var<private> W:array<f32,${r.nl}>; var<private> WS:f32;
fn cell(p:vec3f)->vec4u{ let c=clamp(vec3i((p-LO)/(N3*VOX)*vec3f(NC)),vec3i(0),NC-1); return geo[rn.geo.z+u32(c.x+NC.x*(c.y+NC.y*c.z))]; }
fn weigh(p:vec3f,n:vec3f){ let s1=cell(p+n*VOX); let s2=cell(p+n*3.2*VOX); let hid=(s1.zw&~s1.xy)&(s2.zw&~s2.xy); WS=0.; for(var i=0;i<${r.nl};i++){ if(i>=i32(u.p.z)){ W[i]=0.; continue; } let a=lt[i].u.w; let l=lt[i].c.xyz-p; let r2=max(dot(l,l),.004); let dir=l/sqrt(r2); let big=min(a/r2,1.); let cw=select(max(-dot(dir,lt[i].n.xyz),.05*big),1.,lt[i].c.w>3.5); let cs1=max(dot(n,dir),.12*big);
    W[i]=lt[i].col.w*a*cs1*cw/(r2+a*.25)*select(1.,.04,((hid[u32(i)>>5u]>>(u32(i)&31u))&1u)!=0u); WS+=W[i]; } }
struct Ls { d:vec3f, t:f32, L:vec3f, pdf:f32 };
fn lamp(p:vec3f)->Ls{ var o=Ls(vec3f(0),0.,vec3f(0),0.); if(WS<=1e-9){ return o; } let x=rnd(); var k=x.x*WS; var i=0; for(;i<i32(u.p.z)-1;i++){ if(k<W[i]){ break; } k-=W[i]; } if(W[i]<=0){ return o; } let y=rnd(); let L=lt[i]; let ball=L.c.w>3.5; var q=L.c.xyz+L.u.xyz*(y.x*2-1)+L.v.xyz*(y.y*2-1); if(ball){ let b=basis(normalize(p-L.c.xyz)); let e=L.u.x*sqrt(y.x); q=L.c.xyz+b[0]*e*cos(6.2831853*y.y)+b[1]*e*sin(6.2831853*y.y); }
  let l=q-p; let r=length(l); let d=l/r; let cw=select(-dot(d,L.n.xyz),1.,ball); if(cw<=1e-3||r<1e-3){ return o; } var c=L.col.rgb; if(L.c.w<.5){ c*=sky(d); } else if(L.c.w>2.5&&!ball){ c*=smoothstep(.42,.6,cw); } o.d=d; o.t=r; o.L=c; o.pdf=W[i]/WS*max(r*r,.0025)/(cw*L.u.w); return o; }
struct Lh { L:vec3f, i:i32, s:f32, c:f32 };
/* the light a ray runs into: tiny ones are left out, those are only asked straight */
fn meets(o:vec3f,d:vec3f,t:f32)->Lh{ var h=Lh(vec3f(0),-1,t+.06,1.); for(var i=0;i<i32(u.p.z);i++){ let L=lt[i]; if(L.u.w<.02){ continue; } if(L.c.w>3.5){ let q=L.c.xyz-o; let b=dot(q,d); let e=dot(q,q)-b*b; if(b<=0||e>L.u.x*L.u.x){ continue; } let s=b-sqrt(L.u.x*L.u.x-e); if(s>0&&s<h.s){ h=Lh(L.col.rgb,i,s,1.); } continue; }
    let c=dot(d,L.n.xyz); if(c>=-1e-4){ continue; } let s=dot(L.c.xyz-o,L.n.xyz)/c; if(s<=0||s>=h.s){ continue; } let q=o+d*s-L.c.xyz; if(abs(dot(q,L.u.xyz))<dot(L.u.xyz,L.u.xyz)&&abs(dot(q,L.v.xyz))<dot(L.v.xyz,L.v.xyz)){ h=Lh(select(L.col.rgb,L.col.rgb*sky(d),L.c.w<.5),i,s,-c); } } if(h.i>=0&&lt[h.i].c.w>2.5&&lt[h.i].c.w<3.5){ h.L*=smoothstep(.42,.6,h.c); } return h; }
fn open2(p:vec3f,d:vec3f)->bool{ for(var i=0;i<${r.ns};i++){ let n=lt[i].n.xyz; let c=dot(d,n); if(c>=-1e-4){ continue; } let s=dot(lt[i].c.xyz-p,n)/c; if(s<=0){ continue; } let q=p+d*s-lt[i].c.xyz; if(abs(dot(q,lt[i].u.xyz))<dot(lt[i].u.xyz,lt[i].u.xyz)&&abs(dot(q,lt[i].v.xyz))<dot(lt[i].v.xyz,lt[i].v.xyz)){ return true; } } return false; }

// ---- how a surface sends light on ----
fn env(F0:vec3f,r:f32,nv:f32)->vec3f{ let t=r*vec4f(-1,-.0275,-.572,.022)+vec4f(1,.0425,1.04,-.04); let k=min(t.x*t.x,exp2(-9.28*nv))*t.x+t.y; let ab=vec2f(-1.04,1.04)*k+t.zw; return F0*ab.x+ab.y; }
fn lam(c:f32,a2:f32)->f32{ let c2=max(c*c,1e-7); return .5*(sqrt(1+a2*(1-c2)/c2)-1); }
// the part a rough mirror sends from d to V: w = how likely a mirrored ray would have gone there
fn shiny(n:vec3f,V:vec3f,d:vec3f,r:f32,F0:vec3f)->vec4f{ let nl=dot(n,d); let nv=dot(n,V); if(nl<=0||nv<=0){ return vec4f(0); } let a=max(r*r,.0006); let a2=a*a; let H=normalize(V+d); let nh=max(dot(n,H),0.); let q=nh*nh*(a2-1)+1; let D=a2/(PI*q*q); let lv=lam(nv,a2); let F=F0+(1-F0)*pow(1-max(dot(V,H),0.),5.); return vec4f(F*D/(4*nv*nl*(1+lv+lam(nl,a2))),D/(4*nv*(1+lv))); }
fn half1(n:vec3f,V:vec3f,r:f32,x:vec2f)->vec3f{ let a=max(r*r,.0006); let B=basis(n); let v=V*B; let vh=normalize(vec3f(a*v.xy,max(v.z,1e-3))); let T1=normalize(select(vec3f(1,0,0),vec3f(-vh.y,vh.x,0),dot(vh.xy,vh.xy)>1e-9)); let T2=cross(vh,T1); let q=sqrt(x.x); let f=6.2831853*x.y; let t1=q*cos(f); let s=.5*(1+vh.z); let t2=(1-s)*sqrt(max(1-t1*t1,0.))+s*q*sin(f); let nh=t1*T1+t2*T2+sqrt(max(1-t1*t1-t2*t2,0.))*vh; return normalize(B*vec3f(a*nh.xy,max(nh.z,1e-5))); }
struct Dl { d:vec3f, s:vec3f }; // light straight from the lamps, windows and the sun: on a matt surface (times 1/pi), and mirrored
fn direct(p:vec3f,n:vec3f,g:vec3f,V:vec3f,r:f32,F0:vec3f,spec:bool)->Dl{ var o=Dl(vec3f(0),vec3f(0)); weigh(p,g); let q=p+g*8e-4;
  for(var j=0;j<2;j++){ var s=Ls(vec3f(0),0.,vec3f(0),0.); if(j==0){ s=lamp(p); if(s.pdf<=0){ continue; } } else { if(u.sunC.x<=0){ break; } let x=rnd(); s=Ls(normalize(u.sunD.xyz+(basis(u.sunD.xyz)*vec3f(cos(x.x*6.2832)*sqrt(x.y),sin(x.x*6.2832)*sqrt(x.y),0))*u.sunD.w),60.,u.sunC.xyz,1.); if(!open2(p,s.d)){ break; } }
    let c=dot(n,s.d); if(c<=0||dot(g,s.d)<=0||dark(q,s.d,max(s.t-.06,s.t*.5))){ continue; } let E=s.L*c/s.pdf; o.d+=E/PI*select(1.,s.pdf/(s.pdf+c/PI),j==0); if(spec){ let f=shiny(n,V,s.d,select(max(r,.12),r,j==0),F0); o.s+=select(min(E*f.xyz,vec3f(60)),E*f.xyz*s.pdf/(s.pdf+f.w),j==0); } } return o; }

// what is seen where nothing stands: the picture from the window, or just the sky
fn beyond(o:vec3f,d:vec3f)->vec3f{ let v=view(o,d); if(v.w>.5){ return v.rgb*u.tint.rgb*u.tint.w; } if(open2(o,d)){ return bare(d); } return vec3f(u.o.y*.05); }
// the light that comes along a ray. chain: it has only met what mirrors so far, so what it meets is drawn with its pictures and may mirror on; pb: how likely this way was; p0, n0: from where
${shine ? CHAIN : ROUND}
${shine ? 'fn note(q:vec2i,i:u32,D:vec3f,S1:vec3f,kd:vec3f,n:vec3f,z:f32){ let S=S1+textureLoad(half0,q,0).rgb; let s=lum(S); cs[i]+=vec4f(S,s*s); }' : `fn note(q:vec2i,i:u32,D:vec3f,S:vec3f,kd:vec3f,n:vec3f,z:f32){ textureStore(half0,q,vec4f(min(S,vec3f(6e4)),1)); let l=lum(D/max(kd,vec3f(.02))); cd[i]+=vec4f(D,l*l); let k=f32(rn.size.z); let o=ft[i]; let a=vec4f(unpack2x16float(o.x),unpack2x16float(o.y)); let b=unpack2x16float(o.z); let w=1/(k+1); let e=mix(a,vec4f(kd,n.x),w); let f=mix(b,n.yz,w); ft[i]=vec4u(pack2x16float(e.xy),pack2x16float(e.zw),pack2x16float(f),bitcast<u32>(mix(bitcast<f32>(o.w),z,w))); }`}
struct Way { on:bool, o:vec3f, d:vec3f, T:vec3f, chain:bool, pb:f32, far:f32, blur:f32 };
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){ let c=id.xy+tile.xy; if(any(c>=rn.size.xy)||any(id.xy>=tile.zw)){ return; } let i=c.x+c.y*rn.size.x; pxs=hash(i^hash(rn.size.w)); dim=0u; let q=vec2i(c); let e=(vec2f(c)+.5)/vec2f(rn.size.xy)*2-1; let ray=u.F.xyz+u.R.xyz*(e.x-u.res.z)+u.Up.xyz*(-e.y-u.res.w); let dir=normalize(ray); let z=textureLoad(gDep,q,0); let away=select(1e4,length(ray)*u.o.x/max(z,1e-9),z>0);
  var p=u.cam.xyz+ray*(u.o.x/max(z,1e-9)); var n=vec3f(0); var nd=vec3f(0); var r=1.; var F0=vec3f(0); var kd=vec3f(0); var S=vec3f(0); var pane=0; var B=Way(); let V=-dir; var T=1.;
  // panes of glass in the way: some of the rays turn back on them, on a milky one some stay
  if(rn.geo.w!=${NONE}){ var o=u.cam.xyz; var gone=0.; for(var k=0;k<5;k++){ let h=walk(o,dir,away-.002-gone,255u,rn.geo.w,false); if(h.k==${NONE}){ break; } var m=flat3(h.k); if(dot(m,dir)>0){ m=-m; } let g=o+dir*h.t; let D=draws[geo[rn.geo.x+h.k*3u].w&0xffffffu].col; let f=.04+.96*pow(1-abs(dot(m,dir)),5.); let F=2*f/(1+f); let keep=select(clamp(D.w*.6,0.,.6),0.,D.w<0); let x=rnd(); let s=max(F,select(.1,mix(.08,.5,u.pF.w),D.w<0)); gone+=h.t+1e-3;
      if(x.x<s){ T*=F/s; pane=1; p=g; n=m; B=Way(true,g+m*8e-4,reflect(dir,m),vec3f(1),true,0.,gone,0.); break; } T*=(1-F)/(1-s); if(x.y<keep){ pane=2; p=g; n=m; nd=m; kd=D.rgb; break; } o=g+dir*1e-3; if(gone>=away){ break; } } }
  let dep=select(400.,u.o.x/max(z,1e-9),z>0); var plain=vec3f(0); var ln=vec3f(0);
  if(pane==0){ if(z<=0){ note(q,i,vec3f(0),${shine ? 'vec3f(0)' : 'T*beyond(u.cam.xyz,dir)'},vec3f(0),vec3f(0),dep); return; }
    let C=textureLoad(gAlb,q,0); n=normalize(textureLoad(gNrm,q,0).xyz*2-1); nd=n; ln=n; if(C.w<.002){ B=Way(true,p+n*8e-4,reflect(dir,n),C.rgb,true,0.,away,0.); }
    else { let em=textureLoad(gEmi,q,0); S=${shine ? 'vec3f(0)' : 'em.rgb*em.rgb*32'}; if(outside(p)){ note(q,i,vec3f(0),${shine ? 'vec3f(0)' : 'T*(S+C.rgb*sky(normalize(vec3f(dir.x,.6,dir.z)))*.055)'},vec3f(0),n,dep); return; }
      let g=textureLoad(gDet,q,0).xy*2-1; if(dot(g,g)>.0001){ nd=normalize(side(n)*g+n*sqrt(max(1-dot(g,g),.04))); if(dot(nd,V)<.02){ nd=n; } } ln=nd; r=max(f32(textureLoad(gId,q,0).r>>24u)/255,.03); let m=clamp(em.w*2-1,0.,1.); F0=mix(vec3f(.08*select(.5,em.w/.9,em.w<.499)),C.rgb,m); let F=env(F0,r,max(dot(nd,V),1e-3)); kd=(C.rgb+rn.k.y)*(1-m)*(1-F); plain=kd;
      let ps=clamp(lum(F)*6,.2,1.); if(rnd().x<ps){ let H=half1(nd,V,r,rnd()); let d=reflect(dir,H); if(dot(d,n)>1e-4&&dot(d,nd)>0){ let a2=pow(max(r*r,.0006),2.); let lv=lam(max(dot(nd,V),1e-3),a2); B=Way(true,p+n*8e-4,d,(F0+(1-F0)*pow(1-max(dot(V,H),0.),5.))*(1+lv)/(1+lv+lam(dot(nd,d),a2))/ps,r<.45,shiny(nd,V,d,r,F0).w,away,r); } } } }
  ${shine ? 'if(B.on){ S+=B.T*follow(B.o,B.d,B.chain,B.pb,p,n,B.far,B.blur); } note(q,i,vec3f(0),T*S,plain,ln,dep); }' : `var E=vec3f(0); if(dot(kd,vec3f(1))>0||dot(F0,vec3f(1))>0){ dim=40u; let D=direct(p,nd,n,V,r,F0,pane==0); E=D.d; S+=D.s; let d=cosdir(nd,rnd()); if(dot(d,n)>1e-4){ E+=follow(p+n*8e-4,d,max(dot(nd,d),1e-4)/PI,p,n); } }
  if(pane==2){ S+=kd*E; E=vec3f(0); } note(q,i,T*plain*E,T*S,plain,ln,dep); }`}`;

// the mean of what has been gathered, ready to be smoothed: light without the colour it falls on, and what is mirrored; w = how unsure each point still is
const GATHER = `struct Rn { size:vec4u, geo:vec4u, k:vec4f, m:vec4u };
@group(0) @binding(0) var<uniform> rn:Rn;
@group(0) @binding(1) var<storage,read> cd:array<vec4f>;
@group(0) @binding(2) var<storage,read> cs:array<vec4f>;
@group(0) @binding(3) var<storage,read> ft:array<vec4u>;
@group(0) @binding(4) var oD:texture_storage_2d<rgba16float,write>;
@group(0) @binding(5) var oS:texture_storage_2d<rgba16float,write>;
fn lum(c:vec3f)->f32{ return dot(c,vec3f(.2126,.7152,.0722)); }
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){ if(any(id.xy>=rn.size.xy)){ return; } let i=id.x+id.y*rn.size.x; let n=f32(rn.size.z); let o=ft[i]; let kd=vec3f(unpack2x16float(o.x),unpack2x16float(o.y).x); let D=cd[i]/n; let S=cs[i]/n; let E=D.rgb/max(kd,vec3f(.02)); let l=lum(E); let s=lum(S.rgb);
  textureStore(oD,id.xy,vec4f(min(E,vec3f(6e4)),sqrt(max(D.w-l*l,0.)/max(n-1,1.)))); textureStore(oS,id.xy,vec4f(min(S.rgb,vec3f(6e4)),sqrt(max(S.w-s*s,0.)/max(n-1,1.)))); }`;
// smoothing along surfaces in five wider and wider steps; a point that is sure of itself takes hardly anything from the others
const SMOOTH = `${U}
struct Rn { size:vec4u, geo:vec4u, k:vec4f, m:vec4u };
@group(0) @binding(0) var<uniform> rn:Rn;
@group(0) @binding(1) var iD:texture_2d<f32>;
@group(0) @binding(2) var iS:texture_2d<f32>;
@group(0) @binding(3) var<storage,read> ft:array<vec4u>;
@group(0) @binding(4) var oD:texture_storage_2d<rgba16float,write>;
@group(0) @binding(5) var oS:texture_storage_2d<rgba16float,write>;
@group(0) @binding(6) var<uniform> st:vec4f; // step, strength, how much more an unsure reflection is smoothed
@group(0) @binding(7) var<uniform> u:Un;
fn place(q:vec2i,z:f32)->vec3f{ let e=(vec2f(q)+.5)/vec2f(rn.size.xy)*2-1; return (u.F.xyz+u.R.xyz*e.x-u.Up.xyz*e.y)*z; }
fn lum(c:vec3f)->f32{ return dot(c,vec3f(.2126,.7152,.0722)); }
fn nz(q:vec2i)->vec4f{ let o=ft[u32(q.x)+u32(q.y)*rn.size.x]; return vec4f(unpack2x16float(o.y).y,unpack2x16float(o.z),bitcast<f32>(o.w)); }
fn soft(t:texture_2d<f32>,c:vec2i,lim:vec2i)->f32{ var s=0.; var w=0.; for(var y=-2;y<=2;y++){ for(var x=-2;x<=2;x++){ let k=exp(-.45*f32(x*x+y*y)); let v=textureLoad(t,clamp(c+vec2i(x,y),vec2i(0),lim),0).w; s+=v*v*k; w+=k; } } return sqrt(s/w); }
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){ if(any(id.xy>=rn.size.xy)){ return; } let c=vec2i(id.xy); let lim=vec2i(rn.size.xy)-1; let D=textureLoad(iD,c,0); let S=textureLoad(iS,c,0); let g=nz(c); let nl=length(g.xyz); let gn=g.xyz/max(nl,1e-4); let gp=place(c,g.w); let k=i32(st.x); let ld=lum(D.rgb); let ls=lum(S.rgb); let sd=soft(iD,c,lim)*st.y+1e-5; let us=soft(iS,c,lim); let ss=us*st.y*mix(.7,2.2,clamp(us/max(ls,1e-3)*4-.15,0.,1.))+1e-5; let near=.12/(1+st.z*us/max(ls,1e-3)); // near: a clear reflection stays sharp, an unsure one (a gleam out of focus) may be smoothed over a wider place
  var a=vec4f(D.rgb,D.w*D.w); var wa=1.; var b=vec4f(S.rgb,S.w*S.w); var wb=1.; let px=rn.k.z*g.w*f32(k);
  for(var y=-2;y<=2;y++){ for(var x=-2;x<=2;x++){ if(x==0&&y==0){ continue; } let q=c+vec2i(x,y)*k; if(any(q<vec2i(0))||any(q>lim)){ continue; } let h=nz(q); let hx=array<f32,3>(.375,.25,.0625); let w0=hx[abs(x)]*hx[abs(y)]/.140625; let e=select(abs(dot(place(q,h.w)-gp,gn))/(px+.0025*g.w+1e-4),abs(h.w-g.w)/(px*4+.004*g.w+1e-4),nl<.01)+select(24*max(0.,1-dot(h.xyz,g.xyz)/max(length(h.xyz)*nl,1e-4)),0.,nl<.01); if(((nl<.01)!=(length(h.xyz)<.01))||e>8){ continue; }
    let d=textureLoad(iD,q,0); let w1=w0*exp(-e-abs(lum(d.rgb)-ld)/sd); a+=vec4f(d.rgb*w1,d.w*d.w*w1*w1); wa+=w1; let s=textureLoad(iS,q,0); let w2=w0*exp(-e-abs(lum(s.rgb)-ls)/ss-length(vec2f(f32(x),f32(y)))*f32(k)*near); b+=vec4f(s.rgb*w2,s.w*s.w*w2*w2); wb+=w2; } }
  textureStore(oD,id.xy,vec4f(a.rgb/wa,sqrt(a.w)/wa)); textureStore(oS,id.xy,vec4f(b.rgb/wb,sqrt(b.w)/wb)); }`;
// both put together again; a single point much brighter than all round it is a chance hit, not a thing
const TOGETHER = `struct Rn { size:vec4u, geo:vec4u, k:vec4f, m:vec4u };
@group(0) @binding(0) var<uniform> rn:Rn;
@group(0) @binding(1) var iD:texture_2d<f32>;
@group(0) @binding(2) var iS:texture_2d<f32>;
@group(0) @binding(3) var<storage,read> ft:array<vec4u>;
@group(0) @binding(4) var<uniform> gain:vec4f;
${FULL}
fn at(c:vec2i)->vec3f{ let o=ft[u32(c.x)+u32(c.y)*rn.size.x]; return textureLoad(iD,c,0).rgb*max(vec3f(unpack2x16float(o.x),unpack2x16float(o.y).x),vec3f(0))+textureLoad(iS,c,0).rgb; }
@fragment fn fs(@builtin(position) q:vec4f)->@location(0) vec4f{ let c=vec2i(q.xy); let lim=vec2i(rn.size.xy)-1; let x=at(c); var m=vec3f(0); for(var j=-1;j<=1;j++){ for(var i=-1;i<=1;i++){ if(i!=0||j!=0){ m=max(m,at(clamp(c+vec2i(i,j),vec2i(0),lim))); } } } return vec4f(min(x,m*1.15+.002)*gain.rgb,1); }`;
// how bright a part of a picture is on the whole (the mean of steps of light): the still picture gets the brightness of the one on the screen
const METER = `@group(0) @binding(0) var t:texture_2d<f32>;
@group(0) @binding(1) var<storage,read_write> o:array<f32>;
@group(0) @binding(2) var<uniform> r:vec4f;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){ let z=vec2f(textureDimensions(t)); let a=mix(r.xy,r.zw,vec2f(id.xy)/64)*z; let b=mix(r.xy,r.zw,vec2f(id.xy+1)/64)*z; var s=0.; for(var i=0;i<16;i++){ let q=mix(a,b,(vec2f(f32(i&3),f32(i>>2))+.5)*.25); s+=dot(textureLoad(t,clamp(vec2i(q),vec2i(0),vec2i(z)-1),0).rgb,vec3f(.2126,.7152,.0722)); } o[id.x+id.y*64]=s/16; }`;
// the finished picture made smaller for the screen: every point is the mean of what falls under it
const FIT = `@group(0) @binding(0) var t:texture_2d<f32>;
struct V { @builtin(position) p:vec4f, @location(0) u:vec2f };
@vertex fn vs(@builtin(vertex_index) i:u32)->V{ let q=vec2f(f32(i&1u)*2,f32(i>>1u)*2); return V(vec4f(q.x*2-1,1-q.y*2,0,1),q); }
@fragment fn fs(v:V)->@location(0) vec4f{ let z=vec2f(textureDimensions(t)); let w=max(fwidth(v.u)*z,vec2f(1)); let a=v.u*z-w*.5; let n=vec2i(ceil(w))+1; var s=vec3f(0); var k=0.; for(var y=0;y<n.y;y++){ for(var x=0;x<n.x;x++){ let c=floor(a)+vec2f(f32(x),f32(y)); let o=max(min(c+1,a+w)-max(c,a),vec2f(0)); let m=o.x*o.y; if(m<=0){ continue; } s+=textureLoad(t,clamp(vec2i(c),vec2i(0),vec2i(z)-1),0).rgb*m; k+=m; } } return vec4f(s/max(k,1e-6),1); }`;
const PICTURE = `@group(0) @binding(0) var t:texture_2d<f32>;
@group(0) @binding(1) var s:sampler;
struct V { @builtin(position) p:vec4f, @location(0) u:vec2f };
@vertex fn vs(@builtin(vertex_index) i:u32)->V{ let q=vec2f(f32(i&1u)*2,f32(i>>1u)*2); return V(vec4f(q.x*2-1,1-q.y*2,0,1),q); }
@fragment fn fs(v:V)->@location(0) vec4f{ return textureSample(t,s,v.u); }`;

// ---------- the triangles as they stand now ----------
const LETS = /blind|zaluz|žaluz|rolet|shutter/i, packN = (x, y, z) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / l, b = y / l; if (z < 0) { const c = (1 - Math.abs(b)) * (a >= 0 ? 1 : -1); b = (1 - Math.abs(a)) * (b >= 0 ? 1 : -1); a = c; } const q = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff; return (q(a) | (q(b) << 16)) >>> 0; };
/** which = false: what one cannot see through, true: panes and other glass */
function gather(K, layers, which) {
  const L = []; let n = 0; for (const t of K.things.values()) if (!t.gone) for (const d of t.draws) if (!!d.glass === which) { L.push([t, d]); n += d.I.length / 3; } const s = { P: new Float32Array(n * 9), N: new Uint32Array(n * 3), T: new Float32Array(n * 6), D: new Uint32Array(n), L: new Uint32Array(n) }; let i = 0;
  for (const [t, d] of L) { // blinds let the light through, as they do on the screen: how bright they are has been set by the photos
    const m = K.objF.subarray(d.at * 16, d.at * 16 + 16), { V, I } = d, who = (d.i | ((t.blind && ((d.flags & 8) || LETS.test(t.cls + ' ' + t.id)) ? 1 : 3) << 24)) >>> 0, lay = (d.flags & 3 ? layers.get(d.img) ?? -1 : -1) + 1;
    for (let q = 0; q < I.length; q += 3, i++) { for (let c = 0; c < 3; c++) { const o = I[q + c] * 8, x = V[o], y = V[o + 1], z = V[o + 2], a = V[o + 3], b = V[o + 4], e = V[o + 5]; for (let k = 0; k < 3; k++) s.P[i * 9 + c * 3 + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]; s.N[i * 3 + c] = packN(m[0] * a + m[4] * b + m[8] * e, m[1] * a + m[5] * b + m[9] * e, m[2] * a + m[6] * b + m[10] * e); s.T[i * 6 + c * 2] = V[o + 6]; s.T[i * 6 + c * 2 + 1] = V[o + 7]; } s.D[i] = who; s.L[i] = lay; }
  } return s;
}
const grown = (sets) => new Promise((ok, no) => { const w = new Worker(new URL('./strom.js?v=1', import.meta.url), { type: 'module' }); w.onmessage = (e) => { w.terminate(); ok(e.data); }; w.onerror = (e) => { w.terminate(); no(new Error('strom: ' + e.message)); }; w.postMessage(sets, sets.flatMap((s) => Object.values(s).map((a) => a.buffer))); });

const discs = (i) => { const f = (b) => { let k = 1, r = 0, n = i; while (n) { k /= b; r += k * (n % b); n = Math.floor(n / b); } return r; }, a = f(2) * 2 - 1, b = f(3) * 2 - 1; if (!a && !b) return [0, 0]; const [r, t] = Math.abs(a) > Math.abs(b) ? [a, Math.PI / 4 * b / a] : [b, Math.PI / 2 - Math.PI / 4 * a / b]; return [r * Math.cos(t), r * Math.sin(t)]; }, spread = (i, b) => { let k = 1, r = 0, n = i + 1; while (n) { k /= b; r += k * (n % b); n = Math.floor(n / b); } return r; };
export const most = (K) => Math.floor(Math.min(K.dev.limits.maxStorageBufferBindingSize, K.dev.limits.maxBufferSize) / 16);

/** draws the room as a photo. view: { cam, yaw, pitch, tan, level, focus: distance or null, lens: radius of the lens in metres }, w, h, samples, bounces, smooth, gain: [r, g, b];
 *  match: the part of the screen it shows, [x0, y0, x1, y1] from 0 to 1: it comes out as bright as that; on(state): told how far it is; screen: a canvas the picture is shown on while it is made. -> { done: a promise, stop(), state, image(): the points of the picture } */
export async function still(E, { view, w, h, samples = 256, bounces = 8, smooth = true, gain = [1, 1, 1], match = null, screen = null, on = () => {} }) {
  const K = E.kit(), { dev, Q } = K, B = GPUBufferUsage, X = GPUTextureUsage, CO = GPUShaderStage.COMPUTE, FR = GPUShaderStage.FRAGMENT, trash = [], keep = (x) => (trash.push(x), x), state = { sample: 0, samples, tiles: 0, of: 1, t0: performance.now(), share: 0, left: null, phase: 'Připravuji scénu…', over: false }; let stop = false, gone = false; // gone: nobody waits for it any more
  const buf = (size, usage, data) => { const b = keep(dev.createBuffer({ size: Math.ceil(size / 4) * 4, usage: usage | B.COPY_DST })); if (data) Q.writeBuffer(b, 0, data); return b; }, tex = (format, usage, a = w, b = h, more = {}) => keep(dev.createTexture({ size: [a, b], format, usage: usage | X.TEXTURE_BINDING, ...more })), end = () => { for (const x of trash.splice(0)) x.destroy(); };
  try {
    on(state); const phone = K.phone, wants = new Map(); for (const t of K.things.values()) if (!t.gone) for (const d of t.draws) if (!d.glass && d.flags & 3 && !wants.has(d.img)) { const s = typeof d.img === 'string' ? K.pictures.get(d.img)?.colour : K.images[d.img]; if (s) wants.set(d.img, s); }
    // the pictures of the model side by side in one stack, for whatever is seen in a mirror
    const PS = phone ? 256 : wants.size > 44 ? 512 : 1024, lv = 1 + Math.log2(PS), pics = keep(dev.createTexture({ size: [PS, PS, Math.max(1, wants.size)], format: 'rgba8unorm-srgb', mipLevelCount: lv, usage: X.TEXTURE_BINDING | X.RENDER_ATTACHMENT })), layers = new Map([...wants.keys()].map((k, i) => [k, i]));
    { const m = K.mod(PICTURE, 'picture'), p = dev.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba8unorm-srgb' }] } }), e = dev.createCommandEncoder(); let i = 0; for (const s of wants.values()) { for (let l = 0; l < lv; l++) { const r = e.beginRenderPass({ colorAttachments: [{ view: pics.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, baseMipLevel: l, mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store' }] }); r.setPipeline(p); r.setBindGroup(0, dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: l ? pics.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, baseMipLevel: l - 1, mipLevelCount: 1 }) : s.createView() }, { binding: 1, resource: K.smp }] })); r.draw(3); r.end(); } i++; } Q.submit([e.finish()]); }
    await new Promise((r) => setTimeout(r)); const G = await grown([gather(K, layers, false), gather(K, layers, true)]); if (stop) { end(); return null; } const seen = K.seenB.size, geo = keep(dev.createBuffer({ size: G.geo.byteLength + seen, usage: B.STORAGE | B.COPY_DST })); Q.writeBuffer(geo, 0, G.geo); { const e = dev.createCommandEncoder(); e.copyBufferToBuffer(K.seenB, 0, geo, G.geo.byteLength, seen); Q.submit([e.finish()]); } state.triangles = G.tris; G.geo = null;

    // ---------- what it is drawn with ----------
    const UF = new Float32Array(K.UF); for (let i = 0; i < 3; i++) UF[100 + i] /= E.gain?.[i] ?? 1; const uni = buf(704, B.UNIFORM), rnA = new ArrayBuffer(64), RU = new Uint32Array(rnA), RF = new Float32Array(rnA), rn = buf(64, B.UNIFORM), as = w / h, cap = 100 * Math.max(E.light || 0.25, 1e-4); RU.set([w, h, 0, 71], 0); RU.set([G.tri0, G.att0, 0, G.roots[1]], 4); RF.set([cap, E.room.lift || 0, 2 * view.tan / h, bounces], 8); RU.set([PS, 0, 0, 0], 12);
    RU[6] = (geo.size - seen) / 16; const cd = buf(w * h * 16, B.STORAGE), cs = buf(w * h * 16, B.STORAGE), ft = buf(w * h * 16, B.STORAGE), R = X.RENDER_ATTACHMENT, S = X.STORAGE_BINDING, F16 = 'rgba16float';
    const ras = K.raster([F16, F16, 'rgba8unorm', 'r32uint', 'rg16float']), gRas = K.rasters(uni), gb = [tex(F16, R), tex(F16, R), tex('rgba8unorm', R), tex('r32uint', R), tex('rg16float', R)], dep = tex('depth32float', R), only = new Uint8Array(K.pieces.length + 1).fill(1);
    const codes = [false, true].map((s) => K.mod(CORE(K.RC, s), s ? 'still mirrors' : 'still light')), ty = { u: { buffer: {} }, r: { buffer: { type: 'read-only-storage' } }, w: { buffer: { type: 'storage' } }, t: { texture: {} }, ta: { texture: { viewDimension: '2d-array' } }, iu: { texture: { sampleType: 'uint' } }, tf: { texture: { sampleType: 'unfilterable-float' } }, d: { texture: { sampleType: 'depth' } }, s: { sampler: {} }, o: { storageTexture: { format: F16 } }, uo: { buffer: { hasDynamicOffset: true, minBindingSize: 16 } } }, lay = (list, vis) => dev.createBindGroupLayout({ entries: list.split(' ').map((k, i) => ({ binding: i, visibility: vis, ...ty[k] })) });
    const L0 = lay('u u r r r r r t ta u s s ta ta t u', CO), L1 = [false, true].map((s) => lay('t t t iu t d w w w ' + (s ? 't' : 'o'), CO)), L2 = lay('uo', CO), info = await Promise.all(codes.map((c) => c.getCompilationInfo())); if (info.some((i) => i.messages.some((m) => m.type === 'error'))) throw new Error('Výpočet snímku se nepodařilo připravit.');
    const pipes = await Promise.all(codes.map((module, i) => dev.createComputePipelineAsync({ layout: K.pl(L0, L1[i], L2), compute: { module, entryPoint: 'main' } }))), half0 = tex(F16, S), TS = phone ? 128 : 256, tx = Math.ceil(w / TS), tn = tx * Math.ceil(h / TS), tileB = buf(tn * 256, B.UNIFORM); for (let i = 0; i < tn; i++) Q.writeBuffer(tileB, i * 256, new Uint32Array([(i % tx) * TS, Math.floor(i / tx) * TS, TS, TS]));
    const g0 = K.group(L0, [uni, K.ltBuf, K.palBuf, K.drawBuf, K.zoneB, K.objBuf, geo, K.skT, K.viewT.createView({ dimension: '2d-array' }), K.viewB, K.lin, K.smp, pics.createView({ dimension: '2d-array' }), K.mats[0].createView({ dimension: '2d-array' }), K.wood, rn]), g1 = L1.map((l) => K.group(l, [...gb, dep, cd, cs, ft, half0])), g2 = dev.createBindGroup({ layout: L2, entries: [{ binding: 0, resource: { buffer: tileB, size: 16 } }] });

    // ---------- from what has been gathered to a picture ----------
    const LG = lay('u r r r o o', CO), LS = lay('u t t r o o u u', CO), LT = lay('u t t r u', FR), comp = (c, name, l) => dev.createComputePipeline({ layout: K.pl(l), compute: { module: K.mod(c, name), entryPoint: 'main' } }), pG = comp(GATHER, 'gather', LG), pS = comp(SMOOTH, 'smooth', LS), full = (c, name, format, ...l) => { const m = K.mod(c, name); return dev.createRenderPipeline({ layout: l.length ? K.pl(...l) : 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format }] } }); };
    const D2 = [tex(F16, S), tex(F16, S)], S2 = [tex(F16, S), tex(F16, S)], hdr = tex(F16, R), out = tex('rgba8unorm', R | X.COPY_SRC), pT = full(TOGETHER, 'together', F16, LT), pShow = full(SHOW, 'still show', 'rgba8unorm', K.lay.show), pFit = full(FIT, 'fit', F16), gainB = buf(16, B.UNIFORM, new Float32Array([...gain, 0])), glowB = buf(16, B.UNIFORM), gG = K.group(LG, [rn, cd, cs, ft, D2[0], S2[0]]), steps = [1, 2, 4, 8, 16].map((k, i) => K.group(LS, [rn, D2[i & 1], S2[i & 1], ft, D2[1 - (i & 1)], S2[1 - (i & 1)], buf(16, B.UNIFORM, new Float32Array([k, 2.2, 12, 0])), uni])), gT = [0, 1].map((i) => K.group(LT, [rn, D2[i], S2[i], ft, gainB]));
    // the glow is as wide as on the screen whatever the size of the picture: it is made from the picture brought to the height of a screen
    const gh = Math.min(h, 1000), gw = Math.round(w * gh / h), base = gh < h ? tex(F16, R, gw, gh) : hdr, small = [4, 8, 16, 32, 64].map((k) => [Math.max(1, Math.ceil(gw / k)), Math.max(1, Math.ceil(gh / k))]), dn = small.map(([a, b]) => tex(F16, R, a, b)), upT = small.slice(0, -1).map(([a, b]) => tex(F16, R, a, b)), gl = (from, under) => K.group(K.lay.glow, [from, K.lin, glowB, under]);
    const chain = [[gl(base, base), dn[0], 0], ...dn.slice(1).map((t, i) => [gl(dn[i], dn[i]), t, 1]), ...upT.map((_, i) => 3 - i).map((i) => [gl(i === 3 ? dn[4] : upT[i + 1], dn[i]), upT[i], 2])], gShow = K.group(K.lay.show, [uni, hdr, K.lin, upT[0], upT[2], gb[3]]), gFit = gh < h ? dev.createBindGroup({ layout: pFit.getBindGroupLayout(0), entries: [{ binding: 0, resource: hdr.createView() }] }) : null;
    let sc = null; if (screen) { sc = screen.getContext('webgpu'); sc.configure({ device: dev, format: K.FMT, alphaMode: 'opaque' }); } const pScr = sc && full(FIT, 'screen', K.FMT), gScr = sc && dev.createBindGroup({ layout: pScr.getBindGroupLayout(0), entries: [{ binding: 0, resource: out.createView() }] });
    const mm = K.mod(METER, 'meter'), pM = match && dev.createComputePipeline({ layout: 'auto', compute: { module: mm, entryPoint: 'main' } }), meter = async (t, r) => { const o = dev.createBuffer({ size: 16384, usage: B.STORAGE | B.COPY_SRC }), b = dev.createBuffer({ size: 16384, usage: B.COPY_DST | B.MAP_READ }), q = dev.createBuffer({ size: 16, usage: B.UNIFORM | B.COPY_DST }), e = dev.createCommandEncoder(), c = e.beginComputePass(); Q.writeBuffer(q, 0, new Float32Array(r)); c.setPipeline(pM); c.setBindGroup(0, dev.createBindGroup({ layout: pM.getBindGroupLayout(0), entries: [t.createView(), { buffer: o }, { buffer: q }].map((resource, binding) => ({ binding, resource })) })); c.dispatchWorkgroups(8, 8); c.end(); e.copyBufferToBuffer(o, 0, b, 0, 16384); Q.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ); const a = Float32Array.from(new Float32Array(b.getMappedRange())); for (const x of [o, b, q]) x.destroy(); return a.reduce((s, v) => s + Math.log2(v + 1e-4 * Math.max(E.light || 0.25, 1e-3)), 0) / a.length; };
    const like = match && K.last ? await meter(K.last, match) : null; let even = 1; const tuned = () => Q.writeBuffer(gainB, 0, new Float32Array([...gain.map((v) => v * even), 0])); state.even = 1;
    const pass = (e, to, p, g) => { const r = e.beginRenderPass({ colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store' }] }); r.setPipeline(p); r.setBindGroup(0, g); r.draw(3); r.end(); };
    const develop = (n) => { // n samples have been gathered
      RU[2] = n; Q.writeBuffer(rn, 0, rnA); Q.writeBuffer(glowB, 0, new Float32Array([14 / Math.max(UF[82], 1e-3), 0.62, 0, 0])); const e = dev.createCommandEncoder(), c = e.beginComputePass(), wx = Math.ceil(w / 8), wy = Math.ceil(h / 8); c.setPipeline(pG); c.setBindGroup(0, gG); c.dispatchWorkgroups(wx, wy); if (smooth) { c.setPipeline(pS); for (const s of steps) { c.setBindGroup(0, s); c.dispatchWorkgroups(wx, wy); } } c.end();
      pass(e, hdr.createView(), pT, gT[smooth ? steps.length & 1 : 0]); if (gFit) pass(e, base.createView(), pFit, gFit); for (const [g, to, i] of chain) pass(e, to.createView(), K.glowPipes[i], g); pass(e, out.createView(), pShow, gShow); if (sc) pass(e, sc.getCurrentTexture().createView(), pScr, gScr); Q.submit([e.finish()]);
    };

    // ---------- sample after sample ----------
    const ones = new Float32Array(112), shoot = (n) => { // the camera moves a little within a point of the picture, and within its lens round the place it is focused on
      const j = [(spread(n, 2) - 0.5) * 2 / w, (spread(n, 3) - 0.5) * 2 / h], C0 = eye({ ...view, as }), o = view.focus && view.lens ? discs(n + 1).map((v) => v * view.lens) : [0, 0], up = view.level ? [0, 1, 0] : C0.U.map((v) => v / view.tan), rt = C0.R.map((v) => v / (view.tan * as)), cam = view.cam.map((v, i) => v + rt[i] * o[0] + up[i] * o[1]), C = view.focus ? eye({ ...view, as, cam, off: [(view.off?.[0] ?? 0) + o[0] / (view.focus * view.tan * as), (view.off?.[1] ?? 0) + o[1] / (view.focus * view.tan)] }) : C0;
      ones.set(UF.subarray(0, 112)); ones.set(C.vp, 0); ones.set(C.vp, 16); ones.set(C.cam, 32); ones.set(C.R, 36); ones.set(C.U, 40); ones.set(C.F, 44); ones.set(C.cam, 48); ones.set(C.R, 52); ones.set(C.U, 56); ones.set(C.F, 60); ones.set([w, h, ...j, 7], 64); ones[79] = 0.1; ones[103] = -1; ones[108] = 0; Q.writeBuffer(uni, 0, ones); RU[2] = n; Q.writeBuffer(rn, 0, rnA);
      const e = dev.createCommandEncoder(), r = e.beginRenderPass({ colorAttachments: gb.map((t) => ({ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] })), depthStencilAttachment: { view: dep.createView(), depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 0 } }); r.setPipeline(ras); K.drawAll(r, false, only, gRas); r.end(); Q.submit([e.finish()]);
    };
    const image = async () => { // the points of the picture, row by row
      const row = Math.ceil(w * 4 / 256) * 256, b = dev.createBuffer({ size: row * h, usage: B.COPY_DST | B.MAP_READ }), e = dev.createCommandEncoder(); e.copyTextureToBuffer({ texture: out }, { buffer: b, bytesPerRow: row }, [w, h]); Q.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ); const a = new Uint8Array(b.getMappedRange()), o = new ImageData(w, h); for (let y = 0; y < h; y++) o.data.set(a.subarray(y * row, y * row + w * 4), y * w * 4); b.destroy(); return o;
    };
    const work = async () => {
      let some = phone ? 2 : 8, shown = 0; state.phase = ''; state.t0 = performance.now(); const goal = phone ? 26 : 45; for (let n = 0; n < samples && !stop; n++) {
        shoot(n); for (let i = 0; i < tn && !stop;) { const e = dev.createCommandEncoder(), c = e.beginComputePass(), k = Math.min(tn - i, some), a = performance.now(); c.setBindGroup(0, g0); for (const s of [0, 1]) { c.setPipeline(pipes[s]); c.setBindGroup(1, g1[s]); for (let q = i; q < i + k; q++) { c.setBindGroup(2, g2, [q * 256]); c.dispatchWorkgroups(TS / 8, TS / 8); } } c.end(); Q.submit([e.finish()]); await Q.onSubmittedWorkDone(); const ms = performance.now() - a; if (k === some || ms > goal) some = Math.max(1, Math.min(tn, Math.round(some * Math.min(2, Math.max(0.4, goal / Math.max(ms, 1)))))); i += k; state.share = (n + i / tn) / samples; const t = performance.now() - state.t0; state.left = state.share > 0.004 ? t / state.share - t : null; on(state); }
        if (stop && (gone || n > 0)) break; state.sample = n + 1; const now = performance.now(); if (n < 3 || n === 23 || n === 95 || now - shown > (w * h > 4e6 ? 2500 : 900) || n + 1 === samples) { develop(n + 1); if (like !== null && (n === 2 || n === 23 || n === 95)) { const now = await meter(hdr, [0, 0, 1, 1]) - Math.log2(0.2126 * gain[0] + 0.7152 * gain[1] + 0.0722 * gain[2]), k = Math.min(2, Math.max(0.5, 2 ** (like - now))); if (Math.abs(k - 1) > 0.004) { even *= k; state.even = even; tuned(); develop(n + 1); } } await Q.onSubmittedWorkDone(); shown = performance.now(); on(state); }
      } if (gone) return 0; if (state.sample) { develop(state.sample); await Q.onSubmittedWorkDone(); } state.over = true; state.share = 1; on(state); return state.sample;
    };
    const done = work(); return { state, stop: () => { stop = true; }, done, image, develop: (g) => { gain = g; tuned(); if (state.sample && !gone) develop(state.sample); }, end: () => { stop = gone = true; done.catch(() => {}).finally(end); } }; // what it was made with goes away only when the last work with it is over
  } catch (e) { end(); throw e; }
}
