const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('optional picture is sent once and repeats the current question',async()=>{
 const elements=new Map(),sent=[];
 const el=id=>{if(!elements.has(id))elements.set(id,{addEventListener(){},checked:true,value:'55',textContent:'',style:{},classList:{toggle(){},add(){},remove(){}}});return elements.get(id);};
 const c=vm.createContext({MadameFortune:require('./static/fortune.js'),window:{addEventListener(){}},document:{getElementById:el},clearTimeout(){},setTimeout(){},sent,
  fetch:async()=>({ok:true,blob:async()=>({type:'image/jpeg',size:900})}),
  FileReader:class{readAsDataURL(){this.result='data:image/jpeg;base64,AA==';this.onload();}}});
 vm.runInContext(fs.readFileSync(__dirname+'/static/app.js','utf8'),c);
 vm.runInContext("lease='test';stream={getAudioTracks:()=>[{enabled:true}]};dc={readyState:'open',send:x=>sent.push(JSON.parse(x))};fortuneState.ask('desire');updateAnswers();",c);
 await vm.runInContext('snapshot()',c);
 assert.deepEqual(sent.map(e=>e.type),['input_audio_buffer.clear','conversation.item.create','response.create']);
 assert.equal(sent[1].item.content[1].type,'input_image');
 assert.equal(sent[2].response.tool_choice,'none');
 assert.match(sent[2].response.instructions,/same current question/);
 assert.equal(el('cameraCue').textContent,'Camera off · picture shared');
});
test('speaker guard blocks outgoing mic through playback and tail, then reopens',()=>{
 const elements=new Map(),timers=new Map();let seq=0;
 const el=id=>{if(!elements.has(id))elements.set(id,{addEventListener(){},checked:true,value:'55',textContent:'',style:{},classList:{toggle(){},add(){},remove(){}}});return elements.get(id);};
 const context=vm.createContext({MadameFortune:require('./static/fortune.js'),window:{addEventListener(){}},document:{getElementById:el},setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id)});
 vm.runInContext(fs.readFileSync(__dirname+'/static/app.js','utf8'),context);
 vm.runInContext('globalThis.track={enabled:true};stream={getAudioTracks:()=>[track]};',context);
 const event=type=>vm.runInContext(`receive({data:JSON.stringify({type:${JSON.stringify(type)}})})`,context);
 event('response.created');assert.equal(context.track.enabled,false);assert.match(el('micCue').textContent,/microphone paused/);
 event('output_audio_buffer.started');event('response.done');assert.equal(context.track.enabled,false);
 event('output_audio_buffer.stopped');assert.equal(context.track.enabled,false);
 for(const fn of timers.values())fn();timers.clear();assert.equal(context.track.enabled,true);assert.match(el('micCue').textContent,/speak or tap/);
 event('response.created');assert.equal(context.track.enabled,false);
 el('listen').onclick();assert.equal(context.track.enabled,false);event('response.done');
 for(const fn of timers.values())fn();timers.clear();assert.equal(context.track.enabled,true);
 vm.runInContext('muted=true;updateMic()',context);assert.equal(context.track.enabled,false);
});

test('only nonempty recognized user turns trigger a reply, once per item',()=>{
 const elements=new Map(),sent=[];
 const el=id=>{if(!elements.has(id))elements.set(id,{addEventListener(){},checked:true,value:'55',textContent:'',style:{},classList:{toggle(){},add(){},remove(){}},querySelector(){return null;},append(){},scrollHeight:0});return elements.get(id);};
 const context=vm.createContext({MadameFortune:require('./static/fortune.js'),window:{addEventListener(){}},document:{getElementById:el},MadameCaptions:require('./static/captions.js'),setTimeout(){},clearTimeout(){},sent});
 vm.runInContext(fs.readFileSync(__dirname+'/static/app.js','utf8'),context);
 vm.runInContext("caption=()=>{};stream={getAudioTracks:()=>[{enabled:true}]};dc={readyState:'open',send:x=>sent.push(JSON.parse(x))};",context);
 const event=(id,text)=>vm.runInContext(`receive({data:JSON.stringify({type:'conversation.item.input_audio_transcription.completed',item_id:${JSON.stringify(id)},transcript:${JSON.stringify(text)}})})`,context);
 event('noise','');assert.equal(sent.length,0);
 event('speech','Mischief');assert.equal(sent.length,1);assert.equal(sent[0].type,'response.create');
 event('speech','Mischief');assert.equal(sent.length,1);
});

test('dismissal tool waits for final spoken playback before stopping microphone',()=>{
 const elements=new Map(),timers=new Map(),sent=[];let seq=0;
 const el=id=>{if(!elements.has(id))elements.set(id,{addEventListener(){},checked:true,value:'55',textContent:'',style:{},classList:{toggle(){},add(){},remove(){}}});return elements.get(id);};
 const context=vm.createContext({MadameFortune:require('./static/fortune.js'),window:{addEventListener(){}},document:{getElementById:el},setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq;},clearTimeout:id=>timers.delete(id),sent});
 vm.runInContext(fs.readFileSync(__dirname+'/static/app.js','utf8'),context);
 vm.runInContext("renderFortune=()=>{};globalThis.stops=0;stop=async()=>{globalThis.stops++;stream=null;};stream={getAudioTracks:()=>[{enabled:true}]};dc={readyState:'open',send:x=>sent.push(JSON.parse(x))};party={speaking(){},end:r=>dismissParty(r)};generating=true;",context);
 const event=v=>vm.runInContext(`receive({data:${JSON.stringify(JSON.stringify(v))}})`,context);
 const tail=()=>{const entry=[...timers].find(([,v])=>v.ms===1200);assert.ok(entry);timers.delete(entry[0]);entry[1].fn();};
 event({type:'response.function_call_arguments.done',name:'dismiss_guest',call_id:'test-call'});
 assert.equal(context.stops,0);assert.equal(sent[0].item.type,'function_call_output');
 event({type:'response.done'});tail();assert.equal(sent[1].type,'response.create');assert.equal(sent[1].response.tool_choice,'none');
 event({type:'response.created'});event({type:'output_audio_buffer.started'});event({type:'response.done'});assert.equal(context.stops,0);
 event({type:'output_audio_buffer.stopped'});assert.equal(context.stops,0);tail();assert.equal(context.stops,1);
});

