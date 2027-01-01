"""Bake the supplied weapons/*.wav into the offline WebAudio/Metal sound bank.
Run from source with python3 tools/packSounds.py /path/to/guns.zip /path/to/headshot.wav.
The game and regular builds only use the resulting src/recordings.js.
"""
import array
import base64
import io
import json
from pathlib import Path
import sys
import wave
import zipfile

RATE = 44100
def sound(archive, name, seconds=None, mono=False, trim=False):
    with wave.open(io.BytesIO(archive.read('weapons/'+name+'.wav'))) as w:
        assert w.getsampwidth()==2 and w.getframerate() in (RATE, RATE//2)
        pcm = array.array('h', w.readframes(w.getnframes()))
        if sys.byteorder!='little':
            pcm.byteswap()
        channels = w.getnchannels()
        planes = [pcm[c::channels] for c in range(channels)]
        if w.getframerate()!=RATE:
            planes = [array.array('h',(v for x,y in zip(a,a[1:]) for v in (x,(x+y)//2))) for a in planes]
    if mono and len(planes)>1:
        # Use a point source. The game pans each passing round to the correct side.
        planes = [array.array('h',((x+y)//2 for x,y in zip(*planes)))]
    if trim:
        first = max(0,next(i for i,x in enumerate(planes[0]) if abs(x)>520)-30)
        planes = [a[first:] for a in planes]
    if seconds:
        n=round(RATE*seconds)
        for k,a in enumerate(planes):
            if len(a)>n:
                fade=min(n//4,2205)
                planes[k]=a[:n]
                for i in range(fade):
                    planes[k][n-1-i]=round(a[n-1-i]*i/fade)
    return planes

def encode(planes):
    for a in planes:
        if sys.byteorder!='little':
            a.byteswap()
    return [base64.b64encode(a).decode('ascii') for a in planes]

def headshots(path):
    # Convert the supplied recording once. A mono source lets both mixers
    # place the impact on the target without doubling the stereo image.
    with wave.open(str(path)) as w:
        if (w.getsampwidth(),w.getframerate(),w.getnchannels())!=(2,RATE,2):
            raise ValueError('Headshot must be 44.1 kHz stereo PCM16 WAV')
        stereo=array.array('h',w.readframes(w.getnframes()))
    if sys.byteorder!='little':
        stereo.byteswap()
    mono=[(x+y)//2 for x,y in zip(stereo[::2],stereo[1::2])]
    onset=next(i for i,x in enumerate(mono) if abs(x)>1200)
    last=max(i for i,x in enumerate(mono) if abs(x)>100)
    raw=mono[max(0,onset-36):last+1]
    def cue(duration,release,floor):
        n=min(len(raw),round(duration*RATE))
        out=array.array('h')
        for i,x in enumerate(raw[:n]):
            tail=max(0,min(1,(i/RATE-release)/(duration-release)))
            gain=1-(1-floor)*tail*(2-tail)
            out.append(round(x*gain*min(1,i/22,(n-1-i)/144)))
        return encode([out])
    return {'headBreak':cue(.395,.13,.50),'helmet':cue(.105,.041,0)}

def bake(z,headshot):
    clips={}
    def add(key, name, *args, **kwargs):
        clips[key]=encode(sound(z,name,*args,**kwargs))

    for key, name in [('rifle','ak47_01'),('awp','awp_01'),('deagle','deagle_01'),('usp','usp_01')]:
        add(key,name)
    add('close','ak47_01',.55,mono=True)
    add('distant','ak47_distant',.70)
    add('hit','hit_03',.18,trim=True)
    clips.update(headshots(headshot))
    add('knifeHit','hit1',.36)
    for i,n in enumerate([1,6,7,8,9,10,11,13,14]):
        add('zip'+(str(i) if i else ''),'bulletltor%02d'%n,.38,mono=True)
    for key,name in [('rack','ak47_draw'),('mag','ak47_clipin'),('akOut','ak47_clipout'),
                     ('akBolt','ak47_boltpull'),('awpIn','awp_clipin'),('awpOut','awp_clipout'),
                     ('deagleIn','de_clipin'),('deagleOut','de_clipout'),('deagleSlide','de_slideforward'),
                     ('uspIn','usp_clipin'),('uspOut','usp_clipout'),('uspSlide','usp_sliderelease'),
                     ('steel','deploy1'),('swish','slash1'),('slash','slash2'),('zoom','zoom'),
                     ('snap','clipempty_rifle'),('dryPistol','clipempty_pistol')]:
        add(key,name)
    # Back and forward are one cancellable voice, including during the scope cycle.
    back,forward=[sound(z,'awp_bolt'+motion)[0] for motion in ('back','forward')]
    clips['bolt']=encode([back+array.array('h',[0])*(round(RATE*.42)-len(back))+forward])
    for i in range(3):
        add('wall'+str(i),'ric'+str(i+3),.34,mono=True)
    return clips

if __name__=='__main__':
    with zipfile.ZipFile(sys.argv[1]) as archive:
        bank=bake(archive,sys.argv[2])
    Path('src/recordings.js').write_text(
        '// Supplied WAVs. See tools/packSounds.py. PCM16 LE, 44.1 kHz, one string per channel.\n'
        +'export default '+json.dumps(bank,separators=(',',':'))+';\n')
    print({k:(len(v),len(base64.b64decode(v[0]))//2) for k,v in bank.items()})
