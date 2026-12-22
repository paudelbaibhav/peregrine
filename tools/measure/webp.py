import sys, io, os
from PIL import Image
import numpy as np
f=sys.argv[1]; b=open(f,'rb').read(); im=Image.open(f); im.load(); a=np.asarray(im).astype(float); kind=b[12:16].decode()
chunks=[]; i=12
while i+8<=len(b):
    n=int.from_bytes(b[i+4:i+8],'little'); chunks.append((b[i:i+4].decode('latin1'), round(n/1e6,2))); i+=8+n+(n&1)
out=[os.path.basename(f), im.mode, im.size, round(len(b)/1e6,2), [c for c in chunks if c[1]>0]]
for q,aq in ((90,80),(80,60)):
    o=io.BytesIO(); im.save(o,'WEBP',quality=q,alpha_quality=aq,method=4); d=np.asarray(Image.open(io.BytesIO(o.getvalue())).convert(im.mode)).astype(float); mse=((a-d)**2).mean(); out.append((q,aq,round(len(o.getvalue())/1e6,2),'psnr',round(10*np.log10(65025/mse),1)))
print(*out)
