import Cocoa
import QuartzCore
import Metal

private final class LastGPUTime: @unchecked Sendable {
    private let lock=NSLock()
    private var ms=0.0
    func read()->Double{lock.lock(); defer{lock.unlock()}; return ms}
    func update(_ buffer:MTLCommandBuffer){
        let start=buffer.gpuStartTime, end=buffer.gpuEndTime
        lock.lock()
        ms=start>0 && end>start && buffer.status == .completed ? (end-start)*1000 : 0
        lock.unlock()
    }
}
final class ArenaRenderer {
    private let gpu=LastGPUTime()
    let device:MTLDevice
    let queue:MTLCommandQueue
    let core:GameCore
    private struct Pipelines {
        let scene:MTLRenderPipelineState
        let hud:MTLRenderPipelineState
    }
    private var programs=[Int:Pipelines]()
    var requestedSamples=4
    private(set) var activeSamples=1
    private var configuredFor=0
    private var msColor:MTLTexture?
    private let depth:MTLDepthStencilState
    private let uiDepth:MTLDepthStencilState
    private let mesh:MTLBuffer
    private let indices:MTLBuffer
    private let letters:MTLTexture
    private var zSurface:MTLTexture?
    private var worldBuffers=[MTLBuffer]()
    private var hudBuffers=[MTLBuffer]()
    private let gate=DispatchSemaphore(value:2)
    private var index=0
    private var pass=MTLRenderPassDescriptor()
    init(root:URL)throws{
        guard let d=MTLCreateSystemDefaultDevice(),let q=d.makeCommandQueue() else{throw ArenaError.unsupported("Metal")}
        self.device=d;self.queue=q
        let model=try GameCore(root)
        core=model
        let src=try String(contentsOf:root.appendingPathComponent("Shaders.metal"),encoding:.utf8)
        let lib=try d.makeLibrary(source:src,options:nil)
        func pipeline(_ name:String,blend:Bool,samples:Int)throws->MTLRenderPipelineState {
            let desc=MTLRenderPipelineDescriptor()
            desc.rasterSampleCount=samples
            desc.label=name
            desc.vertexFunction=lib.makeFunction(name:name+"VS")
            desc.fragmentFunction=lib.makeFunction(name:name+"FS")
            let color=desc.colorAttachments[0]!
            color.pixelFormat = .bgra8Unorm
            color.isBlendingEnabled=blend
            if blend {
                color.sourceRGBBlendFactor = .sourceAlpha
                color.destinationRGBBlendFactor = .oneMinusSourceAlpha
                color.sourceAlphaBlendFactor = .one
                color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
            }
            desc.depthAttachmentPixelFormat = .depth32Float
            return try d.makeRenderPipelineState(descriptor:desc)
        }
        func make(_ n:Int)throws->Pipelines{
            try Pipelines(scene:pipeline("scene",blend:false,samples:n),hud:pipeline("hud",blend:true,samples:n))
        }
        programs[1]=try make(1)
        for n in [2,4] where d.supportsTextureSampleCount(n){programs[n]=try? make(n)}
        let ds=MTLDepthStencilDescriptor()
        ds.depthCompareFunction = .less
        ds.isDepthWriteEnabled=true
        guard let write=d.makeDepthStencilState(descriptor:ds) else{throw ArenaError.broken("Depth")}
        depth=write
        ds.depthCompareFunction = .always;ds.isDepthWriteEnabled=false
        guard let noop=d.makeDepthStencilState(descriptor:ds) else{throw ArenaError.broken("HUD")}
        uiDepth=noop
        let glyphFile=try Data(contentsOf:root.appendingPathComponent("text.coverage"))
        let fmt=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:.r8Unorm,width:1024,height:4096,mipmapped:false)
        fmt.storageMode = .shared
        fmt.usage = [.shaderRead]
        guard glyphFile.count==1024*4096,let tex=d.makeTexture(descriptor:fmt) else{throw ArenaError.broken("Text renderer")}
        glyphFile.withUnsafeBytes { tex.replace(region:MTLRegionMake2D(0,0,1024,4096),mipmapLevel:0,withBytes:$0.baseAddress!,bytesPerRow:1024) }
        letters=tex
        guard let geo=d.makeBuffer(length:model.meshBytes,options:.storageModeShared),
              model.copy(model.mesh,to:geo.contents(),n:model.meshBytes) else{throw ArenaError.broken("Mesh")}
        guard let elements=d.makeBuffer(length:model.indexBytes,options:.storageModeShared),
              model.copy(model.indices,to:elements.contents(),n:model.indexBytes) else{throw ArenaError.broken("Indices")}
        mesh=geo;indices=elements
        for _ in 0..<3{
            guard let w=d.makeBuffer(length:model.matrixBytes,options:.storageModeShared),
                  let u=d.makeBuffer(length:model.uiCapacity,options:.storageModeShared) else{throw ArenaError.broken("Frame storage")}
            worldBuffers.append(w);hudBuffers.append(u)
        }
        let color=pass.colorAttachments[0]!
        color.loadAction = .clear;color.storeAction = .store
        color.clearColor=MTLClearColor(red:0.52,green:0.51,blue:0.51,alpha:1)
        pass.depthAttachment.clearDepth=1
        pass.depthAttachment.loadAction = .clear
        pass.depthAttachment.storeAction = .dontCare
    }
    func offscreen(_ width:Int,_ height:Int)->MTLTexture?{
        let fmt=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:.bgra8Unorm,width:width,height:height,mipmapped:false)
        fmt.storageMode = .shared
        fmt.usage = [.renderTarget]
        return device.makeTexture(descriptor:fmt)
    }
    // Only one producer can submit work. Check capacity on the drawable
    // queue so a late GPU completion cannot block input or the shot clock.
    // Keep the permit unowned until encoding, even across resize and stop.
    func awaitCapacity()->Bool {
        // This wait is off the game queue. Allow a transient stall to
        // recover while retaining the host's bounded failure fallback.
        guard gate.wait(timeout:.now()+0.25) == .success else{return false}
        gate.signal()
        return true
    }
    func render(to target:MTLTexture,drawable:CAMetalDrawable?,time:@autoclosure ()->Double,fps:Int,audio:Bool)->MTLCommandBuffer? {
        let w=target.width,h=target.height
        if w != zSurface?.width || h != zSurface?.height || configuredFor != requestedSamples{
            // The render pass resolves directly into the drawable. Keep transient
            // samples in tile memory on Apple GPUs and reuse between frames.
            func surface(_ format:MTLPixelFormat,_ n:Int)->MTLTexture?{
                let desc=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:format,width:w,height:h,mipmapped:false)
                if n>1{desc.textureType = .type2DMultisample;desc.sampleCount=n}
                desc.usage = [.renderTarget]
                desc.storageMode = device.supportsFamily(.apple4) ? .memoryless:.private
                return device.makeTexture(descriptor:desc)
            }
            zSurface=nil;msColor=nil
            pass.depthAttachment.texture=nil
            for n in [4,2,1] where n<=max(1,requestedSamples) && programs[n] != nil {
                guard let z=surface(.depth32Float,n) else{continue}
                if n>1{
                    guard let c=surface(.bgra8Unorm,n) else{continue}
                    msColor=c
                }
                activeSamples=n;configuredFor=requestedSamples
                zSurface=z;pass.depthAttachment.texture=z
                pass.colorAttachments[0].storeAction = n>1 ? .multisampleResolve:.store
                break
            }
        }
        guard zSurface != nil,let pipeline=programs[activeSamples] else{return nil}
        guard gate.wait(timeout:.now()+0.07) == .success else{return nil}
        let transforms=worldBuffers[index],ui=hudBuffers[index]
        let color=pass.colorAttachments[0]!
        color.texture=msColor ?? target
        if activeSamples>1{color.resolveTexture=target}
        defer{color.texture=nil;color.resolveTexture=nil}
        guard let command=queue.makeCommandBuffer(),let enc=command.makeRenderCommandEncoder(descriptor:pass) else{
            gate.signal();return nil
        }
        enc.setRenderPipelineState(pipeline.scene)
        enc.setDepthStencilState(depth)
        enc.setVertexBuffer(mesh,offset:0,index:0)
        enc.setVertexBuffer(transforms,offset:0,index:1)
        // Encode static state first. Neither the drawable wait, the GPU
        // semaphore nor creating the pass should age the sampled input.
        let gpuTime=core.frameGraph ? gpu.read() : 0
        let count=core.step(now:time(),width:w,height:h,fps:fps,transforms:transforms,overlay:ui,audio:audio,gpuMS:gpuTime)
        guard count>0 else{enc.endEncoding();gate.signal();return nil}
        for i in 0..<Int(core.draws[0]) {
            let first=Int(core.draws[2*i+1]),number=Int(core.draws[2*i+2])
            if number>0 && first+number<=core.drawIndices{
                enc.drawIndexedPrimitives(type:.triangle,indexCount:number,indexType:.uint32,indexBuffer:indices,indexBufferOffset:first*4)
            }
        }
        enc.setRenderPipelineState(pipeline.hud)
        enc.setDepthStencilState(uiDepth)
        enc.setVertexBuffer(ui,offset:0,index:0)
        enc.setFragmentTexture(letters,index:0)
        enc.drawPrimitives(type:.triangle,vertexStart:0,vertexCount:count)
        enc.endEncoding()
        if let drawable=drawable{command.present(drawable)}
        let meter=core.frameGraph ? gpu : nil
        command.addCompletedHandler{ [gate] buffer in
            meter?.update(buffer)
            gate.signal()
        }
        command.commit()
        // Only submitted work owns a slot. Skipping two slots on failed
        // encodes could wrap around to a buffer the GPU is still reading.
        index=(index+1)%worldBuffers.count
        core.submitted()
        return command
    }
}
