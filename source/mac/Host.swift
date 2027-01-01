import Cocoa
import QuartzCore
import Metal

// Some fixed 60 Hz compositors return several late drawables at a very
// consistent point in the display cycle. Retiming a capped clock can
// keep subsequent deadlines out of that queue. Never wait for vsync here.
private struct ReleaseClock {
    var cap:Int
    private var anchor=0.0,previous=0.0,earliest=0.0
    private var recheckAt=0.0
    private var samples=0
    private var fastFrames=0
    init(_ cap:Int=0){self.cap=cap}
    var observingCost:Bool {cap==360 && recheckAt==0}
    mutating func submitted(in seconds:Double){
        // An inexpensive continuous draw path needs less lead time. A
        // single fast frame, or a burst of queued inputs, is insufficient.
        fastFrames=seconds<0.00032 ? min(12,fastFrames+1) : 0
    }
    mutating func deadline(after time:Double)->Double? {
        guard cap>0 && time>=recheckAt else{return nil}
        let delta=time-previous
        let cycles=(time-anchor)*60
        let error=(cycles-cycles.rounded())/60
        if samples==0 || delta>0.24 || abs(error)>0.001 {
            samples=1;anchor=time;earliest=time;previous=time
            return nil
        }
        guard delta>0.012 else{return nil}
        previous=time;samples+=1
        anchor=time-error*(1-1/Double(samples))
        // A delayed callback can only move the signal later. Once the
        // pipeline is warm, use the earliest phase in a longer window.
        earliest=min(time,earliest+(delta*60).rounded()/60)
        let initial=recheckAt==0
        guard samples==(initial ? 6:12) else{return nil}
        // Measured scheduling margins for 3, 4 and 6 ticks per refresh.
        // At 360 Hz leave time for encoding before the next surface wait.
        let lead:Double
        switch cap {
        case 180:lead=0.0025
        case 240:lead=initial ? 0.0027:0.002
        case 360:lead=initial ? (fastFrames==12 ? 0.00105:0.00158):0.0011
        default:return nil
        }
        let deadline=(initial ? anchor:earliest)+1/Double(cap)-lead
        // Timer intervals round to hardware ticks. Recheck only the two
        // faster caps if consistent backpressure persists after 20 seconds.
        samples=0
        guard deadline>time else{return nil}
        if cap==180 {cap=0}
        else {recheckAt=time+20}
        return deadline
    }
}

