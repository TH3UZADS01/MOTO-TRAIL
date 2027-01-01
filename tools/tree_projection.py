"""Bake one orthographic view of a tree in a 10 m square for distant LOD."""
import numpy as np
from PIL import Image

def project(pos, layers, axis):
    rgba = np.zeros((512,512,4),dtype=np.uint8)
    depth = np.full((512,512),-np.inf)
    for layer,tex,local in layers:
        for f in layer:
            x,y = ((pos[f][:,[axis,1]] * [1,-1] + [5,9.5])*512/10).T
            a,b,c = x
            d,e,g = y
            det = (b-a)*(g-d)-(c-a)*(e-d)
            if abs(det)<1e-6: continue
            Y,X = np.mgrid[max(0,int(y.min())):min(512,int(y.max()+1)),max(0,int(x.min())):min(512,int(x.max()+1))]
            u = ((X-a)*(g-d)-(Y-d)*(c-a))/det
            v = ((Y-d)*(b-a)-(X-a)*(e-d))/det
            z = np.stack([1-u-v,u,v],-1)
            h = z @ pos[f,2-axis]
            s,t = (np.clip(z @ local[f],0,.99999)*tex.shape[1::-1]).astype(int).transpose(2,0,1)
            keep = (z.min(-1)>=0)&(h>depth[Y,X])&(tex[t,s,3]>128)
            yy,xx = Y[keep],X[keep]
            depth[yy,xx] = h[keep]
            rgba[yy,xx] = tex[t[keep],s[keep]]
    return Image.fromarray(rgba)
