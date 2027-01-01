// Run from source with clang -std=c11 -O2 tests/soundMix.c -lm -o /tmp/ak-mix-test && /tmp/ak-mix-test
#include <assert.h>
#include <stdio.h>
#include "../mac/SoundMix.c"

static void push(int id,int kind,float delay,float rate,float cutoff){
    float values[]={1,(float)id,.25f,rate,0,delay,cutoff,(float)kind};
    rushPush(values);
}
int main(void){
    struct { int32_t dir[3]; float mono[64],l[64],r[64]; } bank={{2,64,-64},{0},{0},{0}};
    for(int i=0;i<64;i++){
        bank.mono[i]=(i+1)/100.0f;
        bank.l[i]=.25f; bank.r[i]=-.25f;
    }
    assert(rushBank(&bank,sizeof bank));
    float l[128],r[128];
    push(1,2,0,1,0);
    rushMix(l,r,128);
    for(int i=0;i<63;i++)assert(fabsf(l[i]-.0625f)<1e-6f && fabsf(r[i]+.0625f)<1e-6f);
    for(int i=63;i<128;i++)assert(l[i]==0 && r[i]==0);
    push(0,0,4.2f/44100,1,0);
    rushMix(l,r,3);
    assert(!l[0]&&!l[1]&&!l[2]);
    rushMix(l,r,112);
    assert(!l[0]&&!l[64]);
    for(int i=1;i<64;i++)assert(fabsf(l[i]-bank.mono[i-1]*.25f*sqrtf(.5f))<1e-6f && l[i]==r[i]);
    push(0,0,0,.8f,2100);
    rushMix(l,r,90);
    assert(l[0]>0 && l[0]<.01f*.25f*sqrtf(.5f)&&l[3]>l[0]&&!l[89]);
    push(1,1,.2f,1,0);push(-2,0,0,1,0);rushMix(l,r,1);
    for(int k=0;k<POLY;k++)assert(!voices[k].sound);
    push(1,2,0,1,0);
    for(int n=0;n<150;n++)push(0,0,0,1,0);
    rushMix(l,r,1);
    int live=0,front=0;
    for(int k=0;k<POLY;k++){live+=!!voices[k].sound;front+=voices[k].kind==2;}
    assert(live==POLY && front==1);
    push(-1,0,0,1,0);rushMix(l,r,64);
    for(int k=0;k<64;k++)assert(!l[k]&&!r[k]);
    puts("PASS mono, stereo, filter, rate, delay, reload cancel, saturation, reset");
}
