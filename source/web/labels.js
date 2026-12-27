// Rectangles use CSS pixels, independent of the canvas backing store scale.
class AtlasLabels {
 constructor(width,height,mini){
   this.w=width;this.h=height;
   this.taken=[[0,0,width,Math.min(70,height*.14)],[width-100,67,100,119],[width-74,height-276,74,276],[0,height-49,width,49]];
   if(mini)this.taken.push(mini);
   this.dots=[];
 }
 dot(x,y,r){this.dots.push([x-r,y-r,2*r,2*r])}
 static meet(a,b,pad=3){
  return a[0]+a[2]+pad>b[0]&&b[0]+b[2]+pad>a[0]&&a[1]+a[3]+pad>b[1]&&b[1]+b[3]+pad>a[1];
 }
 open(a){
  return a[0]>=4&&a[1]>=4&&a[0]+a[2]+4<=this.w&&a[1]+a[3]+4<=this.h&&!this.taken.some(b=>AtlasLabels.meet(a,b));
 }
 add(x,y,w,h,dist=29,below=false,essential=false){
  if(x<-12||x>this.w+12||y<-12||y>this.h+12||w+9>this.w)return;
  const left=x-dist-w,right=x+dist,top=y-dist-h,bottom=y+dist,mid=x-w/2;
  const choices=[[mid,top],[mid,bottom],[right,y-h/2],[left,y-h/2],[x-w+9,top],[x-9,top],[x-w+9,bottom],[x-9,bottom]];
  if(below)[choices[0],choices[1]]=[choices[1],choices[0]];
  let best,loss=Infinity;
  for(const [u,v]of choices){
    const a=[Math.floor(Math.max(5,Math.min(this.w-w-5,u))),Math.floor(v),w,h];
    if(!this.open(a))continue;
    const count=this.dots.reduce((s,b)=>s+Number(AtlasLabels.meet(a,b,1)),0);
    if(!count){best=a;break}
    if(essential&&count<loss){loss=count;best=a}
  }
  if(best)this.taken.push(best);
  return best;
 }
}
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasLabels;
