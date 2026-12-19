'use strict';
const $ = id => document.getElementById(id);
const fortuneState=new MadameFortune.FortuneState();
let uiFollowup=null;
let cameraBusy=false, cameraCount=0;
const handledTools=new Set();
function updateAnswers(){const ready=!!stream&&!speakerGuard&&!generating&&!playing&&!replyPending&&!muted&&!ending&&!stopping&&dc?.readyState==='open';for(const b of ($('answers').querySelectorAll?.('button')||[]))b.disabled=!ready;for(const b of ($('reactions').querySelectorAll?.('button')||[]))b.disabled=!ready||!fortuneState.fortune||fortuneState.phase!=='fortune';$('snapshot').disabled=!ready||cameraBusy||cameraCount>=3||!!fortuneState.fortune;$('reactionHint').textContent=ready?'Your turn · tell Madame, or tap a reaction.':'Madame is speaking · your turn is next.';$('answerHint').textContent=ready?'Your turn · speak or tap an answer':'Wait for the green light.';}
function renderFortune(){
 const f=fortuneState;for(const li of (document.querySelectorAll?.('#progress li')||[])){const phase=li.dataset.phase;const current=phase===f.phase;li.toggleAttribute('aria-current',current);if(current)li.setAttribute('aria-current','step');li.classList.toggle('done',['welcome','signs','fortune','farewell'].indexOf(phase)<['welcome','signs','fortune','farewell'].indexOf(f.phase));}
 $('welcomePanel').hidden=f.phase!=='welcome';$('questionPanel').hidden=!f.question||f.phase==='farewell';$('fortunePanel').hidden=!f.fortune;$('closingPanel').hidden=f.phase!=='farewell'||!!f.fortune;
 if(f.question&&f.phase!=='farewell'){const q=MadameFortune.questions[f.question];$('questionTitle').textContent=q.title;$('questionSymbol').textContent=q.symbol;$('questionCount').textContent=f.question==='topic'?'YOUR FORTUNE IS NEARLY READY':'GETTING TO KNOW YOU';$('answers').replaceChildren();for(const choice of q.choices){const b=document.createElement('button');b.textContent=choice;b.onclick=()=>submitTouch(choice,b);$('answers').append(b);}}
 if(f.fortune){$('fortuneTitle').textContent=f.fortune.title;$('fortuneOmen').textContent=f.fortune.omen;$('fortuneReading').textContent=f.fortune.reading;$('reactionPanel').hidden=f.phase==='farewell';$('fortuneFooter').textContent=f.phase==='farewell'?'Your reading is complete. Take a little mystery with you.':'One reaction, then destiny awaits.';}updateAnswers();
}
function submitTouch(text,button){
 if(!stream||speakerGuard||muted||ending||stopping||dc?.readyState!=='open')return;
 button?.classList.add('selected');party?.heard();guardSpeaker();send({type:'input_audio_buffer.clear'});
 const id='tap-'+Date.now();caption(id,'You',text);send({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text}]}});if(fortuneState.fortune)party?.end('reaction');else send({type:'response.create'});
}
async function snapshot(){
 if($('snapshot').disabled||cameraBusy||!lease||dc?.readyState!=='open')return;
 const g=generation, currentLease=lease;
 cameraBusy=true;guardSpeaker();party?.heard();$('cameraCue').textContent='Camera active · capturing one picture';
 send({type:'input_audio_buffer.clear'});
 try{
  const r=await fetch('/api/snapshot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lease:currentLease})});
  if(!r.ok)throw Error('Camera unavailable');
  const blob=await r.blob();
  if(blob.type!=='image/jpeg'||blob.size>90000)throw Error('Camera image unavailable');
  const image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
  if(g!==generation||lease!==currentLease||ending||stopping||dc?.readyState!=='open')return;
  cameraCount++;$('cameraCue').textContent='Camera off · picture shared';
  send({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:'The guest chose to show you one optional camera picture. Briefly comment on a clearly visible costume, object or gesture if appropriate. If unclear, say so. This is not an answer to your interview question.'},{type:'input_image',image_url:image,detail:'low'}]}});
  const q=MadameFortune.questions[fortuneState.question||'desire'];
  requestPartyReply('Briefly acknowledge the newly shared picture, then ask the same current question: '+q.title+' Choices: '+q.choices.join(', ')+'. Do not advance the interview.');
 }catch{
  if(g===generation&&!stopping&&!ending){$('cameraCue').textContent='Camera off · picture unavailable';releaseSpeaker();}
 }finally{
  if(g===generation){cameraBusy=false;updateAnswers();}
 }
}
function handleUITool(v){
 if(!stream||stopping||ending)return;
 if(handledTools.has(v.call_id))return;handledTools.add(v.call_id);let args,ok=false;try{args=JSON.parse(v.arguments||'{}');if(v.name==='show_question')ok=fortuneState.ask(args.question);else if(v.name==='reveal_fortune')ok=fortuneState.reveal(args);}catch{}
 send({type:'conversation.item.create',item:{type:'function_call_output',call_id:v.call_id,output:ok?'Display updated. The app will request you to speak now.':'Display update rejected. The app will request the current question again.'}});renderFortune();
 if(fortuneState.fortune){uiFollowup='In your French Madame Maxine stage voice, read the displayed fortune verbatim, then invite one short reaction. Title: '+fortuneState.fortune.title+'. Reading: '+fortuneState.fortune.reading;}else{const q=MadameFortune.questions[fortuneState.question||'desire'];uiFollowup='Stay in your cheeky French Madame Maxine persona. Briefly react to the guest’s last answer, then ask ONLY this next question: '+q.title+' Choices: '+q.choices.join(', ')+'. Accept voice or touch. Do not call tools in this spoken response.';}
}
function continueUI(){if(uiFollowup&&!ending&&!stopping){const instructions=uiFollowup;uiFollowup=null;requestPartyReply(instructions);return true;}return false;}
let pc, dc, stream, audio, ctx, lease, heartbeat, limit, frame, stopping=false, muted=false, pressed=false, generation=0;
let generating=false,playing=false,forcedListen=false;
let sessionInstructions='';
const generatingResponses=new Set(),playingResponses=new Set();
let replyPending=false;
const responseKey=v=>v.response_id||v.response?.id||'legacy';
let userSpeaking=false;
let speakerGuard=false,listenTimer;
let party=null,ending=false,queuedDismissal=null,farewell=false,finishTimer,resetTimer;
function requestPartyReply(instructions){guardSpeaker();send({type:'response.create',response:{instructions,tool_choice:'none'}});}
function dismissParty(reason='complete'){
 if(ending||!stream||stopping)return;
 ending=true;queuedDismissal=reason;fortuneState.farewell();renderFortune();guardSpeaker();
 if(!generating&&!playing)startFarewell();
}
function startFarewell(){
 if(!queuedDismissal||farewell||stopping)return;
 const reason=queuedDismissal;queuedDismissal=null;farewell=true;
 requestPartyReply('End this guest encounter now. Reason: '+reason+'. Give ONE short, cheeky, warm dismissal in your French stage voice, at most 25 words. If silence, invite them to send the next guest. If time, say the spirits have another appointment. No new question, no new fortune, no tools. If the reason is reaction, first acknowledge their latest reaction with one quick witty comeback, then dismiss them; if they asked what it meant, give one plain sentence before the goodbye. Leave them smiling.');
 finishTimer=setTimeout(()=>finishParty(),25000);
}
async function finishParty(){
 if(!farewell||stopping)return;
 farewell=false;await stop('The spirits are ready for their next guest');
 const g=generation;resetTimer=setTimeout(()=>{if(g===generation&&!stream){rows.clear();inputCaptions.clear();$('captions').replaceChildren();fortuneState.reset();renderFortune();status('Next guest · press Start');}},8000);
}

