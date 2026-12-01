// Development-only, through a loopback SSH tunnel. Never opens microphone input.
import fs from 'node:fs';
const pages=await (await fetch('http://127.0.0.1:19225/json/list')).json();
const page=pages.find(p=>p.url==='http://127.0.0.1:8792/');
if(!page)throw Error('Voice prototype page is not open');
const ws=new WebSocket(page.webSocketDebuggerUrl.replace(':9225/',':19225/'));
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
let sequence=0;const pending=new Map();
ws.onmessage=e=>{const d=JSON.parse(e.data);if(pending.has(d.id)){const {resolve,reject}=pending.get(d.id);pending.delete(d.id);d.error?reject(Error(JSON.stringify(d.error))):resolve(d.result);}};
function call(method,params={}){return new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
try{
 await call('Browser.grantPermissions',{origin:'http://127.0.0.1:8792',permissions:['audioCapture']});
 if(process.argv[2]==='pause'){
  await call('Runtime.evaluate',{expression:"stop('Paused for microphone repair')",awaitPromise:true,returnByValue:true});
 }
 if(process.argv[2]==='start-check'){
  const r=await call('Runtime.evaluate',{expression:fs.readFileSync('voice/verify-start.js','utf8'),awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));console.log(JSON.stringify(r.result.value));
 }
 if(process.argv[2]==='timer-check'){
  const r=await call('Runtime.evaluate',{expression:"(async()=>{let result;try{party.begin();result={ok:true};}catch(e){result={error:e.name,message:e.message};}party=null;stopping=false;await stop('Paused for startup repair');return result;})()",awaitPromise:true,returnByValue:true});console.log(JSON.stringify(r.result.value));
 }
 if(process.argv[2]==='diagnose'){
  const r=await call('Runtime.evaluate',{expression:"({channel:dc?.readyState,connection:pc?.connectionState,party:!!party,phase:fortuneState.phase,question:fortuneState.question,guard:speakerGuard,ending,events:window.voiceEventLog.filter(v=>!/delta/.test(v.type)).slice(-25),openHandler:dc?.onopen?.toString()})",returnByValue:true});console.log(JSON.stringify(r.result.value));
 }
 if(process.argv[2]==='flow'){
  try{
   const r=await call('Runtime.evaluate',{expression:fs.readFileSync('voice/verify-browser.js','utf8'),awaitPromise:true,returnByValue:true});
   if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));console.log(JSON.stringify(r.result.value));
   const shot=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync('verification/fortune-card.png',Buffer.from(shot.data,'base64'));
   const end=await call('Runtime.evaluate',{expression:`(async()=>{document.querySelector('[data-reaction]').click();const deadline=Date.now()+45000;while(stream&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));return {closed:!stream,phase:fortuneState.phase,errors:window.flowDiagnostic.errors};})()`,awaitPromise:true,returnByValue:true});
   if(end.exceptionDetails)throw Error(JSON.stringify(end.exceptionDetails));console.log(JSON.stringify(end.result.value));
  }finally{await call('Runtime.evaluate',{expression:"(async()=>{await stop('Diagnostic finished');window.restoreDiagnosticSend?.();clearTimeout(resetTimer);fortuneState.reset();renderFortune();rows.clear();inputCaptions.clear();document.getElementById('captions').replaceChildren();status('Your future has been expecting you.');})()",awaitPromise:true});}
 }
 if(process.argv[2]==='inject'){
  const bytes=fs.readFileSync('/private/tmp/max-approved-asr-diagnostic.wav').toString('base64');
  const expression=`(async()=>{let l,beat;const p=new RTCPeerConnection();const c=new AudioContext();const events=[],texts=[];try{await c.resume();const buffer=await c.decodeAudioData(Uint8Array.from(atob(${JSON.stringify(bytes)}),x=>x.charCodeAt(0)).buffer);const dest=c.createMediaStreamDestination(),source=c.createBufferSource();source.buffer=buffer;source.connect(dest);p.addTrack(dest.stream.getAudioTracks()[0],dest.stream);const channel=p.createDataChannel('oai-events');channel.onmessage=e=>{const v=JSON.parse(e.data);events.push({type:v.type,length:v.transcript?.length,error:v.error?.code});if(v.type==='conversation.item.input_audio_transcription.completed')texts.push(v.transcript||'');};const opened=new Promise(r=>channel.onopen=r);l=(await api('prepare')).lease;beat=setInterval(()=>api('ping',{lease:l,metrics:{}}).catch(()=>{}),5000);const offer=await p.createOffer();await p.setLocalDescription(offer);const answer=await api('session',{lease:l,sdp:offer.sdp});await p.setRemoteDescription({type:'answer',sdp:answer});await Promise.race([opened,new Promise((_,reject)=>setTimeout(()=>reject(Error('Data channel did not open')),12000))]);source.start();await new Promise(r=>setTimeout(r,(buffer.duration+5)*1000));let sent=0;(await p.getStats()).forEach(x=>{if(x.type==='outbound-rtp'&&x.kind==='audio')sent=x.bytesSent;});source.stop();dest.stream.getTracks().forEach(t=>t.stop());return {context:c.state,seconds:buffer.duration,sentBytes:sent,transcripts:texts,events:events.filter(x=>/speech_|transcription|error/.test(x.type))};}finally{clearInterval(beat);p.close();await c.close();if(l)await api('stop',{lease:l});}})()`;
  const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));console.log(JSON.stringify(r.result.value));
 }
 if(process.argv[2]==='probe'){
  const expression=`(async()=>{let l;const p=new RTCPeerConnection();try{l=(await api('prepare')).lease;p.addTransceiver('audio',{direction:'sendrecv'});p.createDataChannel('oai-events');const offer=await p.createOffer();await p.setLocalDescription(offer);const answer=await api('session',{lease:l,sdp:offer.sdp});await p.setRemoteDescription({type:'answer',sdp:answer});await new Promise(resolve=>{const t=setTimeout(resolve,8000);p.onconnectionstatechange=()=>{if(p.connectionState==='connected'){clearTimeout(t);resolve();}};});return {connection:p.connectionState,remoteSdp:!!p.remoteDescription,microphoneOpened:false};}finally{p.close();if(l)await api('stop',{lease:l});}})()`;
  const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));
  console.log(JSON.stringify(r.result.value));
 }
 const r=await call('Runtime.evaluate',{expression:'({status:document.getElementById("status").textContent,detail:document.getElementById("detail").textContent,metrics,active:!!stream})',returnByValue:true});
 console.log(JSON.stringify(r.result.value));
 if(process.argv[2]==='transcript'){
  const t=await call('Runtime.evaluate',{expression:'({captions:document.getElementById("captions").innerText,events:window.voiceEventLog})',returnByValue:true});console.log(JSON.stringify(t.result.value));
 }
 if(process.argv[2]==='screen'){
  const shot=await call('Page.captureScreenshot',{format:'png'});fs.mkdirSync('verification',{recursive:true});fs.writeFileSync('verification/voice-prototype.png',Buffer.from(shot.data,'base64'));console.log('Saved verification/voice-prototype.png');
 }
}finally{ws.close();}
