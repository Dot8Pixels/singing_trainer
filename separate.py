import sys
from pathlib import Path
import numpy as np, onnxruntime as ort
from scipy import signal
from scipy.io import wavfile
opt=ort.SessionOptions()
opt.intra_op_num_threads=4
s=ort.InferenceSession(str(Path(sys.argv[1])/'model.onnx'),opt)
rate,x=wavfile.read('mix.wav')
n=6144
hop=1024
size=255*hop
pad=16*hop
step=size-2*pad
p=np.pad(x.T,((0,0),(pad,size)))
out=np.zeros_like(x)
for i in range(0,len(x),step):
    z=signal.stft(p[:,i:i+size],nperseg=n,noverlap=n-hop)[2][:,:3072]* (n/2)
    u=np.stack((z.real,z.imag),1).reshape(1,4,3072,256)
    u[:,:,:3]=0
    y=s.run(None,{s.get_inputs()[0].name:u})[0][0]
    spec=np.pad(y[::2]+1j*y[1::2],((0,0),(0,1),(0,0)))
    inst=signal.istft(spec/(n/2),nperseg=n,noverlap=n-hop)[1].T
    out[i:i+step]=inst[pad:pad+min(step,len(x)-i)]
    if i% (step*10)==0:print(i/len(x),flush=True)
wavfile.write('instrumental.wav',rate,out)
wavfile.write('vocal.wav',rate,x-out*1.02)
