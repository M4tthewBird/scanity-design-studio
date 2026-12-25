// Shaders of the live-lit room: every light, shadow and reflection is computed per frame by walking rays through a
// distance map of the room (3D texture: r = distance to the nearest surface, g = its material).
// The pictures of light are kept in short numbers, and graphics cards cut off what does not fit. In a mean over hundreds of frames that adds up: a still picture
// slowly got darker, each colour a little differently (faint stains on a plain wall). Rounded up or down by chance, to a number that fits, it stays right.
const FINE = `fn fine(c:vec3f,x:f32)->vec3f{ let e=max(exp2(floor(log2(max(c,vec3f(1e-7))))-10.),vec3f(5.9604645e-8)); return floor(max(c,vec3f(0))/e+fract(vec3f(x,x+.37,x+.71)))*e; }`;
// two directions along a surface, the same in the drawing and in the mixing; they turn over only towards a direction no wall looks
export const SIDE = `fn side(n:vec3f)->mat2x3f{ let t=normalize(cross(vec3f(.267,.802,.535),n)); return mat2x3f(t,cross(n,t)); }`;
export const U = `
struct Un { vp:mat4x4f, pvp:mat4x4f, cam:vec4f, R:vec4f, Up:vec4f, F:vec4f, pcam:vec4f, pR:vec4f, pUp:vec4f, pF:vec4f,
  res:vec4f, a:vec4f, sunD:vec4f, sunC:vec4f, k:vec4f, o:vec4f, p:vec4f, day:vec4f, tint:vec4f, wb:vec4f, pr:vec4f, ed:vec4f };
struct Lt { c:vec4f, u:vec4f, v:vec4f, n:vec4f, col:vec4f };
struct Pal { col:vec4f, emi:vec4f, ov:vec4f, c2:vec4f };`;

// what is drawn, parts of walls laid differently, and the patterns of materials: shared by the drawing and by the still picture (paprsky.js)
export const PIECE = `struct Draw { col:vec4f, emi:vec4f, ids:vec4u, emi2:vec4f };
struct Zn { a:vec4f, b:vec4f, c:vec4f }; // a part of a wall laid differently: a = start of the wall (x, z) and its direction, b = from, to along it and in height, c = how far off the wall it reaches, where along the wall its pattern starts, material of the wall, material of the part
fn laid(g:u32,w:vec3f)->vec4f{ var o=vec4f(0,0,0,f32(g)); for(var i=0u;i<u32(u.ed.y);i++){ let z=zones[i]; if(u32(z.c.z)!=g){ continue; } let d=w.xz-z.a.xy; let s=dot(d,z.a.zw); if(s>=z.b.x&&s<=z.b.y&&w.y>=z.b.z&&w.y<=z.b.w&&abs(d.x*z.a.w-d.y*z.a.z)<z.c.x){ let e=z.a.xy+z.a.zw*z.c.y; o=vec4f(e.x,z.b.z,e.y,z.c.w); } } return o; } // xyz: the corner its pattern starts from`;
export const PATTERN = `fn h2(p:vec2f)->f32{ return fract(sin(dot(p,vec2f(127.1,311.7)))*43758.5453); }
fn ns(p:vec2f)->f32{ let i=floor(p); let f=fract(p); let s=f*f*(3-2*f); return mix(mix(h2(i),h2(i+vec2f(1,0)),s.x),mix(h2(i+vec2f(0,1)),h2(i+vec2f(1,1)),s.x),s.y); }
fn fbm(p:vec2f)->f32{ var a=0.0; var k=.5; var q=p; for(var i=0;i<5;i++){ a+=k*ns(q); q=q*2.03+vec2f(17.3,9.1); k*=.5; } return a; }
fn turned(p:vec2f,n:i32,a0:f32)->f32{ var a=0.; var k=.5*a0; var q=p; for(var i=0;i<n;i++){ a+=k*ns(q); q=mat2x2f(1.62,1.22,-1.22,1.62)*q+vec2f(17.3,9.1); k*=.5; } return a; }
fn marble(q:vec2f,c:vec3f,v:vec3f)->vec3f{ let w=fbm(q*2.2); let a=abs(fbm(q*3.1+w*2.4)-.5); let b=abs(fbm(q*7+w*1.7+31)-.5); return mix(c,v,clamp(.75*smoothstep(.05,0.,a)+.3*smoothstep(.03,0.,b)+.18*(w-.45),0,1)); }
struct Srf { c:vec3f, r:f32 };
// tile edges: 1 in the joint
fn joint(f:vec2f,size:vec2f,g:f32,px:f32)->f32{ let e=min(min(f.x,1-f.x)*size.x,min(f.y,1-f.y)*size.y); return 1-smoothstep(g*.5-px,g*.5+px,e); }
fn surface(P:Pal,q:vec2f,t:vec3f,px:f32)->Srf {
  var s:Srf; s.c=P.col.rgb; s.r=P.col.w; let m=i32(P.ov.x); let z=P.ov.y; let gr=P.ov.z; let grout=P.c2.rgb;
  if(m==1){ return s; }
  if(m==5){ s.c=t*P.c2.rgb; return s; }
  if(m==15){ // hand glazed: dark clouds and specks under a clear glaze, every tile fired a little differently
    let sz=vec2f(z*abs(P.c2.w),z); var g=q/sz; if(P.c2.w<0){ g.x+=.5*(floor(g.y)-2*floor(g.y*.5)); } let id=floor(g); let f=g-id; let j=joint(f,sz,gr,px); let p=q+vec2f(h2(id),h2(id+7))*9.;
    // turned octaves on a bent plane, so that no grid shows; the finest ones fade out with the distance
    let bend=vec2f(turned(p*23.,3,1.),turned(p*23.+41.,3,1.))-.44; let cloud=turned(p*15.+bend*1.5,4,1.); let near=clamp(1.5-px*500.,0.,1.); let speck=mix(.47,turned(p*170.+bend*9.,3,1.),near); let fire=h2(id+3);
    let k=smoothstep(.2,.8,.5+(cloud-.47)*1.5+(speck-.47)*1.1+(fire-.45)*P.ov.w*.55); let e=min(min(f.x,1-f.x)*sz.x,min(f.y,1-f.y)*sz.y);
    let deep=P.col.rgb*mix(vec3f(.42),P.col.rgb/max(max(P.col.r,P.col.g),P.col.b),.6)*(1-P.ov.w*.75); var c=mix(deep,P.col.rgb*1.12,k)*(1+(fire-.5)*P.ov.w*.5); c*=.72+.28*smoothstep(0.,.007,e-gr*.5);
    s.c=mix(c,grout,j); s.r=mix(P.col.w,.7,j); return s; }
  if(m==12){ let f=abs(fract(q.x/z)-.5)*z; s.c=mix(P.col.rgb,grout,smoothstep(z*P.ov.w*.5-px,z*P.ov.w*.5+px,f)); return s; } // stripes
  if(m==2||m==3||m==6||m==7){ // tiles: plain, checker, marble, terrazzo; c2.w = width/height, negative = running bond
    let asp=abs(P.c2.w); let size=vec2f(z*asp,z); var g=q/size; if(P.c2.w<0){ g.x+=.5*(floor(g.y)-2*floor(g.y*.5)); } let id=floor(g); let f=g-id; let j=joint(f,size,gr,px)*select(0.,1.,gr>0);
    var c=P.col.rgb*(1+(h2(id)-.5)*select(P.ov.w,0.,m==6));
    if(m==3){ if(abs(fract((id.x+id.y)*.5))>.25){ c=P.c2.rgb; } }
    if(m==6){ c=marble(q+id*3.7,P.col.rgb,P.col.rgb*select(.42,P.ov.w,P.ov.w>0)); }
    if(m==7){ let k=q*34; let b=floor(k); var bd=9.; var bi=vec2f(0); for(var y=-1;y<=1;y++){ for(var x=-1;x<=1;x++){ let o=b+vec2f(f32(x),f32(y)); let d=length(o+vec2f(h2(o),h2(o+9))-k)/(.25+.4*h2(o+5)); if(d<bd){bd=d;bi=o;} } }
      let v=h2(bi+3); let chip=select(select(vec3f(.62,.52,.4),vec3f(.12,.12,.13),v<.35),vec3f(.5,.24,.16),v>.8); c=mix(chip,P.col.rgb,smoothstep(.85-px*30,1.+px*30,bd)); }
    s.c=mix(c,select(grout,vec3f(.35),m==3),j); s.r=mix(P.col.w,.85,j); return s; }
  if(m==4){ // hexagons
    let r=vec2f(1,1.7320508); let k=q/z; let a=(fract(k/r)-.5)*r; let b=(fract(k/r+.5)-.5)*r; let g=select(b,a,dot(a,a)<dot(b,b)); let id=round((k-g)*4); let d=abs(g); let e=(.5-max(dot(d,vec2f(.5,.8660254)),d.x))*z;
    let j=1-smoothstep(gr*.5-px,gr*.5+px,e); s.c=mix(P.col.rgb*(1+(h2(id)-.5)*P.ov.w),grout,j); s.r=mix(P.col.w,.85,j); return s; }
  return s; }
// herringbone: the plank a point lies in, its own coordinates (x along the plank), plank id
fn herring(q:vec2f,w:f32)->vec4f { let n=5.; let p=vec2f(q.x+q.y,q.y-q.x)*.70710678/w; let c=floor(p); let k=((c.x-c.y)-2*n*floor((c.x-c.y)/(2*n)));
  if(k<n){ return vec4f(k+fract(p.x),fract(p.y),c.x-k,c.y); } let v=2*n-1-k; return vec4f(v+fract(p.y),fract(p.x),c.x+.5,c.y-v+.5); }
// the relief of tiles: rounded edges, each laid a little differently, a glaze that is never quite flat
fn tiled(P:Pal,m:i32,q:vec2f,px:f32)->vec2f { let z=P.ov.y; let gr=P.ov.z; var id:vec2f; let hand=m==15; let b=select(max(.0022,gr*.55),.0045,hand); var s=vec2f(0);
  if(m==4){ let r=vec2f(1,1.7320508); let k=q/z; let a=(fract(k/r)-.5)*r; let c=(fract(k/r+.5)-.5)*r; let g=select(c,a,dot(a,a)<dot(c,c)); id=round((k-g)*4); let h=abs(g); let l=dot(h,vec2f(.5,.8660254)); let e=(.5-max(l,h.x))*z-gr*.5; let o=select(vec2f(.5,.8660254)*sign(g),vec2f(sign(g.x),0),h.x>l); s=o*.6*(1-smoothstep(0.,b,e))*step(-gr*.45,e); }
  else { let sz=vec2f(z*abs(P.c2.w),z); var g=q/sz; if(P.c2.w<0){ g.x+=.5*(floor(g.y)-2*floor(g.y*.5)); } id=floor(g); let f=g-id; let e=min(f,1-f)*sz-gr*.5; s=sign(f-.5)*.6*(1-smoothstep(vec2f(0.),vec2f(b),e))*step(vec2f(-gr*.45),e); }
  let near=clamp(1.6-px/b,0.,1.); let w=q*select(select(9.,26.,z<.25),34.,hand)+id*3.1; let a=ns(w); let glaze=vec2f(ns(w+vec2f(.25,0))-a,ns(w+vec2f(0,.25))-a)*select(select(.035,.09,z<.25),.24,hand)*clamp(1.6-px*30.,0.,1.);
  return s*near+(vec2f(h2(id),h2(id+17))-.5)*select(.008,.03,z<.25)+glaze*(1-smoothstep(.3,.6,P.col.w)); }`;
