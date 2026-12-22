'use strict';

// Shared by the browser player and the optional command-line MP4 exporter.
// Keep one scene per portrait. The texture and particles are prepared once.
function createPortrait(ctx, fx, makeCanvas, Path2D, font = 'monospace') {
  const W = 300, H = 183;
  let width, height, density, time, clock, zoom, dx, dy, lastPose;
  const surface = (w, h) => makeCanvas(Math.floor(w), Math.floor(h)).getContext('2d');
  let seed=817;
  function random() {seed = Math.imul(1664525,seed)+1013904223>>>0;return seed/4294967296}
  const clamp = (x,l=0,h=1) => Math.min(h,Math.max(l,x));
  const smooth = x => (x=clamp(x),x*x*(3-2*x));
  const between = (lo,hi,x) => smooth((x-lo)/(hi-lo));
  const luminance = new Float32Array(W*H);
  const layers=[], motes=[], shine=[], sparks=[];
  const chars=' .:-=+*#%@';

  // Suppress the bright scenery above and beside the two silhouettes.
  function exposureMask(){
    const m=surface(W,H);
    m.fillStyle='white';m.filter='blur(3px)';
    m.fill(new Path2D('M35 185 L72 130 Q70 106 54 88 Q25 60 43 41 Q63 16 101 17 Q153 16 175 35 Q191 18 235 18 Q303 14 310 50 L310 186Z'));
    return m.getImageData(0,0,W,H).data;
  }
  function prepare(data) {
    const rows=data.replaceAll('\r','').split('\n');
    if(rows.length!==H || Math.max(...rows.map(s=>s.length))!==W)throw Error('Invalid character grid');
    const raw=rows.map(s=>s.padEnd(W)).join('');
    const tones=Array.from(raw,c=>Math.max(0,chars.indexOf(c)));
    const mask=exposureMask();
    const levels=[0,.17,.42,.76,.98,1.14,1.2,1.27,1.3,1.33];
    const atlas=surface(12*64,26);
    const texture=surface(8*W,18*H);
    const bank='.:;,-=+*xXoO%08#@&$?!^~|/1i';
    atlas.textAlign='center';atlas.textBaseline='middle';
    atlas.fillStyle='#fffcf9';atlas.strokeStyle='#fffcf9';
    atlas.font='bold 18px ' + font;
    for(let i=0;i<bank.length;i++){
      atlas.save();
      atlas.translate(i*12+6,13);
      atlas.scale(1.02,1.54);
      atlas.lineWidth=.85;
      atlas.strokeText(bank[i],0,0);atlas.fillText(bank[i],0,0);
      atlas.restore();
    }
    // Each position takes its tone from the uploaded text. Blend adjacent
    // levels to keep the fine contours intact at small display sizes.
    const groups=[' ', '..,:','::;i~ox','x+*Xo8','X8O8%#','=X8#%@&','%#@8$'];
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){
      const i=y*W+x, tone=tones[i];
      if(!tone)continue;
      let sum=0;
      for(let b=-2;b<=2;b++)for(let a=-3;a<=3;a++){
        sum+=(tones[clamp(y+b,0,H-1)*W+clamp(x+a,0,W-1)]-tone)*(4-Math.abs(a))*(3-Math.abs(b));
      }
      const value=clamp(tone + .86*sum/144,0,8.9);
      const low=Math.floor(value);
      const base=levels[low]+(levels[low+1]-levels[low])*(value-low);
      const side=between(0,19,x)*between(300,278,x+7);
      const fade=between(183,141,y);
      const subject=mask[i*4+3]/255;
      const edge=between(0,23,y)*fade*side;
      const background=.046*(.2+.8*random())*between(0,21,y)*between(0,40,x);
      const strength=base*(subject+background*(1-subject))*edge;
      if(strength<.009)continue;
      const set=groups[Math.min(6,tone)];
      const g=random()<.19 ? raw[i] : set[Math.floor(random()*set.length)];
      const brightness=luminance[i]=clamp(strength*(.88+.24*random()));
      texture.globalAlpha=brightness;
      texture.drawImage(atlas.canvas,bank.indexOf(g)*12,0,12,26,x*8,y*18,8,18);
      if(brightness>.08 && random()<.12)shine.push({x,y,g,brightness,phase:random()*6.28,rate:1+3*random()});
    }
    // Precompute the soft silver highlights and downsampled layers once.
    const halo=surface(W*2,H*4), soft=surface(W*2,H*4);
    halo.imageSmoothingQuality='medium';
    halo.drawImage(texture.canvas,0,0,halo.canvas.width,halo.canvas.height);
    soft.filter='blur(1.2px)';
    soft.drawImage(halo.canvas,0,0);
    soft.globalAlpha=.35;soft.filter='blur(6px)';
    soft.drawImage(halo.canvas,0,0);
    texture.globalCompositeOperation='lighter';
    texture.globalAlpha=.88;
    texture.drawImage(soft.canvas,0,0,texture.canvas.width,texture.canvas.height);
    layers.push(texture.canvas);
    for(let j=1;j<=3;j++){
      const last=layers[j-1], small=surface(last.width/2,last.height/2);
      small.drawImage(last,0,0,small.canvas.width,small.canvas.height);
      layers.push(small.canvas);
    }
    for(let n=0;n<550;n++)motes.push({u:random(),v:random(),z:random(),speed:.013+.036*random(),phase:random()*6.28,g:'.:;+*01'[Math.floor(random()*7)]});
    for(let n=0;n<3900;n++)sparks.push({x:random()*W,b:random(),speed:1+random()*1.7,f:random(),phase:random()*6.28});
  }
  function pose(){
    const tall=height>width*1.12;
    const full=Math.min(width*(tall?1.035:.99),height*.882);
    const k=between(7,10.4,time);
    const scale=1+k*clamp(width/full*1.04-1,.105,.38);
    const w=full*scale*zoom,h=w*4/3;
    const cx=.55+.023*k,cy=.421-.045*k;
    const px=width*.5-w*cx,py=height*(tall?.462:.477)-h*cy;
    dx=clamp(dx,-Math.max(0,w*.71-width*.18),Math.max(0,w*.71-width*.18));
    dy=clamp(dy,-Math.max(0,h*.66-height*.18),Math.max(0,h*.66-height*.18));
    return {x:px+dx,y:py+dy,w,h,cw:w/W,ch:h/H};
  }
  function wave(x){
    return 3*Math.sin(x*.053+time*1.15)+1.4*Math.cos(x*.17+time*2.7)+.62*Math.sin(x*.52);
  }
  function paint(p,front){
    const {x,y,w,h,cw,ch}=p;
    ctx.setTransform(density,0,0,density,0,0);
    ctx.fillStyle='black';ctx.fillRect(0,0,width,height);
    const source=layers.findLast(c=>c.width>=w*density*.88)||layers[0];
    ctx.drawImage(source,x,y,w,h);
    if(front>H+20)return;
    ctx.save();
    ctx.translate(x,y);
    const gradient=ctx.createLinearGradient(0,-11*ch,0,5*ch);
    gradient.addColorStop(0,'transparent');gradient.addColorStop(.45,'#0004');gradient.addColorStop(1,'black');
    ctx.fillStyle=gradient;
    for(let col=0;col<W;col++){
      const f=front+wave(col)+Math.sin(122*col)*1.6;
      ctx.save();ctx.translate(cw*col,ch*f);
      ctx.fillRect(-.35,-11*ch,cw+.7,32*ch);ctx.restore();
    }
    ctx.fillStyle="black";ctx.fillRect(-1,(front+14)*ch,w+2,h);
    ctx.restore();
  }
  function effects(p,front){
    const {x,y,w,h,cw,ch}=p;
    fx.setTransform(density,0,0,density,0,0);
    if (fx !== ctx) fx.clearRect(0,0,width,height);
    fx.fillStyle='#fffbf6';fx.textAlign='center';fx.textBaseline='middle';
    // A faint halo of loose characters, with a denser moving edge on reveal.
    fx.font='bold '+clamp(ch*1.16,7,13)+'px ' + font;
    for(const m of motes){
      const u=m.u+.018*Math.sin(m.phase+clock*.45);
      const v=(m.v+clock*m.speed)%1;
      const xx=width/2+(u-.5)*Math.min(width*1.09,w*1.9), yy=height*v;
      const dist=Math.hypot((xx-width/2)/w,(yy-height*.42)/h);
      const a=between(.19,.42,dist)*between(.94,.39,dist)*between(0,.1,v)*between(.94,.68,v)*between(front+34,front-15,(yy-y)/ch);
      if(a<.03)continue;
      fx.globalAlpha=a*(.1+.58*m.z*m.z)*(.7+.3*Math.sin(m.phase+clock*1.72));
      fx.fillText(m.g,xx,yy);
    }
    fx.font='bold '+(cw*1.7)+'px ' + font;
    for(const s of shine){
      const level=Math.sin(clock*s.rate+s.phase);
      if(level<.87 || s.y>front-5)continue;
      fx.globalAlpha=(level-.87)*2.5*s.brightness;
      fx.fillText(s.g,x+(s.x+.5)*cw,y+(s.y+.5)*ch);
    }
    if(front>H+20)return;
    fx.font='bold '+Math.max(5,cw*1.9)+'px ' + font;
    const symbols='.:;=*+01#%';
    for(const s of sparks){
      const t=(s.b+clock*s.speed)%1;
      const yy=front+wave(s.x)-7+24*t*t;
      const index=Math.floor(s.x)+W*clamp(Math.floor(yy-12*t*t),0,H-1);
      const power=luminance[index]||0;
      if(power<.032 && s.f>.055)continue;
      fx.globalAlpha=clamp((.15+power*1.6)*(1-t*t)*(.44+.9*s.f));
      const xx=s.x+Math.sin(s.phase+clock*5)*t*t*6;
      fx.fillText(symbols[(Math.floor(clock*13+s.phase*83))%symbols.length],x+xx*cw,y+yy*ch);
    }
  }

  function draw(view) {
    ({width, height, density, time, clock, zoom, dx, dy} = view);
    const p = pose();
    const front = 33 + time * 36;
    const moved = !lastPose || p.w !== lastPose.w || p.x !== lastPose.x || p.y !== lastPose.y;
    if (view.dirty || moved || time < 5.25 || lastPose?.revealing) paint(p, front);
    effects(p, front);
    lastPose = {...p, zoom, dx, dy, revealing: time < 5.25};
    return lastPose;
  }

  return {prepare, draw};
}

if (typeof module !== 'undefined') module.exports = createPortrait;
