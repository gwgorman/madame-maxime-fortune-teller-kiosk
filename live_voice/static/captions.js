/* Pure transcript reducer; keep partial text if a final event is empty. */
(function(root){
 function update(old={},event){
  const v={text:old.text||'',state:old.state||'pending',finished:!!old.finished};
  if(event.type==='input_audio_buffer.committed')return v;
  if(event.type.endsWith('.delta')){v.text+=typeof event.delta==='string'?event.delta:'';v.state=v.finished?'done':'partial';}
  if(event.type.endsWith('.completed')){const final=event.transcript||event.text;v.text=typeof final==='string'&&final.trim()?final:v.text;v.finished=true;v.state=v.text.trim()?'done':'empty';}
  if(event.type.endsWith('.failed')){v.finished=true;v.state='failed';}
  return v;
 }
 root.MadameCaptions={update};if(typeof module!=='undefined')module.exports={update};
})(globalThis);