export const RASTER = (r) => `${U}
const LOW=vec3f(${r.lo}); const SIZ=vec3f(${r.n})*${r.vox};
${PIECE}
@group(0) @binding(0) var<uniform> u:Un;
@group(0) @binding(1) var<storage,read> draws:array<Draw>;
@group(0) @binding(2) var<storage,read> pal:array<Pal>;
@group(0) @binding(3) var<storage,read> objs:array<mat4x4f>;
@group(0) @binding(4) var wood:texture_2d<f32>;
@group(0) @binding(5) var wsm:sampler;
@group(0) @binding(6) var lcv:texture_3d<f32>;
@group(0) @binding(7) var csm:sampler;
@group(0) @binding(8) var mcol:texture_2d_array<f32>; // materials of the catalogue: colour
@group(0) @binding(9) var mnrm:texture_2d_array<f32>; // their relief (x, y) and roughness
@group(0) @binding(10) var<storage,read> zones:array<Zn>;
@group(1) @binding(0) var tex:texture_2d<f32>;
@group(1) @binding(1) var smp:sampler;
@group(1) @binding(2) var rel:texture_2d<f32>; // relief: x, y = lean of the surface, z = roughness, w = how deep the place lies (.5 = as its surroundings)
${SIDE}
struct V { @builtin(position) p:vec4f, @location(0) w:vec3f, @location(1) n:vec3f, @location(2) uv:vec2f, @location(3) @interpolate(flat) i:u32, @location(4) l:vec3f };
@vertex fn vs(@location(0) p:vec3f, @location(1) n:vec3f, @location(2) uv:vec2f, @location(3) i:u32)->V {
  let m=objs[draws[i].ids.y]; let w=(m*vec4f(p,1)).xyz; var o:V; o.p=u.vp*vec4f(w,1); o.p=vec4f(o.p.xy+u.res.zw*o.p.w,o.p.zw); o.w=w; o.n=(m*vec4f(n,0)).xyz; o.uv=uv; o.i=i; o.l=p; return o; }
${PATTERN}
struct O { @location(0) alb:vec4f, @location(1) nrm:vec4f, @location(2) emi:vec4f, @location(3) id:u32, @location(4) det:vec2f };
fn look(v:V,eye:vec3f)->O { let d=draws[v.i]; var gi=d.ids.x; var l0=vec3f(0); if((d.ids.w&128u)!=0u){ let z=laid(gi,v.w); gi=u32(z.w); l0=z.xyz; } let P=pal[gi]; let t=textureSampleBias(tex,smp,v.uv,u.wb.w).rgb; let rw=max(d.emi2.w,1e-4); let q0=textureSampleBias(rel,smp,v.uv*rw,u.wb.w); let ux=dpdx(v.uv); let uy=dpdy(v.uv); var c=d.col.rgb; if((d.ids.w&1u)!=0u){ c*=t; }
  let dx=dpdx(v.w); let dy=dpdy(v.w); let ng=normalize(cross(dy,dx)); var n=v.n; if(dot(n,n)<.01){ n=ng; } n=normalize(n); if((d.ids.w&4u)!=0u||abs(dot(n,ng))<.75){ n=ng; } if(dot(n,eye-v.w)<0){ n=-n; }
  var r=d.col.w; var an=abs(n); let vl=v.l-l0; var q=select(select(vl.xy,vl.zy,an.x>an.z),vl.xz,an.y>.7); let px=max(length(dx),length(dy))*.7;
  // a material of the catalogue: colour, relief and roughness from its pictures; the average of the picture becomes the colour of the paint
  let M=i32(floor(P.ov.x+.001)); let ly=i32(round(fract(P.ov.x+.001)*64))-1; let qx=dpdx(q); let qy=dpdy(q); var bump=vec2f(0); var rough=0.; var pic=vec3f(1);
  if(ly>=0){ var g=q; var k=1/max(P.ov.y,.001); var turn=false;
    if(M==2||M==3||M==4){ k=1/1.6; let id=floor(q/vec2f(P.ov.y*abs(P.c2.w),P.ov.y)); g=q+vec2f(h2(id),h2(id+5))*7.3; }
    if(M==12){ k=1/.4; } if(M==14){ k=1/.8; g=q+vec2f(0,h2(vec2f(floor(q.x/P.ov.y),3))*5.); turn=true; } if(M==20&&P.c2.w<0){ turn=true; }
    var ax=qx*k; var ay=qy*k; if(turn){ g=g.yx; ax=ax.yx; ay=ay.yx; } let U2=vec2f(g.x,-g.y)*k; ax.y=-ax.y; ay.y=-ay.y;
    pic=textureSampleGrad(mcol,wsm,U2,ly,ax,ay).rgb/max(textureSampleLevel(mcol,wsm,U2,ly,12.).rgb,vec3f(.002)); let e=textureSampleGrad(mnrm,wsm,U2,ly,ax,ay).rgb; bump=(e.xy*2-1)*select(1.,P.ov.z,M==20); if(turn){ bump=bump.yx; } rough=e.z-textureSampleLevel(mnrm,wsm,U2,ly,12.).z; }
  if((M>=2&&M<=4)||M==15){ bump=bump*.6+tiled(P,M,q,px); }
  if(P.ov.x>0){
    if(M==8){ let w=P.ov.y; let h=herring(q,w); let id=h.zw; let uv=vec2f(h.y*.09+h2(id)*.9,(h.x*w)/2.6+h2(id+4)); let tt=textureSampleGrad(wood,wsm,uv,vec2f(px/2.6),vec2f(px/2.6)).rgb;
      let e=min(min(h.y,1-h.y),min(h.x,5-h.x))*w; let j=(1-smoothstep(.0008-px,.0008+px,e))*.55; c=tt*P.c2.rgb*(1+(h2(id+7)-.5)*.35)*(1-j); r=P.col.w; }
    else if(M==20){ c=P.col.rgb*pic; r=P.col.w; }
    else if(M==10){ c=P.col.rgb*clamp(dot(c,vec3f(.21,.72,.07))*P.c2.x,.25,2.2); r=P.col.w; } // a thing in another colour keeps its grain, weave and seams
    else if(M==14){ let z=P.ov.y; let g=q.x/z; let f=abs(fract(g)-.5)*z; let j=smoothstep(z*.36-px,z*.36+px,f); c=mix(P.col.rgb*pic*(1-.3*smoothstep(z*.24,z*.37,f)),vec3f(.012),j); bump+=vec2f(sign(fract(g)-.5)*.75*smoothstep(z*.26,z*.35,f)*(1-j),0)*clamp(1.6-px*160,0.,1.); r=mix(P.col.w,.95,j); } // wooden slats
    else if(M==9){ c=textureSampleGrad(wood,wsm,q.yx/2.6,vec2f(px/2.6),vec2f(px/2.6)).rgb*P.c2.rgb; r=P.col.w; }
    else { let s=surface(P,q,t,px); c=s.c; r=s.r; if(ly>=0&&M<=4){ let sz=vec2f(P.ov.y*abs(P.c2.w),P.ov.y); c*=mix(pic,vec3f(1),joint(fract(q/sz),sz,P.ov.z,px)); } if(M==12){ c*=pic; } } }
  // the relief of the surface: only noted here, the light is still computed for the smooth surface and leaned in the end, so it stays calm
  let keep=M<=1||M==5||M==10; if(M==10&&d.emi2.y<=0){ let w=q*18; let a=ns(w); bump=vec2f(ns(w+vec2f(.25,0))-a,ns(w+vec2f(0,.25))-a)*.035; } // even a glazed bowl is not a perfect mirror
  var lean=vec2f(0); var rd=r; if(d.emi2.y>0&&keep){ let s=(q0.xy*2-1)*d.emi2.y; let a=cross(dy,n); let b=cross(n,dx); let g=sign(dot(dx,a)); let T=a*ux.x+b*uy.x; let B=a*ux.y+b*uy.y; let k=g/sqrt(max(max(dot(T,T),dot(B,B)),1e-20)); let nd=normalize(n*sqrt(max(1-dot(s,s),.04))+T*k*s.x-B*k*s.y); let m=side(n); lean=vec2f(dot(nd,m[0]),dot(nd,m[1])); c*=clamp(1+(q0.w-.5)*3.2*d.emi2.y*fract(d.emi2.z),.3,1.35); }
  if(dot(bump,bump)>1e-7){ let s=bump*min(1,.85/max(length(bump),1e-4)); let a=cross(dy,n); let b=cross(n,dx); let g=sign(dot(dx,a)); let T=a*qx.x+b*qy.x; let B=a*qx.y+b*qy.y; let k=g/sqrt(max(max(dot(T,T),dot(B,B)),1e-20)); let nd=normalize(n*sqrt(max(1-dot(s,s),.04))+T*k*s.x+B*k*s.y); let m=side(n); lean=vec2f(dot(nd,m[0]),dot(nd,m[1])); }
  rd=clamp(rd+rough,.03,1);
  if(d.emi2.z>=1&&keep){ rd=clamp(r+q0.z-textureSampleLevel(rel,smp,vec2f(.5),12.).z,.02,1); }
  let mt=select(d.emi.w,P.ov.w,M==10||M==1||M==20); var o:O; o.det=lean*.5+.5; o.alb=vec4f(c,select(max(r,.02),0.,(d.ids.w&64u)!=0u)); // 0 = a mirror
   o.nrm=vec4f(n*.5+.5,v.p.z); var e=d.emi.rgb; if((d.ids.w&2u)!=0u){ e*=t*pow(u.R.w,-.7); /* a screen: eyes used to the dark still see its picture */ } if((d.ids.w&8u)!=0u){ e+=u.day.rgb; } if((d.ids.w&16u)!=0u){ e*=u.day.w; } if((d.ids.w&32u)!=0u){ e*=u.k.y; } o.emi=vec4f(sqrt(min(e,vec3f(32))/32),select(d.emi2.x*.9,.5+.5*mt,mt>.01)); o.id=(v.i+1)|((d.ids.z&255u)<<16u)|(u32(rd*255)<<24u); return o; }
@fragment fn fs(v:V)->O { return look(v,u.cam.xyz); }
// a mirror or a dark window: the room is drawn once more, turned over by the plane of the glass, only where the glass is seen. Its light is the one kept on surfaces
struct Mp { pl:vec4f, eye:vec4f };
@group(2) @binding(0) var<uniform> mp:Mp;
@group(2) @binding(1) var mir:texture_2d<f32>;
@vertex fn vsm(@location(0) p:vec3f, @location(1) n:vec3f, @location(2) uv:vec2f, @location(3) i:u32)->V {
  let m=objs[draws[i].ids.y]; let w=(m*vec4f(p,1)).xyz; var o:V; o.p=u.vp*vec4f(w-2*(dot(w,mp.pl.xyz)+mp.pl.w)*mp.pl.xyz,1); o.p=vec4f(o.p.xy+u.res.zw*o.p.w,o.p.zw); o.w=w; o.n=(m*vec4f(n,0)).xyz; o.uv=uv; o.i=i; o.l=p; return o; }
@fragment fn fsm(v:V)->@location(0) vec4f { let o=look(v,mp.eye.xyz); if(dot(v.w,mp.pl.xyz)+mp.pl.w<.004||o.alb.w<.002){ discard; } let n=normalize(o.nrm.xyz*2-1); let e=textureSampleLevel(lcv,csm,(v.w+n*${(3 * r.vox).toFixed(4)}-LOW)/SIZ,0.); let E=select(vec3f(u.o.y),e.rgb/max(e.w,.001),e.w>.05); return vec4f((o.alb.rgb+.03)*E*.3183+o.emi.rgb*o.emi.rgb*32,1); }
@fragment fn glass(v:V)->@location(0) vec4f { let n=normalize(cross(dpdx(v.w),dpdy(v.w))); let f=pow(1-abs(dot(n,normalize(u.cam.xyz-v.w))),5.); let d=draws[v.i];
   if(d.col.w<0){ let k=.01+.35*f; let s=u.cam.w; if(s<=0){ return vec4f(vec3f(u.o.y*.33),1)*k; } let R=textureSampleLevel(mir,csm,v.p.xy*.5/vec2f(textureDimensions(mir)),0.); let g=mix(k,.11+.8*f,s); return vec4f(mix(vec3f(u.o.y*.33),R.rgb/max(R.w,.01),s*R.w)*g,g); } // a window pane: clear by day, in the dark it shows the lit room
   let a=clamp(d.col.w*.6+.35*f,0,.6); let e=textureSampleLevel(lcv,csm,(v.w-LOW)/SIZ,0.); var E=select(vec3f(u.o.y),e.rgb/max(e.w,.001),e.w>.05); E*=min(1,1.3*u.o.y/max(max(E.r,max(E.g,E.b)),1e-4))*.33; return vec4f(d.col.rgb*E*a,a); }
`;

