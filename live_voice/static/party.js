/* Encounter clocks contain no guest identity or transcript. */
(function(root){
 class PartyFlow{
  constructor({remind,dismiss,hardStop,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){Object.assign(this,{remind,dismiss,hardStop,schedule,cancel});this.idle=null;this.deadline=null;this.hard=null;this.reminders=0;this.closed=false;}
  begin(){this.deadline=this.schedule(()=>this.end('time'),180000);this.hard=this.schedule(()=>{this.close();this.hardStop();},240000);}
  speaking(){this.cancel(this.idle);this.idle=null;}
  listening(){this.speaking();if(!this.closed)this.idle=this.schedule(()=>{this.idle=null;if(this.reminders++===0)this.remind();else this.end('silence');},20000);}
  heard(){this.speaking();this.reminders=0;}
  end(reason){if(this.closed)return;this.closed=true;this.speaking();this.cancel(this.deadline);this.dismiss(reason);}
  close(){this.closed=true;this.speaking();this.cancel(this.deadline);this.cancel(this.hard);}
 }
 if(typeof module!=='undefined')module.exports=PartyFlow;else root.PartyFlow=PartyFlow;
})(globalThis);
