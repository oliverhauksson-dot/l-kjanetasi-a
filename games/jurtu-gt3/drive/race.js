// Timing trace in seconds at each two-metre station. Each gate counts once.
class Timing {
 constructor(size,previous=0,saved=null){
  this.size=size;this.best=previous;this.record=null;this.pb=[null,null,null];
  if(saved?.trace?.length===size+1&&saved.trace.every((x,i,a)=>Number.isFinite(x)&&(!i||x>=a[i-1]))){
   if(!previous||saved.trace[size]<=previous+.001){
    this.record=saved.trace;this.best=this.record[size]
   }
   if(saved.pb?.length===3)this.pb=saved.pb
  }
  this.reset()
 }
 reset(){this.last=null;this.banner=null;this.start()}
 start(){this.trace=[0];this.splits=[];this.lastGate=0;this.delta=null}
 advance(progress,t,frac=0){
  if(this.banner&&t>this.banner.until)this.banner=null;
  let finish=false;
  while(this.trace.length<=progress&&this.trace.length<=this.size){
   let n=this.trace.length;this.trace.push(t);
   if(n%(this.size/3)===0){
    let i=this.splits.length,split=t-this.lastGate;
    let diff=this.pb[i]===null?null:split-this.pb[i];
    this.splits.push(split);this.lastGate=t;
    if(diff===null||diff<0)this.pb[i]=split;
    this.banner={label:'S'+(i+1),value:split,diff,until:t+4};
    if(n===this.size){
     let faster=!this.best||t<this.best;
     this.last={time:t,splits:this.splits.slice()};
     this.banner={label:faster?'PERSONAL BEST':'LAST LAP',value:t,diff:this.best?t-this.best:null,until:6};
     if(faster){this.best=t;this.record=this.trace}
     this.start();finish=true;break
    }
   }
  }
  if(!finish&&this.record&&progress>=0&&progress<this.size){
   let a=this.record[progress],b=this.record[progress+1];
   this.delta=t-a-(b-a)*Math.max(0,Math.min(1,frac))
  }
  return finish
 }
 reference(t){
  if(!this.record||t>=this.best)return -1;
  let a=0,b=this.size;
  while(b-a>1){let m=(a+b)>>1;if(this.record[m]<=t)a=m;else b=m}
  return a
 }
}
if(typeof module!=='undefined')module.exports=Timing
