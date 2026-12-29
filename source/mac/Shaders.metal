#include <metal_stdlib>
using namespace metal;

struct MeshVertex { packed_float3 xyz; packed_float3 rgb; float slot; };
struct World { float4 p [[position]]; half3 color; };
vertex World sceneVS(uint id [[vertex_id]], device const MeshVertex *mesh [[buffer(0)]], constant float4x4 *matrices [[buffer(1)]]) {
    const MeshVertex v=mesh[id];
    float4 p=matrices[uint(v.slot)]*float4(float3(v.xyz),1.0f);
    p.z=(p.z+p.w)*0.5f;
    float3 c=float3(v.rgb);
    if(c.g<0.0f){
        float4 own=matrices[20][0];
        c=v.slot>=own.x && v.slot<own.y || v.slot>=own.z && v.slot<own.w ? float3(c.b,-c.g*1.95f,c.r) : abs(c);
    }
    return World{p,half3(c)};
}
fragment half4 sceneFS(World v [[stage_in]]){return half4(v.color,1.0h);}

struct ScreenVertex { float2 xy;float2 st;float4 c; };
struct HUD { float4 p [[position]];float2 st;half4 c; };
vertex HUD hudVS(uint i [[vertex_id]], device const ScreenVertex *glyphs [[buffer(0)]]) {
    ScreenVertex g=glyphs[i];
    return HUD{float4(g.xy,0,1),g.st,half4(g.c)};
}
fragment half4 hudFS(HUD v [[stage_in]],texture2d<half> font [[texture(0)]]) {
    constexpr sampler coverage(coord::normalized,filter::linear,address::clamp_to_edge);
    // Solid pixels carry -1. An MSAA fragment at the first glyph edge
    // can interpolate a few texels below zero, but is still a text sample.
    half mask=v.st.x < -0.5f ? 1.0h : font.sample(coverage,v.st).r;
    return half4(v.c.rgb,v.c.a*mask);
}

