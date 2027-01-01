#include <stdint.h>
#include <string.h>
#include <stdatomic.h>
#include <math.h>

// Single producer (game queue), single realtime consumer (AVAudioSourceNode).
// No locks, file access, allocations or Swift collection mutation on the audio thread.
// Leave room for new audio after a reset while a suspended device has
// yet to consume the previous round. Ring size is a power of two.
#define SLOTS 512
#define BACKLOG 256
#define POLY 64
#define BANK_SIZE 64
typedef struct {const float *sound,*second;int length;float pos,pitch,left,right,low,filtered,filteredR;int delay,kind;} Voice;
typedef struct {Voice voice; unsigned round, reload;} Pending;
static Pending queue[SLOTS];
static Voice voices[POLY];
static const float *waves[BANK_SIZE],*stereo[BANK_SIZE];
static int sizes[BANK_SIZE];
static _Atomic unsigned occupied,consumed;
// Reset and reload cancellation must survive even a completely full FIFO.
// They invalidate both pending and already-playing voices.
static _Atomic unsigned roundID,reloadID;
static unsigned playingRound,playingReload;
static unsigned voice;
static int count;

// The engine must be stopped. No realtime consumer can be in rushMix.
// Do not reset the producer cursor or the game's round/reload generations.
void rushDiscardStopped(void){
    memset(voices,0,sizeof voices);
    voice=0;
    atomic_store(&consumed,atomic_load(&occupied));
}
int rushBank(const void *ptr,int byteCount){
    const int32_t *dir=ptr;
    if(byteCount<4||dir[0]<1||dir[0]>BANK_SIZE||byteCount<4*(dir[0]+1))return 0;
    count=dir[0];int i=count+1;
    for(int k=0;k<count;k++){
        const int channels=dir[k+1]<0?2:1;
        const int64_t length=dir[k+1]<0?-(int64_t)dir[k+1]:dir[k+1];
        if(length<2 || length*channels>byteCount/4-i)return 0;
        waves[k]=(const float*)ptr+i;
        sizes[k]=(int)length;
        stereo[k]=channels==2?waves[k]+length:NULL;
        i+=sizes[k]*channels;
    }
    rushDiscardStopped();
    return 1;
}
// Slots are assigned by clipNames in src/audio.js. No file access is needed
// after the menu hands off mono little-endian PCM at the mixer's sample rate.
#define USER_LENGTH (44100*5)
static float userClips[4][USER_LENGTH];
void rushCustomClip(int slot,const void *ptr,int byteCount){
    const int row=slot==0?0:slot==14?1:slot==15?2:slot==18?3:-1;
    if(row<0 || slot>=count || !ptr || byteCount<64 || (byteCount&1) || byteCount>USER_LENGTH*2)return;
    const uint8_t *buf=ptr;
    const int n=byteCount/2;
    for(int i=0;i<n;i++){
        const int16_t v=(int16_t)(buf[i*2]|((uint16_t)buf[2*i+1]<<8));
        userClips[row][i]=v*(1.0f/32768);
    }
    waves[slot]=userClips[row];stereo[slot]=NULL;sizes[slot]=n;
}
void rushPush(const float *data){
    const int n=(int)data[0];if(n<=0||n>96)return;
    unsigned put=atomic_load_explicit(&occupied,memory_order_relaxed);
    unsigned round=atomic_load_explicit(&roundID,memory_order_relaxed);
    unsigned reload=atomic_load_explicit(&reloadID,memory_order_relaxed);
    for(int j=0;j<n;j++){
        const float *p=data+1+7*j;
        const int id=(int)p[0];
        if(id==-1){atomic_store_explicit(&roundID,++round,memory_order_release);continue;}
        if(id==-2){atomic_store_explicit(&reloadID,++reload,memory_order_release);continue;}
        if(id<0 || id>=count)continue;
        const unsigned get=atomic_load_explicit(&consumed,memory_order_acquire);
        const unsigned used=put-get;
        if(used>=SLOTS || (used>=BACKLOG && queue[get%SLOTS].round==round))continue;
        Voice v={0};
        v.kind=(int)p[6];
        v.sound=waves[id];v.second=stereo[id];v.length=sizes[id];
        float pan=fmaxf(-1,fminf(1,p[3]));
        v.left=p[1]*sqrtf(.5f-.5f*pan);v.right=p[1]*sqrtf(.5f+.5f*pan);
        if(v.second){v.left*=1.41421356f;v.right*=1.41421356f;}
        v.pitch=p[2];v.delay=(int)(p[4]*44100);v.low=p[5]>0?1-expf(-6.283185f*p[5]/44100):1;
        queue[put++%SLOTS]=(Pending){v,round,reload};
    }
    atomic_store_explicit(&occupied,put,memory_order_release);
}
static float limit(float v){return fabsf(v)>.84f?copysignf(.84f+.16f*tanhf((fabsf(v)-.84f)*6.25f),v):v;}
void rushMix(float *left,float *right,uint32_t n){
    memset(left,0,sizeof(float)*n);memset(right,0,sizeof(float)*n);
    unsigned get=atomic_load_explicit(&consumed,memory_order_relaxed);
    const unsigned end=atomic_load_explicit(&occupied,memory_order_acquire);
    // Read the published queue boundary first so a new command can
    // invalidate old work but cannot admit a future voice into this block.
    const unsigned round=atomic_load_explicit(&roundID,memory_order_acquire);
    const unsigned reload=atomic_load_explicit(&reloadID,memory_order_acquire);
    if(playingRound!=round){
        memset(voices,0,sizeof voices);voice=0;
        playingRound=round;
    }else if(playingReload!=reload){
        for(int i=0;i<POLY;i++)if(voices[i].kind==1)voices[i].sound=0;
    }
    playingReload=reload;
    while(get!=end){
        const Pending *item=queue+get++%SLOTS;
        if(item->round!=round || (item->voice.kind==1 && item->reload!=reload))continue;
        Voice v=item->voice;
        // Prefer empty slots. On saturation, retire the oldest background
        // tail before a bolt/reload (1) or local gunshot / hit cue (2).
        unsigned slot=voice;
        int background=-1;
        for(unsigned j=0;j<POLY;j++){
            unsigned candidate=(voice+j)%POLY;
            if(!voices[candidate].sound){slot=candidate;break;}
            if(background<0 && !voices[candidate].kind)background=(int)candidate;
        }
        if(voices[slot].sound){
            if(background>=0)slot=(unsigned)background;
            else if(!v.kind)continue;
        }
        voices[slot]=v;voice=(slot+1)%POLY;
    }
    atomic_store_explicit(&consumed,get,memory_order_release);
    for(int k=0;k<POLY;k++){
        Voice *v=&voices[k];if(!v->sound)continue;
        if(v->delay>=(int)n){v->delay-=n;continue;}
        int start=v->delay;v->delay=0;
        // The common 44.1 kHz unity-rate path needs no interpolation or
        // low-pass filter. Keep the same terminal sample convention below.
        if(v->pitch==1 && v->low==1){
            int index=(int)v->pos,remaining=v->length-1-index;
            int frames=(int)n-start;
            if(frames>remaining)frames=remaining;
            const float *l=v->sound+index;
            const float *r=v->second?v->second+index:l;
            for(int j=0;j<frames;j++){
                left[start+j]+=l[j]*v->left;
                right[start+j]+=r[j]*v->right;
            }
            v->pos+=frames;
            if(frames>=remaining)v->sound=0;
            continue;
        }
        for(int i=start;i<(int)n;i++){
            int idx=(int)v->pos;
            if(idx>=v->length-1){v->sound=0;break;}
            const float f=v->pos-idx;
            float s=v->sound[idx]+(v->sound[idx+1]-v->sound[idx])*f;
            v->filtered+=(s-v->filtered)*v->low;
            float r=v->filtered;
            if(v->second){
                float sr=v->second[idx]+(v->second[idx+1]-v->second[idx])*f;
                v->filteredR+=(sr-v->filteredR)*v->low;
                r=v->filteredR;
            }
            left[i]+=v->filtered*v->left;right[i]+=r*v->right;v->pos+=v->pitch;
        }
    }
    for(int i=0;i<(int)n;i++){left[i]=limit(left[i]);right[i]=limit(right[i]);}
}
