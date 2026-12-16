(async()=>{
 const sky=document.querySelector('#sky');
 let worker,transferred=false,fallback=false;
 const motion=matchMedia('(prefers-reduced-motion:reduce)');
 const controller=new AbortController();
 const options={passive:true,signal:controller.signal};
 function simple(){
   if(fallback)return;
   fallback=true;
   controller.abort();worker?.terminate();
   if(transferred)sky.replaceWith(sky.cloneNode(false));
   const script=document.createElement('script');script.src='sky.js?v=4';document.body.append(script);
 }
 if(!sky.transferControlToOffscreen || !window.createImageBitmap || !window.Worker)return simple();
 try{
   const glyph=new Image();glyph.src='qm.svg';await glyph.decode();
   const sprite=document.createElement('canvas');sprite.width=160;sprite.height=142;
   sprite.getContext('2d').drawImage(glyph,0,0,160,142);
   const bitmap=await createImageBitmap(sprite);
   worker=new Worker('field-worker.js');
   worker.onerror=simple;
   const canvas=sky.transferControlToOffscreen();transferred=true;
   worker.postMessage({canvas,glyph:bitmap},[canvas,bitmap]);
   let lastSize='';
   function resize(){
     // Mobile browser toolbars can resize the viewport many times during a swipe.
     const width=sky.clientWidth,height=sky.clientHeight;
     const resolution=Math.min(devicePixelRatio,1.5,Math.sqrt(1900000/(width*height)));
     const key=[width,height,resolution,motion.matches].join();
     if(key===lastSize)return;
     lastSize=key;
     worker.postMessage({width,height,resolution,reduced:motion.matches});
   }
   const scroll=()=>worker.postMessage({scroll:scrollY});
   const point=e=>worker.postMessage({px:e.clientX,py:e.clientY,active:true});
   const leave=()=>worker.postMessage({px:0,py:0,active:false});
   resize();scroll();
   addEventListener('resize',resize,options);
   motion.addEventListener('change',resize,options);
   addEventListener('scroll',scroll,options);
   addEventListener('pointermove',point,options);
   addEventListener('pointerdown',point,options);
   addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')leave()},options);
   addEventListener('pointercancel',leave,options);
   document.addEventListener('mouseleave',leave,options);
   window.updateField=()=>{if(!fallback)worker.postMessage({levels:starLevels})};
 }catch{simple()}
})();
