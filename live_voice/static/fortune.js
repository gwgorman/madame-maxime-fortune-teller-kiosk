(function(root){
 const questions={
  desire:{title:'What draws you here?',choices:['Love','Fortune','Adventure','Mischief'],symbol:'✦'},
  nature:{title:'What is your nature?',choices:['Bold','Cautious','Curious','Chaotic'],symbol:'✧'},
  omen:{title:'Choose your omen',choices:['Moon','Key','Flame','Raven'],symbol:'☾'},
  honesty:{title:'How honest should Madame be?',choices:['Gentle','Frank','Merciless'],symbol:'◇'},
  topic:{title:'Where shall we look?',choices:['Love','Work','Change','A secret','Surprise me'],symbol:'✦'}
 };
 class FortuneState{
  constructor(){this.reset();}
  reset(){this.phase='welcome';this.question=null;this.fortune=null;}
  ask(key){if(!questions[key]||this.fortune||this.phase==='farewell')return false;const keys=Object.keys(questions);if(this.question&&keys.indexOf(key)<keys.indexOf(this.question))return false;this.question=key;this.phase='signs';return true;}
  reveal(data){if(this.phase==='farewell'||this.fortune||!data||typeof data.title!=='string'||typeof data.reading!=='string'||!data.title.trim()||!data.reading.trim())return false;this.fortune={title:data.title.trim().slice(0,100),omen:typeof data.omen==='string'?data.omen.slice(0,50):'',reading:data.reading.trim().slice(0,1400)};this.question=null;this.phase='fortune';return true;}
  farewell(){this.phase='farewell';}
 }
 const exported={FortuneState,questions};if(typeof module!=='undefined')module.exports=exported;else root.MadameFortune=exported;
})(globalThis);
