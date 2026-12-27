"""Generate display-only, scale-independent layered contours from ERNav polygons.
The map and save keep the same affine conversion. No pixels from the map are used.
Packages the local vector data as isolated CSS properties for use on file://.
"""
import os,sys,json,pathlib,math,zlib,base64,time,collections,ctypes
root=pathlib.Path(__file__).resolve().parents[2]
app=root/'engine/WitcherGuide/app'
sys.path[:0]=[str(root/'work/python'),str(app/'navigation')]
os.environ['OMP_NUM_THREADS']=os.environ['OPENBLAS_NUM_THREADS']='1'
import slim_formats as sf
import numpy as np
import cv2
cv2.setNumThreads(1)
if os.name=='nt':ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x4000)
src=app/'ernav/data'
book=json.loads((root/'data/book.json').read_bytes())
frames=book['frames']
out=root/'tiles/relief'
out.mkdir(exist_ok=True,parents=True)
SIZE=1024
def outline(selection,x,z,x2,z2,coarse,whole=False):
    # Sweep the rectangle corners on the native navigation grid. Contours are
    # reduced only for map display; they are never input to the route engine.
    u=x[selection];v=z[selection];r=x2[selection];b=z2[selection]
    lo=int(u.min());bottom=int(v.min())
    w=int(r.max())-lo;h=int(b.max())-bottom
    if w<2 or h<2:return ''
    data=np.zeros((h+1,w+1),dtype=np.int16)
    u=u-lo;v=v-bottom;r=r-lo;b=b-bottom
    for pair,increment in [((v,u),1),((v,r),-1),((b,u),-1),((b,r),1)]:np.add.at(data,pair,increment)
    np.cumsum(data,axis=0,out=data)
    np.cumsum(data,axis=1,out=data)
    rings,_=cv2.findContours((data>0).astype('uint8'),cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)
    ps=[]
    for ring in rings:
        if len(ring)<3:continue
        area=cv2.contourArea(ring)
        if area<(90 if coarse else 3):continue
        epsilon=(min(8.0,max(1.75,math.sqrt(area)*.04))if coarse else min(1.25,max(.36,math.sqrt(area)*.016)))
        pts=cv2.approxPolyDP(ring,epsilon,True)
        if len(pts)<3:continue
        ps.append('M'+' '.join(str(xx+lo)+' '+str(zz+bottom) for xx,zz in pts[:,0,:].tolist())+'z')
    return ''.join(ps)
def levels(floors,x,z,x2,z2,coarse,step,world):
    if coarse:
        cup=np.floor_divide(floors,step*3).astype('int32')
        unit=step*3
    else:
        cup=np.floor_divide(floors,step).astype('int32')
        unit=step
    key=np.argsort(cup,kind='stable')
    cuts=np.flatnonzero(np.diff(cup[key]))+1
    paths=[]
    for part in np.split(key,cuts):
        if not len(part):continue
        height=int(cup[part[0]])*unit
        s=outline(part,x,z,x2,z2,coarse)
        if s:paths.append([height,s])
    border=outline(slice(None),x,z,x2,z2,coarse,True)
    return [unit,border,paths]
def generate(folder,tag):
    q=sf.decode_block_eblk((folder/'block.eblk').read_bytes())
    assert q['cs']==.25
    world=tag!='i'
    m=folder.name if not world else ('m60'if tag=='s'else'm61')
    if not world:
        layer,dx,dz=frames[m]
        ox,oy,oz=q['meta']['frame']['worldOffset']
        dx-=ox;dz-=oz
    else:layer=0 if tag=='s'else 2;dx=dz=-128;oy=0
    step=5 if world else 3
    u=q['rx'].astype(np.int32);v=q['rz'].astype(np.int32)
    r=u+q['rw'];b=v+q['rh']
    height=q['cy']-oy
    if not len(height):return []
    ox=q['ox']+dx;oz=q['oz']+dz
    cells=[]
    for tx in range(0,int(r.max()),SIZE):
        col=(u<tx+SIZE)&(r>tx)
        if not col.any():continue
        for tz in range((int(v[col].min())//SIZE)*SIZE,int(b[col].max()),SIZE):
            sel=np.flatnonzero(col&(v<tz+SIZE)&(b>tz))
            if not len(sel):continue
            x=np.maximum(0,u[sel]-tx);z=np.maximum(0,v[sel]-tz)
            x2=np.minimum(SIZE,r[sel]-tx);z2=np.minimum(SIZE,b[sel]-tz)
            floor=height[sel]
            key=tag+folder.name+'_'+str(tx//SIZE)+'_'+str(tz//SIZE)
            cx=ox+tx*.25;cz=oz+tz*.25
            ix0=int(x.min());iz0=int(z.min());ix1=int(x2.max());iz1=int(z2.max())
            layers=[]
            for name,coarse in [('f',False),('l',True)]:
                geom=levels(floor,x,z,x2,z2,coarse,step,world)
                if not geom[2]and not coarse:break
                raw=json.dumps(geom,separators=(',',':')).encode('ascii')
                packed=base64.b64encode(zlib.compress(raw,6)).decode()
                # A stylesheet is data-only and works without granting scripts
                # access to file URLs or running a local server.
                rule='#relief-'+name+key+'{--atlas-data:"'+packed+'"}'
                (out/(name+key+'.css')).write_text(rule,encoding='ascii')
                layers.append(len(rule))
            if len(layers)==2:
                cells.append([key,m,layer,round(cx,4),round(cz,4),ix0,iz0,ix1,iz1,round(float(floor.min()),1),round(float(floor.max()),1),*layers])
    return cells
def main():
    start=time.monotonic();todo=[];rows=[]
    for tag,name in [('i','navblocks-cave'),('s','navblocks'),('d','navblocks-m61')]:
        for folder in sorted((src/name/'blocks').iterdir()):
            if not folder.is_dir()or(tag=='i'and folder.name not in frames):continue
            if len(sys.argv)>1 and folder.name not in sys.argv[1:]:continue
            todo.append((folder,tag))
    seen=set()
    for i,(folder,tag) in enumerate(todo,1):
        got=generate(folder,tag)
        for row in got:
            assert row[0]not in seen
            seen.add(row[0])
        rows.extend(got)
        if len(sys.argv)>1 or i%10==0 or i==len(todo):
            print(i,len(todo),tag,folder.name,len(rows),sum(s[-1]+s[-2]for s in rows)//1024,round(time.monotonic()-start,1),flush=True)
    assert rows
    path=root/('data/relief.json'if len(sys.argv)==1 else 'work/relief-pilot.json')
    path.write_text(json.dumps({'version':1,'units':.25,'rows':rows},separators=(',',':')),encoding='utf8')
    print('groups',collections.Counter(r[2]for r in rows), 'largest',max(r[-2]for r in rows),flush=True)
if __name__=='__main__':main()
