import assert from 'node:assert/strict';
import {DateTime} from 'luxon';
const date=DateTime.now().setZone('America/New_York').plus({days:90}).toISODate();
async function post(path,data,expected=200){
 const r=await fetch('http://127.0.0.1:3172/booking/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const body=await r.json();
 assert.equal(r.status,expected,JSON.stringify(body));
 return body;
}
const d={name:'Test',artist:'',email:'client@example.com',notes:'',service:'Studio session',date,time:20,hours:2};
await post('request',{...d,time:4},400);
const a=await post('request',d),b=await post('request',{...d,time:21,hours:1});
await post('checkout',{id:a.id},409);
await post('approve',{id:a.id,owner:'wrong'},403);
await post('approve',a);
await post('approve',b,409);
assert.equal((await post('decline',b)).state,'declined');
await post('checkout',b,409);
assert.equal((await post('checkout',a)).state,'confirmed');
await post('checkout',a,409);
console.log('Timing, owner authorization, conflicting approvals, decline and duplicate payment checks passed.');
