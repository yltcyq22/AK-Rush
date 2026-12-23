import AppKit
import Foundation
let dir=URL(fileURLWithPath:"mac/Rush.iconset")
try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
func color(_ rgb:UInt32,_ a:CGFloat=1) -> NSColor{
    NSColor(srgbRed:CGFloat((rgb >> 16)&255)/255,green:CGFloat((rgb >> 8)&255)/255,blue:CGFloat(rgb&255)/255,alpha:a)
}
func draw(_ size:Int,_ name:String)throws{
    guard let bitmap=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:size,pixelsHigh:size,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0),let context=NSGraphicsContext(bitmapImageRep:bitmap) else {return}
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current=context
    let cg=context.cgContext
    cg.setShouldAntialias(true)
    cg.scaleBy(x:CGFloat(size)/1024,y:CGFloat(size)/1024)
    let bounds=NSRect(x:84,y:83,width:856,height:856)
    let outline=NSBezierPath(roundedRect:bounds,xRadius:196,yRadius:196)
    NSGraphicsContext.saveGraphicsState()
    let shadow=NSShadow()
    shadow.shadowColor=color(0x000000,0.32);shadow.shadowBlurRadius=28;shadow.shadowOffset=NSSize(width:0,height:-16);shadow.set()
    color(0x0b1119).setFill();outline.fill()
    NSGraphicsContext.restoreGraphicsState()
    let grad=NSGradient(starting:color(0x0b121c),ending:color(0x2e414a))!
    grad.draw(in:outline,angle:73)
    color(0x768894,0.43).setStroke();outline.lineWidth=5;outline.stroke()
    outline.addClip()
    for i in -8..<50 {
        let q=CGFloat(i)*27
        let line=NSBezierPath();line.move(to:NSPoint(x:q-223,y:0));line.line(to:NSPoint(x:q+286,y:1024))
        color(0xd7ebff,0.033).setStroke();line.lineWidth=5;line.stroke()
    }
    func polygon(_ points:[(CGFloat,CGFloat)],_ c:UInt32){
        let p=NSBezierPath()
        for (idx,q) in points.enumerated(){
            let a=NSPoint(x:512+(q.0-22)*17.5,y:512-(q.1-22)*17.5)
            if idx==0 {p.move(to:a)}else{p.line(to:a)}
        }
        p.close()
        let shadow=NSShadow();shadow.shadowColor=color(0x070e18,0.4);shadow.shadowBlurRadius=9;shadow.shadowOffset=NSSize(width:1,height:-8);shadow.set()
        color(c).setFill();p.fill()
    }
    polygon([(4,7),(17,7),(14.4,12),(9,12),(9,17),(4,17)],0xffd368)
    polygon([(29,7),(40,7),(40,17),(35,17),(35,12),(26.4,12)],0xffc442)
    polygon([(4,27),(9,27),(9,32),(17,32),(14.5,37),(4,37)],0xffbd34)
    polygon([(35,27),(40,27),(40,37),(26,37),(28.5,32),(35,32)],0xffae29)
    polygon([(23,4),(10,29),(17,29),(30,4)],0xffcb49)
    polygon([(28,17),(16,40),(22,40),(34,17)],0xffb436)
    NSGraphicsContext.restoreGraphicsState()
    let data=bitmap.representation(using:.png,properties:[:])!
    try data.write(to:dir.appendingPathComponent(name))
}
for n in [16,32,128,256,512]{
    try draw(n,"icon_\(n)x\(n).png")
    try draw(n*2,"icon_\(n)x\(n)@2x.png")
}
