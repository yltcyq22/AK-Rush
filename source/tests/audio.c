#include "../mac/SoundMix.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
static float l[512], r[512];
static long gain(float *s){ long q=0;for(int i=0;i<512;i++){assert(isfinite(s[i])&&fabs(s[i])<=1);q+=(long)(fabs(s[i])*1e6);} return q; }
int main(void){
  FILE*f=fopen("mac/clips.raw","rb");
  assert(f);fseek(f,0,SEEK_END);long n=ftell(f);assert(n>0 && n<=INT32_MAX);
  rewind(f);void*buf=malloc(n);
  assert(buf && fread(buf,1,(size_t)n,f)==(size_t)n);fclose(f);
  assert(rushBank(buf,(int)n)==1);
  float reset[]={1,-1,0,0,0,0,0,0};rushPush(reset);
  const int count=*(int32_t*)buf;
  for(int id=0;id<count;id++){
    float s[]={1,(float)id,1,1,-1,.018,0,0};
    rushPush(s);rushMix(l,r,512);assert(!gain(l)&&!gain(r));
    long total=0;
    const int frames=abs(((int32_t*)buf)[id+1]);
    for(int k=0;k<frames+512;k+=512){rushMix(l,r,512);total+=gain(l);assert(!gain(r));}
    assert(total>1);
    rushPush(reset);rushMix(l,r,512);assert(!gain(l)&&!gain(r));
  }
  int16_t pulse[512]={0};pulse[0]=16384;
  const int slots[]={0,14,15,18};
  for(int i=0;i<4;i++){
    int slot=slots[i];
    rushCustomClip(slot,pulse,sizeof pulse);
    float s[]={1,(float)slot,1,1,-1,0,0,0};
    rushPush(s);rushMix(l,r,512);assert(l[0]==.5f&&l[1]==0&&gain(r)==0);
    assert(rushBank(buf,(int)n)==1);
    rushPush(s);rushMix(l,r,512);assert(l[0]!=.5f&&gain(l)>10);
    rushPush(reset);rushMix(l,r,512);
  }
  puts("PASS custom mono audio and restore for 4 weapons");
  float reload[]={1,1,1,1,0,.04,0,1},cancel[]={1,-2,0,0,0,0,0,0};
  rushPush(reload);rushMix(l,r,512);rushPush(cancel);
  for(int i=0;i<6;i++){rushMix(l,r,512);assert(!gain(l)&&!gain(r));}
  for(int i=0;i<5000;i++){
    float s[]={1,(float)(i%18),.98,1.3,.85,0,5409,0};
    rushPush(s);rushMix(l,r,512);assert(gain(l)&&gain(r));
  }
  rushPush(reset);rushMix(l,r,512);assert(!gain(l)&&!gain(r));
  free(buf);printf("PASS %d clips, reload cancel, delay, pan, limiter, voice recycling, pause\n",count);
}
