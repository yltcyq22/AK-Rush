import Cocoa
import UniformTypeIdentifiers
import WebKit
import GameController
import QuartzCore

#if VERIFY
let presentation = CommandLine.arguments.contains("--verify-present")
let verification = presentation || CommandLine.arguments.contains("--verify-offscreen")
#else
let verification = false
let presentation = false
#endif
let assetRoot = Bundle.main.resourceURL!
let gameURL = assetRoot.appendingPathComponent("arena.html")

// Only the serial mouse queue touches the active route. A capture change
// drains earlier handlers before installing its new destination.
private final class RawFeed {
    let queue=DispatchQueue(label:"local.akrush.mouse",qos:.userInteractive)
    typealias Route=(ObjectIdentifier,Double,Double,Double)->Void
    private var route:Route?
    func connect(_ next:Route?){queue.sync{route=next}}
    func move(_ id:ObjectIdentifier,_ x:Double,_ y:Double,_ stamp:Double){
        route?(id,x,y,stamp)
    }
}

final class Application: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private var window: NSWindow!
    private var web: WKWebView!
    private var panel:MetalPanel?
    private var audio:Synth?
    private var inMetal=false
    private var monitor:Any?
    private var captured = false
    private var primaryHeld=false
    private var motionTimer: Timer?
    private var pendingX: Double = 0
    private var pendingY: Double = 0
    private let feed=RawFeed()
    private var captureID=0
    private var rawDevices = Set<ObjectIdentifier>()
    private var rawRequested = true
    private var usingRaw = false
    private var previousCoalescing:Bool?
    private var reloadCount = 0
    #if VERIFY
    private var displayTimer: Timer?
    #endif
    private var inputKeys: [UInt16: String] = [
        0: "KeyA", 1: "KeyS", 2: "KeyD", 8:"KeyC", 13: "KeyW",
        15:"KeyR", 17:"KeyT", 16:"KeyY", 4:"KeyH",11:"KeyB", 40:"KeyK", 38:"KeyJ", 37:"KeyL", 123:"ArrowLeft", 124:"ArrowRight", 125:"ArrowDown", 126:"ArrowUp", 35:"KeyP", 36:"Enter", 48:"Tab", 49:"Space",
        53:"Escape", 76:"Enter", 12:"KeyQ", 18:"Digit1", 19:"Digit2", 20:"Digit3", 83:"Digit1", 84:"Digit2", 85:"Digit3", 9:"KeyV"
    ]
    // flagsChanged carries one aggregate bit for both sides. Bind both
    // physical codes to a single held action, including the last key-up.
    private let modifiers: [UInt16: (NSEvent.ModifierFlags, String)] = [
        56:(.shift,"ShiftLeft"), 60:(.shift,"ShiftLeft"),
        59:(.control,"ControlLeft"), 62:(.control,"ControlLeft")
    ]
    private func menu() {
        let bar = NSMenu()
        let main = NSMenuItem()
        bar.addItem(main)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "隐藏 AK RUSH", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "退出 AK RUSH", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        main.submenu = appMenu
        let win = NSMenuItem()
        bar.addItem(win)
        let m = NSMenu(title: "窗口")
        let fullscreen = m.addItem(withTitle:"切换全屏", action:#selector(NSWindow.toggleFullScreen(_:)), keyEquivalent:"f")
        fullscreen.keyEquivalentModifierMask = [.command,.control]
        m.addItem(withTitle:"最小化", action:#selector(NSWindow.performMiniaturize(_:)), keyEquivalent:"m")
        m.addItem(withTitle:"关闭窗口", action:#selector(NSWindow.performClose(_:)), keyEquivalent:"w")
        win.submenu = m
        NSApp.mainMenu = bar
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        if !verification { menu() }
        guard FileManager.default.fileExists(atPath: gameURL.path) else { exit(2) }
        let usable = (NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1440,height:900))
        let screen=NSScreen.main?.frame ?? usable
        let unit = floor(min(1670/16,usable.width*0.94/16,usable.height*0.90/9))
        let width = presentation ? screen.width:verification ? 1280 : unit*16
        let height = presentation ? screen.height:verification ? 800 : unit*9
        let frame = NSRect(x: 0, y: 0, width: width, height: height)
        let mask:NSWindow.StyleMask = verification ? [.borderless] : [.titled,.resizable,.closable,.miniaturizable]
        window = NSWindow(contentRect:frame, styleMask:mask, backing:.buffered, defer:false)
        window.backgroundColor = NSColor(red:0.06, green:0.09, blue:0.12, alpha:1)
        window.title = "AK RUSH  ·  急停训练"
        window.titlebarAppearsTransparent = true
        window.appearance = NSAppearance(named:.darkAqua)
        window.collectionBehavior = presentation ? [.canJoinAllSpaces,.fullScreenAuxiliary,.stationary,.ignoresCycle] : [.fullScreenPrimary]
        window.isReleasedWhenClosed = false
        window.contentMinSize = NSSize(width:848,height:477)
        window.acceptsMouseMovedEvents = true
        window.delegate = self
        let root=NSView(frame:frame)
        root.wantsLayer=true
        window.contentView=root
        do{
            panel=try MetalPanel(root:assetRoot,frame:frame,offline:verification && !presentation)
            if !verification {audio=Synth(assetRoot)}
        }catch{
            NSLog("Metal initialization failed: %@",String(describing:error))
            if verification {exit(22)}
        }
        let config=WKWebViewConfiguration()
        if panel != nil {
            config.userContentController.addUserScript(WKUserScript(source:"window.akMetal=true",injectionTime:.atDocumentStart,forMainFrameOnly:true))
            panel?.loop.onSummary={ [weak self] json in
                DispatchQueue.main.async{
                    self?.web.callAsyncJavaScript("window.akHost('saveRound',JSON.parse(body))",
                        arguments:["body":json],in:nil,in:.page,completionHandler:nil)
                }
            }
            panel?.loop.onError={ [weak self] in self?.lostRenderer() }
        }
        config.mediaTypesRequiringUserActionForPlayback = []
        if verification {
            config.websiteDataStore = .nonPersistent()
            if #available(macOS 14, *) {config.preferences.inactiveSchedulingPolicy = .none}
            #if VERIFY
            // WebKit only runs the menu. Allow it to render during the hidden test.
            let clock=WKUserScript(source:"""
                const isOffscreen=document.hidden;
                if(isOffscreen){
                    Object.defineProperty(document,"hidden",{get:()=>false});
                    let callbacks=[];
                    window.requestAnimationFrame=f=>callbacks.push(f);
                    window.testFrame=()=>{const q=callbacks;callbacks=[];for(const f of q)f(performance.now())};
                }
                """,injectionTime:.atDocumentStart,forMainFrameOnly:true)
            config.userContentController.addUserScript(clock)
            #endif
        }
        config.preferences.isElementFullscreenEnabled = false
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.userContentController.add(self,name:"akRush")
        web=WKWebView(frame:frame,configuration:config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.underPageBackgroundColor = window.backgroundColor
        web.allowsMagnification = false
        web.allowsBackForwardNavigationGestures = false
        web.autoresizingMask = [.width,.height]
        root.addSubview(web)
        if let panel=panel{root.addSubview(panel)}
        if verification {
            if presentation {
                window.ignoresMouseEvents=true
                window.isMovable=false
                window.level = .floating
                window.setFrameOrigin(screen.origin)
                window.orderFrontRegardless()
                print("Probe intersection",window.frame.intersection(screen))
            }else{
                window.setFrameOrigin(NSPoint(x:usable.maxX + 5000,y:usable.maxY + 5000))
                window.orderBack(nil)
            }
            DispatchQueue.main.asyncAfter(deadline:.now()+24) { print("FAIL timeout");exit(9) }
        } else {
            window.center()
            window.makeKeyAndOrderFront(nil)
            window.makeFirstResponder(web)
            NSApp.activate(ignoringOtherApps:true)
            setupInput()
        }
        web.loadFileURL(gameURL,allowingReadAccessTo:gameURL)
    }
    func webView(_ webView:WKWebView, runOpenPanelWith parameters:WKOpenPanelParameters,
                 initiatedByFrame frame:WKFrameInfo, completionHandler:@escaping ([URL]?) -> Void){
        guard frame.isMainFrame,webView === web,!captured else{completionHandler(nil);return}
        let picker=NSOpenPanel()
        picker.canChooseDirectories=false
        picker.allowsMultipleSelection=false
        picker.allowedContentTypes=[.audio,.json]
        picker.beginSheetModal(for:window){result in
            completionHandler(result == .OK ? picker.urls:nil)
        }
    }
    private func setupInput(){
        let types:NSEvent.EventTypeMask = [.mouseMoved,.leftMouseDragged,.rightMouseDragged,.otherMouseDragged,.leftMouseDown,.leftMouseUp,.rightMouseDown,.rightMouseUp,.keyDown,.keyUp,.flagsChanged,.scrollWheel]
        monitor = NSEvent.addLocalMonitorForEvents(matching:types) { [weak self] event in
            guard let self=self else {return event}
            return self.route(event)
        }
        NotificationCenter.default.addObserver(self,selector:#selector(mouseJoined(_:)),name:.GCMouseDidConnect,object:nil)
        NotificationCenter.default.addObserver(self,selector:#selector(mouseLeft(_:)),name:.GCMouseDidDisconnect,object:nil)
        for mouse in GCMouse.mice() { setRawHandler(mouse) }
    }
    @objc func mouseJoined(_ notification:Notification){
        if let m=notification.object as? GCMouse { setRawHandler(m) }
    }
    @objc func mouseLeft(_ notification:Notification){
        guard let mouse=notification.object as? GCMouse else {return}
        mouse.mouseInput?.mouseMovedHandler=nil
        detachMouse(ObjectIdentifier(mouse),otherDown:GCMouse.mice().contains{ $0 !== mouse && $0.mouseInput?.leftButton.isPressed == true })
    }
    private func detachMouse(_ id:ObjectIdentifier,otherDown:Bool){
        guard rawDevices.remove(id) != nil else{return}
        // AppKit need not send mouseUp for a removed device. Keep the
        // trigger only if a different connected mouse is holding it.
        if captured && primaryHeld && !otherDown {primary(false,time:CACurrentMediaTime())}
        updateSource()
    }
    private func setRawHandler(_ mouse:GCMouse){
        mouse.handlerQueue=feed.queue
        guard let input=mouse.mouseInput else { return }
        let id=ObjectIdentifier(mouse)
        input.mouseMovedHandler = { [weak feed] profile,x,y in
            feed?.move(id,Double(x),Double(y),Runner.eventTime(profile.lastEventTimestamp))
        }
        rawDevices.insert(id)
        updateSource()
    }
    // Select one stream per capture. Long pauses between flicks must never
    // re-enable an AppKit copy of the first Game Controller movement.
    private func updateSource(force:Bool=false){
        guard captured else {return}
        let next=rawRequested && !rawDevices.isEmpty
        // Rebind even when a second device joins an already raw session.
        let devices=rawDevices,token=captureID
        if !next {feed.connect(nil)}
        else if inMetal,let loop=panel?.loop {
            feed.connect{[weak loop] id,x,y,t in
                if devices.contains(id){loop?.send("move",x,-y,time:t)}
            }
        }else{
            feed.connect{[weak self] id,x,y,_ in
                guard devices.contains(id) else{return}
                DispatchQueue.main.async{[weak self] in
                    guard let self=self,self.captureID==token,self.rawDevices.contains(id) else{return}
                    self.rawMotion(x,y)
                }
            }
        }
        guard force || next != usingRaw else {return}
        pendingX=0;pendingY=0
        usingRaw=next
        // AppKit normally folds multiple mouse reports into one event.
        // Preserve reversals on the system/fallback path during capture only.
        if !verification && inMetal && !next {
            if previousCoalescing==nil {previousCoalescing=NSEvent.isMouseCoalescingEnabled}
            NSEvent.isMouseCoalescingEnabled=false
        }else{restoreMouseEvents()}
        let source=usingRaw ? "raw":(rawRequested ? "fallback":"system")
        command("'inputSource','\(source)'")
    }
    private func rawMotion(_ x:Double,_ y:Double){
        guard captured,usingRaw else {return}
        if inMetal {panel?.loop.send("move",x,-y)}
        else {pendingX+=x;pendingY-=y}
    }
    private func systemMotion(_ x:Double,_ y:Double,time:Double=CACurrentMediaTime()){
        guard captured,!usingRaw else {return}
        // The Metal runner already batches without dropping timestamps.
        // Only the WebKit fallback needs to coalesce bridge traffic.
        if inMetal {panel?.loop.send("move",x,y,time:time)}
        else {pendingX+=x;pendingY+=y}
    }
    private func command(_ code:String){
        web.evaluateJavaScript("window.akHost && (window.akHost("+code+"),true)") { _,error in
            if let error=error,verification { print("JS",error.localizedDescription) }
        }
    }
    private func capture(_ payload:[String:Any]?=nil){
        guard !captured else {return}
        if !verification {
            guard NSApp.isActive, window.isKeyWindow, CGAssociateMouseAndMouseCursorPosition(0) == .success else {
                command("'unavailable'");return
            }
            NSCursor.hide()
        }
        let options=payload?["options"] as? String
        let settings=options?.data(using:.utf8).flatMap { try? JSONSerialization.jsonObject(with:$0) as? [String:Any] }
        rawRequested=settings?["rawInput"] as? Bool ?? payload?["rawInput"] as? Bool ?? true
        captureID+=1
        captured=true
        if let options=options,let prefs=settings,let panel=panel{
            let limit=prefs["fpsCap"] as? Int ?? 360
            let cap=[0,180,240,360].contains(limit) ? limit:360
            let enabled=(prefs["volume"] as? Double ?? 0)>0 && audio != nil
            inMetal=true
            if let shots=payload?["customShots"] as? [String:String]{audio?.setShots(shots)}
            if enabled {audio?.start()}
            panel.quality=prefs["quality"] as? Int ?? 2
            panel.isHidden=false
            panel.sizeSurface()
            #if VERIFY
            if verification {print("Metal surface",panel.pixels,"cap",cap,"visible",window.occlusionState.contains(.visible));panel.loop.track=presentation}
            #endif
            panel.loop.start(options,reset:payload?["reset"] as? Bool ?? true,fresh:payload?["fresh"] as? Bool ?? true,cap:cap,sound:enabled,msaa:prefs["msaa"] as? Int ?? 4)
            updateSource(force:true)
            command("'metal'")
        }else{
            if !verification {
                let timer=Timer(timeInterval:1.0/500.0,repeats:true){[weak self] _ in self?.flush()}
                RunLoop.main.add(timer,forMode:.common)
                motionTimer=timer
            }
            updateSource(force:true)
            command("'captured'")
        }
    }
    private func restoreMouseEvents(){
        if let setting=previousCoalescing {
            NSEvent.isMouseCoalescingEnabled=setting
            previousCoalescing=nil
        }
    }
    private func releaseMouse(_ sync:Bool=false){
        guard captured else { return }
        feed.connect(nil)
        restoreMouseEvents()
        motionTimer?.invalidate();motionTimer=nil
        if !verification {
            CGAssociateMouseAndMouseCursorPosition(1)
            NSCursor.unhide()
        }
        captured=false;primaryHeld=false
        if inMetal {
            inMetal=false
            audio?.pause()
            if sync {
                panel?.loop.stop{[weak self] snapshot in
                    guard let self=self,!self.captured else{return}
                    self.command("'metalPause',"+snapshot)
                    self.panel?.isHidden=true
                }
            }else{
                panel?.loop.stop()
                panel?.isHidden=true
            }
        }
        usingRaw=false;pendingX=0;pendingY=0
    }
    private func pause(){
        guard captured else { return }
        if inMetal {releaseMouse(true)}
        else{releaseMouse();command("'pause'")}
    }
    private func lostRenderer(){
        releaseMouse()
        command("'fallback'")
    }
    private func key(_ code:String,_ down:Bool,time:Double=CACurrentMediaTime()){
        flush()
        if inMetal{panel?.loop.send("key",code,down ? 1:0,time:time)}
        else{command("'key','\(code)',"+(down ? "true":"false"))}
    }
    private func flush(){
        guard captured else { return }
        let x=pendingX, y=pendingY
        pendingX=0;pendingY=0
        if x != 0 || y != 0 {
            if inMetal{panel?.loop.send("move",x,y)}
            else{command("'move',\(x),\(y)")}
        }
    }
    private func primary(_ down:Bool,time:Double){
        if !down && !primaryHeld{return}
        primaryHeld=down
        flush()
        if inMetal{panel?.loop.send("click",down ? 1:0,0,time:time)}
        else{command("'mouse',"+(down ? "true":"false"))}
    }
    private func route(_ event:NSEvent) -> NSEvent?{
        guard captured, event.window == window || event.window == nil else { return event }
        let stamp=Runner.eventTime(event.timestamp)
        switch event.type {
        case .mouseMoved,.leftMouseDragged,.rightMouseDragged,.otherMouseDragged:
            systemMotion(Double(event.deltaX),Double(event.deltaY),time:stamp)
        case .scrollWheel:
            if event.scrollingDeltaY<0 && event.momentumPhase.isEmpty {
                flush()
                if inMetal {panel?.loop.send("wheel",1,0,time:stamp)} else {command("'wheel'")}
            }
        case .rightMouseDown:
            flush()
            if inMetal {panel?.loop.send("scope",1,0,time:stamp)} else {command("'scope'")}
        case .rightMouseUp:
            return nil
        case .leftMouseDown,.leftMouseUp:
            primary(event.type == .leftMouseDown,time:stamp)
        case .keyDown,.keyUp:
            if event.modifierFlags.contains(.command) {return event}
            guard let code=inputKeys[event.keyCode] else { return nil }
            if event.isARepeat {return nil}
            if event.type == .keyDown && (code=="Escape" || code=="KeyP") {
                pause();return nil
            }
            key(code,event.type == .keyDown,time:stamp)
        case .flagsChanged:
            // When Command takes over a shortcut AppKit can omit keyUp for
            // a game key which was already down. Do not leave it latched.
            if (event.keyCode==55 || event.keyCode==54) && event.modifierFlags.contains(.command) {
                primary(false,time:stamp)
                for code in ["KeyW","KeyA","KeyS","KeyD","KeyC","Tab"] {key(code,false,time:stamp)}
                return event
            }
            if let (flag,code)=modifiers[event.keyCode] {
                key(code,event.modifierFlags.contains(flag),time:stamp)
            } else {return event}
        default: break
        }
        return nil
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame,message.webView === web,web.url?.isFileURL==true else{return}
        if let body=message.body as? [String:Any],let action=body["action"] as? String,
           action=="metal" || action=="capture" {capture(body);return}
        if !captured,let body=message.body as? [String:Any],body["action"] as? String=="exportProfile",
           let text=body["data"] as? String,text.utf8.count<=65536,
           let item=try? JSONSerialization.jsonObject(with:Data(text.utf8)) as? [String:Any],
           item["type"] as? String=="AK Rush" {
            let panel=NSSavePanel()
            panel.allowedContentTypes=[.json];panel.nameFieldStringValue="AK Rush.json"
            panel.beginSheetModal(for:window){result in
                guard result == .OK,let url=panel.url,url.pathExtension.lowercased()=="json" else{return}
                do{try text.write(to:url,atomically:true,encoding:.utf8)}
                catch{NSAlert(error:error).beginSheetModal(for:self.window)}
            }
            return
        }
        guard let action=message.body as? String else{return}
        switch action{
        case "pause":pause()
        case "capture":capture()
        case "release":releaseMouse()
        case "fullscreen":if !verification {window.toggleFullScreen(nil)}
        default:break
        }
    }
    func webView(_ webView:WKWebView,decidePolicyFor navigationAction:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        let url = navigationAction.request.url
        decisionHandler(url?.isFileURL == true && url?.standardizedFileURL == gameURL.standardizedFileURL ? .allow:.cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){
        releaseMouse()
        reloadCount+=1
        if reloadCount<=2 { webView.reload() }
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
        #if VERIFY
        if verification {
            displayTimer=Timer.scheduledTimer(withTimeInterval:1.0/60.0,repeats:true){[weak self] _ in
                self?.web.evaluateJavaScript("window.testFrame && window.testFrame()", completionHandler:nil)
            }
            testWhenReady()
        }
        #endif
    }
    func webView(_ webView:WKWebView,didFail navigation:WKNavigation!,withError error:Error){
        if verification { print("FAIL navigation",error);exit(4) }
    }
    func windowDidResize(_ notification:Notification){panel?.sizeSurface()}
    func windowDidChangeScreen(_ notification:Notification){panel?.sizeSurface(screenChanged:true)}
    func windowDidResignKey(_ notification:Notification){pause()}
    func windowDidMiniaturize(_ notification:Notification){pause()}
    func windowDidEnterFullScreen(_ notification:Notification){command("'fullscreen',true")}
    func windowDidExitFullScreen(_ notification:Notification){command("'fullscreen',false")}
    func windowWillClose(_ notification:Notification){releaseMouse()}
    func applicationWillResignActive(_ notification:Notification){pause()}
    func applicationWillTerminate(_ notification:Notification){releaseMouse()}
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{return true}

    #if VERIFY
    // A headless regression probe for the bundled WebKit runtime. It never requests cursor capture.
    private func testWhenReady(){
        web.evaluateJavaScript("document.body?.dataset.mode + ' | ' + document.visibilityState + ' | ' + document.getElementById('loadText')?.textContent"){ [weak self] val,error in
            guard let self=self else {return}
            if let error=error {print("FAIL script",error);exit(3)}
            if let s=val as? String,s.hasPrefix("menu") {
                print("READY",s)
                if CommandLine.arguments.contains("--verify-coach"){self.testCoach()}
                else if CommandLine.arguments.contains("--verify-input"){self.testMouseRoute()}
                else if CommandLine.arguments.contains("--verify-hotplug"){self.testDisconnect()}
                else if CommandLine.arguments.contains("--verify-stances"){self.testStances()}
                else if CommandLine.arguments.contains("--verify-buttons"){self.testScopeButtons()}
                else if CommandLine.arguments.contains("--verify-diary"){self.testDiary()}
                else if CommandLine.arguments.contains("--verify-flick"){self.testFlick()}
                else if CommandLine.arguments.contains("--verify-balls"){self.testBalls()}
                else if CommandLine.arguments.contains("--verify-usp"){self.testPistol()}
                else if CommandLine.arguments.contains("--verify-practice"){self.testPractice()}
                else if CommandLine.arguments.contains("--verify-flash"){self.testFlash()}
                else{self.testRound()}
            }else{
                print("Loading",val ?? "-")
                DispatchQueue.main.asyncAfter(deadline:.now()+0.48){ self.testWhenReady() }
            }
        }
    }
    private func testKey(_ code:UInt16,_ down: Bool) {
        guard let event=NSEvent.keyEvent(with:down ? .keyDown:.keyUp, location:.zero, modifierFlags:[], timestamp:ProcessInfo.processInfo.systemUptime, windowNumber:window.windowNumber, context:nil, characters:"", charactersIgnoringModifiers:"", isARepeat:false, keyCode:code) else {exit(11)}
        if route(event) != nil {exit(12)}
    }
    private func testButton(_ down:Bool,right:Bool=false,control:Bool=false){
        let kind:NSEvent.EventType=right ? (down ? .rightMouseDown:.rightMouseUp) : (down ? .leftMouseDown:.leftMouseUp)
        guard let event=NSEvent.mouseEvent(with:kind, location:NSPoint(x:550,y:330),modifierFlags:control ? [.control]:[], timestamp:ProcessInfo.processInfo.systemUptime, windowNumber:window.windowNumber, context:nil,eventNumber:1,clickCount:1,pressure:1) else {exit(13)}
        if route(event) != nil {exit(14)}
    }
    // The test supplies distinct raw and AppKit deltas, then reads back the
    // real native player's angles. No real mouse is captured or moved.
    private func testMouseRoute(){
        let device=ObjectIdentifier(self)
        func readAngles(_ done:@escaping (Double,Double)->Void){
            panel?.loop.check{state,_ in
                guard let data=state.data(using:.utf8),
                      let game=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                      let p=game["player"] as? [String:Any],
                      let yaw=p["yaw"] as? Double,let pitch=p["pitch"] as? Double
                else {print("FAIL read angles",state.prefix(260));exit(61)}
                done(yaw,pitch)
            }
        }
        func check(_ source:String,_ next:@escaping ()->Void){
            guard self.captured,self.inMetal,self.usingRaw==(source=="raw") else {print("FAIL route",source);exit(62)}
            readAngles {x,y in
                // Long enough to have re-enabled the former 48 ms fallback.
                DispatchQueue.main.asyncAfter(deadline:.now()+0.075){
                    self.systemMotion(7,3)
                    self.feed.queue.sync{
                        self.feed.move(device,16,2,CACurrentMediaTime())
                        self.feed.move(device,14,6,CACurrentMediaTime())
                        self.feed.move(ObjectIdentifier(self.web!),200,200,CACurrentMediaTime())
                    }
                    guard self.pendingX==0,self.pendingY==0,self.motionTimer==nil else{exit(68)}
                    readAngles{xx,yy in
                        let gain=0.022*1.2*Double.pi/180
                        let dx=atan2(sin(xx-x),cos(xx-x))/gain,dy=(yy-y)/gain
                        guard abs(dx-(source=="raw" ? 30:7))<0.001,abs(dy-(source=="raw" ? 8: -3))<0.001
                        else{print("FAIL duplicated or lost delta",source,dx,dy);exit(63)}
                        self.web.evaluateJavaScript("document.getElementById('rawState').dataset.source"){value,_ in
                            guard value as? String==source else{print("FAIL input label",value ?? "-");exit(64)}
                            print("PASS Mac mouse",source,dx,dy)
                            next()
                        }
                    }
                }
            }
        }
        web.evaluateJavaScript("document.querySelector('#start').click();true"){_,_ in
            DispatchQueue.main.asyncAfter(deadline:.now()+0.3){
                guard self.rawRequested else {exit(65)}
                check("fallback"){
                    // Deliberately stale coalesced data must be discarded on hotplug.
                    self.pendingX=91;self.pendingY=84
                    self.rawDevices.insert(device)
                    self.updateSource()
                    guard self.pendingX==0,self.pendingY==0 else{exit(69)}
                    check("raw"){
                        self.rawDevices.remove(device)
                        self.updateSource()
                        check("fallback"){
                            self.pause()
                            DispatchQueue.main.asyncAfter(deadline:.now()+0.25){
                                self.rawDevices.insert(device)
                                let change="for(const id of ['settingsBtn','rawInput','apply','start'])document.getElementById(id).click();true"
                                self.web.evaluateJavaScript(change){_,error in
                                    if let error=error {print(error);exit(66)}
                                    DispatchQueue.main.asyncAfter(deadline:.now()+0.3){
                                        guard !self.rawRequested else {exit(67)}
                                        check("system"){
                                            self.releaseMouse()
                                            print("PASS Mac raw opt-in, hotplug, duplicate filtering, user toggle and resumed round")
                                            exit(0)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    private func testDiary(){
        let begin="""
        const q=s=>document.querySelector(s);
        q('#prep').value='0';q('#prep').dispatchEvent(new Event('change'));
        q('[data-level="2"]').click();
        q('#frameGraph').click();q('#inputMeter').click();q('#start').click();true
        """
        func check(){
            self.web.evaluateJavaScript("Object.keys(localStorage).some(k=>k.startsWith('akRush.days.v1.')&&JSON.parse(localStorage[k]).duel?.rounds>0)"){value,err in
                if let err=err{print("FAIL storage",err);exit(93)}
                if value as? Bool==true{
                    self.releaseMouse()
                    print("PASS native batched events, instant start and WebKit archive")
                    exit(0)
                }
                DispatchQueue.main.asyncAfter(deadline:.now()+0.35){check()}
            }
        }
        web.evaluateJavaScript(begin){_,err in
            if let err=err{print("FAIL start",err);exit(94)}
            DispatchQueue.main.asyncAfter(deadline:.now()+0.4){
                guard self.captured,self.inMetal else{exit(95)}
                for i in 0..<8000{self.panel?.loop.send("move",i%2==0 ? 2.0 : -2.0,0)}
                self.testKey(2,true)
                DispatchQueue.main.asyncAfter(deadline:.now()+1.28){
                    self.testKey(2,false)
                    self.panel?.loop.check{str,_ in
                        guard let g=try? JSONSerialization.jsonObject(with:Data(str.utf8)) as? [String:Any],
                              let p=g["player"] as? [String:Any],let yaw=p["yaw"] as? Double,
                              abs(yaw)<0.000001,(g["clock"] as? Double ?? 0)>0 else{exit(96)}
                        check()
                    }
                }
            }
        }
    }
    private func testCoach(){
        let mixed=CommandLine.arguments.contains("--verify-mixed")
        let begin="""
        (()=>{
          const pick=id=>document.getElementById(id);
          pick('openCoach').click();
          if(pick('coachHub').hidden||!pick('radarPlot').children.length||pick('coachSlots').children.length!==3)return false;
          document.querySelector('#coachLength button').click();
          if(!pick('coachDynamic').checked)pick('coachDynamic').click();
          pick('\(mixed ? "coachMixed":"coachPlay")').click();return true;
        })()
        """
        web.evaluateJavaScript(begin){val,error in
            guard error==nil,val as? Bool==true else{print("FAIL WK coach",error as Any);exit(115)}
            DispatchQueue.main.asyncAfter(deadline:.now()+1.2){
                guard self.inMetal,self.captured else{exit(116)}
                self.panel?.loop.check{str,_ in
                    guard let g=try? JSONSerialization.jsonObject(with:Data(str.utf8)) as? [String:Any] else{exit(117)}
                    if mixed{
                        guard let a=g["exercise"] as? [String:Any],a["kind"] as? String=="mixed",a["dynamic"] as? Bool==true,
                          let p=g["player"] as? [String:Any],abs((p["z"] as? Double ?? 0)-15.5)<0.01 else{exit(118)}
                    }else{
                        guard let a=g["plan"] as? [String:Any],let c=a["coach"] as? [String:Any],c["dynamic"] as? Bool==true,
                          let slots=a["slots"] as? [[Any]],slots.count==3,slots.compactMap({$0[1] as? Int}).reduce(0,+)==5 else{exit(119)}
                    }
                    print("PASS WK coach to native Metal",mixed ? "mixed":"adaptive 5 minutes");exit(0)
                }
            }
        }
    }
    private func testPistol(){
        let begin="""
        const pick=s=>document.querySelector(s);
        pick('[data-drill="2"]').click();pick('[data-kind="5"]').click();
        pick('[data-secondary="usp"]').click();
        if(pick('#startPistol').getAttribute('aria-pressed')!=='true')pick('#startPistol').click();
        if(pick('#infinite').checked)pick('#infinite').click();
        pick('#prep').value='0';pick('#prep').dispatchEvent(new Event('change'));
        pick('#leanMode').click();pick('#start').click();true
        """
        web.evaluateJavaScript(begin){_,error in
            if let error=error {print(error);exit(90)}
            DispatchQueue.main.asyncAfter(deadline:.now()+1.1){
                guard self.inMetal,self.captured else{exit(91)}
                self.testButton(true,right:true);self.testButton(false,right:true)
                self.testButton(true)
                DispatchQueue.main.asyncAfter(deadline:.now()+0.54){
                    self.testButton(false)
                    self.panel?.loop.check{str,_ in
                        guard let g=try? JSONSerialization.jsonObject(with:Data(str.utf8)) as? [String:Any],
                              let p=g["player"] as? [String:Any],p["weapon"] as? String=="usp",
                              p["mag"] as? Int==11,p["reserve"] as? Int==2,(p["bloom"] as? Double ?? 0)>0,
                              let stats=g["stats"] as? [String:Any],stats["shots"] as? Int==1 else{print("FAIL USP-S");exit(92)}
                        print("PASS Mac USP-S picker to Metal and recovery tail, finite magazine, secondary click ignored and semi-auto hold")
                        exit(0)
                    }
                }
            }
        }
    }
    private func testFlick(){
        let begin="""
        const pick=s=>document.querySelector(s);
        pick('[data-drill="2"]').click();pick('[data-kind="4"]').click();
        pick('#prep').value='0';pick('#prep').dispatchEvent(new Event('change'));
        pick('#start').click();true
        """
        web.evaluateJavaScript(begin){_,error in
            if let error=error {print(error);exit(93)}
            DispatchQueue.main.asyncAfter(deadline:.now()+0.7){
                guard self.inMetal,self.captured else{exit(94)}
                self.testButton(true,right:true);self.testButton(false,right:true)
                self.testButton(true);self.testButton(false)
                self.testKey(20,true);self.testKey(20,false)
                self.testKey(19,true);self.testKey(19,false)
                DispatchQueue.main.asyncAfter(deadline:.now()+0.3){
                    self.panel?.loop.check{str,_ in
                        guard let g=try? JSONSerialization.jsonObject(with:Data(str.utf8)) as? [String:Any],
                              let p=g["player"] as? [String:Any],p["weapon"] as? String=="knife",
                              p["zoom"] as? Int==0,p["rescope"] as? Int==0,
                              let stats=g["stats"] as? [String:Any],stats["shots"] as? Int==1 else{exit(95)}
                        self.testKey(12,true);self.testKey(12,false)
                        DispatchQueue.main.asyncAfter(deadline:.now()+0.1){
                            self.panel?.loop.check{state,_ in
                                guard let data=try? JSONSerialization.jsonObject(with:Data(state.utf8)) as? [String:Any],
                                      let user=data["player"] as? [String:Any],user["weapon"] as? String=="awp",
                                      (user["cool"] as? Double ?? 0)>0 else{exit(96)}
                                print("PASS Metal flick scope and shot, 3 knife, 2 blocked, Q AWP, preserved bolt timer")
                                exit(0)
                            }
                        }
                    }
                }
            }
        }
    }
    private func testBalls(){
        let begin="""
        const pick=s=>document.querySelector(s);
        pick('[data-drill="3"]').click();
        pick('#ballStop button[value="1"]').click();
        pick('#series').value='3';pick('#series').dispatchEvent(new Event('change'));
        pick('#prep').value='0';pick('#prep').dispatchEvent(new Event('change'));
        pick('#leanMode').click();pick('#start').click();true
        """
        web.evaluateJavaScript(begin){_,error in
            if let error=error {print(error);exit(90)}
            DispatchQueue.main.asyncAfter(deadline:.now()+0.8){
                guard self.inMetal,self.captured else{exit(91)}
                self.testButton(true,right:true);self.testButton(false,right:true)
                self.testButton(true);self.testButton(false)
                self.testKey(2,true);self.testKey(13,true)
                DispatchQueue.main.asyncAfter(deadline:.now()+0.22){
                    self.testKey(2,false);self.testKey(13,false)
                    self.panel?.loop.check{str,_ in
                        guard let g=try? JSONSerialization.jsonObject(with:Data(str.utf8)) as? [String:Any],
                              g["ballStop"] as? Bool==true,g["run"] as? Int==3,
                              let p=g["player"] as? [String:Any],(p["x"] as? Double ?? 0)>0,
                              (p["z"] as? Double ?? 0)<0,
                              let b=p["balls"] as? [String:Any],(b["targets"] as? [Any])?.count==3,
                              b["badStop"] as? Int==1,
                              let stats=g["stats"] as? [String:Any],stats["shots"] as? Int==1 else{exit(92)}
                        print("PASS WK menu and Metal ball drill, lean, right and left click, diagonal movement")
                        exit(0)
                    }
                }
            }
        }
    }
    private func testPractice(){
        let begin="""
        document.querySelector('[data-drill="2"]').click();
        document.querySelector('[data-kind="2"]').click();
        document.querySelector('#preaimCount button[value="6"]').click();
        const series=document.querySelector('#series');series.value='3';series.dispatchEvent(new Event('change'));
        document.querySelector('[data-level="0"]').click();
        document.querySelector('#frameGraph').click();
        document.querySelector('#start').click();true
        """
        web.evaluateJavaScript(begin){_,error in
            if let error=error {print(error);exit(90)}
            DispatchQueue.main.asyncAfter(deadline:.now()+3.35){
                guard self.inMetal,self.captured else{exit(91)}
                self.panel?.loop.check{str,_ in
                    guard let state=try? JSONSerialization.jsonObject(with:Data(str.utf8)) as? [String:Any],
                          let drill=state["drill"] as? [String:Any],let side=drill["side"] as? Int else{exit(92)}
                    let key:UInt16=side<0 ? 0 : 2
                    self.testKey(49,true);self.testKey(49,false)
                    self.testKey(key,true)
                    DispatchQueue.main.asyncAfter(deadline:.now()+0.15){
                        self.testKey(key,false)
                        self.panel?.loop.check{str,_ in
                            guard let g=try? JSONSerialization.jsonObject(with:Data(str.utf8)) as? [String:Any],
                                  let d=g["drill"] as? [String:Any],g["run"] as? Int==3,(d["spots"] as? [Any])?.count==12,(g["bots"] as? [Any])?.count==6,
                                  g["level"] as? Int==0,g["ended"] as? Bool==false,
                                  let player=g["player"] as? [String:Any],player["ground"] as? Bool==false,
                                  let team=g["bots"] as? [[String:Any]],
                                  Set(team.compactMap{$0["stance"] as? String}) == Set(["stand","crouch","ad"]),
                                  team.allSatisfy({($0["hp"] as? Int)==100 && ($0["duck"] as? Double)==(($0["stance"] as? String)=="crouch" ? 1.0:0.0)}),
                                  team.contains(where:{$0["strafe"] is [String:Any]}),
                                  let stats=g["stats"] as? [String:Any],stats["taken"] as? Int==0 else{exit(92)}
                            print("PASS Metal preaim difficulty, stand, crouch, AD and nonlethal jump")
                            exit(0)
                        }
                    }
                }
            }
        }
    }
    private func testFlash(){
        let begin="""
        document.querySelector('[data-drill="1"]').click();
        document.querySelector('[data-half="1"]').click();
        document.querySelector('[data-timing="1"]').click();
        document.querySelector('#inputMeter').click();
        document.querySelector('#start').click();true
        """
        func check(_ action:@escaping ([String:Any],[String:Any])->Void){
            guard self.captured,self.inMetal,let panel=self.panel else {exit(81)}
            panel.loop.check{str,_ in
                guard let data=str.data(using:.utf8),
                      let g=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                      let d=g["duel"] as? [String:Any],
                      let bots=g["bots"] as? [[String:Any]],bots.count==5,
                      bots.dropFirst().allSatisfy({$0["hidden"] as? Bool==true})
                else {print("FAIL expected five sequential opponents",str.prefix(300));exit(82)}
                action(g,d)
            }
        }
        web.evaluateJavaScript(begin){_,error in
            if let error=error {print(error);exit(80)}
            DispatchQueue.main.asyncAfter(deadline:.now()+3.18){
                check{ g,d in
                    let clock=g["clock"] as! Double,cast=d["cast"] as! Double
                    DispatchQueue.main.asyncAfter(deadline:.now()+max(0,cast-clock+0.235)){
                        check{ g,d in
                            guard d["phase"] as? String=="flight",
                                  (g["bots"] as? [[String:Any]])?.first?["hidden"] as? Bool==true
                            else {print("FAIL flash flight",d);exit(83)}
                            guard let player=g["player"] as? [String:Any],let spot=d["spot"] as? [String:Any],
                                  let x=player["x"] as? Double,let z=player["z"] as? Double,
                                  let sx=spot["x"] as? Double,let sz=spot["z"] as? Double,
                                  let sy=spot["y"] as? Double else{exit(85)}
                            // Use the actual exit and eye height. The 3D angle includes elevation.
                            let azimuth=atan2(sx-x,z-sz)
                            let elevation=atan2(sy-64*0.0254,hypot(sx-x,z-sz))
                            let yaw=azimuth+acos(cos(70*Double.pi/180)/cos(elevation))
                            let radiansPerCount=0.022*1.2*Double.pi/180
                            let dx=yaw/radiansPerCount
                            // Return toward the actual random endpoint of the flash.
                            let back=(azimuth-yaw)/radiansPerCount
                            if self.usingRaw { self.rawMotion(dx,0) } else { self.systemMotion(dx,0);self.flush() }
                            try? FileManager.default.copyItem(atPath:"shots/native-play.png",toPath:"shots/native-flash.png")
                            DispatchQueue.main.asyncAfter(deadline:.now()+0.52){
                                if self.usingRaw { self.rawMotion(back,0) } else { self.systemMotion(back,0);self.flush() }
                                DispatchQueue.main.asyncAfter(deadline:.now()+0.175){
                                    check{ g,d in
                                        guard d["dodged"] as? Bool==true,
                                              let duration=d["blind"] as? Double,abs(duration-0.126)<0.001,
                                              let peak=d["peak"] as? Double,abs(peak-0.29)<0.005,
                                              d["returnMS"] is Double,
                                              (g["bots"] as? [[String:Any]])?.first?["hidden"] as? Bool==false
                                        else {print("FAIL turn",d);exit(84)}
                                        print("PASS Metal flash",d["portal"]!,"angle",d["angle"]!,"blind",duration,"peak",peak,"margin",d["margin"]!,"return",d["returnMS"]!)
                                        exit(0)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    // AppKit supplies the effective modifier mask across both sides.
    // Feed the actual route without capturing the user's mouse or keyboard.
    private func testStances(){
        let begin="""
        document.querySelector('[data-drill="2"]').click();
        document.querySelector('[data-kind="5"]').click();
        const prep=document.getElementById('prep');prep.value='0';prep.dispatchEvent(new Event('change'));
        document.querySelector('#start').click();true
        """
        func modifier(_ code:UInt16,_ flags:NSEvent.ModifierFlags){
            guard let e=NSEvent.keyEvent(with:.flagsChanged,location:.zero,modifierFlags:flags,timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:window.windowNumber,context:nil,characters:"",charactersIgnoringModifiers:"",isARepeat:false,keyCode:code) else{exit(105)}
            _=route(e)
        }
        func probe(_ phase:String,delay:Double=0.43,_ done:@escaping (Double,Double)->Void){
            DispatchQueue.main.asyncAfter(deadline:.now()+delay){
                self.panel?.loop.check{str,_ in
                    guard let data=str.data(using:.utf8),
                          let g=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                          let p=g["player"] as? [String:Any],let duck=p["duck"] as? Double,let speed=p["vx"] as? Double else{exit(106)}
                    guard let x=p["x"] as? Double,abs(x)<2.48 else{print("Probe touched range boundary");exit(113)}
                    print(phase,"x",x,"duck",duck,"vx",speed);done(duck,speed)
                }
            }
        }
        web.evaluateJavaScript(begin){_,error in
            if let error=error{print(error);exit(107)}
            DispatchQueue.main.asyncAfter(deadline:.now()+0.42){
                guard self.inMetal,self.captured else{exit(108)}
                modifier(59,.control);modifier(62,.control);modifier(59,.control)
                probe("ctrl-right"){duck,_ in
                    guard duck>0.95 else{exit(109)}
                    modifier(62,[])
                    modifier(60,.shift);modifier(56,.shift);modifier(60,.shift)
                    self.testKey(2,true)
                    probe("shift-left"){duck,v in
                        guard duck==0,v>90,v<120 else{exit(110)}
                        modifier(56,[])
                        // Turn back towards centre for a clear run. Contact with the
                        // 2.5 m range boundary would mask a missing key-up.
                        self.testKey(2,false);self.testKey(0,true)
                        probe("ordinary run",delay:0.59){_,v in
                            guard v < -200 else{exit(111)}
                            modifier(55,.command);modifier(55,[])
                            probe("after shortcut"){_,v in
                                guard v==0 else{exit(112)}
                                self.testKey(0,false)
                                print("PASS Mac paired Control, paired Shift and shortcut release")
                                exit(0)
                            }
                        }
                    }
                }
            }
        }
    }
    private func testDisconnect(){
        let begin="""
        document.querySelector('[data-drill="2"]').click();
        document.querySelector('[data-kind="5"]').click();
        const prep=document.getElementById('prep');prep.value='0';prep.dispatchEvent(new Event('change'));
        document.querySelector('#start').click();true
        """
        func shots(_ done:@escaping (Int)->Void){
            DispatchQueue.main.asyncAfter(deadline:.now()+0.33){
                self.panel?.loop.check{state,_ in
                    guard let data=state.data(using:.utf8),
                          let g=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                          let stats=g["stats"] as? [String:Any],
                          let n=stats["shots"] as? Int else{exit(114)}
                    done(n)
                }
            }
        }
        web.evaluateJavaScript(begin){_,error in
            if let error=error{print(error);exit(115)}
            DispatchQueue.main.asyncAfter(deadline:.now()+0.79){
                guard self.inMetal,self.captured,let window=self.window else{exit(116)}
                let a=ObjectIdentifier(self),b=ObjectIdentifier(window)
                self.rawDevices.insert(a);self.updateSource()
                self.testButton(true)
                self.detachMouse(a,otherDown:false)
                shots{n in
                    print("After disconnect",n)
                    guard n==1,!self.usingRaw else{exit(117)}
                    self.rawDevices.formUnion([a,b]);self.updateSource()
                    self.testButton(true)
                    self.detachMouse(b,otherDown:true)
                    shots{m in
                        guard m>=n+3,self.usingRaw else{exit(118)}
                        self.detachMouse(a,otherDown:false)
                        self.testButton(false)
                        shots{k in
                            guard k<=m+1 else{exit(119)}
                            self.testButton(true)
                            guard let cmd=NSEvent.keyEvent(with:.flagsChanged,location:.zero,modifierFlags:.command,timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:window.windowNumber,context:nil,characters:"",charactersIgnoringModifiers:"",isARepeat:false,keyCode:55) else{exit(120)}
                            _=self.route(cmd)
                            shots{last in
                                guard last==k+1 else{exit(121)}
                                print("PASS Mac hotplug, second device, late release and shortcut",n,m,k,last)
                                exit(0)
                            }
                        }
                    }
                }
            }
        }
    }
    private func testScopeButtons(){
        let begin="document.querySelector('[data-primary=awp]').click();document.querySelector('#start').click();true"
        web.evaluateJavaScript(begin){_,error in
            if let error=error {print(error);exit(50)}
            DispatchQueue.main.asyncAfter(deadline:.now()+3.35){
                guard self.inMetal,self.captured else{exit(51)}
                self.key("ControlLeft",true)
                DispatchQueue.main.asyncAfter(deadline:.now()+0.21){
                    self.testButton(true,right:true,control:true)
                    self.key("ControlLeft",false)
                    self.testButton(false,right:true)
                    self.checkButtons(zoom:1,shots:0){
                        self.key("ControlLeft",true)
                        self.testButton(true,right:true,control:true)
                        self.testButton(false,right:true,control:true)
                        self.checkButtons(zoom:2,shots:0){
                            self.testButton(true,control:true)
                            self.testButton(false,control:true)
                            self.testButton(true,right:true,control:true)
                            self.testButton(false,right:true,control:true)
                            self.checkButtons(zoom:0,shots:1){
                                print("PASS Mac Ctrl-right zoom, modifier release order, Ctrl-left fire, right during bolt")
                                exit(0)
                            }
                        }
                    }
                }
            }
        }
    }
    private func checkButtons(zoom:Int,shots:Int,then:@escaping ()->Void){
        panel?.loop.check{ state,_ in
            guard let data=state.data(using:.utf8),
                  let g=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                  let p=g["player"] as? [String:Any],let stats=g["stats"] as? [String:Any],
                  (g["freeze"] as? Int)==0,(p["weapon"] as? String)=="awp",
                  (p["zoom"] as? Int)==zoom,(p["mag"] as? Int)==5,
                  p["infinite"] as? Bool==true,(stats["shots"] as? Int)==shots else{
                print("FAIL button routing",state.prefix(720));exit(52)
            }
            print("AWP zoom",zoom,"shots",shots,"ammo 5")
            then()
        }
    }
    private func testRound(){
        let snap=WKSnapshotConfiguration()
        snap.snapshotWidth=1080
        web.takeSnapshot(with:snap){img,_ in
            if let data=img?.tiffRepresentation,let bitmap=NSBitmapImageRep(data:data),let png=bitmap.representation(using:.png,properties:[:]){
                try? png.write(to:URL(fileURLWithPath:FileManager.default.currentDirectoryPath).appendingPathComponent("shots/native-menu.png"))
            }
            self.web.evaluateJavaScript("document.querySelector('[data-level=\\\"0\\\"]').click();document.querySelector('#start').click();true"){_,_ in
                if !presentation{
                    DispatchQueue.main.asyncAfter(deadline:.now()+0.58){
                        guard self.inMetal else{exit(31)}
                        // F (hardware key code 3) must be unbound even during play.
                        guard self.inputKeys[3] == nil else {exit(68)}
                        self.testKey(3,true);self.testKey(3,false)
                        guard self.captured,self.inMetal else {exit(69)}
                        print("PASS Mac F unbound, capture and game retained")
                        self.testKey(20,true);self.testKey(20,false)
                        DispatchQueue.main.asyncAfter(deadline:.now()+0.45){
                            self.panel?.loop.check{result,_ in
                                let data=result.data(using:.utf8)!
                                guard let json=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
                                      let player=json["player"] as? [String:Any],player["weapon"] as? String=="knife",
                                      player["mag"] as? Int==30, (json["freeze"] as? Int ?? 0)>0 else{exit(32)}
                                try? FileManager.default.copyItem(atPath:"shots/native-play.png",toPath:"shots/verify-knife-7.png")
                                self.testKey(18,true);self.testKey(18,false)
                                print("PASS Mac 3 and 1, knife ready during freeze")
                            }
                        }
                    }
                }
                DispatchQueue.main.asyncAfter(deadline:.now()+(presentation ? 0.35:3.35)){
                    guard self.captured,self.inMetal else{print("FAIL capture");exit(24)}
                    if presentation{
                        // Inject only into this verification build. Do not capture
                        // user devices, send OS events or activate the application.
                        for i in 0..<250 {
                            DispatchQueue.main.asyncAfter(deadline:.now()+Double(i)*0.012){
                                self.panel?.loop.send("move",i%2==0 ? 4.0 : -4.0,0)
                            }
                        }
                        DispatchQueue.main.asyncAfter(deadline:.now()+3.25){self.checkRound()}
                        return
                    }
                    self.testKey(0,true)
                    self.pendingX=220;self.pendingY=7;self.flush()
                    DispatchQueue.main.asyncAfter(deadline:.now()+0.49){
                        self.testKey(0,false)
                        self.testKey(2,true)
                        DispatchQueue.main.asyncAfter(deadline:.now()+0.09){
                            self.testKey(2,false)
                            self.testButton(true)
                            DispatchQueue.main.asyncAfter(deadline:.now()+0.18){
                                self.testButton(false)
                                self.checkRound()
                            }
                        }
                    }
                }
            }
        }
    }
    private func checkRound(){
        panel?.loop.check{ state,rate in
            guard let json=state.data(using:.utf8),
                  let s=try? JSONSerialization.jsonObject(with:json) as? [String:Any],
                  let p=s["player"] as? [String:Any],
                  s["clock"] != nil else {print("FAIL engine state",state.prefix(120));exit(20)}
            let shots=s["lastShot"] as? [String:Any]
            print("PLAY",rate,"FPS",s["clock"] ?? "-",p["mag"] ?? "-",shots ?? [:])
            if !presentation{
                guard p["mag"] as? Int==30,p["infinite"] as? Bool==true,shots?["opposite"] as? Bool==true,shots?["ok"] as? Bool==true,self.inMetal,self.captured else{exit(6)}
            }
            self.testKey(53,true)
            DispatchQueue.main.asyncAfter(deadline:.now()+0.2){
                self.web.evaluateJavaScript("document.body.dataset.mode"){val,_ in
                    guard (val as? String)=="paused",!self.captured,!self.inMetal else {print("FAIL pause",val ?? "-");exit(7)}
                    self.web.evaluateJavaScript("document.querySelector('#start').click();true"){_,_ in
                        DispatchQueue.main.asyncAfter(deadline:.now()+0.22){
                            guard self.captured,self.inMetal else {print("FAIL resume");exit(15)}
                            self.testKey(17,true);self.testKey(17,false)
                            DispatchQueue.main.asyncAfter(deadline:.now()+0.13){
                                self.panel?.loop.check{st,_ in
                                    let data=st.data(using:.utf8)!
                                    let s=try! JSONSerialization.jsonObject(with:data) as! [String:Any]
                                    guard (s["clock"] as? Double ?? 4)==0,(s["freeze"] as? Int ?? 0)>2400,((s["player"] as? [String:Any])?["mag"] as? Int)==30 else{exit(17)}
                                    self.testKey(53,true)
                                    print("PASS WK menu, native game, local events, pause, resume and restart")
                                    exit(0)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    #endif
}
@main struct AKStartup{
    static func main(){
        let app=NSApplication.shared
        app.setActivationPolicy(presentation ? .accessory:verification ? .prohibited:.regular)
        let delegate=Application()
        app.delegate=delegate
        withExtendedLifetime(delegate){app.run()}
    }
}
