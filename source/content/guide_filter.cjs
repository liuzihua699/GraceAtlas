'use strict';
// Build-time sampling for the two closest views of the offline atlas.
// All scales share pixel centres. Read beyond the tile before filtering so
// a contour running through a tile boundary is sampled the same on both sides.
function interpolate(rgb,w,h,scale){
  const W=w*scale,H=h*scale;
  const clamp=(i,n)=>Math.min(n-1,Math.max(0,i));
  function axis(n){
    const phases=[];
    for(let d=0;d<scale*n;d++){
      const u=(d+.5)/scale-.5,p=Math.floor(u),t=u-p;
      // Cubic convolution, with replicated edges at the actual world border.
      phases.push([clamp(p-1,n),clamp(p,n),clamp(p+1,n),clamp(p+2,n),
        -.5*t*(1-t)**2,1+t*t*(1.5*t-2.5),.5*t*(1+t*(4-3*t)),-.5*t*t*(1-t)]);
    }
    return phases;
  }
  const X=axis(w),Y=axis(h),tmp=new Float32Array(W*h*3),out=Buffer.allocUnsafe(W*H*3);
  for(let y=0;y<h;y++)for(let x=0;x<W;x++){
    const a=X[x],p=y*w*3,d=(y*W+x)*3;
    for(let c=0;c<3;c++)tmp[d+c]=rgb[p+a[0]*3+c]*a[4]+rgb[p+a[1]*3+c]*a[5]+
      rgb[p+a[2]*3+c]*a[6]+rgb[p+a[3]*3+c]*a[7];
  }
  const row=W*3;
  for(let y=0;y<H;y++){
    const a=Y[y];
    for(let j=0;j<row;j++){
      const v=tmp[a[0]*row+j]*a[4]+tmp[a[1]*row+j]*a[5]+tmp[a[2]*row+j]*a[6]+tmp[a[3]*row+j]*a[7];
      out[y*row+j]=Math.min(255,Math.max(0,Math.round(v)));
    }
  }
  return out;
}

function box(a,tmp,w,h,r){
  const size=2*r+1;
  for(let j=0;j<h*w;j+=w){
    let s=0;
    for(let p=j;p<j+size;p++)s+=a[p];
    for(let p=j+r;p<j+w-r;p++){
      tmp[p]=s/size;
      if(p+1<j+w-r)s+=a[p+r+1]-a[p-r];
    }
  }
  for(let x=r;x<w-r;x++){
    let s=0;
    for(let p=x;p<x+size*w;p+=w)s+=tmp[p];
    for(let p=x+r*w;p<(h-r)*w;p+=w){
      a[p]=s/size;
      if(p+w<(h-r)*w)s+=tmp[p+(r+1)*w]-tmp[p-r*w];
    }
  }
}

function detail(src,w,h,scale){
  const data=interpolate(src,w,h,scale);
  w*=scale;h*=scale;
  const n=w*h,gray=new Float32Array(n),xx=new Float32Array(n),xy=new Float32Array(n),yy=new Float32Array(n);
  const tmp=new Float32Array(n),smooth=Buffer.from(data);
  function gradients(image,tensor){
    for(let i=0;i<n;i++)gray[i]=.25*(image[i*3]+2*image[i*3+1]+image[i*3+2]);
    for(let i=w;i<n-w;i++){
      const u=gray[i+1]-gray[i-1],v=gray[i+w]-gray[i-w];
      if(tensor){xx[i]=u*u;xy[i]=u*v;yy[i]=v*v}
      else xx[i]=Math.sqrt(u*u+v*v);
    }
  }
  function sample(image,x,y,c){
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,d=(j*w+i)*3+c;
    const s=image[d]+a*(image[d+3]-image[d]);
    const r=image[d+w*3]+a*(image[d+w*3+3]-image[d+w*3]);
    return s+(r-s)*b;
  }
  // Average along long ink strokes. At junctions or on paper grain the
  // two eigenvalues are similar, so retain the original cubic sample.
  gradients(data,true);
  for(const a of [xx,yy,xy])box(a,tmp,w,h,scale);
  const border=scale+1;
  for(let y=border;y<h-border;y++)for(let x=border;x<w-border;x++){
    const i=y*w+x,a=xx[i],b=xy[i],d=yy[i],q=Math.sqrt((a-d)**2+4*b*b);
    const coherence=q/(a+d+2.3);
    if(coherence<.4)continue;
    const weight=Math.min(.34,(coherence-.4)*.68);
    const u=-2*b,v=a-d+q,len=Math.sqrt(u*u+v*v);
    const dx=(len>1e-9?u/len:1)*scale*.61,dy=(len>1e-9?v/len:0)*scale*.61;
    for(let c=0;c<3;c++){
      const p=i*3+c,left=sample(data,x+dx,y+dy,c),right=sample(data,x-dx,y-dy,c);
      smooth[p]=Math.round(data[p]*(1-2*weight)+(left+right)*weight);
    }
  }
  // Narrow the transition across an edge without a bright sharpening halo.
  // Both sides move toward their own colour by at most half a source pixel.
  gradients(smooth,false);
  for(let j=0;j<=(scale>>1);j++){
    for(let i=1;i<n-1;i++)tmp[i]=(xx[i-1]+xx[i+1]+2*xx[i])*.25;
    for(let i=w;i<n-w;i++)xx[i]=(tmp[i-w]+tmp[i+w]+2*tmp[i])*.25;
  }
  for(let y=border;y<h-border;y++)for(let x=border;x<w-border;x++){
    const i=y*w+x,dx=xx[i-1]-xx[i+1],dy=xx[i-w]-xx[i+w];
    const factor=.5*scale/(.53*xx[i]+.4+Math.sqrt(dx*dx+dy*dy));
    for(let c=0;c<3;c++)data[i*3+c]=Math.round(sample(smooth,x+dx*factor,y+dy*factor,c));
  }
  return data;
}

module.exports={detail};
