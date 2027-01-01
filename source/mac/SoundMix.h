#include <stdint.h>
int rushBank(const void *ptr,int byteCount);
void rushDiscardStopped(void);
void rushPush(const float *data);
void rushMix(float *left,float *right,uint32_t n);
void rushCustomClip(int slot,const void *ptr,int byteCount);
