'use strict';
// Local guide only. Check original world registration, sampling phase and
// seams separately from the browser's choice of resolution.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sharp=require('sharp'),{tile}=require('../content/guide_tiles.cjs');
const spec=require('../../data/guide-tiles.json'),{maps}=require('../../data/book.json');
const {step,gutter,rects,layers,directory,native}=spec;
sharp.cache(false);sharp.concurrency(1);

async function seams(scale){
 const w=340,h=310,rgb=Buffer.alloc(w*h*3);
 for(let i=0;i<rgb.length;i++)rgb[i]=(i*67+((i/3)|0)*31+(i%261)**2)%256;
 const x=64,y=72,n=256,margin=gutter*2;
 const sample=(x,y,w,h)=>tile(rgb,340,310,scale,x,y,w,h).raw().toBuffer();
 const full=await sample(x,y,2*n,2*n);
 for(const dx of [0,1])for(const dy of [0,1]){
    const ix=dx*(n-gutter),iy=dy*(n-gutter);
    const size=n+gutter;
    const piece=await sample(x+ix,y+iy,size,size);
    for(let j=0;j<size;j++){
       const a=j*size*3,b=((iy+j)*2*n+ix)*3;
       assert.ok(piece.subarray(a,a+size*3).equals(full.subarray(b,b+size*3)),
         'sampling changed across a '+margin+'px overlap at '+scale+'x');
    }
 }
 // A 100% flat region and a ramp must retain their colour and phase.
 const gray=Buffer.alloc(16*16*3,143);
 const blank=await tile(gray,16,16,scale,0,0,16*scale,16*scale).raw().toBuffer();
 assert.ok(blank.every(v=>v===143));
 for(let i=0;i<gray.length;i++)gray[i]=32+12*(Math.floor(i/3)%16);
 const ramp=await tile(gray,16,16,scale,0,0,16*scale,16*scale).raw().toBuffer();
 for(let i=5*scale;i<11*scale;i++){
    assert.ok(Math.abs(32+12*((i+.5)/scale-.5)-ramp[(8*16*scale*scale+i)*3])<=1,'ramp moved');
 }
}

async function validate(){
 assert.match(directory,/^guide-[0-9a-f]{12}$/);
 assert.equal(native,2);assert.equal(gutter,8);
 await seams(2);await seams(4);
 let count=0,bytes=0;
 const dir=path.join(__dirname,'../../tiles',directory);
 async function check(file,w,h){
   const src=sharp(file,{failOn:'warning'}),m=await src.metadata();
   assert.equal(m.format,'webp');assert.equal(m.width,w,file);assert.equal(m.height,h,file);
   if(process.argv.includes('--decode'))assert.equal((await src.raw().toBuffer()).length,w*h*3,file);
   count++;bytes+=fs.statSync(file).size;
 }
 for(let l=0;l<3;l++){
   const sizes=layers[l],[w,h]=sizes[native];
   assert.deepEqual([w,h],l===2?[4879,5940]:[9389,9119]);
   assert.equal(sizes.length,6);
   for(const [z,[tw,th]]of sizes.entries()){
     assert.equal(tw,Math.ceil(w*2**(native-z)));assert.equal(th,Math.ceil(h*2**(native-z)));
     for(let i=0;i<tw;i+=step)for(let j=0;j<th;j+=step){
       const width=Math.min(tw,i+step+gutter)-Math.max(0,i-gutter);
       const height=Math.min(th,j+step+gutter)-Math.max(0,j-gutter);
       await check(path.join(dir,l+'',z+'',i/step+'-'+j/step+'.webp'),width,height);
     }
   }
   await check(path.join(dir,l+'','overview.webp'),...sizes.at(-1));
   const [x,y,r,b]=rects[l],map=maps[l];
   if(l===2){
     const [left,top,right,bottom]=map.image_rect;
     assert.equal(x,left);assert.equal(b,bottom);
     assert.ok(Math.abs((r-x)*4876/w-(right-left))<1e-8);
     assert.ok(Math.abs(y+(b-y)*1488/h-top)<1e-8);
   }else{
     // Known sites on the cropped ground and underground master sheets.
     const [a,c,d,e,f,g]=map.from_world;
     for(const [u,v] of [[9835.773,9723.189],[10739.17,9161.5],[11979.949,9583.692],[13900,14250]]){
       assert.ok(Math.abs((a*u+c*v+d-x)*w/(r-x)-(u-7296))<.12);
       assert.ok(Math.abs((e*u+f*v+g-y)*h/(b-y)-(16512-v))<.12);
     }
   }
 }
 console.log('PASS',count,'guide WebP files,',bytes,'bytes, three registered sheets, six levels, exact overlapping samples',process.argv.includes('--decode')?'fully decoded':'metadata');
}
validate().catch(e=>{console.error(e.stack.slice(0,570));process.exitCode=1});