// the sky as a table of directions (row 0: its light, row 1: how it looks), and directions round a normal
export const SKIES = `fn table(d:vec3f,row:f32)->vec3f{ let q=vec2f(.5+atan2(d.z,d.x)*.15915494,clamp(acos(clamp(d.y,-1.,1.))*.31830989,.022,.978)); return textureSampleLevel(skt,smp,vec2f(q.x,(q.y+row)*.5),0.).rgb; }
fn sky(d:vec3f)->vec3f{ return table(d,0.)*u.k.x*u.tint.rgb; }
fn basis(n:vec3f)->mat3x3f{ let s=select(-1.,1.,n.z>=0); let a=-1/(s+n.z); let b=n.x*n.y*a; return mat3x3f(vec3f(1+s*n.x*n.x*a,s*b,-s*n.x),vec3f(b,s+n.y*n.y*a,-n.y),n); }
fn cosdir(n:vec3f,x:vec2f)->vec3f{ let r=sqrt(x.x); let f=6.2831853*x.y; return normalize(basis(n)*vec3f(r*cos(f),r*sin(f),sqrt(max(1-x.x,0.)))+n*1e-4); }`;
// ---- shared by all light passes; r = the numbers of one room ----
const COMMON = (rw, r, kept = true) => `${U}
@group(0) @binding(0) var<uniform> u:Un;
@group(0) @binding(1) var sdf:texture_3d<f32>;
@group(0) @binding(2) var smp:sampler;
@group(0) @binding(3) var<storage,read> pal:array<Pal>;
@group(0) @binding(4) var<storage,${rw}> prb:array<vec4f>;
@group(0) @binding(5) var<uniform> lt:array<Lt,${r.nl}>;
@group(0) @binding(6) var ids:texture_3d<u32>;
@group(0) @binding(7) var bn:texture_2d<f32>;
@group(0) @binding(8) var skt:texture_2d<f32>;
${kept ? '@group(0) @binding(9) var lcv:texture_3d<f32>;\n@group(0) @binding(10) var<storage,read> vis:array<vec4u>;' : '@group(0) @binding(9) var<storage,read_write> vis:array<vec4u>;'}
const LO=vec3f(${r.lo}); const N=vec3f(${r.n}); const VOX=${r.vox}; const DMAX=${r.dmax}; const K=${r.vox}/.025; const PI=3.14159265; const NC=vec3i(${r.nc});
const PLO=vec3f(${r.plo}); const PST=${r.pst}; const PN=vec3i(${r.pn});
// evenly spread numbers instead of random ones: in the picture from a table (neighbours differ as much as they can), in time by steps that fill the gaps
var<private> sq:vec2i; var<private> sf:f32; var<private> si:i32;
const ST=array<vec2f,7>(vec2f(.92162,.84938),vec2f(.78280,.72144),vec2f(.66489,.61277),vec2f(.56474,.52047),vec2f(.47968,.44208),vec2f(.40743,.37550),vec2f(.34607,.31894));
fn begin(x:i32,y:i32,t:f32){ sq=vec2i(x,y); sf=t; si=0; }
fn rnd()->vec2f{ let k=si; si+=1; let v=textureLoad(bn,(sq+vec2i(k*23,k*37))&vec2i(63),0); return fract(select(v.zw,v.xy,(k&1)==0)+sf*ST[k%7]+vec2f(1./512)); }
fn dist(p:vec3f)->f32{ return textureSampleLevel(sdf,smp,(p-LO)/(N*VOX),0.).r*DMAX; }
fn inside(p:vec3f)->bool{ let q=(p-LO)/(N*VOX); return all(q>vec3f(.002))&&all(q<vec3f(.998)); }
// walks a ray; returns the distance to the hit, or -1 when it leaves the room or reaches tmax
// wide: how fast the ray grows thicker on its way (soft light needs no sharp hits far away)
fn march(o:vec3f,d:vec3f,tmax:f32,wide:f32)->f32{ var t=0.; for(var i=0;i<5;i++){ if(dist(o+d*t)>=.0155*K){ break; } t+=.012*K; } for(var i=0;i<80;i++){ let p=o+d*t; if(!inside(p)){ return -1.; } let s=dist(p); let e=t*wide; if(s<.0155*K+e){ return t; } t+=max(s-.004*K,.008*K+e); if(t>=tmax){ return -1.; } } return -1.; }
fn grad(p:vec3f)->vec3f{ let e=.02*K; let g=vec3f(dist(p+vec3f(e,0,0))-dist(p-vec3f(e,0,0)),dist(p+vec3f(0,e,0))-dist(p-vec3f(0,e,0)),dist(p+vec3f(0,0,e))-dist(p-vec3f(0,0,e))); return g/max(length(g),1e-5); }
fn palAt(p:vec3f)->Pal{ return pal[textureLoad(ids,vec3i((p-LO)/VOX),0).r]; }
${SKIES}
// the lights every part of the room sees are kept (KEEP): x, y = seen, z, w = tried, a bit for each light
fn cellAt(p:vec3f)->i32{ let c=clamp(vec3i((p-LO)/(N*VOX)*vec3f(NC)),vec3i(0),NC-1); return c.x+NC.x*(c.y+NC.y*c.z); }
var<private> aim:vec3f; // where the light asked for last comes from
// irradiance straight from the lights (windows, lamps, light bars): one shadow ray to a random point of a likely one; those hidden from here are seldom tried
// what is known of them is asked in two places above the surface: a cell right at a thin wall may have been measured from its other side
fn areas(p:vec3f,n:vec3f)->vec3f{ let N=i32(u.p.z); let s1=vis[cellAt(p+n*VOX)]; let s2=vis[cellAt(p+n*3.2*VOX)]; let hid=(s1.zw&~s1.xy)&(s2.zw&~s2.xy); var w:array<f32,${r.nl}>; var sum=0.; for(var i=0;i<N;i++){ let a=lt[i].u.w; let l=lt[i].c.xyz-p; let r2=max(dot(l,l),.004); let dir=l/sqrt(r2); let big=min(a/r2,1.); let cw=select(max(-dot(dir,lt[i].n.xyz),.05*big),1.,lt[i].c.w>3.5); let cs=max(dot(n,dir),.12*big);
    w[i]=lt[i].col.w*a*cs*cw/(r2+a*.25)*select(1.,.04,((hid[u32(i)>>5u]>>(u32(i)&31u))&1u)!=0u); sum+=w[i]; }
  if(sum<=1e-6){ return vec3f(0); } let x=rnd(); var k=x.x*sum; var i=0; for(;i<N-1;i++){ if(k<w[i]){ break; } k-=w[i]; } if(w[i]<=0){ return vec3f(0); } let y=rnd(); let L=lt[i]; let ball=L.c.w>3.5; var q=L.c.xyz+L.u.xyz*(y.x*2-1)+L.v.xyz*(y.y*2-1); if(ball){ let b=basis(normalize(p-L.c.xyz)); let e=L.u.x*sqrt(y.x); q=L.c.xyz+b[0]*e*cos(6.2831853*y.y)+b[1]*e*sin(6.2831853*y.y); } let l=q-p; let r=length(l); let d=l/r; aim=d; let cs=dot(n,d); let cw=select(-dot(d,L.n.xyz),1.,ball);
  if(cs<=0||cw<=0){ return vec3f(0); } if(march(p+n*.028*K,d,max(r-.06*K,.01),.0015)>=0){ return vec3f(0); } var c=L.col.rgb; if(L.c.w<.5){ c*=sky(d); } else if(L.c.w>2.5&&!ball){ c*=smoothstep(.42,.6,cw); } return c*cs*cw*L.u.w/max(r*r,.01)*sum/w[i]; }
// the light a ray meets on its way: w = 1 a lamp or a glowing blind, 2 the open sky
fn outw(o:vec3f,d:vec3f,t:f32)->vec4f{ let N=i32(u.p.z); for(var i=0;i<N;i++){ if(lt[i].u.w<.05){ continue; } let n=lt[i].n.xyz; let c=dot(d,n); if(c>=-1e-4){ continue; } let c0=lt[i].c.xyz; let s=dot(c0-o,n)/c; if(s<=0||(t>=0&&s>t+.03)){ continue; } let q=o+d*s-c0; let a=lt[i].u.xyz; let b=lt[i].v.xyz;
    if(abs(dot(q,a))<dot(a,a)&&abs(dot(q,b))<dot(b,b)){ if(lt[i].c.w<.5){ return vec4f(sky(d)*lt[i].col.rgb,2); } return vec4f(lt[i].col.rgb,1); } } return vec4f(0); }
fn sun(p:vec3f,n:vec3f)->vec3f{ if(u.sunC.x<=0){ return vec3f(0); } let x=rnd(); let d=normalize(u.sunD.xyz+(basis(u.sunD.xyz)*vec3f(cos(x.x*6.2832)*sqrt(x.y),sin(x.x*6.2832)*sqrt(x.y),0))*u.sunD.w); aim=d; let c=dot(n,d); if(c<=0){ return vec3f(0); } let o=p+n*.028*K; let t=march(o,d,40.,.001); if(t>=0){ return vec3f(0); }
  if(outw(o,d,-1.).w<1.5){ return vec3f(0); } return u.sunC.xyz*c; }
fn probes(p:vec3f,n:vec3f)->vec3f{ let g=(p+n*.14-PLO)/PST; let b=floor(g); let f=g-b; var s=vec3f(0); var ws=1e-4; for(var i=0;i<8;i++){ let o=vec3i(i&1,(i>>1)&1,i>>2); let c=clamp(vec3i(b)+o,vec3i(0),PN-1); let k=u32(c.x+PN.x*(c.y+PN.y*c.z))*4u; let v=prb[k+3]; if(v.x<.5){ continue; }
    let t=mix(1-f,f,vec3f(o)); let q=PLO+vec3f(c)*PST-p; let w=(t.x*t.y*t.z+.001)*(max(dot(normalize(q),n),0.)+.15); let h=vec4f(n*2.0943951,PI); s+=w*max(vec3f(dot(prb[k],h),dot(prb[k+1],h),dot(prb[k+2],h)),vec3f(0)); ws+=w; } return s/ws; }
${kept ? `// light leaving the surface a ray has hit: read from the light kept on surfaces
fn hit(o:vec3f,d:vec3f,t:f32)->vec3f{ let p=o+d*t; var n=grad(p); if(dot(n,d)>0){ n=-n; } let P=palAt(p-n*.008*K); let v=textureSampleLevel(lcv,smp,(p+n*3*VOX-LO)/(N*VOX),0.); var E=v.rgb/max(v.w,.001); if(v.w<.08){ E=probes(p,n); } return P.col.rgb*P.emi.w*E/PI+P.emi.rgb; }` : ''}
`;