function guardSpeaker(){party?.speaking();clearTimeout(listenTimer);speakerGuard=true;updateMic();}
function releaseSpeaker(){if(generating||playing||replyPending)return;clearTimeout(listenTimer);listenTimer=setTimeout(()=>{if(generating||playing||replyPending)return;if(ending){if(farewell)finishParty();else startFarewell();return;}if(continueUI())return;speakerGuard=false;updateMic();if(stream&&!stopping){status(muted?'Microphone muted':'Your turn');if(!muted)party?.listening();}},1200);}
const answeredTurns=new Set();
const inputCaptions=new Map();window.voiceEventLog=[];
let metrics={userTurns:0,responses:0,errors:0,aec:false,muted:false,handsFree:true};
const rows=new Map();
function inputCaption(v){const id=v.item_id;if(!id)return;const state=MadameCaptions.update(inputCaptions.get(id),v);inputCaptions.set(id,state);const fallback=state.state==='failed'?'Transcription failed · please repeat':state.state==='empty'?'No words recovered · please repeat':'Transcribing…';caption(id,'You',state.text||fallback);}
async function api(path, data={}){const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok){let d=await r.json();throw Error(d.error||'Voice request failed');}return r.headers.get('content-type')?.includes('application/sdp')?r.text():r.json();}
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error);}
function caption(id, who, text, append=false){let row=rows.get(id);if(!row){$('captions').querySelector('.placeholder')?.remove();row=document.createElement('div');row.className='utterance '+(who==='You'?'user':'');let label=document.createElement('span');label.className='who';label.textContent=who;row.append(label,document.createElement('span'));$('captions').append(row);rows.set(id,row);}const t=row.lastElementChild;t.textContent=append?t.textContent+text:text;$('captions').scrollTop=$('captions').scrollHeight;}
function send(event){if(event.type==='response.create'&&dc?.readyState==='open'){replyPending=true;if(stream)updateMic();}if(event.type==='response.create'&&sessionInstructions){event={...event,response:{...event.response,instructions:sessionInstructions+'\n\nTHIS TURN: '+(event.response?.instructions||'Continue the interview and tool flow according to the persona above.')+'\nVOICE REMINDER: Deliver this entire spoken reply in distinctly French-accented English, with French rhythm and intonation. Keep ordinary English spelling; change the vocal delivery, not the text. Resume French immediately after any brief explicitly prompted American aside.'}};}if(dc?.readyState==='open')dc.send(JSON.stringify(event));}
function updateMic(){if(stream)stream.getAudioTracks().forEach(t=>t.enabled=!muted&&!speakerGuard&&!generating&&!playing&&!replyPending&&($('handsFree').checked||pressed||forcedListen));const open=!!stream?.getAudioTracks()[0]?.enabled;const cue=$('micCue');cue.className='mic-cue '+(open?'listening':stream&&(speakerGuard||generating||playing||replyPending)?'speaking':'closed');cue.textContent=open?'●  Your turn · speak or tap':stream&&(speakerGuard||generating||playing||replyPending)?'●  Madame’s turn · microphone paused':stream?'●  Microphone muted':'●  Microphone off';$('orb').classList.toggle('listening',open);metrics.muted=muted;metrics.handsFree=$('handsFree').checked;$('mute').textContent=muted?'Unmute microphone':'Mute microphone';$('talk').hidden=$('handsFree').checked||!stream;updateAnswers();}
function receive(e){let v;try{v=JSON.parse(e.data);}catch{return;}const id=v.item_id||v.response_id||'pending';
 window.voiceEventLog.push({type:v.type,item:v.item_id||null,response: v.response_id||v.response?.id||null,micEnabled:!!stream?.getAudioTracks()[0]?.enabled,at:Date.now(),textLength:typeof v.transcript==='string'?v.transcript.length:null,error:v.error?.code||null,responseStatus:v.response?.status||null,finishReason:v.response?.status_details?.reason||v.response?.status_details?.error?.code||null});if(window.voiceEventLog.length>500)window.voiceEventLog.shift();
 if(v.type==='input_audio_buffer.speech_started'&&!speakerGuard&&!generating&&!playing&&!replyPending){party?.speaking();userSpeaking=true;metrics.userTurns++;if(!stopping)status('Listening…');}
 if(v.type==='input_audio_buffer.speech_stopped'){userSpeaking=false;forcedListen=false;updateMic();if(!stopping&&!speakerGuard&&!generating&&!playing&&!replyPending)status('Considering your words…');}
 if(v.type==='input_audio_buffer.committed'){metrics.commits=(metrics.commits||0)+1;inputCaption(v);}
 if(v.type==='conversation.item.input_audio_transcription.delta'){metrics.captionDeltas=(metrics.captionDeltas||0)+1;inputCaption(v);}
 if(v.type==='conversation.item.input_audio_transcription.completed'){metrics.transcriptCompletions=(metrics.transcriptCompletions||0)+1;inputCaption(v);const words=inputCaptions.get(v.item_id)?.text?.trim();if(!words){metrics.transcriptEmpty=(metrics.transcriptEmpty||0)+1;if(stream&&!stopping&&!ending&&!speakerGuard&&!generating&&!playing&&!replyPending){status('Your turn · please try again');party?.listening();}}else if(stream&&!stopping&&!ending&&!speakerGuard&&!answeredTurns.has(v.item_id)){answeredTurns.add(v.item_id);party?.heard();if(fortuneState.fortune)party?.end('reaction');else{guardSpeaker();send({type:'response.create'});}}}
 if(v.type==='conversation.item.input_audio_transcription.failed'){metrics.transcriptFailures=(metrics.transcriptFailures||0)+1;inputCaption(v);$('detail').textContent='Transcription failed for one turn; please repeat.';if(stream&&!stopping&&!ending&&!speakerGuard){status('Your turn · please try again');party?.listening();}}
 if(v.type==='response.function_call_arguments.done'&&['show_question','reveal_fortune'].includes(v.name))handleUITool(v);
 if(v.type==='response.function_call_arguments.done'&&v.name==='dismiss_guest'){send({type:'conversation.item.create',item:{type:'function_call_output',call_id:v.call_id,output:'The host will now request a final dismissal and end the encounter.'}});party?.end('complete');}
 if(v.type==='response.created'){replyPending=false;generatingResponses.add(responseKey(v));generating=true;guardSpeaker();metrics.responses++;status('Madame is speaking…');}
 if(v.type==='response.done'){generatingResponses.delete(responseKey(v));generating=generatingResponses.size>0;if(v.response?.status==='incomplete')$('detail').textContent='The reply ended early · ask Madame to finish her thought.';if(!playing)releaseSpeaker();}
 if(v.type==='output_audio_buffer.started'){playingResponses.add(responseKey(v));playing=true;guardSpeaker();}
 if(v.type==='response.output_audio_transcript.delta')caption(id,'Madame Maxine',v.delta||'',true);
 if(v.type==='response.output_audio_transcript.done')caption(id,'Madame Maxine',v.transcript||'');
 if(v.type==='output_audio_buffer.stopped'||v.type==='output_audio_buffer.cleared'){playingResponses.delete(responseKey(v));playing=playingResponses.size>0;if(!playing&&!generating&&!replyPending){status('Finishing playback…');releaseSpeaker();}}
 if(v.type==='error'){metrics.errors++;$('detail').textContent=v.error?.message||'Voice service error';}
}
async function stop(message='Conversation stopped'){
 if(stopping)return;stopping=true;generation++;
 cameraBusy=false;cameraCount=0;$('cameraCue').textContent='Camera off';
 party?.close();party=null;clearTimeout(finishTimer);clearInterval(heartbeat);clearTimeout(limit);clearTimeout(listenTimer);speakerGuard=false;cancelAnimationFrame(frame);
 stream?.getTracks().forEach(t=>t.stop());stream=null;updateMic();
 if(audio)audio.pause();if(generating)send({type:'response.cancel'});if(playing||generating)send({type:'output_audio_buffer.clear'});
 if(dc?.readyState==='open'&&(userSpeaking||[...inputCaptions.values()].some(v=>!v.finished))){status('Microphone off · finishing captions…');await new Promise(r=>setTimeout(r,2000));}
 dc?.close();pc?.close();dc=pc=null;
 if(audio){audio.pause();audio.srcObject=null;audio.remove();audio=null;}
 if(ctx){await ctx.close().catch(()=>{});ctx=null;}
 const old=lease;lease=null;if(old)await api('stop',{lease:old}).catch(()=>{});
 generatingResponses.clear();playingResponses.clear();replyPending=false;generating=playing=forcedListen=userSpeaking=false;$('start').disabled=false;$('stop').disabled=$('mute').disabled=$('listen').disabled=true;$('orb').classList.remove('active');$('level').style.width='0%';$('talk').hidden=true;status(message);stopping=false;
}
async function start(){generatingResponses.clear();playingResponses.clear();replyPending=false;generating=playing=false;speakerGuard=true;clearTimeout(listenTimer);clearTimeout(resetTimer);ending=farewell=false;queuedDismissal=null;uiFollowup=null;handledTools.clear();fortuneState.reset();renderFortune();answeredTurns.clear();rows.clear();inputCaptions.clear();$('captions').replaceChildren();const g=++generation;$('start').disabled=true;$('stop').disabled=false;$('detail').textContent='';status('Preparing microphone and speaker…');
 try{
  const prepared=await api('prepare');if(g!==generation){await api('stop',{lease:prepared.lease});return;}lease=prepared.lease;sessionInstructions=prepared.instructions||'';
  const thisLease=lease;heartbeat=setInterval(async()=>{try{if(pc){const stats=await pc.getStats();stats.forEach(v=>{if(v.type==='outbound-rtp'&&v.kind==='audio')metrics.sentBytes=v.bytesSent;});}metrics.micEnabled=!!stream?.getAudioTracks()[0]?.enabled;if(lease===thisLease)await api('ping',{lease:thisLease,metrics});}catch{if(lease===thisLease)stop('Connection ended');}},5000);
  const temporary=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:true,channelCount:1}});
  if(g!==generation){temporary.getTracks().forEach(t=>t.stop());return;}temporary.getAudioTracks().forEach(t=>t.enabled=false);stream=temporary;
  const devices=await navigator.mediaDevices.enumerateDevices();
  const mic=devices.find(d=>d.kind==='audioinput'&&/Madame-ASR-Microphone/i.test(d.label));
  const speaker=devices.find(d=>d.kind==='audiooutput'&&/Tzumi/i.test(d.label));
  if(!mic||!speaker)throw Error('The reSpeaker microphone or Tzumi speaker is missing.');
  if(!/Madame-ASR-Microphone/i.test(temporary.getAudioTracks()[0].label)){
   const captured=await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:mic.deviceId},echoCancellation:true,noiseSuppression:false,autoGainControl:true,channelCount:1}});
   if(g!==generation){captured.getTracks().forEach(t=>t.stop());return;}captured.getAudioTracks().forEach(t=>t.enabled=false);temporary.getTracks().forEach(t=>t.stop());stream=captured;
  }
  muted=false;pressed=false;updateMic();
  const settings=stream.getAudioTracks()[0].getSettings();metrics={userTurns:0,responses:0,errors:0,aec:!!settings.echoCancellation,muted:false,handsFree:$('handsFree').checked};
  $('detail').textContent='reSpeaker ASR channel → '+(metrics.aec?'browser AEC requested':'browser AEC unavailable')+' → Tzumi · turn-taking safeguard';
  audio=document.createElement('audio');audio.autoplay=true;audio.volume=Number($('volume').value)/100;document.body.append(audio);if(audio.setSinkId){try{await audio.setSinkId(speaker.deviceId);}catch{$('detail').textContent+=' · using the Pi’s selected Tzumi output';}}
  ctx=new AudioContext();await ctx.resume();const analyser=ctx.createAnalyser();analyser.fftSize=512;ctx.createMediaStreamSource(stream).connect(analyser);const data=new Uint8Array(analyser.fftSize);
  function meter(){if(!stream)return;analyser.getByteTimeDomainData(data);const rms=Math.sqrt(data.reduce((a,v)=>a+(v-128)**2,0)/data.length);metrics.micLevel=Math.round(rms*100)/100;$('level').style.width=Math.min(100,rms*4)+'%';frame=requestAnimationFrame(meter);}meter();
  pc=new RTCPeerConnection();pc.ontrack=e=>{audio.srcObject=e.streams[0];audio.play().catch(()=>status('Tap Start again to enable speaker playback',true));};
  pc.onconnectionstatechange=()=>{if(pc?.connectionState==='failed')stop('Voice connection lost');};stream.getTracks().forEach(t=>pc.addTrack(t,stream));
  dc=pc.createDataChannel('oai-events');dc.onmessage=receive;dc.onopen=()=>{party=new PartyFlow({remind:()=>{if(stream&&!stopping&&!ending)requestPartyReply('The guest has been quiet. Give one short playful invitation to answer the last question when the crystal is green. Ask only that question; do not advance the interview.');},dismiss:dismissParty,hardStop:()=>stop('Encounter finished · next guest, press Start')});party.begin();fortuneState.ask('desire');renderFortune();guardSpeaker();status('Welcome to Madame’s booth');$('orb').classList.add('active');$('mute').disabled=$('listen').disabled=false;send({type:'response.create',response:{tool_choice:'none',instructions:'Welcome your guest in Madame Maxine’s distinctly French voice. Briefly say one voice at a time, speak when the crystal turns green. Ask what draws them here: love, fortune, adventure, or mischief. Ask just this first question, then wait. Follow the party interview and persona instructions throughout.'}});};
  const offer=await pc.createOffer();await pc.setLocalDescription(offer);const sdp=await api('session',{lease,sdp:offer.sdp});if(g!==generation)return;await pc.setRemoteDescription({type:'answer',sdp});
  limit=setTimeout(()=>stop('Encounter finished · next guest, press Start'),245000);
 }catch(e){await stop();status(e.message||'Could not start voice',true);}
}
for(const b of (document.querySelectorAll?.('[data-reaction]')||[]))b.onclick=()=>submitTouch(b.dataset.reaction,b);
$('start').onclick=start;$('stop').onclick=()=>stop();$('mute').onclick=()=>{muted=!muted;updateMic();if(muted)party?.speaking();else if(!speakerGuard)party?.listening();status(muted?'Microphone muted':'Listening…');};$('handsFree').onchange=updateMic;
$('snapshot').onclick=snapshot;
$('listen').onclick=()=>{if(generating)send({type:'response.cancel'});if(playing||generating)send({type:'output_audio_buffer.clear'});muted=false;forcedListen=true;status('Stopping playback · then go ahead');releaseSpeaker();};
$('volume').oninput=()=>{const v=Number($('volume').value);$('volumeValue').textContent=v+'%';if(audio)audio.volume=v/100;};
$('talk').onpointerdown=e=>{e.preventDefault();pressed=true;updateMic();$('talk').setPointerCapture(e.pointerId);};
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('talk').addEventListener(event,()=>{pressed=false;updateMic();});
$('clear').onclick=()=>{rows.clear();inputCaptions.clear();$('captions').replaceChildren();};
$('office').onclick=async()=>{await stop();await api('office',{lease:null});};
window.addEventListener('pagehide',()=>{stream?.getTracks().forEach(t=>t.stop());pc?.close();if(lease)navigator.sendBeacon('/api/stop',new Blob([JSON.stringify({lease})],{type:'application/json'}));});
