import Foundation
import AVFoundation

final class Synth {
    private let bytes:NSData
    private let engine=AVAudioEngine()
    private let source:AVAudioSourceNode
    private var wantsOutput=false
    private var recoveryID=0
    private var configurationObserver:NSObjectProtocol?
    init?(_ root: URL) {
        guard let data=NSData(contentsOf:root.appendingPathComponent("clips.raw")),rushBank(data.bytes,Int32(data.length))==1,
              let fmt=AVAudioFormat(standardFormatWithSampleRate:44100,channels:2) else{return nil}
        bytes=data
        source=AVAudioSourceNode(format:fmt){_,_,n,abl in
            let out=UnsafeMutableAudioBufferListPointer(abl)
            guard out.count==2,let l=out[0].mData,let r=out[1].mData else{return -1}
            rushMix(l.assumingMemoryBound(to:Float.self),r.assumingMemoryBound(to:Float.self),n)
            return noErr
        }
        engine.attach(source)
        engine.connect(source,to:engine.mainMixerNode,format:fmt)
        // AVAudioEngine may stop asynchronously when the output format changes.
        // Never reconfigure the graph on its notification or render thread.
        configurationObserver=NotificationCenter.default.addObserver(
            forName:.AVAudioEngineConfigurationChange,object:engine,queue:nil
        ){[weak self] _ in
            DispatchQueue.main.async{[weak self] in self?.resumeIfNeeded()}
        }
    }
    deinit {
        if let token=configurationObserver {NotificationCenter.default.removeObserver(token)}
    }
    // Refresh only on a menu edit. The audio callback and active game never
    // decode files, copy samples or touch preferences.
    func setShots(_ files:[String:String]){
        wantsOutput=false
        recoveryID &+= 1
        engine.stop()
        guard rushBank(bytes.bytes,Int32(bytes.length))==1 else{return}
        for (key,encoded) in files{
            guard let slot=Int32(key),encoded.utf8.count<=588000,
                  let pcm=Data(base64Encoded:encoded) else{continue}
            pcm.withUnsafeBytes { raw in
                rushCustomClip(slot,raw.baseAddress,Int32(pcm.count))
            }
        }
    }
    func start(){
        wantsOutput=true
        resumeIfNeeded()
    }
    private func resumeIfNeeded(_ attempt:Int=0){
        guard wantsOutput,!engine.isRunning else{return}
        recoveryID &+= 1
        let ticket=recoveryID
        let fmt=engine.outputNode.outputFormat(forBus:0)
        if fmt.channelCount>0 && fmt.sampleRate>0 {
            engine.stop()
            rushDiscardStopped()
            engine.prepare()
            do {try engine.start();return}catch{}
        }
        // Device handoff can briefly expose zero output channels. Back off
        // and stop retrying until the next change if the device stays absent.
        let delays=[0.12,0.35,1.0]
        guard attempt<delays.count else{return}
        DispatchQueue.main.asyncAfter(deadline:.now()+delays[attempt]){[weak self] in
            guard let self=self,self.recoveryID==ticket else{return}
            self.resumeIfNeeded(attempt+1)
        }
    }
    func pause(){
        wantsOutput=false
        recoveryID &+= 1
        if engine.isRunning {engine.pause()}
    }
}
#if AUDIOVERIFY
@main struct OfflineSoundProbe{
    static func main()throws{
        guard let synth=Synth(URL(fileURLWithPath:"mac")) else{fatalError("Can't create audio source")}
        try synth.verify()
    }
}
extension Synth {
    func verify()throws{
        let fmt=AVAudioFormat(standardFormatWithSampleRate:48000,channels:2)!
        try engine.enableManualRenderingMode(.offline,format:fmt,maximumFrameCount:512)
        defer{engine.stop();engine.disableManualRenderingMode()}
        start()
        precondition(engine.isRunning)
        let shot:[Float]=[1,0,0.42,1,-0.7,0,0,0]
        shot.withUnsafeBufferPointer{rushPush($0.baseAddress)}
        var l:Float=0,r:Float=0
        let out=AVAudioPCMBuffer(pcmFormat:fmt,frameCapacity:512)!
        for _ in 0..<40{
            let status=try engine.renderOffline(512,to:out)
            if status != .success{throw NSError(domain:"AKRender",code:1)}
            let buf=out.floatChannelData!
            for j in 0..<Int(out.frameLength){l+=abs(buf[0][j]);r+=abs(buf[1][j])}
        }
        print("Offline 48 kHz stereo",l,r)
        precondition(l>r&&r>1)
        func configurationChanged(){
            NotificationCenter.default.post(name:.AVAudioEngineConfigurationChange,object:engine)
            RunLoop.current.run(until:Date(timeIntervalSinceNow:0.06))
        }
        func energy() throws -> Float {
            var sum:Float=0
            for _ in 0..<8 {
                guard try engine.renderOffline(512,to:out) == .success else{throw NSError(domain:"AKRender",code:2)}
                let buf=out.floatChannelData!
                for j in 0..<Int(out.frameLength){sum+=abs(buf[0][j])+abs(buf[1][j])}
            }
            return sum
        }
        for _ in 0..<3 {
            engine.stop()
            for _ in 0..<300 {shot.withUnsafeBufferPointer{rushPush($0.baseAddress)}}
            configurationChanged()
            precondition(engine.isRunning)
            let stale=try energy()
            precondition(stale==0)
            shot.withUnsafeBufferPointer{rushPush($0.baseAddress)}
            // A duplicate notice cannot flush live playback.
            configurationChanged()
            let next=try energy()
            precondition(next>1)
        }
        engine.stop()
        NotificationCenter.default.post(name:.AVAudioEngineConfigurationChange,object:engine)
        pause()
        configurationChanged()
        precondition(!engine.isRunning)
        print("PASS changed output, active recovery, no stale or dropped shots, pause wins")
    }
}
#endif
