import Foundation
import QuartzCore
import JavaScriptCore
import Metal

enum ArenaError:Error {
    case unsupported(String)
    case broken(String)
}
final class GameCore {
    let vm:JSContext
    let mesh:JSValue,indices:JSValue,commands:JSValue,matrices:JSValue,ui:JSValue,channels:JSValue
    var onSummary:((String)->Void)?
    private let packets:JSValue,motionBatch:JSValue
    private var motionData=[Double](repeating:0,count:768)
    private var used=0
    private let render:JSValue,start:JSValue,send:JSValue,state:JSValue,clear:JSValue
    var draws=[UInt32](repeating:0,count:32)
    let matrixBytes:Int
    let meshBytes:Int,indexBytes:Int
    private(set) var drawIndices=0
    let uiCapacity:Int
    private var failed=false
    private var measure=false
    private var eventAt=0.0,received=0.0,waitMS=0.0,submitMS=0.0
    func submitted(){
        if measure && eventAt>0 {
            waitMS=received
            submitMS=max(0,(CACurrentMediaTime()-eventAt)*1000)
            eventAt=0
        }
    }
    init(_ root:URL) throws{
        guard let context=JSContext() else{throw ArenaError.unsupported("JSContext")}
        vm=context
        let source=try String(contentsOf:root.appendingPathComponent("core.js"),encoding:.utf8)
        context.evaluateScript(source)
        guard context.exception==nil,let obj=context.objectForKeyedSubscript("core"),obj.isObject else{throw ArenaError.broken(context.exception?.toString() ?? "No core")}
        mesh=obj.forProperty("mesh");indices=obj.forProperty("indices");commands=obj.forProperty("commands");matrices=obj.forProperty("mats");ui=obj.forProperty("ui");channels=obj.forProperty("channels")
        packets=obj.forProperty("packets");motionBatch=obj.forProperty("motionBatch")
        start=obj.forProperty("start");send=obj.forProperty("input");state=obj.forProperty("state")
        render=obj.forProperty("tick");clear=obj.forProperty("clearSounds")
        let ref=context.jsGlobalContextRef
        indexBytes=JSObjectGetTypedArrayByteLength(ref,indices.jsValueRef,nil)
        meshBytes=JSObjectGetTypedArrayByteLength(ref,mesh.jsValueRef,nil)
        matrixBytes=JSObjectGetTypedArrayByteLength(ref,matrices.jsValueRef,nil)
        uiCapacity=JSObjectGetTypedArrayByteLength(ref,ui.jsValueRef,nil)
        let clock:@convention(block) ()->Double = { CACurrentMediaTime()*1000 }
        let save:@convention(block) (String)->Void = { [weak self] body in
            guard body.utf8.count<16384 else{return}
            self?.onSummary?(body)
        }
        context.setObject(clock,forKeyedSubscript:"frameClock" as NSString)
        context.setObject(save,forKeyedSubscript:"pushSummary" as NSString)
        guard JSObjectGetTypedArrayByteLength(ref,packets.jsValueRef,nil)==768*8,JSObjectGetTypedArrayByteLength(ref,commands.jsValueRef,nil)==128,meshBytes>0,meshBytes%28==0,indexBytes>0,indexBytes%12==0,matrixBytes>0,uiCapacity>=32768 else{throw ArenaError.broken("Unexpected geometry")}
        vm.exceptionHandler={ [weak self] _,error in
            self?.failed=true
            NSLog("AK RUSH game error: %@",error?.toString() ?? "unknown")
        }
    }
    private(set) var frameGraph=false
    func begin(_ prefs:String,reset:Bool,newSession:Bool,time:Double){
        failed=false
        let settings=try? JSONSerialization.jsonObject(with:Data(prefs.utf8)) as? [String:Any]
        frameGraph=settings?["frameGraph"] as? Bool ?? false
        measure=settings?["inputMeter"] as? Bool ?? false
        eventAt=0;submitMS=0
        let requested=Int(start.call(withArguments:[prefs,reset,newSession,time])?.toInt32() ?? 0)
        drawIndices=requested>0 && requested<=indexBytes/4 && requested%3==0 ? requested : indexBytes/4
    }
    // Batch the bridge crossing only. The JS loop replays every timestamp
    // and delta in order, including reversals during a scope transition.
    func appendMotion(_ x:Double,_ y:Double,_ time:Double){
        motionData[used]=x;motionData[used+1]=y;motionData[used+2]=time
        used+=3
        if used==motionData.count{flushMotion()}
    }
    func flushMotion(){
        guard used>0 else{return}
        let count=used;used=0
        guard let dst=JSObjectGetTypedArrayBytesPtr(vm.jsGlobalContextRef,packets.jsValueRef,nil) else{
            for i in stride(from:0,to:count,by:3){input("move",motionData[i],motionData[i+1],motionData[i+2])}
            return
        }
        motionData.withUnsafeBytes{dst.copyMemory(from:$0.baseAddress!,byteCount:count*8)}
        if measure{
            eventAt=motionData[count-1];received=max(0,(CACurrentMediaTime()-eventAt)*1000)
        }
        motionBatch.call(withArguments:[count/3])
    }
    func input(_ kind:String,_ x:Any,_ y:Double,_ time:Double){
        if measure && kind=="move" && time>0 {
            eventAt=time;received=max(0,(CACurrentMediaTime()-time)*1000)
        }
        send.call(withArguments:[kind,x,y,time])
    }
    func snapshot(stop:Bool=false)->String{
        state.call(withArguments:[stop])?.toString() ?? "{}"
    }
    func copy(_ array:JSValue,to dst:UnsafeMutableRawPointer,n:Int)->Bool{
        // JavaScriptCore's returned pointer is only valid until the next VM call.
        guard let ptr=JSObjectGetTypedArrayBytesPtr(vm.jsGlobalContextRef,array.jsValueRef,nil) else{return false}
        memcpy(dst,ptr,n);return true
    }
    func step(now:Double,width:Int,height:Int,fps:Int,transforms:MTLBuffer,overlay:MTLBuffer,audio:Bool,gpuMS:Double=0)->Int{
        let args:[Any]=frameGraph ? [now,width,height,fps,waitMS,submitMS,gpuMS] : submitMS>0 ? [now,width,height,fps,waitMS,submitMS] : [now,width,height,fps]
        submitMS=0
        guard let n=render.call(withArguments:args)?.toInt32(),n>0,!failed else{return 0}
        guard let cmd=JSObjectGetTypedArrayBytesPtr(vm.jsGlobalContextRef,commands.jsValueRef,nil) else{return 0}
        draws.withUnsafeMutableBytes{ ptr in ptr.baseAddress!.copyMemory(from:cmd,byteCount:128) }
        guard draws[0]>0 && draws[0]<=15 else{return 0}
        let bytes=Int(n)*32
        let matrixCount=Int(draws[31])
        guard matrixCount>0,matrixCount<=matrixBytes,matrixCount%64==0,
              bytes<=uiCapacity,copy(matrices,to:transforms.contents(),n:matrixCount),copy(ui,to:overlay.contents(),n:bytes) else{return 0}
        if let ptr=JSObjectGetTypedArrayBytesPtr(vm.jsGlobalContextRef,channels.jsValueRef,nil) {
            let f=ptr.assumingMemoryBound(to:Float.self)
            if f[0]>0 {
                if audio {rushPush(f)}
                clear.call(withArguments:[])
            }
        }
        return Int(n)
    }
}
