import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
for a in sys.argv[1:]:
    top=np.array(Image.open(a+'/lod_top.png').convert('RGB')); h=np.array(Image.open(a+'/lod_h.png')); low=np.array(Image.open(a+'/lod_low.png'))
    miss=(h==0)&(top.sum(2)==0); print(a, miss.mean())
    if not miss.any(): continue
    _,(jj,ii)=nd.distance_transform_edt(miss,return_indices=True)
    nt=top[jj,ii]; water=(nt[...,2].astype(int)>nt[...,0]+25)&(nt[...,2]>=nt[...,1])
    h2=h[jj,ii]; l2=low[jj,ii]
    # smooth land fill so edges do not streak
    hs=nd.uniform_filter(h2.astype(float),41); 
    fillc=np.where(water[...,None], nt, np.array([112,128,98],np.uint8))
    top[miss]=fillc[miss]; hv=np.where(water,h2,np.round(hs)).astype(np.uint8); h[miss]=hv[miss]; low[miss]=hv[miss]
    Image.fromarray(top).save(a+'/lod_top.png'); Image.fromarray(h).save(a+'/lod_h.png'); Image.fromarray(low).save(a+'/lod_low.png')
    m=np.array(Image.open(a+'_map.png').convert('RGB')); print(m.shape)
    if m.shape[0]==1280:
        mm=np.repeat(miss[...,None],3,2); f=np.where(water[...,None], nt, np.array([196,204,180],np.uint8)); m[miss]=f[miss]; Image.fromarray(m).save(a+'_map.png')
