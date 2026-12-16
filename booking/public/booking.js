(()=>{
 const $=id=>document.getElementById(id),form=$('bf'),panel=$('receipt');
 const msg=$('bookingError');
 let busy=false;
 async function post(action,data){
   const r=await fetch('/booking/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
   const result=await r.json();
   if(!r.ok)throw Error(result.error);
   return result;
 }
 async function run(fn){
   if(busy)return;
   busy=true;msg.textContent='';
   try{await fn()}catch(e){msg.textContent=e.message}finally{busy=false}
 }
 function build(tag,text,cls){
   const el=document.createElement(tag);el.textContent=text;
   if(cls)el.className=cls;
   panel.append(el);return el;
 }
 function button(text,fn,secondary=false){
   const b=build('button',text,secondary?'btn ghost':'btn');
   b.onclick=()=>run(fn);
 }
 // Only render milestones returned by the booking service.
 const milestones={
   requested:'<path class="flight" d="M7 21 40 7 27 41l-6-15-14-5Zm14 5L40 7"/>',
   declined:'<circle cx="24" cy="24" r="19"/><path class="tick" pathLength="1" d="M17 17l14 14"/><path class="tick" pathLength="1" d="M31 17 17 31"/>',
   approved:'<path class="seal" d="m24 4 6 4 7 1 2 7 5 8-5 7-2 7-7 2-6 4-6-4-7-2-2-7-5-7 5-8 2-7 7-1Z"/><path class="tick" pathLength="1" d="m16 24 5 5 11-11"/>',
   confirmed:'<circle class="coin" cx="24" cy="24" r="19"/><path class="tick" pathLength="1" d="m14 24 7 7 13-14"/>'
 };
 function showMilestone(stage){
   if(!Object.hasOwn(milestones,stage))return;
   const art=build('div','','milestone '+stage);
   art.setAttribute('aria-hidden','true');
   art.innerHTML='<div class="medallion"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">'+milestones[stage]+'</svg></div>';
   if(stage==='confirmed'){
     for(let i=0;i<12;i++){
       const spark=document.createElement('i'),angle=(i+.5)*Math.PI/6;
       spark.style.setProperty('--dx',Math.cos(angle)*104+'px');
       spark.style.setProperty('--dy',Math.sin(angle)*51+'px');
       spark.style.setProperty('--turn',(i%2?42:-38)+'deg');
       spark.style.animationDelay=(260+i%3*65)+'ms';
       art.append(spark);
     }
   }
 }
 function display(r,stage=r.state){
   form.hidden=true;panel.hidden=false;panel.replaceChildren();
   const keys={id:r.id,owner:r.owner};
   const review=stage==='review';
   const titles={requested:'Request received',review:'Review booking',approved:'Your request is approved',confirmed:'Booking confirmed',declined:'Request declined',expired:'Deposit window closed'};
   showMilestone(stage);
   build('div',review?'Studio · Private review':r.preview?'Client · Message preview':'Your booking','eyebrow');
   build('h3',titles[stage]);
   build('p',r.service,'kind');build('p',r.when,'when');
   if(review){
     build('p',[r.name,r.artist,r.email].filter(Boolean).join(' · '),'who');
     if(r.notes)build('p',r.notes,'who');
   }
   if(stage!=='declined'&&stage!=='expired'){
     const dl=build('dl','');
     function row(k,v){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd)}
     row('Estimated total',r.total?'$'+r.total:'Quote required');
     row(stage==='confirmed'?'Deposit received':'Deposit upon approval','$50');
     if(r.total)row('Balance after deposit','$'+(r.total-50));
   }
   if(stage==='requested'){
     build('p','Your request is awaiting studio review. No payment has been taken.');
     if(r.preview)button('Review as AJ →',async()=>display({...await post('review',keys),owner:r.owner},'review'));
   }
   if(review){
     build('p','Approval holds the time until payment or expiry, up to 24 hours.');
     button('Approve & request $50',async()=>display(await post('approve',keys)));
     button('Decline',async()=>display(await post('decline',keys)),true);
   }
   if(stage==='approved'){
     const deadline=new Date(r.expires*1000).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
     build('p','Pay by '+deadline+' ET to confirm. The deposit counts toward your total.');
     button(r.preview?'Simulate $50 deposit →':'Pay $50 with Stripe',async()=>{
       const next=await post('checkout',{id:r.id});
       if(next.url)location.assign(next.url);else display(next);
     });
     if(!r.preview)button('Check payment status',async()=>display(await post('status',{id:r.id})),true);
   }
   if(stage==='confirmed')build('p',r.preview?'Test complete. No email was sent or money moved.':'Your $50 deposit has been credited to your booking.');
   if(stage==='declined')build('p','The studio is unavailable for this request. Please choose another time.');
   if(stage==='expired')build('p','Please request a new time. No payment is due on this link.');
   if(r.preview)button('Start another demo',async()=>{panel.hidden=true;form.hidden=false;form.reset();$('stype').dispatchEvent(new Event('change'));$('stype').focus()},true);
   panel.focus({preventScroll:true});panel.scrollIntoView({block:'center',behavior:'instant'});
 }
 function submit(){
   const mix=$('stype').value==='Mixing',deadline=mix&&$('mtype').value==='deadline';
   const data={name:$('client').value,email:$('email').value,notes:$('notes').value,artist:$('artist').value,
     date:$(deadline?'dl':'sdate').value,service:$('stype').value,time:$('stime').value,hours:$('slen').value,
     stems:mix&&$('mkind').selectedIndex===1,deadline};
   return post('request',data).then(r=>display(r));
 }
 form.onsubmit=e=>{e.preventDefault();run(submit)};
 if($('sample'))$('sample').onclick=()=>run(async()=>{
   const day=new Date();day.setUTCDate(day.getUTCDate()+7+(6-day.getUTCDay()));
   day.setUTCDate(day.getUTCDate()+7*Math.floor(Math.random()*45));
   $('stype').value='Studio session';$('stype').dispatchEvent(new Event('change'));
   $('sdate').value=day.toISOString().slice(0,10);$('sdate').dispatchEvent(new Event('change'));
   $('stime').value='16';$('stime').dispatchEvent(new Event('change'));
   $('artist').value='Demo artist';$('client').value='Jordan Lee';$('email').value='jordan@example.com';
   $('notes').value='Tracking lead vocals and harmonies for two songs.';
   $('slen').value='3';
   await submit();
 });
 const [,action,id,secret]=location.hash.match(/^#(review|status)\/([a-f0-9]{48})(?:\/([a-f0-9]{48}))?$/)||[];
 if(id)run(async()=>{const result=await post(action,{id,owner:secret});display({...result,owner:secret},action==='review'&&result.state==='requested'?'review':result.state)});
})();
