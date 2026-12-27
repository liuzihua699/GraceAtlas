// Compare the shipped, inline preview data against every uncompressed walk.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {AtlasPaths:P}=require('../web/paths.js');
const root=path.resolve(__dirname,'../..'),html=fs.readFileSync(path.join(root,'../艾尔登法环·赐福行旅.html'),'utf8');
const tag='id="atlasPaths">',start=html.indexOf(tag)+tag.length;
assert.ok(start>tag.length);
const packed=JSON.parse(html.slice(start,html.indexOf('</script>',start)));
const src=require('../../data/paths.json');
assert.equal(Object.keys(packed.rows).length,src.count);
const N=Array.from({length:src.size},(_,id)=>({id:String(id)})),lib=P.collection(packed,N);
let points=0,short=0;
for(const [i,row]of Object.entries(src.rows)){
  const data=packed.rows[i],code=P.expand(data[2],packed.fragments);
  assert.equal(code,row[2],i);
  if(typeof data[2]!=='string')short++;
  assert.deepEqual([data[0],data[1],code,...data.slice(3)],row);
  const route=lib.read(+i),a=P.unpack(row[2]);
  assert.deepEqual(route.points,a);
  points+=a.length;
}
const graces=new Set(require('../../data/book.json').graces.map(r=>r[2]));
const g=lib.network(graces),original=P.collection(src,N).network(graces);
for(const [i,rows]of original.incoming){
  for(const [n,edge]of rows.entries()){
    const copy=g.incoming.get(i)[n];
    assert.equal(g.length(copy),original.length(edge));
    assert.deepEqual(g.readLeg(copy),original.readLeg(edge));
  }
}
assert.throws(()=>P.expand([2,''],[[0,'x'],[0,'y'],[2,'z']]),/顺序/);
assert.throws(()=>P.expand([2,''],[]),/顺序/);
assert.ok(short>15000);
console.log('PASS '+src.count+' paths, '+points+' points and '+original.count+' grace links restored exactly, '+short+' compressed paths and '+packed.fragments.length+' shared prefixes');
