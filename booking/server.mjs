import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {DateTime} from 'luxon';
import Stripe from 'stripe';

const env=process.env, preview=env.MODE==='preview';
const origin=env.PUBLIC_URL;
if(!preview && (env.MODE!=='sandbox'||!env.STRIPE_SECRET_KEY?.startsWith('sk_test_')||
    !env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')||!origin?.startsWith('https://')||!env.REVIEW_TOKEN||env.REVIEW_TOKEN.length<32))
  throw Error('Set MODE=preview or configure Stripe sandbox and review credentials.');
const stripe=preview?null:new Stripe(env.STRIPE_SECRET_KEY);
const db=new DatabaseSync(preview?':memory:':'sandbox.sqlite');
db.exec(`CREATE TABLE IF NOT EXISTS bookings (
 id TEXT PRIMARY KEY, owner TEXT UNIQUE, data TEXT, start INTEGER, end INTEGER,
 state TEXT DEFAULT 'requested', expires INTEGER, session TEXT UNIQUE, payment TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS mail (id TEXT, kind TEXT, PRIMARY KEY(id,kind))`);
const sql=q=>db.prepare(q);
const token=()=>randomBytes(24).toString('hex');
const get=id=>sql('SELECT * FROM bookings WHERE id=?').get(id);
const now=()=>Math.floor(Date.now()/1000);
const deposit=5000,zone='America/New_York';
function check(ok,message,status=400){if(!ok)throw Object.assign(Error(message),{status})}
function transaction(fn){
 db.exec('BEGIN IMMEDIATE');
 try{const result=fn();db.exec('COMMIT');return result}
 catch(e){db.exec('ROLLBACK');throw e}
}
function queue(id,kind){sql('INSERT OR IGNORE INTO mail VALUES (?,?)').run(id,kind)}
function request(d){
 for(const [k,limit] of Object.entries({name:100,email:200,artist:100,notes:1500}))
   check(typeof d[k]==='string'&&d[k].length<=limit,'Check your contact information.');
 check(d.name.trim()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email),'Enter a name and email.');
 const services=['Studio session','Mixing','Production / custom beat','Not sure yet'];
 check(services.includes(d.service),'Select a service.');
 const mix=d.service==='Mixing',deadline=mix&&d.deadline===true;
 const date=DateTime.fromFormat(d.date,'yyyy-MM-dd',{zone});
 const hour=Number(d.time),hours=Number(d.hours);
 check(date.isValid,'Select a date.');
 if(!deadline)check(d.time!==''&&Number.isInteger(2*hour)&&hour>=(date.weekday>5?10:20)&&
   [1,2,3,4].includes(hours)&&hour+hours<=23,'Choose an available time and length.');
 const start=deadline?date:date.plus({minutes:hour*60});
 check(start.toSeconds()>now(),'Please choose a future date and time in New York.');
 const end=deadline?start:start.plus({hours});
 const service=d.service+(mix?(d.stems?' · Stems':' · Two track'):'');
 const when=start.toFormat('ccc, LLL d, yyyy')+(deadline?' · Delivery deadline':' · '+start.toFormat('h:mm a')+' – '+end.toFormat('h:mm a')+' ET');
 const total=deadline||d.service===services[3]||hours===4?null:hours*50+(mix?(d.stems?75:60):d.service===services[2]?275:0);
 const data={service,when,name:d.name.trim(),email:d.email,artist:d.artist,notes:d.notes,total,deadline,long:!deadline&&hours===4};
 const id=token(),owner=token();
 transaction(()=>{
  sql('INSERT INTO bookings (id,owner,data,start,end) VALUES(?,?,?,?,?)').run(id,owner,JSON.stringify(data),start.toSeconds(),end.toSeconds());
  queue(id,'review');
 });
 if(!preview)console.info('Request queued for review',id.slice(0,8));
 return get(id);
}
function decide(row,action){
 return transaction(()=>{
   check(row.state==='requested','This request has already been reviewed.',409);
   if(action==='approve'){
     const expires=Math.min(now()+86400,row.start);
     check(expires-now()>1860,'This request is too close to the start time for checkout.');
     if(row.end>row.start)check(!sql(`SELECT 1 FROM bookings WHERE start<end AND start<? AND end>? AND
      (state='confirmed' OR state='approved')`).get(row.end,row.start),'Another booking already holds this time.',409);
     sql("UPDATE bookings SET state='approved',expires=? WHERE id=?").run(expires,row.id);
   }else sql("UPDATE bookings SET state='declined' WHERE id=?").run(row.id);
   queue(row.id,action);
   return get(row.id);
 });
}
function settle(s){
 const row=get(s.metadata?.booking||'');
 check(row&&row.session===s.id&&s.client_reference_id===row.id&&s.livemode===false&&
   s.mode==='payment'&&s.currency==='usd'&&s.amount_total===deposit&&s.payment_status==='paid'&&
   typeof s.payment_intent==='string'&&s.payment_intent,'Unverified payment.');
 if(row.state==='confirmed'&&row.payment===s.payment_intent)return;
 check(row.state==='approved','Payment needs manual review.',409);
 transaction(()=>{
   sql("UPDATE bookings SET state='confirmed',payment=? WHERE id=?").run(s.payment_intent,row.id);
   queue(row.id,'client-receipt');queue(row.id,'owner-receipt');
 });
}
async function checkout(row){
 check(row.state==='approved'&&row.expires>now(),'No active deposit request.',409);
 if(preview){
   const session=row.session||'demo_'+token();
   sql('UPDATE bookings SET session=? WHERE id=?').run(session,row.id);
   settle({id:session,metadata:{booking:row.id},client_reference_id:row.id,livemode:false,mode:'payment',
      currency:'usd',amount_total:deposit,payment_status:'paid',payment_intent:'demo_'+token()});
   return view(get(row.id));
 }
 if(row.session){
   const existing=await stripe.checkout.sessions.retrieve(row.session);
   check(existing.status==='open','Checkout is closed. Check the booking status.',409);
   return {url:existing.url};
 }
 check(row.expires-now()>1810,'Contact the studio for a new payment link.',409);
 const back=origin+'/booking/#status/'+row.id;
 const session=await stripe.checkout.sessions.create({
   mode:'payment',payment_method_types:['card'],customer_email:JSON.parse(row.data).email,
   client_reference_id:row.id,metadata:{booking:row.id},expires_at:row.expires,
   line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:deposit,product_data:{name:'isthxtaj? · Booking deposit'}}}],
   success_url:back,cancel_url:back
 },{idempotencyKey:'booking-'+row.id});
 sql('UPDATE bookings SET session=? WHERE id=?').run(session.id,row.id);
 return {url:session.url};
}
function view(row,review=false){
 const data=JSON.parse(row.data);
 if(!review){delete data.notes;delete data.email;delete data.artist;delete data.name}
 return {...data,id:row.id,owner:preview?row.owner:undefined,state:row.state,expires:row.expires,preview};
}
async function expire(){
 for(const row of sql("SELECT * FROM bookings WHERE state='approved' AND expires<=?").all(now())){
  if(!preview&&row.session){
    const session=await stripe.checkout.sessions.retrieve(row.session);
    if(session.payment_status==='paid'){settle(session);continue}
    if(session.status!=='expired')continue;
  }
  sql("UPDATE bookings SET state='expired' WHERE id=? AND state='approved'").run(row.id);
 }
}
setInterval(()=>expire().catch(()=>console.warn('Retrying expired bookings later')),60000).unref();
const types={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml'};
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 function json(data,status=200){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(req.method==='GET'){
    const match=path.match(/^\/(booking|studio|space)?\/?([\w.-]*)$/);
    check(match,'Not found',404);
    const file=match[2]||'index.html',type=types[file.split('.').pop()];
    check(type&&/^[\w-]+\.(html|css|js|svg)$/.test(file),'Not found',404);
    const base=match[1]==='booking'?'public':'../depth-preview/'+(match[1]||'');
    check(preview||base==='public','Not found',404);
    let bytes=await readFile(base+'/'+file);
    if(!preview&&file==="index.html")bytes=bytes.toString().replace(/<div class="test" id="demoLabel">.*<\/div>/,"<div class=test>Stripe sandbox · Test data only</div>");
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(bytes);return;
  }
  check(req.method==='POST','Method not allowed',405);
  const chunks=[];let n=0;
  for await(const chunk of req){n+=chunk.length;check(n<128000,'Request too large',413);chunks.push(chunk)}
  const body=Buffer.concat(chunks);
  if(path==='/booking/webhook'&&!preview){
    let event;
    try{event=stripe.webhooks.constructEvent(body,req.headers['stripe-signature'],env.STRIPE_WEBHOOK_SECRET)}
    catch{check(false,'Invalid signature.')}
    if(event.type==='checkout.session.completed'&&event.data.object.metadata?.booking)settle(event.data.object);
    return json({received:true});
  }
  check(req.headers['content-type']==='application/json','JSON required.');
  const d=JSON.parse(body.toString());
  if(path==='/booking/request')return json(view(request(d)));
  if(path==='/booking/reviews'&&!preview&&req.headers.authorization==='Bearer '+env.REVIEW_TOKEN)
    return json(sql('SELECT id,owner,state FROM bookings').all());
  const row=get(d.id||'');check(row,'Booking not found.',404);
  if(path==='/booking/status')return json(view(row));
  if(path==='/booking/checkout')return json(await checkout(row));
  check(d.owner===row.owner,'Owner access required.',403);
  if(path==='/booking/review')return json(view(row,true));
  check(['/booking/approve','/booking/decline'].includes(path),'Not found',404);
  json(view(decide(row,path.split('/').pop())));
 }catch(e){json({error:e.status?e.message:'Unable to complete this step. Please try again.'},e.status||500)}
}).listen(Number(env.PORT||3000),preview?'0.0.0.0':'127.0.0.1');