// boxes round the pieces, only counted against the depth of the picture: a box with no visible point means a hidden piece
export const BOXES = `${U}
@group(0) @binding(0) var<uniform> u:Un;
@group(0) @binding(1) var<storage,read> box:array<vec4f>;
@vertex fn vs(@builtin(vertex_index) v:u32,@builtin(instance_index) i:u32)->@builtin(position) vec4f{ var c=array<u32,36>(0,1,3,0,3,2,4,7,5,4,6,7,0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3); let k=c[v]; return u.vp*vec4f(mix(box[i*2].xyz,box[i*2+1].xyz,vec3f(f32(k&1u),f32((k>>1u)&1u),f32(k>>2u))),1); }`;

export const COMPOSE = (r) => `
struct Mv { lo:vec4f, n:vec4f, piv:vec4f, tr:vec4f };
struct Mb { m:array<Mv,${r.nm}>, base:vec4f };
@group(0) @binding(0) var st:texture_3d<f32>;
@group(0) @binding(1) var<storage,read> vox:array<u32>;
@group(0) @binding(2) var<uniform> mb:Mb;
@group(0) @binding(3) var<storage,read_write> oD:array<u32>;
@group(0) @binding(4) var<storage,read_write> oI:array<u32>;
@group(0) @binding(5) var si:texture_3d<u32>;
const LO=vec3f(${r.lo}); const VOX=${r.vox}; const DMAX=${r.dmax}; const ROW=${r.row}u; const ROW2=${r.row2}u; const NY=${r.ny}u;
fn at(m:Mv,c:vec3i)->u32{ let n=vec3i(m.n.xyz); let q=clamp(c,vec3i(0),n-1); return vox[u32(m.n.w)+u32(q.x+n.x*(q.y+n.y*q.z))]; }
fn one(id:vec3u)->vec2u{ var d=textureLoad(st,id,0).r; var g=textureLoad(si,id,0).r; let p=LO+(vec3f(id)+.5)*VOX;
  for(var i=0;i<${r.nm};i++){ let m=mb.m[i]; var q=p-m.piv.xyz-m.tr.xyz; let c=m.piv.w; let k=m.tr.w; q=vec3f(c*q.x-k*q.z,q.y,k*q.x+c*q.z)+m.piv.xyz; let hi=m.lo.xyz+m.n.xyz*VOX; let cl=clamp(q,m.lo.xyz,hi); let out=length(q-cl);
    if(out/DMAX>=d){ continue; } let h=(cl-m.lo.xyz)/VOX-.5; let b=floor(h); let f=h-b; var v=0.; for(var j=0;j<8;j++){ let o=vec3i(j&1,(j>>1)&1,j>>2); let t=mix(1-f,f,vec3f(o)); v+=t.x*t.y*t.z*f32(at(m,vec3i(b)+o)&255u)/255.; }
    v=max(v,0.); if(out>0){ v=max(out/DMAX,v-out/DMAX); } if(v<d){ d=v; g=at(m,vec3i(round(h)))>>8u; } } return vec2u(u32(d*255.+.5),g); }
@compute @workgroup_size(2,4,4) fn main(@builtin(global_invocation_id) id0:vec3u){ let b=vec3u(mb.base.xyz); let x=b.x/4u+id0.x; let y=b.y+id0.y; let z=b.z+id0.z; var a=0u; var c=vec2u(0); for(var i=0u;i<4u;i++){ let v=one(vec3u(x*4u+i,y,z)); a|=v.x<<(8u*i); c[i>>1u]|=v.y<<(16u*(i&1u)); } let k=y+NY*z; oD[x+ROW*k]=a; oI[x*2u+ROW2*k]=c.x; oI[x*2u+1u+ROW2*k]=c.y; }`;

