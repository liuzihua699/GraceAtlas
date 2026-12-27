// The terrain worker has no access to save data. This distinct worker receives
// only an in-memory snapshot, the public event layout, and a request number.
// Never transfer a WebView2 host-owned shared buffer.
function parseSnapshots(){
 let layout;
 self.onmessage=event=>{
   const {id,buffer,table}=event.data;
   if(table){layout=table;return}
   try{
     const result=AtlasSave.parse(buffer,layout);
     self.postMessage({id,result});
   }catch(e){
     self.postMessage({id,problem:e.message||'存档解析失败'});
   }finally{
     new Uint8Array(buffer).fill(0);
   }
 };
}
class ProfileReader {
 constructor(){this.worker=null;this.failed=false;this.jobs=new Map();this.next=0}
 open(){
   if(this.worker||this.failed||typeof Worker!=='function')return this.worker;
   let addr;
   try{
     const code='('+loadSaveCode.toString()+')();\n('+parseSnapshots.toString()+')();';
     addr=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
     const w=this.worker=new Worker(addr,{name:'GraceAtlas-Save'});
     w.onmessage=e=>{
       const {id,result,problem}=e.data||{};
       const job=this.jobs.get(id);if(!job)return;
       clearTimeout(job.timer);this.jobs.delete(id);
       job.accept({result,problem});
     };
     w.onmessageerror=()=>this.breakWorker();
     w.onerror=e=>{e.preventDefault();this.breakWorker()};
     w.postMessage({table:{groups:data.groups,signals:data.signals}});
   }catch{this.breakWorker()}
   finally{if(addr)URL.revokeObjectURL(addr)}
   return this.worker;
 }
 dispose(){
   this.closed=true;this.breakWorker();
 }
 breakWorker(){
   this.worker?.terminate();this.worker=null;this.failed=true;
   for(const job of this.jobs.values()){clearTimeout(job.timer);job.accept(this.closed?{problem:'已退出页面。'}:null)}
   this.jobs.clear();
 }
 async decode(buffer,file){
   if(this.closed)throw Error('已退出页面。');
   if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==AtlasSave.bytes)throw Error('文件长度不符合 PC 存档。');
   const worker=this.open();
   if(worker){
     // A browser File snapshot can move directly. The native input has to be
     // copied before posting, so that its read-only mapping can be released.
     const bytes=file?buffer:buffer.slice(0);
     const id=++this.next;
     const response=await new Promise(accept=>{
       const timer=setTimeout(()=>this.breakWorker(),12000);
       this.jobs.set(id,{accept,timer});
       try{worker.postMessage({id,buffer:bytes},[bytes])}
       catch{this.breakWorker()}
     });
     if(response?.problem)throw Error(response.problem);
     if(response?.result)return response.result;
   }
   // Older or policy-restricted browsers still support the standard picker.
   // If a worker died after the transfer, read that same selected File again.
   if(!buffer.byteLength&&file)buffer=await file.arrayBuffer();
   return AtlasSave.parse(buffer,data);
 }
}
const profileReader=new ProfileReader();