// All gameplay state lives on this single serial queue. The menu is not in the
// input-to-render path. Inputs retain their timestamp on arrival at the host.
final class Runner {
    private let work=DispatchQueue(label:"local.akrush.frames",qos:.userInteractive)
    private let renderer:ArenaRenderer
    private let layer:CAMetalLayer
    private let offline:Bool
    private let surfaces=DispatchQueue(label:"local.akrush.drawable",qos:.userInteractive)
    private var ready:CAMetalDrawable?
    private var due=false,frameCap=0
    private var uncapped:Bool {frameCap<=0}
    private var delayed=false
    private var earliest=0.0,minSpacing=0.0
    private var burstTimer:DispatchSourceTimer?
    private var burstAt=0.0
    private var inputQueued=false,nextMotionWake=0.0
    private var fallback:MTLTexture?
    private var timer:DispatchSourceTimer?
    private var fixed60=false
    private var releases=ReleaseClock()
    private func resetReleaseClock(){
        releases=ReleaseClock(live && fixed60 && !offline ? frameCap : 0)
    }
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
        let kind:String, x:Double, y:Double, stamp:Double
        let key:String?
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
            if event.kind=="move" {
                renderer.core.appendMotion(event.x,event.y,event.stamp)
            }else{
                renderer.core.flushMotion()
                if let key=event.key {
                    renderer.core.input(event.kind,key,event.y,event.stamp)
                }else{
                    renderer.core.input(event.kind,event.x,event.y,event.stamp)
                }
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
            for rate in [180,240,360] {
                var probe=ReleaseClock(rate)
                let points=(0..<60).compactMap { i -> Double? in
                    let current=Double(i)/60+Double(i%3)*0.00004
                    guard let deadline=probe.deadline(after:current) else{return nil}
                    precondition(i==5 && deadline>current && deadline<current+1/Double(rate))
                    return deadline
                }
                precondition(points.count==1)
                for i in 0..<12 {
                    let t=21+Double(i)/60+Double(i%3)*0.00004
                    let next=probe.deadline(after:t)
                    if rate==180 || i<11 {precondition(next==nil)}
                    else {precondition(next.map{$0>t && $0<t+1/Double(rate)} == true)}
                }
            }
            for hz in [48,50,75,90,100,120,144,165,240] {
                var probe=ReleaseClock(360)
                for i in 0..<250 {precondition(probe.deadline(after:Double(i)/Double(hz))==nil)}
            }
            print("PASS fixed clock alignment, long-session drift checks and unrelated cadences")
            for n in [0,11,12,13]{
                var probe=ReleaseClock(360)
                for i in 0..<n {probe.submitted(in:i==12 ? 0.0006:0.00014)}
                let anchors=(0..<6).compactMap { probe.deadline(after:Double($0)/60) }
                let lead=n==12 ? 0.00105:0.00158
                precondition(anchors.count==1 && abs(anchors[0]-(5.0/60+1.0/360-lead))<1e-9)
                precondition(!probe.observingCost)
            }
            print("PASS 360 draw cost threshold, slow frame reset and first calibration")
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
            frameCap=cap
            resetReleaseClock()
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
    func send(_ kind:String,_ key:String,_ y:Double,time:Double=CACurrentMediaTime()){
        enqueue(Input(kind:kind,x:0,y:y,stamp:time,key:key))
    }
    func send(_ kind:String,_ x:Double,_ y:Double,time:Double=CACurrentMediaTime()){
        enqueue(Input(kind:kind,x:x,y:y,stamp:time,key:nil))
    }
    private func enqueue(_ event:Input){
        inputLock.lock()
        // Mouse packets arrive on a dedicated queue. A delayed key or
        // button must precede newer motion still pending in the same frame.
        // Equal timestamps retain delivery order. Never rewind a drawn frame.
        let time=event.stamp
        if let last=pending.last,last.stamp>time {
            var at=pending.count-1
            while at>0 && pending[at-1].stamp>time {at-=1}
            pending.insert(event,at:at)
        }else{pending.append(event)}
        // Dispatch on arrival, not through a delayed timer that can bunch
        // with the next render. Throttle motion wakeups, never the samples.
        let now=CACurrentMediaTime()
        // Dense reports can use a shorter window once a second report
        // is already waiting. Keep the normal path for sparse motion.
        let dense=pending.count>=2 && now>=nextMotionWake-0.0004
        let schedule = !offline && !inputQueued && (event.kind != "move" || now>=nextMotionWake || dense)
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
        let observe=releases.cap>0
        surfaces.async{[weak self,layer,work,renderer] in
            let enteredAt=observe ? CACurrentMediaTime() : 0
            let surface=autoreleasepool{layer.nextDrawable()}
            let handed=observe ? CACurrentMediaTime() : 0
            let capacity=surface != nil && renderer.awaitCapacity()
            work.async{[weak self] in
                guard let self=self,self.live,self.seq==stamp else{return}
                guard capacity,let surface=surface else{
                    self.fail()
                    if self.live {self.requestSurface(stamp)}
                    return
                }
                if self.due,handed-enteredAt>0.0065,
                   let target=self.releases.deadline(after:handed) {
                    let delay=target-CACurrentMediaTime()
                    if delay>0 {
                        self.timer?.schedule(deadline:.now()+delay,repeating:self.interval,leeway:.microseconds(45))
                    }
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
        resetReleaseClock()
        requestSurface(seq)
        timer?.schedule(deadline:.now()+interval,repeating:interval,leeway:.microseconds(45))
    }
    func surfaceChanged(fixed60:Bool){
        work.async{[weak self] in
            guard let self=self else{return}
            self.fixed60=fixed60
            // A resize or screen handoff invalidates the prior phase, not
            // the cap selected at the beginning of the session.
            if self.parked {self.wakeReplay()}
            else {self.resetReleaseClock()}
        }
    }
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
            let begin=releases.observingCost ? CACurrentMediaTime() : 0
            draw(stamp,drawable)
            if begin>0 && faults==0 {releases.submitted(in:CACurrentMediaTime()-begin)}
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
    private var fixed60=false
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
    func sizeSurface(screenChanged:Bool=false){
        let w=max(1,bounds.width),h=max(1,bounds.height)
        let ceiling:CGFloat=quality==0 ? 1280*720:quality==1 ? 1920*1080:CGFloat.greatestFiniteMagnitude
        let backing=window?.backingScaleFactor ?? 1
        let scale=min(backing,sqrt(ceiling/(w*h)))
        let size=CGSize(width:round(w*scale),height:round(h*scale))
        if surface.contentsScale != backing{surface.contentsScale=backing}
        let screen=window?.screen
        let stable=screen?.maximumFramesPerSecond==60 &&
            screen?.minimumRefreshInterval==screen?.maximumRefreshInterval &&
            abs((screen?.minimumRefreshInterval ?? 0)*60-1)<0.0002
        // Two displays can have the same pixel size and refresh rate
        // while their compositors release surfaces at different times.
        if screenChanged || surface.drawableSize != size || fixed60 != stable {
            if surface.drawableSize != size{surface.drawableSize=size}
            fixed60=stable
            loop?.surfaceChanged(fixed60:stable)
        }
    }
    var pixels:CGSize{surface.drawableSize}
}