// Light kept on surfaces, in cells of about 10 cm: the first half of `kept` is what each cell has gathered with its own rays (a mean over many visits),
// the second half the same, calmed by the neighbours on the same surface that are about as light; the picture and the rays read that one.
const CAP = 30; // the strongest light one ray may bring, over the usual light of the room: chance hits of small bright spots would leave stains
export const KEEP = (r) => `${COMMON('read', r, false)}
@group(1) @binding(0) var<storage,read_write> kept:array<vec4f>;
@group(1) @binding(1) var oL:texture_storage_3d<rgba16float,write>;
const ALL=${r.cells};
fn lum(c:vec3f)->f32{ return dot(c,vec3f(.21,.72,.07))+1e-6; }
// light leaving the surface a ray has hit
fn back(o:vec3f,d:vec3f,t:f32)->vec3f{ let p=o+d*t; var n=grad(p); if(dot(n,d)>0){ n=-n; } let P=palAt(p-n*.008*K); let a=rnd(); let b=rnd(); let v=kept[ALL+cellAt(p+n*3*VOX+(vec3f(a,b.x)-.5)*4*VOX)]; var E=v.rgb; if(v.w<1){ E=probes(p,n); } return P.col.rgb*P.emi.w*E/PI+P.emi.rgb; }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){ let st=u32(u.pr.w); let i=id.x*st+(u32(u.pUp.w)*5u)%st; if(i>=u32(ALL)){ return; } let c=vec3i(i32(i)%NC.x,(i32(i)/NC.x)%NC.y,i32(i)/(NC.x*NC.y)); let cs=N*VOX/vec3f(NC); let pc=LO+(vec3f(c)+.5)*cs; let was=kept[i]; let j2=i+u32(ALL);
  if(dist(pc)>8.4*VOX){ if(was.w>0){ kept[i]=vec4f(0); kept[j2]=vec4f(0); textureStore(oL,c,vec4f(0)); } return; }
  begin(c.x+c.z*11,c.y+c.z*7,floor(u.pUp.w/f32(st))%2048); var E=vec3f(0); var k=0.; var vs=vis[i]; let nl=i32(u.p.z); let go=i32(u.pUp.w)/i32(st); var nn=vec3f(0);
  for(var j=0;j<2;j++){ var p=pc; var d=0.; for(var q=0;q<4;q++){ let a=rnd(); let b=rnd(); p=pc+(vec3f(a,b.x)-.5)*2*VOX; d=dist(p); if(d>=.017*K){ break; } } if(d<.017*K){ continue; } let n=grad(p); // in a narrow gap it takes more tries to find free space
     let q=p-n*d; let o=q+n*.03*K; nn+=n; let g=cosdir(n,rnd()); let t=march(o,g,30.,.006); var B=vec3f(0); if(t>=0){ B=back(o,g,t); let l=max(B.x,max(B.y,B.z)); let m=${CAP}*u.o.y+1e-4; if(l>m){ B*=m/l; } } E+=areas(q,n)+sun(q,n)+B*PI; k+=1;
    // is one of the lights seen from here? each gets its turn
    let l=(go*2+j+c.x*7+c.y*3+c.z*5)%nl; let L=lt[l]; let y=rnd(); let f=L.c.xyz+L.u.xyz*(y.x*2-1)+L.v.xyz*(y.y*2-1)-q; let r=length(f); let e=f/r; if(L.col.w<=0||dot(n,e)<=0||(dot(e,L.n.xyz)>=0&&L.c.w<3.5)){ continue; }
    let w=u32(l)>>5u; let bit=1u<<(u32(l)&31u); vs[w+2u]|=bit; if(march(q+n*.028*K,e,max(r-.06*K,.01),.0015)<0){ vs[w]|=bit; } else if(rnd().x<.05){ vs[w]&=~bit; } } // seen only in part: it is not to be forgotten because a few rays missed it
  vis[i]=vs;
  // nowhere to measure from, and the light has changed: what the cell remembers is no longer true. It fades out and the cells next to it are read instead
  if(k<1){ if(u.pr.z>.5&&was.w>0){ kept[i].w=was.w*.6; let o=kept[j2]; let w=min(o.w,3.)*.6; kept[j2].w=w; let s=min(w,1.)*step(.1,w); textureStore(oL,c,vec4f(o.rgb*s,s)); } return; }
  let m=min(was.w,select(120.*min(u.R.w,2.),select(3.,f32(u.pr.z<2.5),u.pr.z>1.5),u.pr.z>.5))+1; let e=mix(was.rgb,min(E/k,vec3f(400)),1/m); kept[i]=vec4f(e,m);
  // the neighbours: from both sides, so that a light growing stronger to one side stays as it is
  let o=kept[j2]; let B=basis(normalize(nn+vec3f(1e-5))); let le=select(lum(e),lum(o.rgb),o.w>3); var s=e*.3; var ws=.3; for(var j=0;j<6;j++){ let x=rnd(); let r=.55*sqrt(x.x); let t=B*vec3f(r*cos(6.2831853*x.y),r*sin(6.2831853*x.y),0); let ca=cellAt(pc+t); let cb=cellAt(pc-t); let a=kept[ca]; let b=kept[cb]; if(a.w<1||b.w<1){ continue; } let w=exp(-3*(abs(log(lum(kept[ALL+ca].rgb)/le))+abs(log(lum(kept[ALL+cb].rgb)/le)))); s+=(a.rgb+b.rgb)*w; ws+=2*w; }
  let m2=min(o.w,select(80.,select(3.,1.,u.pr.z>2.5),u.pr.z>.5))+1; let f=vec4f(mix(o.rgb,s/ws,1/m2),m2); kept[j2]=f; textureStore(oL,c,vec4f(f.rgb,1)); }`;

export const PROBE = (r) => `${COMMON('read_write', r)}
@group(1) @binding(0) var way:texture_storage_3d<rgba16float,write>; // where the light in every point comes from and how much of it there is
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){ let i=id.x*u32(u.p.x)+u32(u.pUp.w)%u32(u.p.x); if(i>=u32(PN.x*PN.y*PN.z)){ return; } let c=vec3i(i32(i)%PN.x,(i32(i)/PN.x)%PN.y,i32(i)/(PN.x*PN.y)); let p=PLO+vec3f(c)*PST; let k=i*4u; begin(c.x+c.z*13,c.y+c.z*5,floor(u.pUp.w/u.p.x)%2048);
  if(prb[k+3].x<0||dist(p)<.045*K){ if(prb[k+3].x>0){ prb[k+3]=vec4f(0); } textureStore(way,c,vec4f(0)); return; } var A=vec3f(0); var B=mat3x3f(); let R=12; let r0=rnd();
  for(var j=0;j<R;j++){ let z=1-2*(f32(j)+r0.x)/f32(R); let f=6.2831853*fract(f32(j)*.61803399+r0.y); let s=sqrt(max(1-z*z,0.)); let d=vec3f(s*cos(f),z,s*sin(f)); let t=march(p,d,30.,.008); if(t<0){ continue; } let L=min(hit(p,d,t),vec3f(30)); A+=L; B[0]+=d*L.x; B[1]+=d*L.y; B[2]+=d*L.z; }
  let m=prb[k+3]; let a=max(u.a.w,1/(m.y+1)); let s=1/f32(R); prb[k]=mix(prb[k],vec4f(B[0]*3*s,A.x*s),a); prb[k+1]=mix(prb[k+1],vec4f(B[1]*3*s,A.y*s),a); prb[k+2]=mix(prb[k+2],vec4f(B[2]*3*s,A.z*s),a); prb[k+3]=vec4f(1,min(m.y+1,1/u.a.w),0,0); textureStore(way,c,prb[k]*.2126+prb[k+1]*.7152+prb[k+2]*.0722); }`; // a long mean while nothing changes, a short one after a change, and from there it grows again

const GB = (r) => `
@group(1) @binding(0) var gAlb:texture_2d<f32>;
@group(1) @binding(1) var gNrm:texture_2d<f32>;
@group(1) @binding(2) var gDep:texture_depth_2d;
fn nr(c:vec2i)->vec3f{ return normalize(textureLoad(gNrm,c,0).xyz*2-1); }
fn both(c:vec2i)->vec4f{ let N=textureLoad(gNrm,c,0); return vec4f(N.xyz*2-1,${r.pack ? 'N.w' : 'textureLoad(gDep,c,0)'}); } // the lean of a place and how far it is, in one reading

fn posAt(c:vec2i,z:f32)->vec3f{ let q=(vec2f(c)+.5)/u.res.xy*2-1; let e=vec2f(q.x,-q.y)-u.res.zw; return u.cam.xyz+(u.F.xyz+u.R.xyz*e.x+u.Up.xyz*e.y)*(u.o.x/z); }`;

export const TRACE = (r) => `${COMMON('read', r)}${GB(r)}
@group(1) @binding(3) var oD:texture_storage_2d<rgba16float,write>;
@group(1) @binding(4) var oS:texture_storage_2d<rgba16float,write>;
@group(1) @binding(5) var last:texture_2d<f32>;
@group(1) @binding(6) var pDep:texture_depth_2d;
@group(1) @binding(7) var gDet:texture_2d<f32>;
${SIDE}
const OFF=array<vec2i,4>(vec2i(0,0),vec2i(1,1),vec2i(1,0),vec2i(0,1));
fn outside(p:vec3f)->bool{ for(var i=0;i<${r.ns};i++){ let q=p-lt[i].c.xyz; let s=dot(q,lt[i].n.xyz); if(s<-.02&&s>-.5&&abs(dot(q,lt[i].u.xyz))<1.4*dot(lt[i].u.xyz,lt[i].u.xyz)&&abs(dot(q,lt[i].v.xyz))<1.4*dot(lt[i].v.xyz,lt[i].v.xyz)){ return true; } } return false; }
fn cap(c:vec3f,m:f32)->vec3f{ let l=max(c.x,max(c.y,c.z)); return select(c,c*(m/l),l>m); }
fn screen(p:vec3f)->vec4f{ let q=u.pvp*vec4f(p,1); if(q.w<=.05){ return vec4f(0); } let e=q.xy/q.w; if(any(abs(e)>vec2f(.98))){ return vec4f(0); } let c=vec2i((vec2f(e.x,-e.y)*.5+.5)*u.pr.xy); let z=textureLoad(pDep,c,0); if(z<=0){ return vec4f(0); } if(abs(u.o.x/z-q.w)>.05){ return vec4f(0); } return vec4f(textureLoad(last,vec2i((vec2f(e.x,-e.y)*.5+.5)*vec2f(textureDimensions(last))),0).rgb,1); }
// what the map of distances is too coarse for, edges and small things near by, is looked up in the picture itself: w = 1, xyz = the place the ray meets; w = .5: it meets the back of it
fn close(p:vec3f,n:vec3f,d:vec3f,j:f32)->vec4f{ for(var i=0;i<5;i++){ let q=p+n*.003+d*(.1*pow((f32(i)+j)*.2,1.5)+.002); let h=u.vp*vec4f(q,1); if(h.w<.05){ break; } let e=h.xy/h.w+u.res.zw; if(any(abs(e)>vec2f(.995))){ break; }
    let k=vec2i((vec2f(e.x,-e.y)*.5+.5)*u.res.xy); let z=textureLoad(gDep,k,0); if(z<=0){ continue; } let b=h.w-u.o.x/z; if(b>.0015+.0015*h.w&&b<.05){ return vec4f(q,select(.5,1.,dot(nr(k),d)<-.02)); } } return vec4f(0); }
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){ let hc=vec2i(id.xy); let ls=i32(u.p.y); let c=hc*ls+OFF[i32(u.p.w)]*(ls-1); if(any(vec2f(c)>=u.res.xy)){ return; } let z=textureLoad(gDep,c,0); if(z<=0){ textureStore(oD,hc,vec4f(0)); textureStore(oS,hc,vec4f(0)); return; }
  begin(hc.x,hc.y,floor(u.a.x/select(4.,1.,u.p.y<1.5))%2048+u.p.w*select(.37,0.,u.p.y<1.5)); let n=nr(c); let r=textureLoad(gAlb,c,0).w; if(r<.002){ textureStore(oD,hc,vec4f(0)); textureStore(oS,hc,vec4f(0)); return; } let p=posAt(c,z); let V=normalize(u.cam.xyz-p);
  if(outside(p)){ textureStore(oD,hc,vec4f(sky(normalize(vec3f(p.x-u.cam.x,.6,p.z-u.cam.z)))*.055,1)); textureStore(oS,hc,vec4f(0)); return; } // blinds outside the window
  let o=p+n*.03*K; var rays=1; let h=u.pvp*vec4f(p,1); let k=vec2i((vec2f(h.x,-h.y)/h.w*.5+.5)*u.pr.xy); if(h.w<=0||any(k<vec2i(0))||any(vec2f(k)>=u.pr.xy)){ rays=${r.fresh}; } else { let pz=textureLoad(pDep,k,0); if(pz<=0||abs(u.o.x/pz-h.w)>.03+.02*h.w){ rays=${r.fresh}; } } var L=vec3f(0); for(var i=0;i<rays;i++){ let d=cosdir(n,rnd()); let near=rnd().x; var e1=areas(p,n); if(e1.y>0&&close(p,n,aim,near).w>0){ e1=vec3f(0); } var e2=sun(p,n); if(e2.x>0&&close(p,n,aim,near).w>0){ e2=vec3f(0); } var a1=(e1+e2)/PI;
    let c1=close(p,n,d,near); var s1=vec4f(0); if(c1.w>.7){ s1=screen(c1.xyz); } if(s1.w>0){ a1+=cap(s1.rgb,u.o.y); } else if(c1.w<.3||c1.w>.7){ let t=march(o,d,30.,.006); if(t>=0){ a1+=cap(hit(o,d,t),${CAP}*u.o.y+1e-4); } } L+=cap(a1,20*sqrt(u.Up.w)); } textureStore(oD,hc,vec4f(L/f32(rays),1)); if(r>.62){ textureStore(oS,hc,vec4f(L/f32(rays),1)); return; } // matt: no mirror ray, the same soft light
  // one mirrored ray, spread by the roughness (visible-normal GGX)
  // on a shiny surface the ray follows its relief: waves of a glaze and rounded edges bend what is mirrored
  var nm=n; let g=textureLoad(gDet,c,0).xy*2-1; if(r<.4&&dot(g,g)>.0001){ nm=normalize(mix(n,normalize(side(n)*g+n*sqrt(max(1-dot(g,g),.04))),1-smoothstep(.25,.4,r))); if(dot(nm,V)<.02){ nm=n; } }
  let a=max(r*r,.0006); let B=basis(nm); let v=V*B; let vh=normalize(vec3f(a*v.xy,max(v.z,1e-3))); let T1=normalize(select(vec3f(1,0,0),vec3f(-vh.y,vh.x,0),dot(vh.xy,vh.xy)>1e-9)); let T2=cross(vh,T1); let x=rnd(); let q=sqrt(x.x); let f=6.2831853*x.y; let t1=q*cos(f); let s=.5*(1+vh.z); let t2=(1-s)*sqrt(max(1-t1*t1,0.))+s*q*sin(f);
  let nh=t1*T1+t2*T2+sqrt(max(1-t1*t1-t2*t2,0.))*vh; let H=normalize(B*vec3f(a*nh.xy,max(nh.z,1e-5))); var l=reflect(-V,H); let ok=dot(l,n)>.001; let t3=march(o,l,40.,.0015+a*.02); var S=vec3f(0); let w=outw(o,l,t3); if(!ok){ S=vec3f(0); } else if(w.w>.5){ S=w.rgb; } else if(t3>=0){ let e=screen(o+l*t3); if(e.w>.5&&r<.45){ S=e.rgb; } else { S=hit(o,l,t3); if(r>.2){ S=cap(S,14*u.o.y+1e-4); } } }
  textureStore(oS,hc,vec4f(cap(S,40.),1)); }`;

