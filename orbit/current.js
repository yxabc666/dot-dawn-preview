/*
MIT License

Copyright (c) 2017 Pavel Dobryakov

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

(() => {
  "use strict";
  const MAX_SPLATS = 6;
  const REVISION = "1.0.0";
  const elements = new WeakMap();
  const scopes = new WeakMap();
  const modeText = {webgl:"动效开启",fallback:"动效开启",static:"静态模式",off:"动效关闭"};
  const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
  const bounded = (value,base,min,max) => Number.isFinite(value) ? clamp(value,min,max) : base;
  function color(value,fallback) {
    const hex = typeof value==="string" && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
    return {hex,rgb:[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)};
  }

  // Splat, advection and pressure passes adapted from Pavel Dobryakov's MIT
  // https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
  // License: PavelDobryakov-MIT.txt
  function fluid(canvas, field, config, coarse) {
    const gl = canvas.getContext("webgl2", {
      alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power"
    });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
    const linear = Boolean(gl.getExtension("OES_texture_float_linear"));
    const programs = [];
    const vertex = `#version 300 es
      out vec2 uv;
      void main() {
        vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
        uv = p;
        gl_Position = vec4(p*2.0-1.0,0.0,1.0);
      }
    `;
    const preamble = `#version 300 es
      precision highp float;
      precision highp sampler2D;
      in vec2 uv;
      out vec4 pixel;
      uniform sampler2D a, b;
      uniform vec2 cell;
      #define L (uv-vec2(cell.x,0.0))
      #define R (uv+vec2(cell.x,0.0))
      #define B (uv-vec2(0.0,cell.y))
      #define T (uv+vec2(0.0,cell.y))
    `;
    const sample = linear
      ? "vec4 smoothSample(sampler2D tex, vec2 p) { return texture(tex,p); }"
      : `
        vec4 smoothSample(sampler2D tex, vec2 p) {
          vec2 size = vec2(textureSize(tex,0)), pos = p*size-.5;
          vec2 f = fract(pos), q = (floor(pos)+.5)/size, d = 1.0/size;
          return mix(mix(texture(tex,q),texture(tex,q+vec2(d.x,0)),f.x),
            mix(texture(tex,q+vec2(0,d.y)),texture(tex,q+d),f.x),f.y);
        }
      `;
    function shader(type, text) {
      const result = gl.createShader(type);
      gl.shaderSource(result, text);
      gl.compileShader(result);
      if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
        const reason = gl.getShaderInfoLog(result);
        gl.deleteShader(result);
        throw new Error(reason);
      }
      return result;
    }
    const quad = shader(gl.VERTEX_SHADER, vertex);
    function program(fragment) {
      const stage = shader(gl.FRAGMENT_SHADER, preamble + sample + fragment);
      const result = gl.createProgram();
      gl.attachShader(result, quad);
      gl.attachShader(result, stage);
      gl.linkProgram(result);
      gl.deleteShader(stage);
      if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
      const uniforms = {};
      for (let i = 0; i < gl.getProgramParameter(result, gl.ACTIVE_UNIFORMS); i++) {
        const uniform = gl.getActiveUniform(result,i).name;
        uniforms[uniform.replace("[0]","")] = gl.getUniformLocation(result,uniform);
      }
      programs.push(result);
      return { id:result, u:uniforms };
    }

    const transport = program(`
      uniform float dt, clock, aspect, isDye, decay;
      uniform int count;
      uniform vec4 stamps[6], impulses[6];
      void main() {
        vec2 r = uv*vec2(aspect,1.0);
        vec2 speed = smoothSample(a,uv).xy;
        vec2 breeze = vec2(7.0*sin(r.y*7.0+clock*.65)+10.0, 8.0*cos(r.x*5.0+clock*.54));
        vec4 payload = smoothSample(b,uv-dt*(speed+breeze)*cell);
        payload /= 1.0 + dt*mix(.8,decay,isDye);
        for (int i=0; i<6; ++i) {
          if (i>=count) break;
          vec2 p = (uv-stamps[i].xy)*vec2(aspect,1.0);
          float radius = stamps[i].z;
          float amount = stamps[i].w;
          vec4 impulse = impulses[i];
          float splat = exp(-dot(p,p)/radius);
          if (isDye>.5) {
            payload.xy += impulse.zw * amount * splat;
          } else {
            vec2 rotation = vec2(-p.y,p.x)*sqrt(1.0/radius);
            payload.xy += (impulse.xy+rotation*24.0*amount)*splat;
          }
        }
        pixel = vec4(clamp(payload.xy,vec2(-180.0),vec2(mix(180.0,5.0,isDye))),0,1);
      }
    `);
    const derivatives = program(`
      void main() {
        vec2 c=texture(a,uv).xy, l=texture(a,L).xy, r=texture(a,R).xy;
        vec2 t=texture(a,T).xy, g=texture(a,B).xy;
        float divergence=.5*((R.x>1.0?-c.x:r.x)-(L.x<0.0?-c.x:l.x)
          +(T.y>1.0?-c.y:t.y)-(B.y<0.0?-c.y:g.y));
        pixel=vec4(.5*(r.y-l.y-t.x+g.x), divergence,0,1);
      }
    `);
    const curl = program(`
      uniform float dt;
      void main() {
        vec2 force=.5*vec2(abs(texture(b,T).x)-abs(texture(b,B).x),
                           abs(texture(b,R).x)-abs(texture(b,L).x));
        force *= 29.0 * texture(b,uv).x / (length(force)+.0001);
        force.y *= -1.0;
        pixel = vec4(clamp(texture(a,uv).xy+dt*force,-180.0,180.0),0,1);
      }
    `);
    const jacobi = program(`
      uniform float relax;
      void main() {
        float neighbors = texture(a,L).x+texture(a,R).x+texture(a,T).x+texture(a,B).x;
        pixel=vec4((neighbors*relax-texture(b,uv).y)*.25,0,0,1);
      }
    `);
    const gradient = program(`
      void main() {
        vec2 slope=vec2(texture(b,R).x-texture(b,L).x,texture(b,T).x-texture(b,B).x);
        pixel=vec4(texture(a,uv).xy-slope,0,1);
      }
    `);
    const display = program(`
      uniform float clock, aspect, scroll, brightness, gridStrength;
      uniform vec3 warmColor, coldColor, baseColor;
      uniform vec2 resolution;
      float hash(vec2 p) {
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
      }
      float stream(vec2 p, float t, float direction) {
        float wave=p.y+.092*sin(p.x*4.1+t*.94)+.043*sin(p.x*8.8-t*.79);
        float detail=noise(vec2(p.x*5.4-direction*t*.92,wave*7.+t*.37));
        wave+=.136*(detail-.5);
        float threads=pow(.5+.5*sin(wave*121.0+detail*14.0+t*direction*2.0),10.);
        float silk=pow(.5+.5*sin(wave*177.0-detail*8.0-t*1.1),12.);
        float spine=exp(-abs(wave)*16.0), skirt=exp(-abs(wave)*5.5);
        return (skirt*.19 + spine*(.13+.64*threads+.19*silk))*(.48+.52*detail);
      }
      void main() {
        vec2 wake=clamp(smoothSample(b,uv).xy,-130.0,130.0)*cell*.092;
        vec2 p=(uv-wake-.5)*vec2(aspect,1.0);
        float t=clock*1.1;
        // Refract the current through two moving layers of surface detail.
        vec2 sw=vec2(noise(p*3.7 + vec2(t*.58,.27*t)),noise(4.6*p-vec2(t*.43,t*.65)))-.5;
        p+=.073*sw + .010*sin(p.yx*12.+sw*4.+t*.76);
        float bank=.16*sin(scroll*.88);
        float warm=stream(vec2(p.x,p.y+.22-p.x*.30+bank),t,1.);
        float cold=stream(vec2(-p.x,p.y+.03-p.x*.45-bank),t+.8,-1.);
        float lower=stream(vec2(p.x,p.y+.24-p.x*.21-bank),t+2.2,-1.);
        warm*=.42+.96*smoothstep(.18,.56,uv.x)*(1.-smoothstep(.63,.92,uv.x));
        cold*=.22+1.02*smoothstep(.42,.95,uv.x);
        lower*=.27+.48*smoothstep(.38,.92,uv.x);
        float haze=noise(p*3.3+vec2(t*.37, -t*.21));
        vec2 dye=max(vec2(0), smoothSample(a,uv).xy);
        vec2 depth=clamp(1.0-exp(-dye*.98),0.0,1.0);
        vec2 light=clamp(1.0-exp(-dye*1.27),0.0,1.0);
        vec3 ember=warmColor, ice=coldColor;
        vec3 color=vec3(0);
        color+=ember*(warm*.94 + haze*.037);
        color+=ice*(cold*.9 + lower*.48 + (1.0-haze)*.035);
        color+=ember*(depth.x*.34 + pow(light.x,3.8)*.36);
        color+=ice*(depth.y*.34 + pow(light.y,3.8)*.35);
        float rim=length(depth-smoothSample(a,uv+vec2(.004,-.004)).xy/(1.0+smoothSample(a,uv+vec2(.004,-.004)).xy));
        color+=vec3(.15,.24,.27)*min(rim,.33);
        float crest=length(vec2(dFdx(dot(depth,vec2(1))),dFdy(dot(depth,vec2(1)))))*resolution.y;
        color+=mix(ember,ice,smoothstep(.36,.75,uv.x))*.045*exp(-3.0*abs(p.y-.18*sin(p.x*3.+t)));
        color+=mix(ember,ice,depth.y/(.01+depth.x+depth.y))*smoothstep(6.,64.,crest)*.24;
        color+=vec3(.14,.17,.19)*smoothstep(15.,85.,crest);
        vec2 grid=abs(fract(gl_FragCoord.xy/max(resolution.y*.081,1.0)+.5)-.5);
        color+=gridStrength*vec3(.035,.045,.055)*(1.0-smoothstep(.004,.023,min(grid.x,grid.y)));
        color*=.90+.1*(1.0-smoothstep(.18,.88,length(uv-.5)));
        pixel=vec4(min(baseColor + color*brightness,vec3(.88,.86,.90)),1.0);
      }
    `);
    gl.deleteShader(quad);
    gl.disable(gl.BLEND);
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);

    let until=0, width=0, height=0, aspect=1;
    let velocity, dye, pressure, derivativesBuffer, targets=[];
    let frameCell=[1,1];
    const stampData=new Float32Array(MAX_SPLATS*4);
    const impulseData=new Float32Array(MAX_SPLATS*4);

    function target(w,h) {
      const texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,texture);
      const filter=linear?gl.LINEAR:gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);
      const fbo=gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error("Fluid framebuffer is unavailable");
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const result={texture,fbo,w,h};
      targets.push(result);
      return result;
    }

    function resize() {
      const rect=field.getBoundingClientRect();
      const scale=Math.min(coarse.matches ? .79 : .92,config.resolution/rect.width,(config.resolution*2/3)/rect.height);
      width=Math.max(1,Math.round(rect.width*scale));
      height=Math.max(1,Math.round(rect.height*scale));
      if (canvas.width===width && canvas.height===height && velocity) return;
      canvas.width=width;
      canvas.height=height;
      aspect=width/height;
      for (const old of targets) {
        gl.deleteTexture(old.texture);
        gl.deleteFramebuffer(old.fbo);
      }
      targets=[];
      const short=Math.round((coarse.matches ? 69 : 100)*config.quality);
      const w=Math.max(4,Math.min(320,Math.round(short*Math.max(1,aspect))));
      const h=Math.max(4,Math.min(320,Math.round(short*Math.max(1,1/aspect))));
      frameCell=[1/w,1/h];
      velocity=[target(w,h),target(w,h)];
      pressure=[target(w,h),target(w,h)];
      derivativesBuffer=target(w,h);
      const scaleDye=coarse.matches?1.7:2.15;
      dye=[target(Math.round(w*scaleDye),Math.round(h*scaleDye)),target(Math.round(w*scaleDye),Math.round(h*scaleDye))];
    }

    function prepare(pass, into, a, b) {
      gl.useProgram(pass.id);
      gl.bindFramebuffer(gl.FRAMEBUFFER,into?.fbo ?? null);
      gl.viewport(0,0,into?.w ?? width,into?.h ?? height);
      const u=pass.u;
      gl.uniform2fv(u.cell,frameCell);
      if (a) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D,a.texture);
        gl.uniform1i(u.a,0);
      }
      if (b) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D,b.texture);
        gl.uniform1i(u.b,1);
      }
      return u;
    }
    function run(pass, into, a, b) {
      prepare(pass,into,a,b);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    function advect(buffers, flow, dt, clock, count, isDye) {
      const u=prepare(transport,buffers[1],flow,buffers[0]);
      gl.uniform1f(u.dt,dt);
      gl.uniform1f(u.clock,clock);
      gl.uniform1f(u.decay,config.decay);
      gl.uniform1f(u.aspect,aspect);
      gl.uniform1f(u.isDye,isDye);
      gl.uniform1i(u.count,count);
      gl.uniform4fv(u.stamps,stampData);
      gl.uniform4fv(u.impulses,impulseData);
      gl.drawArrays(gl.TRIANGLES,0,3);
      buffers.reverse();
    }
    function draw(dt, now, offset, marks) {
      resize();
      if (dt>0 && (marks.length || now<until)) {
        if(marks.length)until=now+4.5;
        for(let i=0;i<marks.length;i++) {
          const {x,y,dx,dy,amount,color}=marks[i];
          stampData.set([x,y,(coarse.matches ? .0026 : .00145)*(.55+amount*.78),amount],i*4);
          impulseData.set([dx*1900*config.pointerStrength,dy*1900*config.pointerStrength,
            1.27*(1-color)*config.pointerStrength,1.31*color*config.pointerStrength],i*4);
        }
        advect(velocity,velocity[0],dt,now,marks.length,0);
        run(derivatives,derivativesBuffer,velocity[0]);
        const u=prepare(curl,velocity[1],velocity[0],derivativesBuffer);
        gl.uniform1f(u.dt,dt);
        gl.drawArrays(gl.TRIANGLES,0,3);
        velocity.reverse();
        for(let i=0;i<5;i++) {
          const pressureUniforms=prepare(jacobi,pressure[1],pressure[0],derivativesBuffer);
          gl.uniform1f(pressureUniforms.relax,i===0 ? .72 : 1);
          gl.drawArrays(gl.TRIANGLES,0,3);
          pressure.reverse();
        }
        run(gradient,velocity[1],velocity[0],pressure[0]);
        velocity.reverse();
        advect(dye,velocity[0],dt,now,marks.length,1);
      }
      if(until && now>=until){clear();until=0;}
      const u=prepare(display,null,dye[0],velocity[0]);
      gl.uniform1f(u.clock,now);
      gl.uniform1f(u.aspect,aspect);
      gl.uniform1f(u.scroll,offset);
      gl.uniform1f(u.brightness,config.brightness);
      gl.uniform1f(u.gridStrength,config.gridStrength);
      gl.uniform3fv(u.baseColor,config.base.rgb);
      gl.uniform3fv(u.warmColor,config.warm.rgb);
      gl.uniform3fv(u.coldColor,config.cool.rgb);
      gl.uniform2f(u.resolution,width,height);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    function clear() {
      gl.clearColor(0,0,0,0);
      for (const item of targets) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,item.fbo);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    function destroy() {
      for (const {texture,fbo} of targets) {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(texture);
      }
      targets=[];
      for (const p of programs) gl.deleteProgram(p);
      gl.deleteVertexArray(vao);
    }
    return {draw,clear,destroy};
  }

  function fallbackWake(layer, field, config) {
    const ink = layer.getContext("2d");
    if (!ink) return null;
    let wake = [];
    return {
      clear() {
        wake = [];
        ink.clearRect(0, 0, layer.width, layer.height);
      },
      draw(dt, clock, marks) {
        const w = Math.round(field.clientWidth*.65), h = Math.round(field.clientHeight*.65);
        if (layer.width!==w || layer.height!==h) {
          layer.width=w;
          layer.height=h;
          wake=[];
        }
        for (const mark of marks) wake.push({...mark,age:0});
        ink.clearRect(0,0,w,h);
        // Even with WebGL disabled, the two banks keep moving.
        ink.shadowBlur=0;
        for(let side of [-1,1]){
          const c=side<0?'255,98,51':'30,198,255';
          for(let k=0;k<8;k++){
            ink.beginPath();
            for(let i=0;i<=80;i++){
              const x=i/80, phase=clock*side*.98+k*.146;
              const y=.36+side*(x-.5)*.45+.15*Math.sin(x*6+phase)+.065*Math.cos(x*12-phase*1.34)+.024*Math.sin(x*23+phase*1.87);
              ink.lineTo(x*w,y*h);
            }
            ink.lineWidth=k<3?h*(.27-k*.08):k===4?2:4;
            ink.strokeStyle='rgba('+c+','+(k<3?.055:k===4?.38:.15)+')';ink.stroke();
          }
        }
        if(wake.length>72)wake=wake.slice(-72);
        ink.lineCap="round";
        ink.globalCompositeOperation="lighter";
        for (const p of wake) {
          p.age += dt;
          const life=2.25/config.decay;
          const fade = Math.max(0,1-p.age/life);
          const bend = Math.sin(clock*2+p.y*17)*p.age;
          const x=(p.x+p.dx*p.age*2.8+bend*.023)*w;
          const y=(1-p.y-p.dy*p.age*2.8-.035*p.age)*h;
          const endX=x-p.dx*w*1.7+18*bend;
          const endY=y+p.dy*h*1.7+22*bend;
          const rgb=(p.color>.55?config.cool:config.warm).rgb.map(n=>Math.round(n*255)).join(",");
          const color=ink.createLinearGradient(endX,endY,x,y);
          color.addColorStop(0,"transparent");
          color.addColorStop(1,"rgba("+rgb+","+Math.min(1,fade*.30*config.pointerStrength*config.brightness)+")");
          ink.strokeStyle=color;
          ink.lineWidth=(4+22*p.amount)*(1+p.age*.55);
          ink.shadowColor="rgba("+rgb+","+Math.min(1,fade*.55*config.brightness)+")";
          ink.shadowBlur=13;
          ink.beginPath();
          ink.moveTo(endX,endY);
          ink.quadraticCurveTo(x, endY+9*bend, x, y);
          ink.stroke();
        }
        wake=wake.filter(p=>p.age<2.25/config.decay);
      }
    };
  }



  window.mountDawn=function(layer,toggle){
    const make=(name,cls)=>{
      const el=document.createElement(name);el.className=cls;layer.append(el);return el;
    };
    const canvas=make("canvas","fx-gl"), ink=make("canvas","fx-ink");
    const halo=make("div","fx-halo");
    const html=document.documentElement;
    const coarse=matchMedia("(pointer:coarse)"),reduce=matchMedia("(prefers-reduced-motion: reduce)");
    const config={
      base:color("#040812"),warm:color("#ff5525"),cool:color("#119bff"),
      brightness:1.08,speed:.86,decay:2.15,quality:1.0,resolution:1440,
      pointerStrength:1.32,gridStrength:0
    };
    const key="dot-field-mode";
    let pref;
    try{pref=localStorage.getItem(key)}catch{}
    // A deliberate preview carries across sections only in this tab.
    const demo=location.pathname.endsWith('/motion')||location.pathname.endsWith('/motion.html');
    const sessionKey='dot-orbit-preview'
    let preview=demo
    try{
      const reload=performance.getEntriesByType('navigation')[0]?.type==='reload'
      if(demo&&(!reload||!sessionStorage.getItem(sessionKey)))sessionStorage.setItem(sessionKey,'on')
      preview=sessionStorage.getItem(sessionKey)==='on'
    }catch{}
    let enabled=preview||pref!=='off', allowMotion=preview;
    let gpu=null,cpu=null,renderer=null,lost=false,failed=false,paused=false,leaving=false;
    let raf=0,last=0,time=1.68,offset=0,previous=null,rest=2,knocks=[],mode="still";
    let lastScroll=scrollY;
    const live=()=>mode==="live";
    function clear(){
      knocks=[];previous=null;rest=2;halo.style.opacity="0";
      document.querySelectorAll('.wake-ring').forEach(x=>x.remove());
    }
    function choose(){
      if(!lost&&!failed&&!gpu){
        try{gpu=fluid(canvas,layer,config,coarse)}catch(e){console.warn('水流切换到 Canvas',e.message)}
        failed=!gpu;
      }
      if(!gpu&&!cpu)cpu=fallbackWake(ink,layer,config);
      renderer=gpu||cpu;
      layer.dataset.mode=gpu?'webgl':cpu?'fallback':'static';
      html.dataset.dawnEngine=gpu?'webgl':cpu?'canvas2d':'css';
    }
    function sync(){
      cancelAnimationFrame(raf);raf=0;last=0;clear();
      const active=enabled&&(!reduce.matches||allowMotion);
      if(active)choose();
      mode=!enabled?'off':!active||!renderer?'still':paused||leaving||document.hidden?'paused':'live';
      html.dataset.dawnMotion=layer.dataset.shader=toggle.dataset.shader=mode;
      layer.dataset.engine=toggle.dataset.engine=html.dataset.dawnEngine||'css';
      layer.dataset.paused=String(!live());
      if(!active){layer.dataset.mode=enabled?'static':'off';gpu?.clear();cpu?.clear()}
      toggle.setAttribute('aria-pressed',String(active&&!!renderer));
      toggle.querySelector('span').textContent=({off:'开启动效',still:'开启动效',paused:'暂停',live:'动效开启'})[mode];
      toggle.setAttribute('aria-label',live()?'关闭水流与动效':'开启水流与动效');
      toggle.title=mode==='still'?'跟随系统减少动态。点击可在本次阅读中开启水流':live()?'点击关闭动效':'点击开启动效';
      if(live())raf=requestAnimationFrame(tick);
    }
    function tick(now){
      if(!live())return;
      const elapsed=last?now-last:17;
      if(!last||elapsed>=(scrollY>innerHeight && rest>.6?75:coarse.matches?28:13)){
        const dt=Math.min(.055,elapsed/1000);
        last=now;time+=dt*config.speed;rest+=dt;
        if(rest<.9)halo.style.opacity=String(.87*Math.pow(Math.max(0,1-rest/.82),1.45));
        offset+=(scrollY/720-offset)*Math.min(1,dt*5);
        const marks=knocks.splice(0,MAX_SPLATS);
        try{
          if(renderer===gpu)gpu.draw(dt,time,offset,marks);
          else cpu.draw(dt,time,marks);
        }catch(e){
          console.warn('水流绘制回退',e.message);
          if(renderer===gpu){gpu?.destroy();gpu=null;failed=true}
          else enabled=false;
          sync();return;
        }
      }
      raf=requestAnimationFrame(tick);
    }
    function input(e){
      if(!live()||e.target.closest?.('#press-toggle,input,dialog'))return;
      const touch=e.pointerType==='touch',press=e.type==='pointerdown';
      const x=e.clientX/innerWidth,y=1-e.clientY/innerHeight;
      if(press||!previous||previous.id!==e.pointerId||e.timeStamp-previous.t>175)previous={x,y};
      const dx=x-previous.x,dy=y-previous.y;
      const d=Math.hypot(dx*innerWidth,dy*innerHeight);
      if(d<1.6&&!press&&previous.t!=null)return;
      if(press&&!e.target.closest?.("button,a,summary")){
        const ring=document.createElement('span');ring.className='wake-ring';
        ring.style.left=e.clientX+'px';ring.style.top=e.clientY+'px';
        document.body.append(ring);ring.addEventListener('animationend',()=>ring.remove(),{once:true});
      }
      const n=Math.min(MAX_SPLATS,Math.max(1,Math.ceil(d/29)));
      for(let j=1;j<=n;j++){
        const u=previous.x+dx*j/n;
        knocks.push({x:u,y:previous.y+dy*j/n,
          dx:clamp(dx/n,-.049,.049),dy:clamp(dy/n,-.049,.049),
          amount:press?1.12:Math.min(.95,.29+d/124),
          color:clamp((u-.23)*1.86,.035,.98)});
      }
      if(knocks.length>MAX_SPLATS)knocks=knocks.slice(-MAX_SPLATS);
      halo.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)';
      halo.style.color=x<.5?'#ff8656':'#6bf6ff';rest=0;
      previous={x,y,id:e.pointerId,t:e.timeStamp};
    }
    toggle.addEventListener('click',()=>{
      enabled=!live();allowMotion=enabled;
      try{sessionStorage.setItem(sessionKey,enabled?'on':'off')}catch{}
      if(!reduce.matches||!enabled){
        pref=enabled?'on':'off';
        try{localStorage.setItem(key,pref)}catch{}
      }
      sync();
    });
    reduce.addEventListener('change',()=>{try{sessionStorage.removeItem(sessionKey)}catch{}allowMotion=false;enabled=pref!=='off';sync()});
    document.addEventListener('visibilitychange',sync);
    addEventListener('pagehide',()=>{leaving=true;sync()});
    addEventListener('pageshow',()=>{if(leaving){leaving=false;sync()}});
    addEventListener('pointermove',input,{passive:true});
    addEventListener('pointerdown',input,{passive:true});
    for(const type of ['pointercancel','blur','resize','pointerup'])addEventListener(type,()=>{previous=null},{passive:true});
    html.addEventListener('pointerleave',()=>{previous=null});
    addEventListener('scroll',()=>{
      const dy=scrollY-lastScroll;lastScroll=scrollY;
      if(!live()||Math.abs(dy)<2||knocks.length>2)return;
      const side=dy>0?.97:.03;
      knocks.push({x:side,y:.34+.22*Math.sin(time*1.5),dx:(.5-side)*.011,dy:clamp(dy/2800,-.032,.032),amount:.23,color:side});
    },{passive:true});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gpu=null;lost=true;sync()});
    canvas.addEventListener('webglcontextrestored',()=>{lost=failed=false;sync()});
    sync();
    return {pause(value){paused=value;sync()}};
  };
})();
