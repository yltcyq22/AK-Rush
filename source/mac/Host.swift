import Cocoa
import QuartzCore
import Metal

// All gameplay state lives on this single serial queue. The menu is not in the
// input-to-render path. Inputs retain their timestamp on arrival at the host.
final class Runner {
    private let work=DispatchQueue(label:"local.akrush.frames",qos:.userInteractive)
    private let renderer:ArenaRenderer
    private let layer:CAMetalLayer
    private let offline:Bool
    private var fallback:MTLTexture?
    private var timer:DispatchSourceTimer?
    private var live=false
    private var seq=0
    private var fps=0
    private var frames=0
    private var epoch=0.0
    private var useAudio=false
    private var faults=0
    var onError:(()->Void)?
    #if VERIFY
    private var presentTimes=[Double]()
    private var publishTimes=[Double]()
    var track=false
    #endif
    init(root:URL,layer:CAMetalLayer,offline:Bool)throws{
        renderer=try ArenaRenderer(root:root)
        self.layer=layer;self.offline=offline
        layer.device=renderer.device
        layer.pixelFormat = .bgra8Unorm
        layer.framebufferOnly=true
        layer.isOpaque=true
        layer.presentsWithTransaction=false
        layer.displaySyncEnabled=false
        layer.maximumDrawableCount=3
        layer.allowsNextDrawableTimeout=true
        layer.colorspace=CGColorSpace(name:CGColorSpace.sRGB)
    }
    func start(_ json:String,reset:Bool,fresh:Bool,cap:Int,sound:Bool,msaa:Int){
        work.async{ [self] in
            stopLoop()
            let now=CACurrentMediaTime()
            renderer.requestedSamples=msaa
            renderer.core.begin(json,reset:reset,newSession:fresh,time:now)
            frames=0;epoch=now;fps=0;faults=0;live=true;useAudio=sound
            if offline {
                let size=layer.drawableSize
                fallback=renderer.offscreen(max(1,Int(size.width)),max(1,Int(size.height)))
            }
            let stamp=seq
            if cap>0 {
                let clock=DispatchSource.makeTimerSource(flags:.strict,queue:work)
                clock.schedule(deadline:.now(),repeating:.nanoseconds(1_000_000_000/cap),leeway:.microseconds(45))
                clock.setEventHandler{[weak self] in self?.draw(stamp)}
                timer=clock;clock.resume()
            }else{spin(stamp)}
        }
    }
    private func spin(_ stamp:Int){
        guard live,stamp==seq else{return}
        draw(stamp)
        work.async {[weak self] in self?.spin(stamp)}
    }
    private func stopLoop(){
        if useAudio{
            let reset:[Float]=[1,-1,0,0,0,0,0,0]
            reset.withUnsafeBufferPointer{rushPush($0.baseAddress)}
            useAudio=false
        }
        seq+=1;live=false;timer?.cancel();timer=nil
        fallback=nil
    }
    func stop(_ callback:((String)->Void)?=nil){
        work.async{ [self] in
            guard live else{if let callback=callback{DispatchQueue.main.async{callback("{}")}};return}
            stopLoop()
            let s=renderer.core.snapshot(stop:true)
            if let callback=callback{DispatchQueue.main.async{callback(s)}}
        }
    }
    func send(_ kind:String,_ x:Any,_ y:Double,time:Double=CACurrentMediaTime()){
        work.async{ [weak self] in
            guard let self=self,self.live else{return}
            self.renderer.core.input(kind,x,y,time)
        }
    }
    private func fail(){
        faults+=1
        if faults>2{
            stopLoop()
            if let callback=onError{DispatchQueue.main.async{callback()}}
        }
    }
    private func draw(_ stamp:Int){
        guard live,stamp==seq else{return}
        autoreleasepool {
            let drawable=offline ? nil:layer.nextDrawable()
            guard let dest=drawable?.texture ?? fallback else{fail();return}
            let now=CACurrentMediaTime()
            if now-epoch>0.51{
                fps=Int((Double(frames)/(now-epoch)).rounded())
                frames=0;epoch=now
            }
            #if VERIFY
            if track{
                publishTimes.append(now)
                drawable?.addPresentedHandler{[weak self] frame in
                    let t=frame.presentedTime
                    guard t>0 else{return}
                    self?.work.async{ [weak self] in self?.presentTimes.append(t) }
                }
            }
            #endif
            guard renderer.render(to:dest,drawable:drawable,time:now,fps:fps,audio:useAudio) != nil else{fail();return}
            frames+=1;faults=0
        }
    }
    #if VERIFY
    func check(_ done:@escaping (String,Int)->Void){
        work.async{ [self] in
            let state=renderer.core.snapshot()
            let rate=fps
            if let t=fallback{
                timer?.suspend()
                renderer.queue.makeCommandBuffer().map { $0.commit();$0.waitUntilCompleted() }
                try? writeFrame(t,"native-play")
                timer?.resume()
            }
            func result(_ arr:[Double])->String{
                let times=arr.sorted()
                guard times.count>=4 else{return "count = \(arr.count)"}
                let period=times.last!-times.first!
                let intervals=zip(times,times.dropFirst()).map{ ($1-$0)*1000 }.sorted()
                return String(format:"n = %d  %.1f fps  median %.3f ms  p99 %.3f ms",times.count,Double(times.count-1)/period,intervals[intervals.count/2],intervals[intervals.count*99/100])
            }
            if track{
                print("Submitted",result(publishTimes))
                print("Presented",result(presentTimes))
            }
            DispatchQueue.main.async{done(state,rate)}
        }
    }
    #endif
}

final class MetalPanel:NSView{
    private let surface=CAMetalLayer()
    var loop:Runner!
    var quality:Int=2
    override var isOpaque:Bool{true}
    override var acceptsFirstResponder:Bool{true}
    init(root:URL,frame:NSRect,offline:Bool)throws{
        super.init(frame:frame)
        wantsLayer=true
        layer=surface
        autoresizingMask=[.width,.height]
        isHidden=true
        loop=try Runner(root:root,layer:surface,offline:offline)
    }
    required init?(coder:NSCoder){fatalError("programmatic panel")}
    override func layout(){super.layout();sizeSurface()}
    override func viewDidChangeBackingProperties(){super.viewDidChangeBackingProperties();sizeSurface()}
    func sizeSurface(){
        let w=max(1,bounds.width),h=max(1,bounds.height)
        let ceiling:CGFloat=quality==0 ? 1280*720:quality==1 ? 1920*1080:CGFloat.greatestFiniteMagnitude
        let backing=window?.backingScaleFactor ?? 1
        let scale=min(backing,sqrt(ceiling/(w*h)))
        let size=CGSize(width:round(w*scale),height:round(h*scale))
        if surface.drawableSize != size{surface.contentsScale=backing;surface.drawableSize=size}
    }
    var pixels:CGSize{surface.drawableSize}
}