export const TEMPORAL = (r) => `${COMMON('read', r)}${GB(r)}
@group(1) @binding(3) var iD:texture_2d<f32>;
@group(1) @binding(4) var iS:texture_2d<f32>;
@group(1) @binding(5) var hD:texture_2d<f32>;
@group(1) @binding(6) var hS:texture_2d<f32>;
@group(1) @binding(7) var pNrm:texture_2d<f32>;
@group(1) @binding(8) var pDep:texture_depth_2d;
@group(1) @binding(9) var oD:texture_storage_2d<rgba16float,write>;
@group(1) @binding(10) var oS:texture_storage_2d<rgba16float,write>;
const OFF=array<vec2i,4>(vec2i(0,0),vec2i(1,1),vec2i(1,0),vec2i(0,1));
${FINE}
// a place the picture has not seen yet starts from the light kept on surfaces round it: soft, but calm; the rays then sharpen it
// w = how many rays it is worth. Read a little way off the surface, where the other side of a thin board does not reach; blinds are not in the map, there it knows nothing
fn known(p:vec3f,n:vec3f)->vec4f{ if(dist(p)>.03*K){ return vec4f(0); } let B=basis(n); var s=vec4f(0); for(var i=0;i<4;i++){ let a=f32(i)*1.5708+.6; s+=textureSampleLevel(lcv,smp,(p+n*3.4*VOX+(B[0]*cos(a)+B[1]*sin(a))*2*VOX-LO)/(N*VOX),0.); } if(s.w<.8){ return vec4f(0); } return vec4f(s.rgb/s.w/PI,mix(44.,6.,u.Up.w)); }
fn ppos(c:vec2i,z:f32)->vec3f{ let q=(vec2f(c)+.5)/u.pr.xy*2-1; let e=vec2f(q.x,-q.y)-u.o.zw; return u.pcam.xyz+(u.pF.xyz+u.pR.xyz*e.x+u.pUp.xyz*e.y)*(u.o.x/z); }
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){ let c=vec2i(id.xy); if(any(vec2f(id.xy)>=u.res.xy)){ return; } let z=textureLoad(gDep,c,0); if(z<=0){ textureStore(oD,c,vec4f(0)); textureStore(oS,c,vec4f(0)); return; }
  let n=nr(c); let p=posAt(c,z); var D=vec3f(0); var S=vec3f(0); var good=1.; if(u.p.y<1.5){ D=textureLoad(iD,c,0).rgb; S=textureLoad(iS,c,0).rgb; }
  else { let off=OFF[i32(u.p.w)]; let g=(vec2f(c)-vec2f(off))*.5; let g0=floor(g); let gf=g-g0; let lim=vec2i(ceil(u.res.xy*.5))-1; var ws=0.; var nd=vec3f(0); var ns=vec3f(0); var nw=0.; let rr=textureLoad(gAlb,c,0).w;
    for(var i=0;i<4;i++){ let o=vec2i(i&1,i>>1); let h=clamp(vec2i(g0)+o,vec2i(0),lim); let k=min(h*2+off,vec2i(u.res.xy)-1); let kz=textureLoad(gDep,k,0); if(kz<=0){ continue; } let t=mix(1-gf,gf,vec2f(o)); let b=t.x*t.y+.01; let a=textureLoad(iD,h,0).rgb; let s=textureLoad(iS,h,0).rgb; let m=posAt(k,kz)-p; let e=exp(-dot(m,m)*40)*b; nd+=a*e; ns+=s*e; nw+=e;
      let w=b*exp(-abs(dot(m,n))/(.006+.004*u.o.x/z))*pow(max(dot(nr(k),n),0.),24.)*exp(-abs(textureLoad(gAlb,k,0).w-rr)*8); D+=a*w; S+=s*w; ws+=w; }
    if(ws>.004){ D/=ws; S/=ws; good=clamp(ws*2,.15,1.); } else { good=.04; D=select(vec3f(0),nd/nw,nw>0); S=select(vec3f(0),ns/nw,nw>0); } } let q=u.pvp*vec4f(p,1); let s=(vec2f(q.x,-q.y)/q.w*.5+.5)*u.pr.xy-.5; let b=floor(s); let f=s-b; var d=vec4f(0); var e=vec4f(0); var w=0.; let tol=.012+.012*(u.o.x/z);
  for(var i=0;i<4;i++){ let o=vec2i(i&1,i>>1); let k=vec2i(b)+o; if(any(k<vec2i(0))||any(vec2f(k)>=u.pr.xy)){ continue; } let pz=textureLoad(pDep,k,0); if(pz<=0){ continue; } let m=ppos(k,pz)-p; if(abs(dot(m,n))>tol||dot(normalize(textureLoad(pNrm,k,0).xyz*2-1),n)<.85){ continue; } let t=mix(1-f,f,vec2f(o)); let g=t.x*t.y; d+=g*textureLoad(hD,k,0); e+=g*textureLoad(hS,k,0); w+=g; }
  if(w>.02){ d/=w; e/=w; } else { d=known(p,n); e=select(vec4f(0),d,textureLoad(gAlb,c,0).w>.62); } let nd1=min(d.w,u.a.y-1)+good; let ns1=min(e.w,u.a.z-1)+good; begin(c.x,c.y,u.a.x%1024); let by=rnd(); textureStore(oD,c,vec4f(fine(mix(d.rgb,D,min(good/nd1,1.)),by.x),nd1)); textureStore(oS,c,vec4f(fine(mix(e.rgb,S,min(good/ns1,1.)),by.y),ns1)); }`;

