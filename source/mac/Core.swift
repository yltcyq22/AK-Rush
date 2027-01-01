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
    private let nextBurst:JSValue,render:JSValue,advance:JSValue,start:JSValue,send:JSValue,state:JSValue,clear:JSValue
    var draws=[UInt32](repeating:0,count:32)
    let matrixBytes:Int
    let meshBytes:Int,indexBytes:Int
    private(set) var drawIndices=0
    let uiCapacity:Int
    private var failed=false
    private(set) var replayStill=false
    private let prepareGraph:JSValue
    private var nextPlot=0.0
    private var measure=false
    private var eventAt=0.0,received=0.0,waitMS=0.0,submitMS=0.0
    func refreshGraph(){
        guard frameGraph else{return}
        let t=CACurrentMediaTime()
        if t>=nextPlot{
            nextPlot=t+0.075
            prepareGraph.call(withArguments:[])
        }
    }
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
        // The JS renderer packs a parent and a contiguous set of children
        // in its existing Float32Array. Widen before multiplication to match
        // JS Number arithmetic, rounding only once when storing each column.
        let project:@convention(block) (JSValue,Int32,Int32,Int32)->Bool = { array,root,first,count in
            guard root>=0,first>root,count>0,let ctx=array.context?.jsGlobalContextRef else{return false}
            let ref=array.jsValueRef
            guard JSValueGetTypedArrayType(ctx,ref,nil) == kJSTypedArrayTypeFloat32Array,
                  JSObjectGetTypedArrayByteLength(ctx,ref,nil)>=(Int(first)+Int(count))*64,
                  let base=JSObjectGetTypedArrayBytesPtr(ctx,ref,nil) else{return false}
            // Keep the borrowed pointer inside this call, with no VM reentry.
            let offset=Int(root)*64
            func column(_ i:Int)->SIMD4<Double>{
                SIMD4<Double>(base.loadUnaligned(fromByteOffset:i,as:SIMD4<Float>.self))
            }
            let a=column(offset),b=column(offset+16),c=column(offset+32),d=column(offset+48)
            let start=Int(first)*64
            for i in stride(from:start,to:start+Int(count)*64,by:16){
                let v=column(i)
                let xy=a*v.x+b*v.y
                let result=xy+c*v.z+d*v.w
                base.storeBytes(of:SIMD4<Float>(result),toByteOffset:i,as:SIMD4<Float>.self)
            }
            return true
        }
        context.setObject(project,forKeyedSubscript:"projectMatrices" as NSString)
        context.evaluateScript(source)
        guard context.exception==nil,let obj=context.objectForKeyedSubscript("core"),obj.isObject else{throw ArenaError.broken(context.exception?.toString() ?? "No core")}
        mesh=obj.forProperty("mesh");indices=obj.forProperty("indices");commands=obj.forProperty("commands");matrices=obj.forProperty("mats");ui=obj.forProperty("ui");channels=obj.forProperty("channels")
        packets=obj.forProperty("packets");motionBatch=obj.forProperty("motionBatch")
        start=obj.forProperty("start");send=obj.forProperty("input");state=obj.forProperty("state")
        prepareGraph=obj.forProperty("prepareGraph")
        nextBurst=obj.forProperty("nextBurst")
        advance=obj.forProperty("advance");render=obj.forProperty("tick");clear=obj.forProperty("clearSounds")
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
        let hold:@convention(block) ()->Void = { [weak self] in self?.replayStill=true }
        context.setObject(hold,forKeyedSubscript:"holdReplay" as NSString)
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
        failed=false;replayStill=false
        let settings=try? JSONSerialization.jsonObject(with:Data(prefs.utf8)) as? [String:Any]
        frameGraph=settings?["frameGraph"] as? Bool ?? false
        measure=settings?["inputMeter"] as? Bool ?? false
        eventAt=0;submitMS=0;nextPlot=0
        let requested=Int(start.call(withArguments:[prefs,reset,newSession,time])?.toInt32() ?? 0)
        drawIndices=requested>0 && requested<=indexBytes/4 && requested%3==0 ? requested : indexBytes/4
    }
    // Batch the bridge crossing only. The JS loop replays every timestamp
    // and delta in order, including reversals during a scope transition.
    // Numeric hot calls avoid building an NSArray of boxed numbers and
    // an Objective-C result wrapper on each input batch or frame.
    @inline(__always)
    private func numbers(_ fn:JSValue,_ count:Int,_ fill:(JSContextRef,UnsafeMutableBufferPointer<JSValueRef?>)->Void)->JSValueRef? {
        let ctx=vm.jsGlobalContextRef!
        return withUnsafeTemporaryAllocation(of:JSValueRef?.self,capacity:count){ args in
            fill(ctx,args)
            var exception:JSValueRef?
            let result=JSObjectCallAsFunction(ctx,fn.jsValueRef,nil,count,args.baseAddress,&exception)
            if let error=exception{
                failed=true
                vm.exceptionHandler?(vm,JSValue(jsValueRef:error,in:vm))
                return nil
            }
            return result
        }
    }
    @inline(__always)
    private func notify(_ fn:JSValue,_ value:Double){
        _=numbers(fn,1){ctx,args in args[0]=JSValueMakeNumber(ctx,value)}
    }
    func appendMotion(_ x:Double,_ y:Double,_ time:Double){
        motionData[used]=x;motionData[used+1]=y;motionData[used+2]=time
        used+=3
        if used==motionData.count{flushMotion()}
    }
    func flushMotion(){
        guard used>0 else{return}
        let count=used;used=0
        // Resting replay ignores motion. A down event flushes all earlier
        // packets before enabling movement for a new scrub.
        if replayStill{return}
        guard let dst=JSObjectGetTypedArrayBytesPtr(vm.jsGlobalContextRef,packets.jsValueRef,nil) else{
            for i in stride(from:0,to:count,by:3){input("move",motionData[i],motionData[i+1],motionData[i+2])}
            return
        }
        motionData.withUnsafeBytes{dst.copyMemory(from:$0.baseAddress!,byteCount:count*8)}
        if measure{
            eventAt=motionData[count-1];received=max(0,(CACurrentMediaTime()-eventAt)*1000)
        }
        notify(motionBatch,Double(count/3))
    }
    func input(_ kind:String,_ x:Any,_ y:Double,_ time:Double){
        // Forward key-up to release held movement for B/Y, but a release
        // cannot change the picture in a paused replay.
        if kind != "move" && (kind != "key" || y != 0){replayStill=false}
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
        replayStill=false
        let size=frameGraph ? 7 : submitMS>0 ? 6 : 4
        let value=numbers(render,size){ctx,args in
            args[0]=JSValueMakeNumber(ctx,now)
            args[1]=JSValueMakeNumber(ctx,Double(width))
            args[2]=JSValueMakeNumber(ctx,Double(height))
            args[3]=JSValueMakeNumber(ctx,Double(fps))
            if size>=6 {
                args[4]=JSValueMakeNumber(ctx,waitMS)
                args[5]=JSValueMakeNumber(ctx,submitMS)
            }
            if size==7 {args[6]=JSValueMakeNumber(ctx,gpuMS)}
        }
        submitMS=0
        guard let value=value,!failed else{return 0}
        let count=JSValueToNumber(vm.jsGlobalContextRef,value,nil)
        guard count>0,count<=Double(uiCapacity/32),let n=Int(exactly:count) else{return 0}
        guard let cmd=JSObjectGetTypedArrayBytesPtr(vm.jsGlobalContextRef,commands.jsValueRef,nil) else{return 0}
        draws.withUnsafeMutableBytes{ ptr in ptr.baseAddress!.copyMemory(from:cmd,byteCount:128) }
        guard draws[0]>0 && draws[0]<=15 else{return 0}
        let bytes=n*32
        let matrixCount=Int(draws[31])
        guard matrixCount>0,matrixCount<=matrixBytes,matrixCount%64==0,
              copy(matrices,to:transforms.contents(),n:matrixCount),copy(ui,to:overlay.contents(),n:bytes) else{return 0}
        flushSound(audio)
        return n
    }
    // A delayed drawable must not hold the sound queue or the next AK shot
    // hostage. Only the frame queue owns the VM and the audio producer.
    func burstDeadline()->Double{nextBurst.call(withArguments:[])?.toDouble() ?? 0}
    func catchUp(to time:Double,audio:Bool){
        notify(advance,time)
        flushSound(audio)
    }
    func flushSound(_ audio:Bool){
        if let ptr=JSObjectGetTypedArrayBytesPtr(vm.jsGlobalContextRef,channels.jsValueRef,nil) {
            let f=ptr.assumingMemoryBound(to:Float.self)
            if f[0]>0 {
                if audio {rushPush(f)}
                clear.call(withArguments:[])
            }
        }
    }
}
