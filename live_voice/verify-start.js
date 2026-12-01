// Exercise the real Start handler with synthetic silence, never a room microphone.
(async()=>{
 const media=navigator.mediaDevices,oldCapture=media.getUserMedia.bind(media),oldDevices=media.enumerateDevices.bind(media),oldSend=send;
 const testContext=new AudioContext();await testContext.resume();const tracks=[];
 media.getUserMedia=async()=>{const dest=testContext.createMediaStreamDestination();tracks.push(...dest.stream.getTracks());return dest.stream;};
 media.enumerateDevices=async()=>{if(tracks.some(t=>t.readyState==='live'&&t.enabled))throw Error('Microphone transmission enabled before greeting');const actual=await oldDevices();const speaker=actual.find(d=>d.kind==='audiooutput'&&/Tzumi/i.test(d.label));if(!speaker)throw Error('Missing Tzumi');return [{kind:'audioinput',label:'Madame-ASR-Microphone',deviceId:'synthetic-test-input'},speaker];};
 send=e=>{if(e.type==='response.create')e={...e,response:{...e.response,output_modalities:['text']}};oldSend(e);};
 const until=async(fn,label)=>{const until=Date.now()+30000;while(Date.now()<until){if(fn())return;await new Promise(r=>setTimeout(r,100));}throw Error('Startup check timed out: '+label);};
 try{
  await start();await until(()=>metrics.responses>=1&&!speakerGuard&&fortuneState.question==='desire','greeting and first question');
  const greeting={responses:metrics.responses,partyRunning:!!party,question:fortuneState.question,buttonsReady:[...document.querySelectorAll('#answers button')].every(b=>!b.disabled)};
  submitTouch('Mischief');await until(()=>fortuneState.question==='nature'&&!speakerGuard,'next question');
  await stop('Startup check finished');return {greeting,nextQuestion:fortuneState.question,closed:!stream,providerErrors:metrics.errors,startupMicrophoneMuted:true,browserRoomMicrophoneOpened:false};
 }finally{await stop('Startup check finished');send=oldSend;media.getUserMedia=oldCapture;media.enumerateDevices=oldDevices;tracks.forEach(t=>t.stop());await testContext.close();clearTimeout(resetTimer);fortuneState.reset();renderFortune();rows.clear();inputCaptions.clear();$('captions').replaceChildren();status('Your future has been expecting you.');}
})()