export const ATROUS = (r) => `${COMMON('read', r)}${GB(r)}
@group(1) @binding(3) var iD:texture_2d<f32>;
@group(1) @binding(4) var iS:texture_2d<f32>;
@group(1) @binding(5) var oD:texture_storage_2d<rgba16float,write>;
@group(1) @binding(6) var oS:texture_storage_2d<rgba16float,write>;
@group(1) @binding(7) var<uniform> stp:vec4f;
fn lum(c:vec3f)->f32{ return dot(c,vec3f(.2126,.7152,.0722)); }
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){ let c=vec2i(id.xy); if(any(vec2f(id.xy)>=u.res.xy)){ return; } let z=textureLoad(gDep,c,0); let D=textureLoad(iD,c,0); let S=textureLoad(iS,c,0); if(z<=0||(stp.x>2&&D.w>stp.z*u.R.w&&(S.w>stp.w*u.R.w||textureLoad(gAlb,c,0).w>.62))){ textureStore(oD,c,D); textureStore(oS,c,S); return; }
  let n=nr(c); let r=textureLoad(gAlb,c,0).w; let p=posAt(c,z); let k=i32(stp.x); let ld=lum(D.rgb); let ls=lum(S.rgb); let q0=u.Up.w; let td=1/(5/sqrt(max(D.w,.2))*(ld+.06*q0)+(.004+60*exp(-.45*D.w))*q0); let ts=(6/sqrt(max(S.w,.2))*(ls+.06*q0)+(.004+30*exp(-.6*S.w))*q0)*clamp(r*3,.12,1.); let pw=1/(.006*f32(k)+.004*(u.o.x/z)*f32(k)); let rough=.7/(smoothstep(.02,.3,r)*f32(k)*3+1.2); let matt=r>.62; let fresh=D.w<40;
  var sl=vec3f(0); var wl=0.; var sd=D.rgb*.14; var wd=.14; var ss=S.rgb*.14; var ws=.14; let j=vec2i(vec2f(f32(u32(u.a.x+stp.y)%3u),f32(u32(u.a.x+stp.y)/3u%3u))-1)*(k/3);
  for(var y=-1;y<=1;y++){ for(var x=-1;x<=1;x++){ if(x==0&&y==0){ continue; } let o=vec2i(x,y)*k+j; let q=c+o; if(any(q<vec2i(0))||any(vec2f(q)>=u.res.xy)){ continue; } let N=both(q); if(N.w<=0){ continue; } let m=posAt(q,N.w)-p; let g=abs(dot(m,n))*pw+48*max(1-dot(normalize(N.xyz),n),0.)+select(2.408,2.12,x==0||y==0); if(g>9&&!fresh){ continue; }
    let a=textureLoad(iD,q,0).rgb; if(fresh){ let lo=exp(-dot(m,m)*60); sl+=a*lo; wl+=lo; } let u1=exp(-g-abs(lum(a)-ld)*td); sd+=a*u1; wd+=u1; if(matt){ continue; } let b=textureLoad(iS,q,0).rgb; let u2=exp(-g-abs(lum(b)-ls)/ts-length(vec2f(o))*rough-abs(textureLoad(gAlb,q,0).w-r)*12); ss+=b*u2; ws+=u2; } }
  var R=sd/wd; let few=clamp(1-(wd-.14)/.2,0,1)*exp(-.12*D.w); if(wl>.01){ R=mix(R,sl/wl*.62,few); } textureStore(oD,c,vec4f(R,D.w)); textureStore(oS,c,vec4f(select(ss/ws,R,matt),S.w)); }`;

export const FULL = `@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{ return vec4f(f32(i&1u)*4-1,f32(i>>1u)*4-1,0,1); }`;
export const OUT = (r) => `struct View { at:vec4f, out:vec4f, far:array<vec4f,25> }; // the middle of the windows + the ground outside, the way out + brightness, how far things are from the top row down
// the view from a window, a picture put together from photos: the ray goes on to the first thing standing outside, or to the ground
fn view(o0:vec3f,d:vec3f)->vec4f{ var k=-1; for(var i=0;i<${r.ns};i++){ if(lt[i].v.w<.5){ continue; } let n=lt[i].n.xyz; let c=dot(d,n); if(c>=-1e-4){ continue; } let s=dot(lt[i].c.xyz-o0,n)/c; if(s<=0){ continue; } let q=o0+d*s-lt[i].c.xyz; let a=lt[i].u.xyz; let b=lt[i].v.xyz; if(abs(dot(q,a))<1.3*dot(a,a)&&abs(dot(q,b))<1.3*dot(b,b)){ k=i32(lt[i].v.w)-1; break; } } if(k<0){ return vec4f(0); }
  let P=vw[k].at; let f=vw[k].out.xyz; let r=normalize(cross(f,vec3f(0,1,0))); let o=o0-P.xyz; let df=dot(d,f); if(df<=.02){ return vec4f(0); } let tg=select(1e9,(P.y+o.y-P.w)/max(-d.y,1e-4),d.y<-1e-4); var p=o+d*tg; var last=-1.; var low=1e3; if(tg>1e8){ p=o+d*400; }
  for(var i=99;i>=0;i--){ let Z=vw[k].far[i>>2][i&3]; if(Z==last){ continue; } last=Z; let t=(Z-dot(o,f))/df; if(t<=0){ continue; } if(t>=tg){ break; } let h=o+d*t; let w=clamp(i32((.5-atan2(h.y,length(h.xz))/${r.vel}*.5)*100),0,99); if(w>i){ p=h; low=(f32(i)+.4)/100; break; } if(vw[k].far[w>>2][w&3]<=Z*1.01){ p=h; break; } } // w > i: behind something nearer, no photo saw it: its lowest seen row goes on
  var uv=vec2f(atan2(dot(p,r),dot(p,f))/${r.vaz}*.5+.5,.5-atan2(p.y,length(p.xz))/${r.vel}*.5); uv.y=min(uv.y,low); let c=pow(textureSampleLevel(views,smp,clamp(uv,vec2f(.001),vec2f(.999)),k,0.).rgb,vec3f(2.2)); let g=dot(c,vec3f(.2126,.7152,.0722)); let b=max(mix(vec3f(g),c,1.2),vec3f(0)); return vec4f(mix(b/(1.045-min(b,vec3f(1)))*.9,mix(vec3f(g),c,.45)*pow(max(g,1e-4),.7)*1.1,u.pF.w)/vw[k].out.w,1); } // after dusk no bright patches and hardly any colour
fn bare(d:vec3f)->vec3f{ let c=table(d,1.)*u.tint.rgb*u.tint.w; return mix(c,vec3f(.85,.97,1.15)*dot(c,vec3f(.2126,.7152,.0722)),.7*u.pF.w); } // an opening with no picture of the outside: just the sky, after dusk hardly coloured`;
export const COMPOSITE = (r) => `${COMMON('read', r)}${GB(r)}
@group(1) @binding(3) var iD:texture_2d<f32>;
@group(1) @binding(4) var iS:texture_2d<f32>;
@group(1) @binding(5) var gEmi:texture_2d<f32>;
@group(1) @binding(6) var gDet:texture_2d<f32>;
@group(1) @binding(7) var gId:texture_2d<u32>;
@group(1) @binding(8) var views:texture_2d_array<f32>;
@group(1) @binding(9) var<uniform> vw:array<View,4>;
@group(1) @binding(10) var mir:texture_2d<f32>;
@group(1) @binding(11) var way:texture_3d<f32>;
${SIDE}
${FULL}
// how much more or less light a leaning bit of the surface gets than the smooth one: from the light kept in points round it, which knows where the light comes from
fn leaned(p:vec3f,n:vec3f,nd:vec3f)->f32{ let s=textureSampleLevel(way,smp,((p+n*.14-PLO)/PST+.5)/vec3f(PN),0.); if(s.w<=1e-6){ return 1.; }
  let k=s.w*PI*.25; return clamp((max(dot(s.xyz,nd)*2.0943951+s.w*PI,0.)+k)/(max(dot(s.xyz,n)*2.0943951+s.w*PI,0.)+k),.4,1.9); } // one number for all colours, and where hardly any light comes hardly anything changes
// nothing drawn in this direction: the sky in a window, or a crack between two parts of the model; a crack takes the light of what is next to it
fn crack(d:vec3f)->vec4f{ if(outw(u.cam.xyz,d,-1.).w>1.5){ return vec4f(0); } var t=.05; var m=.05*K; var at=-1.; for(var i=0;i<64;i++){ let p=u.cam.xyz+d*t; if(!inside(p)){ break; } let s=dist(p); if(s<m){ m=s; at=t; } t+=max(s*.9,.012*K); } if(at<0){ return vec4f(0); } let e=textureSampleLevel(lcv,smp,(u.cam.xyz+d*(at-.04*K)-LO)/(N*VOX),0.); return vec4f(e.rgb/max(e.w,.001)*.14,step(.05,e.w)); }
${OUT(r)}
@fragment fn fs(@builtin(position) q:vec4f)->@location(0) vec4f { let c=vec2i(q.xy); let z=textureLoad(gDep,c,0); let e=vec2f(q.x,u.res.y-q.y)/u.res.xy*2-1-u.res.zw; let dir=normalize(u.F.xyz+u.R.xyz*e.x+u.Up.xyz*e.y);
  if(z<=0){ let k=crack(dir); if(k.w>.5){ return vec4f(k.rgb,1); } let v=view(u.cam.xyz,dir); if(v.w>.5){ return vec4f(v.rgb*u.tint.rgb*u.tint.w,1); } return vec4f(bare(dir),1); }
  let A=textureLoad(gAlb,c,0); let n=nr(c);
  if(A.w<.002){ let R=textureLoad(mir,c,0); if(R.w>.5){ return vec4f(R.rgb*A.rgb,1); } let d=reflect(dir,n); let v=view(u.cam.xyz-2*dot(u.cam.xyz-posAt(c,z),n)*n,d); return vec4f(select(bare(d),v.rgb*u.tint.rgb*u.tint.w,v.w>.5)*A.rgb,1); } // a mirror; where it shows a window, the view from it
  let g=textureLoad(gDet,c,0).xy*2-1; let r=f32(textureLoad(gId,c,0).r>>24u)/255; var nd=n; var L=1.; if(dot(g,g)>.0001){ let B=side(n); nd=normalize(B*g+n*sqrt(max(1-dot(g,g),.04))); L=leaned(posAt(c,z),n,nd); } let em=textureLoad(gEmi,c,0); let m=clamp(em.w*2-1,0,1); let F0=mix(vec3f(.08*select(.5,em.w/.9,em.w<.499)),A.rgb,m); let nv=clamp(-dot(dir,nd),0,1); let t=r*vec4f(-1,-.0275,-.572,.022)+vec4f(1,.0425,1.04,-.04); let k=min(t.x*t.x,exp2(-9.28*nv))*t.x+t.y; let ab=vec2f(-1.04,1.04)*k+t.zw; let F=F0*ab.x+ab.y;
  let D=textureLoad(iD,c,0).rgb*L; let S=mix(textureLoad(iS,c,0).rgb*mix(1.,L,smoothstep(.1,.5,A.w)),D,clamp((r-A.w)*1.5,0,1)); return vec4f((A.rgb+${r.lift})*(1-m)*(1-F)*D+S*F+em.rgb*em.rgb*32,1); }`;

