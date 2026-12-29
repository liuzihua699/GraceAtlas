'use strict';
// Offline guide only. Inputs are the three discovered maps from
// https://www.reddit.com/r/fromsoftware/comments/1fvihbr/
// Never fetch files, read the game, scan save folders or change panel assets.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),sharp=require('sharp'),{detail}=require('./guide_filter.cjs');
const root=path.resolve(__dirname,'../..');
const sources=[
  ['surface','Lands Between',9389,9119,'19497aaa774b7f864c8a24c9e4670b1da135d52b7013ffafe8884c3e68156a42'],
  ['underground','Lands Between Underground',9389,9119,'a0f897956e92da956ccd4e7ddafb8fbc84bb84b5d5fa5cd1bb82e7c4e663accc'],
  ['shadow','Land of Shadows',4879,5940,'f7b651f4912d9865c4640d0e116842f5a4f16d580857e7164c3ac9bda7359b09']
];
const factors=[4,2,1,.5,.25,.125],step=768,gutter=8;
const hash=crypto.createHash('sha256');
for(const file of [__filename,require.resolve('./guide_filter.cjs')])hash.update(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n'));
const directory='guide-'+hash.digest('hex').slice(0,12),out=path.join(root,'tiles',directory);
const spec={version:1,directory,step,gutter,native:2,layers:{},rects:[]};

function bounds(layer,w,h,map){
  if(layer===2){
    // The existing Shadow map begins below the tall strip at the top.
    const [left,top,right,bottom]=map.image_rect,dx=(right-left)/4876,dy=(bottom-top)/4452;
    return [left,top-1488*dy,left+w*dx,bottom];
  }
  // Both base-game sheets are cropped to the same world border. One
  // texel is one game metre. Centre the small shear of the existing UV fit.
  const [a,b,c,d,e,f]=map.from_world;
  const left=7296*a+(16512-h/2)*b+c,top=(7296+w/2)*d+16512*e+f;
  return [left,top,left+w*a,top-h*e];
}

async function verify(file,expected){
  const sha=crypto.createHash('sha256');
  for await(const block of fs.createReadStream(file))sha.update(block);
  assert.equal(sha.digest('hex'),expected,'Unknown map crop or revision. Refusing to misplace markers.');
}
function readRect(rgb,w,h,x,y,width,height){
  assert(x>=0&&y>=0&&x+width<=w&&y+height<=h);
  const row=width*3,out=Buffer.allocUnsafe(row*height);
  for(let i=0;i<height;i++){
    const p=((i+y)*w+x)*3;
    rgb.copy(out,i*row,p,p+row);
  }
  return out;
}
function raw(rgb,width,height){
  return sharp(rgb,{raw:{width,height,channels:3}});
}
function tile(rgb,w,h,factor,x,y,width,height){
  if(factor<=1)return raw(readRect(rgb,w,h,x,y,width,height),width,height);
  // Neighbourhood filters require a second margin outside the WebP gutter.
  const border=9,x0=Math.max(0,Math.floor(x/factor)-border),y0=Math.max(0,Math.floor(y/factor)-border);
  const nx=Math.min(w,Math.ceil((x+width)/factor)+border)-x0;
  const ny=Math.min(h,Math.ceil((y+height)/factor)+border)-y0;
  const pixels=readRect(rgb,w,h,x0,y0,nx,ny);
  const candidate=pixels[0];
  if(candidate===pixels[1]&&candidate===pixels[2]&&pixels.every(v=>v===candidate)){
    return raw(Buffer.alloc(3*width*height,candidate),width,height);
  }
  const enlarged=detail(pixels,nx,ny,factor);
  return raw(enlarged,nx*factor,ny*factor).extract({left:x-x0*factor,top:y-y0*factor,width,height});
}
async function encode(img,file,quality){
  const data=await img.webp({quality,effort:3,smartSubsample:true}).toBuffer();
  assert.ok(data.length>24&&data.toString('ascii',8,12)==='WEBP');
  fs.writeFileSync(file+'.partial',data);
  fs.renameSync(file+'.partial',file);
  return data.length;
}

async function build(layer,file,map){
  const [name,,w,h]=sources[layer];
  const image=sharp(file,{limitInputPixels:w*h}).flatten({background:'#172824'}).removeAlpha().toColourspace('srgb');
  const {data:rgb,info}=await image.raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[w,h,3]);
  const sizes=spec.layers[layer]=factors.map(k=>[Math.ceil(k*w),Math.ceil(k*h)]);
  spec.rects[layer]=bounds(layer,w,h,map);
  for(let z=sizes.length-1;z>=0;z--){
    const [width,height]=sizes[z],factor=factors[z],folder=path.join(out,String(layer),String(z));
    fs.mkdirSync(folder,{recursive:true});
    const original=factor>=1,sw=original?w:width,sh=original?h:height;
    const data=original?rgb:await raw(rgb,w,h).resize(width,height,{fit:'fill',kernel:'lanczos3'}).raw().toBuffer();
    if(z===sizes.length-1)await encode(raw(data,sw,sh),path.join(folder,'..','overview.webp'),90);
    let bytes=0,done=0;
    const start=Date.now(),columns=Math.ceil(width/step),rows=Math.ceil(height/step);
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const x=i*step,y=j*step,l=Math.max(0,x-gutter),t=Math.max(0,y-gutter);
      const tw=Math.min(width,x+step+gutter)-l,th=Math.min(height,y+step+gutter)-t;
      const output=path.join(folder,i+'-'+j+'.webp');
      // Atomic writes make an interrupted build safe to resume.
      if(fs.existsSync(output)){
        const m=await sharp(output).metadata();
        assert.ok(m.format==='webp'&&m.width===tw&&m.height===th);
        bytes+=fs.statSync(output).size;
      }else{
        bytes+=await encode(tile(data,sw,sh,factor,l,t,tw,th),output,factor===1?97:factor>1?92:94);
      }
      if(++done%250===0)console.log(name,z,done+'/'+columns*rows,(bytes/1048576).toFixed(1)+' MiB');
    }
    console.log(name,z,width,height,done,bytes,((Date.now()-start)/1000).toFixed(1)+'s');
  }
}

async function main(){
  if(process.argv.length!==3)throw Error('Usage: node source/content/guide_tiles.cjs <Maps_merged_cropped>');
  const folder=path.resolve(process.argv[2]),files=[];
  sharp.cache(false);sharp.concurrency(1);
  const {maps}=JSON.parse(fs.readFileSync(path.join(root,'data/book.json'),'utf8'));
  for(const [name,label,,,sha]of sources){
    const original=path.join(folder,'Map - '+label+' (Discovered).png');
    const file=fs.existsSync(original)?original:path.join(folder,name+'.png');
    await verify(file,sha);files.push(file);
  }
  console.log('Verified three registered maps.',directory);
  for(const layer of [0,1,2])await build(layer,files[layer],maps[layer]);
  const manifest=path.join(root,'data/guide-tiles.json');
  fs.writeFileSync(manifest+'.partial',JSON.stringify(spec));
  fs.renameSync(manifest+'.partial',manifest);
  console.log('Local guide pyramid ready. Rebuild the standalone page.');
}
if(require.main===module)main().catch(err=>{console.error(err.message);process.exitCode=1});
module.exports={tile,bounds};
