/* PC BND4 .sl2 / .co2 reader. Never opens a file by itself and never writes a byte.
   The slot profile table, not stale character bytes in deleted slots, controls visibility.
   Event positions use the MIT-licensed Hapfel Jul 2026 table, see credits/SaveFlags-MIT.txt.
   No Steam ID, passwords, file bytes, login data or party settings in returned state. */
(function(exports) {
'use strict';
const byteLength = 0x1ba03d0, slotSize = 0x280010, summary = 0x19003a0, active = summary+0x1964;
const eventLength = 0x1bf99f, utf16 = new TextDecoder('utf-16le');
const check = (v,msg) => {if(!v)throw new Error(msg)};
const md5 = globalThis.SparkMD5 ?? (typeof require==='function'?require('./lib/spark-md5.min.js'):null);
function blockId(v) {
  if(v===0xffffffff)return '';
  return 'm'+[v>>>24,(v>>>16)&255,(v>>>8)&255,v&255].map(x=>String(x).padStart(2,'0')).join('_');
}
// 64 uint32 slots, bit 0 means learned. Unlock order differs from inventory IDs.
// Data correspondence from er-save-manager (MIT), gestures.py. Exclude unused poses.
const gestureKeys=new Map();
for(const [first,n,item] of [[1,11,9000],[41,6,9011],[61,1,9017],[81,2,9018],
 [101,5,9020],[121,1,9026],[141,4,9027],[161,1,9031],[181,6,9032],[195,2,9039],
 [201,3,9041],[207,4,9045],[217,1,9049],[219,1,9049],[223,2,2009001],
 [227,1,2009000],[229,2,2009003],[233,1,2009000]]){
 for(let n0=0;n0<n;n0++)gestureKeys.set(first+2*n0,'g:'+(item+n0));
}
function poses(cells){
 const list=new Set(),result={};
 if(cells.length!==64)return null;
 for(const value of cells){
   if(value>=0xfffffffe)continue;
   const k=gestureKeys.get(value|1);
   if(k){list.add(value|1);if(value&1)result[k]=1}
 }
 return list.size>=46?result:null;
}
function parse(buffer, database, options={}) {
  check(buffer instanceof ArrayBuffer && buffer.byteLength===byteLength,
    '文件长度不符合 PC 版艾尔登法环存档。请选完整的 ER0000.sl2、.co2 或备份。');
  const bytes = new Uint8Array(buffer), v = new DataView(buffer);
  const u8 = i=>v.getUint8(i), u16=i=>v.getUint16(i,true), u32=i=>v.getUint32(i,true), f32=i=>v.getFloat32(i,true);
  const vector=i=>[f32(i),f32(i+4),f32(i+8)];
  const text=(i,n)=>utf16.decode(bytes.subarray(i,i+n)).split('\0',1)[0].trim();
  const magic=(i,str)=>[...str].every((x,k)=>u8(i+k)===x.charCodeAt(0));
  check(magic(0,'BND4')&&u32(12)===12&&u32(16)===64&&u32(32)===32&&u32(40)===768,
        '不支持此文件头。仅支持 PC 原版结构及兼容的联机模组存档。');
  const digest=(start,n)=>{
    const sum=md5.ArrayBuffer.hash(buffer.slice(start+16,start+n),true);
    return sum.length===16 && bytes.subarray(start,start+16).every((x,i)=>sum.charCodeAt(i)===x);
  };
  for(let k=0;k<12;k++){
    const e=0x40+k*32,offset=k<10?0x300+k*slotSize:k===10?summary:0x19603b0;
    check(u32(e+16)===offset&&u32(e+8)===(k<10?slotSize:k===10?0x60010:0x240020),
          '存档分区不完整，请稍后重读。');
  }
  check(digest(summary,0x60010),'角色目录校验失败，文件可能仍在写入。请稍后重读或选备份。');
  const slots=[];
  const issues=[];
  const readCharacter=(slot)=>{
    const start=768+slot*slotSize, base=start+16, end=start+slotSize,ver=u32(base);
    const profile=active+10+0x24c*slot;
    check(digest(start,slotSize),'角色数据校验失败，请等游戏写完后再读');
    check(ver>0 && ver<2000,'角色版本不支持');
    let p=base+32;
    const skip=n=>{p+=n;check(n>=0&&p<=end,'角色分区越界')};
    function sized(unit,max,what){
      const n=u32(p);check(n<=max,what+'长度无效');skip(4+n*unit);return n;
    }
    const refs=new Map(),attached=new Map();
    for(let j=0,count=ver<=81?5118:5120;j<count;j++){
      const h=u32(p),type=h>>>28,uid=u32(p+4)&0xfffffff;
      if(type===8||type===9||type===12){
        refs.set(h,(type===8?'w:':type===9?'p:':'e:')+uid);
        if(type===8&&u32(p+16)>>>28===12)attached.set(h,u32(p+16));
      }
      skip(type===8?21:type===9?16:8);
    }
    const name=text(p+0x94,32),level=u32(p+96),runes=u32(p+100);
    check(level>0&&level<10000&&name.length>0,'角色属性异常');
    const stats=Array.from({length:8},(_,i)=>u32(p+0x34+i*4));
    const equipment=Array.from({length:6},(_,i)=>u32(p+0x1b0+0xd0+0x58+0x1c+4*i)).filter(id=>id!==0xffffffff);
    const playTime=Math.floor((u32(base+8)+u32(base+12)*4294967296)/1000);
    const summaryMatch=name===text(profile,32)&&level===u32(profile+34);
    const inventory={bag:{},box:{},bound:{},unresolved:0};
    const add=(where,id,count)=>{
      if(id)where[id]=(where[id]||0)+count;
      else inventory.unresolved++;
    };
    function pack(capacity,where){
      const expected=u32(p);skip(4);
      check(expected<=capacity,'行囊分区计数异常');
      let count=0;
      for(let j=0;j<capacity;j++){
        const h=u32(p),qty=u32(p+4);skip(12);
        if(!qty||!h||h===0xffffffff)continue;
        count++;
        const type=h>>>28;
        const id=type===10||type===11?(type===10?'a:':'g:')+(h&0xfffffff):refs.get(h);
        add(where,id,qty);
        if(attached.has(h))add(inventory.bound,refs.get(attached.get(h)),1);
      }
      check(count===expected,'行囊条目与计数不符');
    }
    skip(0x1b0+0xd0+0x58+0x1c+0x58+0x58);
    pack(0xa80,inventory.bag);pack(0x180,inventory.bag);
    skip(8+0x74+0x8c+0x18);
    sized(8,4096,'箭矢');
    skip(0x9c+0xc+0x12f);
    pack(0x780,inventory.box);pack(0x80,inventory.box);
    inventory.gestures=poses(Array.from({length:64},(_,k)=>u32(p+8+k*4)));
    skip(8+0x100);
    sized(4,65536,'区域');
    skip(0x28);
    const blood=u8(p);check(blood<2,'血迹标记异常');skip(1+blood*0x44);
    const cycle=u32(p);skip(8);
    skip(4);sized(1,0x10000,'地图菜单');
    // TrophyEquipData stores least significant bit first. These are independent
    // of both current ownership and the event flags at the map coordinates.
    const trophies=[u32(p+4)&511,u32(p+20)&8191,u32(p+36)&255];
    skip(0x34);
    const historyN=u32(p), history=[];
    const recordSize=ver<=200?16:8;
    check(historyN<=(ver<=200?7000:14000)&&u32(p+4)===0,'物品历史异常');
    for(let j=0;j<historyN;j++){
      const off=p+8+j*recordSize;
      if(u8(off+4)===1)history.push(u32(off));
    }
    skip(0x1b588);
    check(u16(p)===174&&u16(p+2)===1,'教程区布局不兼容');
    skip(4);sized(1,65536,'教程');
    skip(3);
    const deaths=u32(p),rested=u32(p+13);
    skip(26);
    const ev=p;
    skip(eventLength+1);
    const flags=Object.create(null);
    for(const id of database.signals){
      const group=database.groups[Math.floor(id/1000)];
      if(!Number.isInteger(group)||group<0)continue;
      const bit=id%1000,idx=125*group+(bit>>3);
      if(idx>=0&&idx<eventLength)flags[id]=!!(u8(ev+idx)&(128>>(bit&7)));
    }
    const geometry=Object.create(null);
    const readGeometry=(i,length,second)=>{
      if(!length)return;
      check(length>=8&&magic(i,second?'FOEG':'MOEG'),'采集区布局不兼容');
      const limit=i+length;
      for(let k=i+8;k+16<=limit;){
        const map=u32(k);if(map===0xffffffff)break;
        const size=u32(k+4),n=u32(k+8);
        check(size>=16+n*8&&size<=limit-k&&n<131072,'采集记录越界');
        const key=blockId(map);
        for(let j=0;j<n;j++){
          const off=k+16+j*8,state=u32(off)&32767;
          if(second?state===1:state===2||state===3)geometry[key+':'+u32(off+4)+':'+(u32(off)>>>15)]=true;
        }
        k+=size;
      }
    };
    for(let j=0;j<5;j++){
      const off=p+4,len=sized(1,j<2?0x10000:0x100000,'世界状态');
      if(j===2||j===3)readGeometry(off,len,j===3);
    }
    check(p+61<=end,'坐标记录不完整');
    let map=blockId(u32(p+12)),xyz=vector(p);
    if(!map||!xyz.every(a=>Number.isFinite(a)&&Math.abs(a)<100000)){map=blockId(u32(base+4));xyz=null}
    return {slot,name,level,runes,stats,playTime,cycle,version:ver,deaths,rested,map,xyz,flags,geometry,history,trophies,equipment,inventory,
      summaryMatch,source:'file',geoKnown:true,slotTime:u32(profile+38)};
  };
  for(let i=0;i<10;i++){
    check(u8(active+i)<=1,'角色目录格式异常');
    if(u8(active+i)!==1)continue;
    try {slots.push(readCharacter(i))}
    catch(err){issues.push('角色槽 '+(i+1)+' · '+err.message)}
  }
  check(slots.length,issues[0]||'这份存档的角色目录为空。');
  return {slots,issues};
}
exports.poses=poses;
exports.parse=parse;
exports.bytes=byteLength;
exports.blockId=blockId;
})(typeof module!=='undefined'&&module.exports?module.exports:globalThis.AtlasSave={});