export const TAA = (r) => `${COMMON('read', r)}${GB(r)}
@group(1) @binding(3) var cur:texture_2d<f32>;
@group(1) @binding(4) var his:texture_2d<f32>;
${FULL}
fn sharp(uv:vec2f)->vec4f{ let sz=vec2f(textureDimensions(his)); let s=uv*sz; let c=floor(s-.5)+.5; let f=s-c; let w0=f*(-.5+f*(1-.5*f)); let w1=1+f*f*(-2.5+1.5*f); let w2=f*(.5+f*(2-1.5*f)); let w3=f*f*(-.5+.5*f); let w=w1+w2; let a=(c-1)/sz; let b=(c+w2/w)/sz; let d=(c+2)/sz;
  let m=textureSampleLevel(his,smp,b,0.); let q=m*w.x*w.y+textureSampleLevel(his,smp,vec2f(b.x,a.y),0.)*w.x*w0.y+textureSampleLevel(his,smp,vec2f(a.x,b.y),0.)*w0.x*w.y+textureSampleLevel(his,smp,vec2f(d.x,b.y),0.)*w3.x*w.y+textureSampleLevel(his,smp,vec2f(b.x,d.y),0.)*w.x*w3.y; let t=w.x*w.y+w.x*w0.y+w0.x*w.y+w3.x*w.y+w.x*w3.y; return vec4f(max(q.rgb/t,vec3f(0)),m.w); }
${FINE}
fn tm(c:vec3f)->vec3f{ return c/(1+max(c.x,max(c.y,c.z))); } fn it(c:vec3f)->vec3f{ return c/max(1-max(c.x,max(c.y,c.z)),1e-3); }
@fragment fn fs(@builtin(position) q:vec4f)->@location(0) vec4f { let os=vec2f(textureDimensions(his)); let uv0=q.xy/os; let rp=uv0*u.res.xy+vec2f(u.res.z,-u.res.w)*.5*u.res.xy; let lim=vec2i(u.res.xy)-1; let c=clamp(vec2i(floor(rp)),vec2i(0),lim); let dd=(vec2f(c)+.5-rp)*os/u.res.xy; let conf=max(exp(-1.4*dot(dd,dd)),.03);
  let x=tm(textureLoad(cur,c,0).rgb); var a=x; var b=x; var mx=vec3f(0); var mw=0.; var z=textureLoad(gDep,c,0); const NB=array<vec2i,9>(vec2i(0,0),vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1),vec2i(1,1),vec2i(-1,-1),vec2i(1,-1),vec2i(-1,1)); for(var i=0;i<${r.nb};i++){ let k=clamp(c+NB[i],vec2i(0),lim); let s=tm(textureLoad(cur,k,0).rgb); let e=(vec2f(k)+.5-rp); let w=exp(-2.2*dot(e,e)); mx+=s*w; mw+=w; a=min(a,s); b=max(b,s); z=max(z,textureLoad(gDep,k,0)); }
  let soft=mx/mw; let e=vec2f(uv0.x,1-uv0.y)*2-1; let w=select(40.,u.o.x/z,z>0); let p=u.cam.xyz+(u.F.xyz+u.R.xyz*e.x+u.Up.xyz*e.y)*w; let h=u.pvp*vec4f(p,1); let uv=vec2f(h.x,-h.y)/h.w*.5+.5; if(any(uv<vec2f(0))||any(uv>vec2f(1))||u.a.x<2){ return vec4f(it(soft),.3); }
  let H=sharp(uv); let still=u.pcam.w; let wd=(b-a)*.25; a-=wd; b+=wd; let y=mix(clamp(tm(H.rgb),a,b),tm(H.rgb),still); let n=min(H.w,select(12.,64.,still>.5))+conf; let s=select(soft,x,conf>.5); begin(i32(q.x),i32(q.y),u.a.x%1024); return vec4f(fine(it(mix(y,s,clamp(conf/n,select(.05,.004,still>.5)*conf,1.))),rnd().x),n); }`;

// the glow round bright things: the picture made smaller and smaller, then put together again from the smallest up. One texture in, one a half the size out
export const GLOW = `@group(0) @binding(0) var t:texture_2d<f32>;
@group(0) @binding(1) var s:sampler;
@group(0) @binding(2) var<uniform> u:vec4f; // the brightest that counts, share of the wider glow
@group(0) @binding(3) var b:texture_2d<f32>;
${FULL}
fn lum(c:vec3f)->f32{ return dot(c,vec3f(.2126,.7152,.0722)); }
fn four(p:vec2f,o:vec2f)->vec3f{ return (textureSampleLevel(t,s,p+o*vec2f(1,1),0.).rgb+textureSampleLevel(t,s,p+o*vec2f(-1,1),0.).rgb+textureSampleLevel(t,s,p+o*vec2f(1,-1),0.).rgb+textureSampleLevel(t,s,p+o*vec2f(-1,-1),0.).rgb)*.25; }
@fragment fn first(@builtin(position) q:vec4f)->@location(0) vec4f { let z=1/vec2f(textureDimensions(t)); let p=q.xy*4*z; var c=vec3f(0); var w=0.; for(var i=0;i<4;i++){ let x=min(textureSampleLevel(t,s,p+(vec2f(f32(i&1),f32(i>>1))-.5)*2*z,0.).rgb,vec3f(u.x)); let k=1/(1+lum(x)*4/u.x); c+=x*k; w+=k; } return vec4f(c/w,1); }
@fragment fn down(@builtin(position) q:vec4f)->@location(0) vec4f { let z=1/vec2f(textureDimensions(t)); let p=q.xy*2*z; return vec4f(four(p,z)*.6+four(p,z*2)*.4,1); }
@fragment fn up(@builtin(position) q:vec4f)->@location(0) vec4f { let z=1/vec2f(textureDimensions(t)); let p=q.xy*.5*z; return vec4f(mix(textureLoad(b,vec2i(q.xy),0).rgb,four(p,z*.75),u.y),1); }`;

export const SHOW = `${U}
@group(0) @binding(0) var<uniform> u:Un;
@group(0) @binding(1) var t:texture_2d<f32>;
@group(0) @binding(2) var smp:sampler;
@group(0) @binding(3) var gl:texture_2d<f32>;
@group(0) @binding(4) var wide:texture_2d<f32>;
@group(0) @binding(5) var ids:texture_2d<u32>;
${FULL}
fn picked(p:vec2f)->f32{ return f32((textureLoad(ids,clamp(vec2i(floor(p)),vec2i(0),vec2i(u.res.xy)-1),0).r>>16u)&1u); }
fn tm(c:vec3f)->vec3f{ return c/(1+c); }
fn ct(x:vec3f)->vec3f{ let a=x*x; let b=a*a; return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232; }
@fragment fn fs(@builtin(position) q:vec4f)->@location(0) vec4f { let at=vec2i(q.xy); let lim=vec2i(textureDimensions(t))-1; let K=u.k.z*u.wb.rgb; let e=tm(textureLoad(t,at,0).rgb*K); let c1=tm(textureLoad(t,clamp(at+vec2i(1,0),vec2i(0),lim),0).rgb*K); let c2=tm(textureLoad(t,clamp(at-vec2i(1,0),vec2i(0),lim),0).rgb*K); let c3=tm(textureLoad(t,clamp(at+vec2i(0,1),vec2i(0),lim),0).rgb*K); let c4=tm(textureLoad(t,clamp(at-vec2i(0,1),vec2i(0),lim),0).rgb*K);
  let mn=min(e,min(min(c1,c2),min(c3,c4))); let mx=max(e,max(max(c1,c2),max(c3,c4))); let am=sqrt(clamp(min(mn,1-mx)/max(mx,vec3f(1e-4)),vec3f(0),vec3f(1))); let w=-am.g*u.sunC.w; let y=clamp((e+(c1+c2+c3+c4)*w)/(1+4*w),mn*.9,min(mx*1.08,vec3f(.999))); var c=y/(1-y);
  // a camera: light spills a little round what is bright, and things stand out from what is round them
  let F=u.F.w; let uv=q.xy/vec2f(textureDimensions(t)); if(F>0){ let k=vec3f(.2126,.7152,.0722); let W=dot(textureSampleLevel(wide,smp,uv,0.).rgb*K,k); c*=mix(1.,clamp(pow((dot(c,k)+.02)/(W+.02),.1),.86,1.14),F); c=mix(c,textureSampleLevel(gl,smp,uv,0.).rgb*K,.035*F); }
  let rods=u.pR.w/(1+.7*dot(c,vec3f(.2126,.7152,.0722))); c=mix(c,vec3f(.84,.98,1.2)*dot(c,vec3f(.08,.5,.42)),.72*rods); // eyes used to the dark see hardly any colour
  c=mat3x3f(.6274,.0691,.0164,.3293,.9195,.088,.0433,.0113,.8956)*c; c=mat3x3f(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859)*c;
  c=clamp((log2(max(c,vec3f(1e-10)))+12.47393)/16.5,vec3f(0),vec3f(1)); c=ct(c); if(u.k.w>0){ c=(c-.4)*(1+u.k.w)+.4; }
  c=mat3x3f(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405)*c; c=pow(max(c,vec3f(0)),vec3f(2.2)); c=clamp(mat3x3f(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187)*c,vec3f(0),vec3f(1));
  c=select(1.055*pow(c,vec3f(1/2.4))-.055,c*12.92,c<=vec3f(.0031308)); let g=fract(sin(dot(q.xy+u.a.x%64*vec2f(5.3,9.7),vec2f(12.99,78.23)))*43758.5)+fract(sin(dot(q.xy+u.a.x%64*vec2f(3.1,7.9),vec2f(39.35,11.14)))*24634.6)-1;
  // light places as bright as on a photo and dark ones as cool (measured on three rooms: the rest was right), a trace of grain, corners a little darker
  if(F>0){ c=mix(c,clamp(c+1.5*c*c*(1-c)*(c-.42),vec3f(0),vec3f(1)),F); c*=mix(vec3f(1),vec3f(.945,.995,1.075),F*max(0.,1-dot(c,vec3f(.2126,.7152,.0722))/.42)); let v=(uv-.5)*vec2f(1.05,1); let r=dot(v,v)*2; c*=1-.13*r*r*F; }
  if(u.ed.x>0){ let z=u.res.xy/vec2f(textureDimensions(t)); let p=q.xy*z+vec2f(u.res.z,-u.res.w)*.5*u.res.xy; var m=0.; for(var i=0;i<12;i++){ let f=f32(i)*.5236; m+=picked(p+vec2f(cos(f),sin(f))*u.ed.z*z)/12; } c=mix(c,vec3f(.14,.42,.99),select(smoothstep(0.,.3,m),.8*(1-smoothstep(.7,1.,m))+.05,picked(p)>.5)*u.ed.x); } // a line just outside the edge, and the thing itself a trace bluer
  return vec4f(c+g*mix(.5/255,.011*(1-.6*dot(c,vec3f(.33))),F),1); }`;
