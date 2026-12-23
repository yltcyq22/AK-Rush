import Foundation
import Cocoa
import Metal
import QuartzCore
func writeFrame(_ image:MTLTexture,_ name:String) throws {
    let w=image.width,h=image.height
    let ptr=UnsafeMutableRawPointer.allocate(byteCount:w*h*4,alignment:64)
    defer{ptr.deallocate()}
    image.getBytes(ptr,bytesPerRow:4*w,from:MTLRegionMake2D(0,0,w,h),mipmapLevel:0)
    guard let c=CGContext(data:ptr,width:w,height:h,bitsPerComponent:8,bytesPerRow:w*4,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGBitmapInfo.byteOrder32Little.rawValue|CGImageAlphaInfo.premultipliedFirst.rawValue),
          let snap=c.makeImage(),let data=NSBitmapImageRep(cgImage:snap).representation(using:.png,properties:[:]) else {throw ArenaError.broken("screenshot")}
    try data.write(to:URL(fileURLWithPath:"shots/"+name+".png"))
}
#if BENCH
@main struct Bench {
    static func main()throws{
        let root=URL(fileURLWithPath:"mac")
        let r=try ArenaRenderer(root:root)
        let prefs=#"{"best":[0,0,0],"level":0,"sensitivity":1.20,"leftHand":false,"autoNext":true,"follow":false,"fps":true,"coach":true,"marker":true,"volume":0.49,"cross":5,"color":0}"#
        let g=r.core
        func run(_ width:Int,_ height:Int,_ count:Int)throws{
            let texture=r.offscreen(width,height)!
            g.begin(prefs,reset:true,newSession:true,time:-3)
            for j in 1...90 {
                let t=Double(j)/30-3
                if width==1440 && j==12,let cb=r.render(to:texture,drawable:nil,time:t,fps:0,audio:false){
                    cb.waitUntilCompleted()
                    try writeFrame(texture,"native-ready")
                }else{g.input("move",0,0,t)}
            }
            var prev=0.0,first=0.0
            var ms=[Double]()
            var last:MTLCommandBuffer?
            for j in 0..<count+120{
                try autoreleasepool {
                    let t=Double(j)/360
                    switch j{
                    case 140:g.input("key","KeyA",1,t)
                    case 365:g.input("click",1,0,t)
                    case 516:g.input("move",0,58,t)
                    case 565:g.input("move",0,35,t)
                    case 588:g.input("key","KeyA",0,t);g.input("key","KeyD",1,t)
                    case 631:g.input("key","KeyD",0,t)
                    case 685:g.input("click",0,0,t)
                    case 853:g.input("move",0,-93,t)
                    case 943:g.input("key","KeyR",1,t)
                    case 944:g.input("key","KeyR",0,t)
                    case 989:g.input("key","Tab",1,t)
                    case 1046:g.input("key","Tab",0,t)
                    default:break
                    }
                    if j==120{last?.waitUntilCompleted();first=CACurrentMediaTime();prev=first}
                    if j>1046{g.input("move",sin(t*2)*0.35,0,t)}
                    guard let cb=r.render(to:texture,drawable:nil,time:t,fps:0,audio:false) else{
                        throw ArenaError.broken("Render failed at \(j)")
                    }
                    last=cb
                    if width==1440 && ([86,467,660,858,995,1846,2328,2919].contains(j)){
                        cb.waitUntilCompleted()
                        if let e=cb.error {throw e}
                        try writeFrame(texture,"native-\(j)")
                        if j==660{print("SHOT",g.snapshot().prefix(410))}
                    }
                    if j>=120{
                        let now=CACurrentMediaTime();ms.append((now-prev)*1000);prev=now
                    }
                }
            }
            last?.waitUntilCompleted()
            if let e=last?.error {throw e}
            let elapsed=CACurrentMediaTime()-first
            ms.sort()
            print("Metal",r.device.name,width,height,"frames",count,"elapsed",elapsed,"rate",Double(count)/elapsed,"median",ms[count/2],"p99",ms[count*99/100],"gpu last",((last?.gpuEndTime ?? 0)-(last?.gpuStartTime ?? 0))*1000)
        }
        // Exercise sample changes and the single-sample path against one drawable.
        let test=r.offscreen(1280,720)!
        for n in [0,2,4] {
            r.requestedSamples=n
            g.begin(prefs,reset:true,newSession:true,time:0)
            g.input("move",342,-83,0.02)
            guard let frame=r.render(to:test,drawable:nil,time:0.03,fps:0,audio:false) else{throw ArenaError.broken("AA")}
            frame.waitUntilCompleted()
            if let error=frame.error{throw error}
            print("MSAA",n,"active",r.activeSamples)
            if r.device.supportsTextureSampleCount(max(n,1)) && r.activeSamples != max(n,1){throw ArenaError.broken("Wrong sample count")}
            try writeFrame(test,"aa-metal-\(n)")
            try run(1280,720,1850)
        }
        try run(1440,810,2900)
        try run(1920,1080,4000)
        try run(2560,1440,4000)
    }
}
#endif
