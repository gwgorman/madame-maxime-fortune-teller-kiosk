const test=require('node:test'),assert=require('node:assert/strict');
const PartyFlow=require('./static/party.js');
function rig(){let now=0,seq=0;const jobs=new Map(),events=[];const p=new PartyFlow({schedule:(fn,ms)=>{jobs.set(++seq,{at:now+ms,fn});return seq;},cancel:id=>jobs.delete(id),remind:()=>events.push('remind'),dismiss:r=>events.push(r),hardStop:()=>events.push('hard')});function advance(ms){const target=now+ms;while(true){const next=[...jobs].filter(([,v])=>v.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;jobs.delete(next[0]);next[1].fn();}now=target;}return {p,events,advance,jobs};}
test('one silence reminder then dismissal, no endless loop',()=>{const {p,events,advance}=rig();p.begin();p.listening();advance(20000);assert.deepEqual(events,['remind']);p.speaking();p.listening();advance(20000);assert.deepEqual(events,['remind','silence']);p.listening();advance(10000);assert.equal(events.length,2);});
test('real answer resets silence allowance and speaking pauses idle clock',()=>{const {p,events,advance}=rig();p.begin();p.listening();advance(19000);p.speaking();advance(30000);assert.deepEqual(events,[]);p.listening();advance(20000);assert.deepEqual(events,['remind']);p.heard();p.listening();advance(20000);assert.deepEqual(events,['remind','remind']);});
test('three minute wrap and four minute absolute close; cleanup cancels clocks',()=>{const {p,events,advance,jobs}=rig();p.begin();advance(180000);assert.deepEqual(events,['time']);advance(60000);assert.deepEqual(events,['time','hard']);assert.equal(jobs.size,0);const b=rig();b.p.begin();b.p.listening();b.p.close();b.advance(300000);assert.deepEqual(b.events,[]);});
test('dismissal is idempotent',()=>{const {p,events}=rig();p.begin();p.end('complete');p.end('complete');assert.deepEqual(events,['complete']);});

test('default timers are called with the browser global receiver',()=>{
 const vm=require('node:vm'),fs=require('node:fs');let calls=0;
 const context=vm.createContext({setTimeout:function(){'use strict';assert.equal(this,undefined);calls++;return calls;},clearTimeout:function(){'use strict';assert.equal(this,undefined);}});
 vm.runInContext(fs.readFileSync(__dirname+'/static/party.js','utf8'),context);
 vm.runInContext('const p=new PartyFlow({remind(){},dismiss(){},hardStop(){}});p.begin();p.listening();p.close();',context);
 assert.equal(calls,3);
});
