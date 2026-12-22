"""Extract overlapping vocal contours with Spotify Basic Pitch, on the original timeline."""
import json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from scipy.io import wavfile
from scipy.signal import resample_poly
from scipy.ndimage import gaussian_filter1d, maximum_filter1d

root = Path(__file__).resolve().parents[1]
folder = root / 'library' / 'เผื่อเราไม่ต้องลาจากกัน_Crossroads'
old = json.loads((folder / 'melody.json').read_text())
rate, raw = wavfile.read(folder / 'vocals.wav')
audio = resample_poly(raw.mean(axis=1), 22050, rate).astype('f')
del raw
options = ort.SessionOptions()
options.intra_op_num_threads = 3
model = ort.InferenceSession(str(root / 'models/basic-pitch.onnx'), options)
# Ignore 16 predictions on each edge; use sample offsets to avoid cumulative drift.
hop = 256
stride = 140 * hop
padded = np.pad(audio, (16 * hop, 43844))
blocks = []
for i in range(0, len(audio), stride):
    x = padded[i:i+43844][None,:,None]
    scores = model.run(['StatefulPartitionedCall:0'], {model.get_inputs()[0].name:x})[0]
    blocks.append(scores[0,16:156])
contour = np.concatenate(blocks)
frames = np.rint(np.arange(len(old))*22050/(25*hop)).astype(int)
peaks = gaussian_filter1d(contour, 2, axis=0)[frames]
# Crossroads MV: D, A and G chord shapes with capo 1 (DoChord 400611).
# These are weak scale priors, never a source of extra notes.
times = np.arange(len(old))/25
tonic = np.select([times < 105, times < 195], [3, 10], default=8)
scale = [0, 2, 4, 5, 7, 9, 11]
samples = len(old)*882
aligned = np.pad(audio[:samples], (0, max(0,samples-len(audio))))
rms = np.sqrt(np.mean(aligned.reshape(-1,882)**2,axis=1))
usable = (rms > .014) & (times >= 32) & ~((times >= 180) & (times < 209))
bins = np.arange(264)/3+21
local = peaks == maximum_filter1d(peaks, 11, axis=1)
candidates = local & (bins >= 45) & (bins <= 81) & usable[:,None]
weights = peaks + .028*np.isin((np.rint(bins)-tonic[:,None])%12,scale)

def trace(mask, threshold):
    # Prefer continuous paths; allow a rest at every frame.
    prev = np.array([-1])
    costs = np.array([0.])
    history = []
    for row, allowed, strength in zip(weights,mask,peaks):
        ids = np.r_[-1, np.flatnonzero(allowed & (strength >= threshold))]
        distance = np.abs(prev[:,None]-ids)/3
        penalty = np.minimum(distance*.074,.68)
        penalty[(prev[:,None]<0) != (ids<0)] = .28
        scores = costs[:,None]-penalty
        history.append((ids,scores.argmax(axis=0)))
        costs = scores.max(axis=0)+np.where(ids<0,0,row[ids]-threshold+.05)
        prev = ids
    path = []
    k = costs.argmax()
    for ids, links in reversed(history):
        path.append(ids[k])
        k = links[k]
    return np.array(path[::-1])

lead = trace(candidates,.195)
other = trace(candidates & (lead[:,None]>=0) & (np.abs(np.arange(264)-lead[:,None])>=7),.245)
# Ignore brief secondary peaks and restrict harmony to sustained passages.
for track,minimum in [(lead,3),(other,5)]:
    edges = np.flatnonzero(np.diff(np.r_[False,track>=0,False]))
    for a,b in edges.reshape(-1,2):
        if b-a<minimum:
            track[a:b]=-1
other[lead<0]=-1
def notes(track):
    out=[]
    for i,j in enumerate(track):
        if j<0:
            out.append(None)
            continue
        w=peaks[i,j-1:j+2]
        out.append(round(float(np.average(bins[j-1:j+2],weights=w)),2))
    return out
result={'main':notes(lead),'harmony':notes(other)}
(folder/'duet.json').write_text(json.dumps(result),encoding='utf8')
for name,values in [('previous',old),*result.items()]:
    v=np.array(values,dtype=float)
    print(name,np.isfinite(v).sum(),'jumps >7',np.sum(abs(np.diff(v))>7))
print('duet seconds by 10s',[(i,round(np.sum(other[i*25:(i+10)*25]>=0)/25,1)) for i in range(30,375,10)])
