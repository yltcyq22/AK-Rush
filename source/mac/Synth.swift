import Foundation
import AVFoundation

final class Synth {
    private let bytes:NSData
    private let engine=AVAudioEngine()
    private let source:AVAudioSourceNode
    private var enabled=false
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
    }
    // Refresh only on a menu edit. The audio callback and active game never
    // decode files, copy samples or touch preferences.
    func setShots(_ files:[String:String]){
        engine.stop()
        enabled=false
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
        if !engine.isRunning {
            guard engine.outputNode.outputFormat(forBus:0).channelCount>0 else{return}
            engine.prepare()
            do {try engine.start();enabled=true}catch{enabled=false}
        }
    }
    func pause(){
        if enabled {
            engine.pause()
            enabled=false
        }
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
        engine.prepare();try engine.start()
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
    }
}
#endif
