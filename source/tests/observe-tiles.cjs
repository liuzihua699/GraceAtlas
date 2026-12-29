'use strict';
// Observe the actual image passed to createImageBitmap. Keep URLs out of
// production's bitmap cache. Attach before the page's first image load.
module.exports=function observeTiles(){
 const sources=new WeakMap(),make=window.createImageBitmap;
 window.tileSource=image=>image.src||sources.get(image)||'';
 if(make)window.createImageBitmap=async function(image,...args){
   const bitmap=await make.call(window,image,...args);
   if(image instanceof HTMLImageElement)sources.set(bitmap,image.src);
   return bitmap;
 };
};
