const assert=require('node:assert/strict'),d=require('../../data/book.json'),A=require('../web/progress.js'),index=A.catalog(d);
let checks=0;
for(const [node,risks] of Object.entries(A.decisionSites)){
 const i=index.ref(node);
 assert.ok(i>=0,node);
 for(const code of risks){
   const a=d.alerts.find(q=>q.id===code);assert.ok(a,code);
   let accepted=0;
   for(const condition of a.when){
      const flags=Object.fromEntries(condition.map(v=>[Math.abs(v),v>0]));
      const m=A.model(index,{slot:0,cycle:0,flags},{});
      if(m.alerts.some(x=>x.id===code)){
        assert.ok(m.risksAt(i).some(x=>x.id===code));
        if(!m.pos)assert.equal(m.risksAt(-1,true).length,0);
        accepted++;
      }
   }
   assert.ok(accepted,code);checks++;
 }
}
const fresh=A.model(index,{flags:{10000850:true,10000800:false,10009706:false,10009709:false}},{});
const boss=index.ref('stormveil.godrick');
assert.ok(fresh.risksAt(boss).some(a=>a.id==='god_neph'));
const met=A.model(index,{flags:{10000850:true,10000800:false,10009706:true,10009709:false}},{});
assert.ok(!met.risksAt(boss).some(a=>a.id==='god_neph'));
const manual=A.model(index,{flags:{}},{});
assert.equal(manual.risksAt(boss).length,0);
console.log('PASS',checks,'quest warnings mapped to important destinations, missing evidence and cleared warnings');
