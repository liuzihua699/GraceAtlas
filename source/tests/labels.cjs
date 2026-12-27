const L=require('../web/labels.js'),assert=require('node:assert/strict');
let count=0,called=0;
for(const [w,h]of [[980,668],[530,512],[382,634],[1650,825]])for(let n=-160;n<=160;n+=8)for(let t=-112;t<=112;t+=8){
 const x=w*.5,y=h*.5,xx=x+n,yy=y+t;
 const l=new L(w,h,w>720?[24,78,190,150]:null);
 l.taken.push([x-19,y-19,38,38],[xx-21,yy-21,42,42]);
 const a=l.add(xx,yy,112,28,29,yy<125,true),b=l.add(x,y,64,20,24,true);
 if(a)count++;
 if(a&&b){assert.ok(!L.meet(a,b));called++}
 if(a)assert.ok(!L.meet(a,[x-19,y-19,38,38]));
 if(b)assert.ok(!L.meet(b,[xx-21,yy-21,42,42]));
}
assert.ok(count>4700&&called>4100,count+' / '+called);
const l=new L(992,652);
l.taken.push([480,306,38,38],[467,381,42,42]);
const target=l.add(488,402,115,28,29,false,true),me=l.add(499,325,64,20,24,true);
assert.ok(me&&target&&!L.meet(me,target));
console.log('PASS map label collisions, '+count+' map cases, '+called+' concurrent player and target labels');
