// Text-only provider integration check. No getUserMedia, no speaker playback.
(async()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(test,label){const end=Date.now()+25000;while(Date.now()<end){if(test())return;await wait(100);}throw Error('Timed out: '+label);}
 const originalSend=send;
 window.restoreDiagnosticSend=()=>{send=originalSend;};
 send=e=>{if(e.type==='response.create')e={...e,response:{...e.response,output_modalities:['text']}};originalSend(e);};
 const stages=[];window.flowDiagnostic={stages,errors:[]};
 try{
  lease=(await api('prepare')).lease;
  stream={getAudioTracks:()=>[{enabled:true}],getTracks:()=>[]};
  party={heard(){},speaking(){},listening(){},end:dismissParty,close(){}};
  pc=new RTCPeerConnection();pc.addTransceiver('audio',{direction:'sendrecv'});
  dc=pc.createDataChannel('oai-events');dc.onmessage=e=>{const v=JSON.parse(e.data);if(v.type==='error')window.flowDiagnostic.errors.push(v.error?.code||'unknown');receive(e);};
  const opened=new Promise(r=>dc.onopen=r);const offer=await pc.createOffer();await pc.setLocalDescription(offer);
  const sdp=await api('session',{lease,sdp:offer.sdp});await pc.setRemoteDescription({type:'answer',sdp});await opened;
  fortuneState.ask('desire');renderFortune();speakerGuard=false;updateMic();
  send({type:'conversation.item.create',item:{type:'message',role:'assistant',content:[{type:'output_text',text:'What draws you here—love, fortune, adventure or mischief?'}]}});
  for(const [answer,next] of [['Mischief','nature'],['Curious','omen'],['Raven','honesty'],['Frank','topic'],['Surprise me','fortune']]){
   submitTouch(answer);await until(()=>next==='fortune'?!!fortuneState.fortune:fortuneState.question===next,next);await until(()=>!speakerGuard&&!generating&&!uiFollowup,'ready '+next);stages.push(next);
  }
  if(window.flowDiagnostic.errors.length)throw Error('Provider errors: '+window.flowDiagnostic.errors.join(','));
  return {stages,fortuneVisible:!$('fortunePanel').hidden,title:$('fortuneTitle').textContent,reactionsEnabled:[...document.querySelectorAll('#reactions button')].every(b=>!b.disabled),browserMicrophoneOpened:false};
 }catch(e){await stop('Diagnostic finished');window.restoreDiagnosticSend();throw e;}
})()
