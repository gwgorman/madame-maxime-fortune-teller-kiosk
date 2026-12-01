const {test}=require('node:test');const assert=require('node:assert/strict');const {update}=require('./static/captions.js');
test('incremental words survive an empty final transcript',()=>{
 let v=update({}, {type:'input_audio_buffer.committed'});
 v=update(v,{type:'conversation.item.input_audio_transcription.delta',delta:'Bonjour'});
 v=update(v,{type:'conversation.item.input_audio_transcription.delta',delta:' Madame'});
 v=update(v,{type:'conversation.item.input_audio_transcription.completed',transcript:''});
 assert.equal(v.text,'Bonjour Madame');assert.equal(v.state,'done');
});
test('complete transcript replaces partial rather than duplicating it',()=>{
 const v=update({text:'Bon',state:'partial'},{type:'conversation.item.input_audio_transcription.completed',transcript:'Bonjour'});
 assert.equal(v.text,'Bonjour');
});
test('empty and failed transcripts are explicit states',()=>{
 assert.equal(update({}, {type:'conversation.item.input_audio_transcription.completed',transcript:''}).state,'empty');
 assert.equal(update({}, {type:'conversation.item.input_audio_transcription.failed'}).state,'failed');
});
