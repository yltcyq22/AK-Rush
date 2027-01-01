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
    private let surfaces=DispatchQueue(label:"local.akrush.drawable",qos:.userInteractive)
    private var ready:CAMetalDrawable?
    private var due=false,uncapped=false
    private var delayed=false
    private var earliest=0.0,minSpacing=0.0
    private var burstTimer:DispatchSourceTimer?
    private var burstAt=0.0
    private var inputQueued=false,nextMotionWake=0.0
    private var fallback:MTLTexture?
    private var timer:DispatchSourceTimer?
    private var live=false,parked=false
    private var interval:DispatchTimeInterval = .never
    private var activity:NSObjectProtocol?
    private func activate(){
        guard !offline,activity==nil else{return}
        activity=ProcessInfo.processInfo.beginActivity(options:[.userInitiatedAllowingIdleSystemSleep,.latencyCritical],reason:"AK Rush active training")
    }
    private func deactivate(){
        if let ticket=activity{ProcessInfo.processInfo.endActivity(ticket);activity=nil}
    }
    deinit{deactivate()}
    private var seq=0
    private var fps=0
    private var frames=0
    private var epoch=0.0
    private var useAudio=false
    private var faults=0
    // AppKit and raw motion share one ordered queue. Only work consumes it.
    private struct Input {
        let kind:String, x:Any, y:Double, stamp:Double
    }
    private let inputLock=NSLock()
    private var pending=[Input](),batch=[Input]()
    // AppKit and GameController report uptime. Ignore stale or foreign
    // clocks (including synthetic events with a zero timestamp).
    static func eventTime(_ stamp:Double)->Double{
        let now=CACurrentMediaTime()
        return stamp>0 && stamp<=now && now-stamp<=0.134 ? stamp:now
    }
    private func drain(){
        inputLock.lock()
        if pending.isEmpty{inputLock.unlock();return}
        swap(&pending,&batch)
        inputLock.unlock()
        for event in batch {
            #if VERIFY
            if track && event.kind=="move" {probeAt=event.stamp}
            #endif
            if event.kind=="move",let dx=event.x as? Double{
                renderer.core.appendMotion(dx,event.y,event.stamp)
            }else{
                renderer.core.flushMotion()
                renderer.core.input(event.kind,event.x,event.y,event.stamp)
                if event.kind=="click" && !offline {scheduleBurst()}
            }
        }
        renderer.core.flushMotion()
        batch.removeAll(keepingCapacity:true)
    }
    // One deadline per possible AK shot. This clock only advances the
    // same simulation as the render path, never synthesizes a trigger.
    private func scheduleBurst(){
        let target=renderer.core.burstDeadline()
        guard target>0 && target.isFinite else{
            burstAt=0;burstTimer?.schedule(deadline:.distantFuture);return
        }
        if burstTimer==nil {
            let clock=DispatchSource.makeTimerSource(flags:.strict,queue:work),stamp=seq
            clock.setEventHandler{[weak self] in self?.checkBurst(stamp)}
            burstTimer=clock;clock.resume()
        }
        burstAt=target
        let wait=max(0,target-CACurrentMediaTime()+0.00045)
        burstTimer?.schedule(deadline:.now()+wait,leeway:.microseconds(25))
    }
    private func checkBurst(_ stamp:Int){
        guard live,stamp==seq,burstAt>0 else{return}
        autoreleasepool {
            let target=burstAt
            drain()
            // A button release can arrive during drain. Process it before
            // checking cooldown and never advance beyond real input time.
            renderer.core.catchUp(to:min(target,CACurrentMediaTime()),audio:useAudio)
            if burstAt==target {scheduleBurst()}
        }
    }
    var onSummary:((String)->Void)?{
        didSet {renderer.core.onSummary=onSummary}
    }
    var onError:(()->Void)?
    #if VERIFY
    private var presentTimes=[Double]()
    private var publishTimes=[Double]()
    private var probeAt=0.0
    private var inputDelays=[Double]()
    private var submitDelays=[Double](),gpuDelays=[Double]()
    private var missingTimes=0
    var track=false
    #endif
    init(root:URL,layer:CAMetalLayer,offline:Bool)throws{
        renderer=try ArenaRenderer(root:root)
        self.layer=layer;self.offline=offline
        pending.reserveCapacity(256);batch.reserveCapacity(256)
        layer.device=renderer.device
        layer.pixelFormat = .bgra8Unorm
        layer.framebufferOnly=true
        layer.isOpaque=true
        layer.presentsWithTransaction=false
        #if VERIFY
        layer.displaySyncEnabled=CommandLine.arguments.contains("--verify-sync")
        #else
        layer.displaySyncEnabled=false
        #endif
        layer.maximumDrawableCount=3
        layer.allowsNextDrawableTimeout=true
        layer.colorspace=CGColorSpace(name:CGColorSpace.sRGB)
        #if VERIFY
        if offline && CommandLine.arguments.contains("--verify-input"){
            let t=CACurrentMediaTime()
            precondition(Runner.eventTime(t-0.003)==t-0.003 && Runner.eventTime(t-1)>=t)
            send("move",2.0,0,time:t)
            send("key","KeyD",0,time:t-0.002)
            send("move",1.0,0,time:t-0.003)
            send("click",1,0,time:t-0.002)
            send("click",0,0,time:t-0.001)
            precondition(pending.map{$0.kind}==["move","key","click","click","move"])
            precondition(pending.map{$0.stamp}==pending.map{$0.stamp}.sorted())
            pending.removeAll(keepingCapacity:true)
            print("PASS Mac out-of-order mouse and click, stable ties and stale clocks")
            // Compare the exact packed bytes, including the slots on either
            // side of the requested range, before any game frames are drawn.
            let checked=renderer.core.vm.evaluateScript("""
             (() => {
               const m=new Float32Array(60*16);
               for(let i=0;i<m.length;i++)m[i]=Math.sin(i*.072)*15.63;
               const expected=m.slice();
               for(let j=16*3;j<16*59;j+=4)for(let k=0;k<4;k++)
                 expected[j+k]=m[16+k]*m[j]+m[20+k]*m[j+1]+m[24+k]*m[j+2]+m[28+k]*m[j+3];
               return !projectMatrices(m,1,3,58)&&!projectMatrices(m,-1,2,1)&&
                 !projectMatrices(new Uint8Array(128),0,1,1)&&projectMatrices(m,1,3,56)&&
                 expected.every((v,i)=>v===m[i]);
             })()
            """)
            precondition(checked?.toBool()==true)
            print("PASS Metal SIMD matrix groups, bounds and unchanged neighbours")
        }
        #endif
    }
    func start(_ json:String,reset:Bool,fresh:Bool,cap:Int,sound:Bool,msaa:Int){
        inputLock.lock();pending.removeAll(keepingCapacity:true);inputLock.unlock()
        work.async{ [self] in
            stopLoop()
            activate()
            let now=CACurrentMediaTime()
            renderer.requestedSamples=msaa
            renderer.core.begin(json,reset:reset,newSession:fresh,time:now)
            frames=0;epoch=now;fps=0;faults=0;live=true;useAudio=sound
            let stamp=seq
            uncapped=cap<=0
            // Retain the cap clock's phase. If a late drawable collides with
            // the very next deadline, space the two frames without moving
            // subsequent deadlines or collecting a backlog of missed ticks.
            minSpacing=cap>0 ? 0.45/Double(cap):0
            if offline {
                let size=layer.drawableSize
                fallback=renderer.offscreen(max(1,Int(size.width)),max(1,Int(size.height)))
            }else{
                requestSurface(stamp)
            }
            if cap>0 || !offline {
                // Uncapped play draws on acquisition. The watchdog is only
                // needed to keep firing during a stall without mouse input.
                let rate=uncapped ? 180:cap
                let clock=DispatchSource.makeTimerSource(flags:.strict,queue:work)
                interval = .nanoseconds(1_000_000_000/rate)
                clock.schedule(deadline:.now(),repeating:interval,leeway:.microseconds(45))
                clock.setEventHandler{[weak self] in self?.frameDue(stamp)}
                timer=clock;clock.resume()
            }else if offline{spin(stamp)}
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
        burstTimer?.cancel();burstTimer=nil;burstAt=0
        deactivate()
        seq+=1;live=false;parked=false;timer?.cancel();timer=nil
        fallback=nil;ready=nil;due=false;delayed=false;earliest=0
    }
    func stop(_ callback:((String)->Void)?=nil){
        work.async{ [self] in
            guard live else{if let callback=callback{DispatchQueue.main.async{callback("{}")}};return}
            drain()
            stopLoop()
            let s=renderer.core.snapshot(stop:true)
            if let callback=callback{DispatchQueue.main.async{callback(s)}}
        }
    }
    func send(_ kind:String,_ x:Any,_ y:Double,time:Double=CACurrentMediaTime()){
        inputLock.lock()
        // Mouse packets arrive on a dedicated queue. A delayed key or
        // button must precede newer motion still pending in the same frame.
        // Equal timestamps retain delivery order. Never rewind a drawn frame.
        let event=Input(kind:kind,x:x,y:y,stamp:time)
        if let last=pending.last,last.stamp>time {
            var at=pending.count-1
            while at>0 && pending[at-1].stamp>time {at-=1}
            pending.insert(event,at:at)
        }else{pending.append(event)}
        // Dispatch on arrival, not through a delayed timer that can bunch
        // with the next render. Throttle motion wakeups, never the samples.
        let now=CACurrentMediaTime()
        let schedule = !offline && !inputQueued && (kind != "move" || now>=nextMotionWake)
        if schedule {inputQueued=true;nextMotionWake=now+0.0008}
        inputLock.unlock()
        if schedule {
            // One coalesced callback, never one dispatch per 8 kHz packet.
            // The draw path can drain this batch earlier, without waiting.
            work.async{[weak self] in
                guard let self=self else{return}
                self.inputLock.lock();self.inputQueued=false
                let any = !self.pending.isEmpty
                self.inputLock.unlock()
                guard any && self.live else{return}
                autoreleasepool {
                    self.drain()
                    if self.useAudio {self.renderer.core.flushSound(true)}
                    if self.parked && !self.renderer.core.replayStill {self.wakeReplay()}
                }
            }
        }
    }
    private func fail(){
        faults+=1
        if faults>2{
            stopLoop()
            if let callback=onError{DispatchQueue.main.async{callback()}}
        }
    }
    // Invoked synchronously by ArenaRenderer just before simulation.
    private func sampleInputs(_ drawable:CAMetalDrawable?)->Double {
        // Do not charge the time spent walking the input batch to the
        // previous key state while the next batch is already arriving.
        var now=CACurrentMediaTime()
        drain()
        // A busy physics tick can outlast the next mouse report. Give that
        // batch one last chance to affect this frame, including buttons and
        // keys in timestamp order. Never chase a high-rate device in a loop.
        let late=CACurrentMediaTime()
        if late-now>=0.0001 {
            now=late
            drain()
        }
        if now-epoch>0.51{
            fps=Int((Double(frames)/(now-epoch)).rounded())
            frames=0;epoch=now
        }
        #if VERIFY
        let sample=probeAt
        if track{
            publishTimes.append(now)
            drawable?.addPresentedHandler{[weak self] frame in
                let t=frame.presentedTime
                self?.work.async{ [weak self] in
                    guard t>0 else{ self?.missingTimes += 1;return }
                    self?.presentTimes.append(t)
                    if sample>0 && t>=sample {self?.inputDelays.append((t-sample)*1000)}
                }
            }
        }
        #endif
        return now
    }
    // At most one drawable can be in flight or reserved. A missed timer
    // tick records demand, never an extra frame to be drawn in a burst.
    private func requestSurface(_ stamp:Int){
        surfaces.async{[weak self,layer,work] in
            let surface=autoreleasepool{layer.nextDrawable()}
            work.async{[weak self] in
                guard let self=self,self.live,self.seq==stamp else{return}
                guard let surface=surface else{
                    self.fail()
                    if self.live {self.requestSurface(stamp)}
                    return
                }
                self.ready=surface
                if self.due || self.uncapped {self.frameDue(stamp)}
            }
        }
    }
    // A paused replay retains the last presented image, never a drawable.
    // Buttons/keys arrive on the normal input queue even with no frame timer.
    private func wakeReplay(){
        guard live,parked else{return}
        parked=false;due=true;earliest=0;epoch=CACurrentMediaTime();frames=0;fps=0
        requestSurface(seq)
        timer?.schedule(deadline:.now()+interval,repeating:interval,leeway:.microseconds(45))
    }
    func surfaceChanged(){work.async{[weak self] in self?.wakeReplay()}}
    private func frameDue(_ stamp:Int){
        guard live,!parked,stamp==seq else{return}
        if offline {draw(stamp);return}
        guard let drawable=ready else{
            if due {
                // Keep automatic fire and the 1 ms simulation running during
                // compositor stalls, leaving one tick for late input.
                let through=CACurrentMediaTime()-0.001
                drain()
                renderer.core.catchUp(to:through,audio:useAudio)
            }
            due=true
            return
        }
        if delayed {return}
        if !uncapped {
            let now=CACurrentMediaTime()
            if now<earliest {
                delayed=true
                work.asyncAfter(deadline:.now() + (earliest-now)){[weak self] in
                    guard let self=self,self.live,self.seq==stamp else{return}
                    self.delayed=false
                    self.frameDue(stamp)
                }
                return
            }
            earliest=now+minSpacing
        }
        ready=nil
        let size=layer.drawableSize
        if drawable.texture.width==Int(size.width)&&drawable.texture.height==Int(size.height){
            due=false
            draw(stamp,drawable)
            if live && faults==0 && renderer.core.replayStill {
                parked=true;timer?.schedule(deadline:.distantFuture)
                deactivate()
                return
            }
            if live && activity==nil {activate()}
        }else{due=true}
        if live {requestSurface(stamp)}
    }
    private func draw(_ stamp:Int,_ drawable:CAMetalDrawable?=nil){
        guard live,stamp==seq else{return}
        autoreleasepool {
            guard let dest=drawable?.texture ?? fallback else{fail();return}
            guard let command=renderer.render(to:dest,drawable:drawable,time:sampleInputs(drawable),fps:fps,audio:useAudio) else{fail();return}
            #if VERIFY
            let sample=probeAt
            probeAt=0
            if track && sample>0{
                submitDelays.append((CACurrentMediaTime()-sample)*1000)
                // Query completed GPU work off the render queue. A zero
                // presentedTime must never be substituted with GPU completion.
                DispatchQueue.global(qos:.utility).async{[weak self] in
                    command.waitUntilCompleted()
                    let end=command.gpuEndTime
                    if end>=sample{self?.work.async{[weak self] in self?.gpuDelays.append((end-sample)*1000)}}
                }
            }
            #endif
            frames+=1;faults=0
            renderer.core.refreshGraph()
        }
    }
    #if VERIFY
    func check(_ done:@escaping (String,Int)->Void){
        work.async{ [self] in
            if live{drain()}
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
                print("Missing timestamps",missingTimes,"sync",layer.displaySyncEnabled)
                for (stage,data) in [("submit",submitDelays),("GPU completion",gpuDelays),("drawable presentation",inputDelays)] {
                    let values=data.sorted(),n=values.count
                    if n>0 {
                        print("Synthetic movement to",stage,String(format:"n = %d  median %.3f ms  p95 %.3f ms  p99 %.3f ms",n,values[n/2],values[n*95/100],values[n*99/100]))
                    }
                }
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
        if surface.contentsScale != backing{surface.contentsScale=backing}
        if surface.drawableSize != size{surface.drawableSize=size;loop?.surfaceChanged()}
    }
    var pixels:CGSize{surface.drawableSize}
}
