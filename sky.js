// One perspective projection for every question mark, from the far plane to the camera.
(()=>{
  const canvas=document.querySelector('#sky'),ctx=canvas.getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const glyph=new Image();
  const particles=[];
  const sprites=[24,56,144].map(width=>{
    const sprite=document.createElement('canvas');
    sprite.width=width;sprite.height=Math.round(width*.884);
    return sprite;
  });
  let w,h,travel=scrollY,clock=0,previous=0,frame=0;
  let mx=0,my=0,px=0,py=0,active=false;
  function resize(){
    if(w===canvas.clientWidth&&h===canvas.clientHeight){if(reduced.matches)draw(0);return}
    w=canvas.clientWidth;h=canvas.clientHeight;
    const dpr=Math.min(devicePixelRatio,1.5);
    canvas.width=w*dpr;canvas.height=h*dpr;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const count=Math.min(1050,Math.ceil(w*h/1500));
    while(particles.length<count){
      const angle=Math.random()*Math.PI*2;
      particles.push({x:(Math.random()-.5)*1.55,y:(Math.random()-.5)*1.55,
        z:Math.random(),size:11+Math.random()**2*19,angle,spin:(Math.random()-.5)*.85,
        band:Math.floor(Math.random()*32),dx:0,dy:0});
    }
    particles.length=count;
    if(reduced.matches)draw(0);
  }
  function draw(now){
    const still=reduced.matches;
    if(!still)frame=requestAnimationFrame(draw);
    if(!glyph.naturalWidth||(!still&&now-previous<25))return;
    const dt=Math.min(65,now-previous)/1000;
    previous=now;
    if(!still)clock+=dt;
    const ease=1-Math.exp(-10*dt);
    travel+=(scrollY-travel)*ease;
    mx+=((active?px/w-.5:0)-mx)*ease;
    my+=((active?py/h-.5:0)-my)*ease;
    const advance=still?0:travel/3900+clock*.004;
    const t=still?0:clock,visible=[];
    ctx.clearRect(0,0,w,h);
    for(const s of particles){
      const depth=s.z-advance-Math.floor(s.z-advance);
      const z=.18+depth*1.45;
      const size=s.size*(1+.58*(1-depth)**3)/z*(w<640 ? .81 : 1);
      const x=w*.5+(s.x*w+Math.cos(s.angle+t*.19)*8-(still?0:mx*45))/z;
      const y=h*.47+(s.y*h+Math.sin(s.angle+t*.23)*10-(still?0:my*45))/z;
      if(x < -size||x>w+size||y < -size||y>h+size)continue;
      const distance=Math.hypot(x-px,y-py)||1;
      const push=active&&!still?Math.max(0,1-distance/(95+size))**2*45/z:0;
      s.dx+=((x-px)/distance*push-s.dx)*ease;
      s.dy+=((y-py)/distance*push-s.dy)*ease;
      const alpha=Math.min(1,depth*15,(1-depth)*9)*(.29+.30*(1-depth)+starLevels[s.band]*.11);
      visible.push({x:x+(still?0:s.dx),y:y+(still?0:s.dy),size,alpha,
        rotation:s.spin+.15*Math.sin(s.angle+t*.24),z});
    }
    // Fade distant marks when their projections cross a nearer one.
    visible.sort((a,b)=>a.z-b.z);
    const placed=new Map(),cols=Math.ceil(w/80)+10;
    for(const p of visible){
      let fade=1;
      const cell=Math.floor(p.x/80)+Math.floor(p.y/80)*cols;
      for(const q of placed.get(cell)||[]){
        const space=(p.size+q.size)*.58+6;
        const dx=p.x-q.x,dy=p.y-q.y;
        if(Math.abs(dx)>space||Math.abs(dy)>space)continue;
        const overlap=Math.max(0,Math.min(1,(1-Math.hypot(dx,dy)/space)*3));
        fade=Math.min(fade,1-overlap*Math.min(1,q.alpha*4));
      }
      p.alpha*=fade;
      if(p.alpha<.02)continue;
      const range=Math.ceil((p.size*1.16+6)/80);
      for(let u=-range;u<=range;u++)for(let v=-range;v<=range;v++){
        const k=cell+u+v*cols;
        if(!placed.has(k))placed.set(k,[]);
        placed.get(k).push(p);
      }
      ctx.globalAlpha=p.alpha;
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rotation);
      ctx.drawImage(sprites[p.size<17?0:p.size<39?1:2],-p.size/2,-p.size*.442,p.size,p.size*.884);
      ctx.restore();
    }
  }
  function point(e){px=e.clientX;py=e.clientY;active=true}
  function leave(){active=false}
  addEventListener('pointermove',point,{passive:true});
  addEventListener('pointerdown',point,{passive:true});
  addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')leave()});
  addEventListener('pointercancel',leave);
  document.addEventListener('mouseleave',leave);
  addEventListener('resize',resize);
  reduced.addEventListener('change',()=>{cancelAnimationFrame(frame);draw(0)});
  glyph.onload=()=>{
    for(const sprite of sprites)sprite.getContext('2d').drawImage(glyph,0,0,sprite.width,sprite.height);
    resize();if(!reduced.matches)draw(0)};
  glyph.src='qm.svg';
})();