test('touch answers clear pending audio and submit only once while waiting',()=>{
 const elements=new Map(),sent=[];const el=id=>{if(!elements.has(id))elements.set(id,{addEventListener(){},checked:true,value:'55',textContent:'',style:{},classList:{toggle(){},add(){},remove(){}}});return elements.get(id);};
 const context=vm.createContext({MadameFortune:require('./static/fortune.js'),window:{addEventListener(){}},document:{getElementById:el},clearTimeout(){},sent});
 vm.runInContext(fs.readFileSync(__dirname+'/static/app.js','utf8'),context);
 vm.runInContext("caption=()=>{};stream={getAudioTracks:()=>[{enabled:true}]};dc={readyState:'open',send:x=>sent.push(JSON.parse(x))};submitTouch('Raven');submitTouch('Moon');",context);
 assert.deepEqual(sent.map(e=>e.type),['input_audio_buffer.clear','conversation.item.create','response.create']);assert.equal(sent[1].item.content[0].text,'Raven');
});

test('every reply preserves full persona plus turn instructions and French delivery',()=>{
 const elements=new Map(),sent=[];const el=id=>{if(!elements.has(id))elements.set(id,{addEventListener(){},checked:true,value:'55'});return elements.get(id);};
 const c=vm.createContext({MadameFortune:require('./static/fortune.js'),window:{addEventListener(){}},document:{getElementById:el},sent});
 vm.runInContext(fs.readFileSync(__dirname+'/static/app.js','utf8'),c);
 vm.runInContext("sessionInstructions='FULL PERSONA AND INTERVIEW';dc={readyState:'open',send:x=>sent.push(JSON.parse(x))};send({type:'response.create'});send({type:'response.create',response:{instructions:'Read the card verbatim',tool_choice:'none'}});",c);
 for(const e of sent){assert.match(e.response.instructions,/FULL PERSONA AND INTERVIEW/);assert.match(e.response.instructions,/VOICE REMINDER/);}
 assert.match(sent[1].response.instructions,/Read the card verbatim/);assert.equal(sent[1].response.tool_choice,'none');
});

test('recognized fortune reaction requests a closing instead of another reading',()=>{
 const elements=new Map(),sent=[],reasons=[];const el=id=>{if(!elements.has(id))elements.set(id,{addEventListener(){},checked:true,value:'55',textContent:'',style:{},classList:{toggle(){},add(){},remove(){}}});return elements.get(id);};
 const c=vm.createContext({MadameFortune:require('./static/fortune.js'),MadameCaptions:require('./static/captions.js'),window:{addEventListener(){}},document:{getElementById:el},sent,reasons});
 vm.runInContext(fs.readFileSync(__dirname+'/static/app.js','utf8'),c);
 vm.runInContext("caption=()=>{};stream={getAudioTracks:()=>[{enabled:true}]};dc={readyState:'open',send:x=>sent.push(JSON.parse(x))};party={heard(){},end:r=>reasons.push(r)};fortuneState.reveal({title:'Snacks',reading:'You will find snacks.'});receive({data:JSON.stringify({type:'conversation.item.input_audio_transcription.completed',item_id:'reaction-1',transcript:'That is ridiculous!'})});",c);
 assert.deepEqual(reasons,['reaction']);assert.equal(sent.length,0);
});

test('late stop for an older reply cannot open mic during a newer reply',()=>{
 const elements=new Map(),timers=new Map();let seq=0;
 const el=id=>{if(!elements.has(id))elements.set(id,{addEventListener(){},checked:true,value:'55',textContent:'',style:{},classList:{toggle(){},add(){},remove(){}}});return elements.get(id);};
 const c=vm.createContext({MadameFortune:require('./static/fortune.js'),window:{addEventListener(){}},document:{getElementById:el},setTimeout:(fn,ms)=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id)});
 vm.runInContext(fs.readFileSync(__dirname+'/static/app.js','utf8'),c);vm.runInContext('globalThis.track={enabled:true};stream={getAudioTracks:()=>[track]};',c);
 const event=v=>vm.runInContext(`receive({data:${JSON.stringify(JSON.stringify(v))}})`,c);
 event({type:'response.created',response:{id:'old'}});event({type:'output_audio_buffer.started',response_id:'old'});event({type:'response.done',response:{id:'old'}});
 event({type:'response.created',response:{id:'new'}});event({type:'output_audio_buffer.started',response_id:'new'});
 event({type:'output_audio_buffer.stopped',response_id:'old'});for(const fn of timers.values())fn();timers.clear();assert.equal(c.track.enabled,false);
 event({type:'response.done',response:{id:'new'}});assert.equal(c.track.enabled,false);
 event({type:'input_audio_buffer.speech_started'});assert.notEqual(el('status').textContent,'Listening…');
 event({type:'output_audio_buffer.stopped',response_id:'new'});assert.equal(c.track.enabled,false);for(const fn of timers.values())fn();timers.clear();assert.equal(c.track.enabled,true);
});
