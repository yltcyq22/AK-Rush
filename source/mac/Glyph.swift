import Foundation
import AppKit
import CoreText
import CoreGraphics

// Cached HUD text coverage only. The 3D pipeline has no texture slots.
let strings = """
连续表现下降建议休息蓝色双线白点对齐阵亡重练双线暴露时间相同减少增加下次贴箱边分段拉出白点标记首次陌生局复测换题练习综合实战双轨盘首次暴露对齐阵亡白点突然拉出动态难度随机应变单人蹲架防补枪背闪接敌假脚步辨位教练建议短暂休息栓背墙射击调整人数同屏目标最多少站桩定位无限结算挑战每分钟击杀累计开火首发命中率本轮爆头换组再练自动换组再练规习本次带入波保留简环循限波复快结算次血保留纪录再练恢复闯关−叉意步源终胸腹腿臂致达界0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz .,:()%/+-×—·?!准备武器全员急停训练仓库瞄准率击杀爆头率准移动开火发稳已中成功失败换弹空地上乘以第回合热身标准挑战轻松困难速度已完成胜场最快清命率最高连时间你五停稳本落败药耗尽最佳刷新记录纪录即将进入下一局按立即重或车手动横移方向键在动命中率数时毫秒匕首切蹲姿稳定沙鹰三四穿射∞°主人仅伤偏前压原同后均复好害差常平恢拉指损早晚暂末枪架次正点理用盘着继续绿色计论道镜←→组–左右旋分段起转调整还原↑↓该位假六再到口大小尚延扰接染渲物独盲直破窗识足轨迟迹锁阶鼠不个亡从会低依卡反只可固坐对干应当慢打扫无明显有机条查死残狙现甩目看离算米线结绩见视距路躯过部野量随顿预交体侧内出区十外廊待挡掩提未每沿等箱背走轮输边造遮闪余①②并请二阵双躲混刻始了修先初受变多实少我放星的知补角超返际骗住保值八别去圈处子就往持挤挪探推搜敌没深滑生留程站红纵绕缝置至蓝误贴越跳近逐通错阔降靠面黄两免单心改暴给退避露划制帧幅弱抬拖播束来格由确精缩自长项，关己白漏减剩得态球累脱要钟需静靶找另太宽撕水选防与义争他件份倒允其割匣协友取号名听启和图声存导布序择掉掌握效文日极检法测浏相短示端系统能脚获览认让许设试读跑跟辨远队除隔音顺频题默青借判扣评
"""
let width=1024,height=4096
var bytes=[UInt8](repeating:0,count:width*height)
var map=[String:[Double]]()
let base=44
bytes.withUnsafeMutableBytes { ptr in
    let c=CGContext(data:ptr.baseAddress,width:width,height:height,bitsPerComponent:8,bytesPerRow:width,space:CGColorSpaceCreateDeviceGray(),bitmapInfo:CGImageAlphaInfo.none.rawValue)!
    c.setFillColor(gray:1,alpha:1)
    c.setShouldAntialias(true)
    c.setAllowsFontSmoothing(false)
    c.setShouldSmoothFonts(false)
    var x=0,y=0
    for ch in strings {
        let s=String(ch)
        if map[s] != nil {continue}
        let font=NSFont.monospacedDigitSystemFont(ofSize:CGFloat(base),weight:.bold)
        let atr=NSAttributedString(string:s,attributes:[.font:font,.foregroundColor:NSColor.white])
        let line=CTLineCreateWithAttributedString(atr)
        let advance=CTLineGetTypographicBounds(line,nil,nil,nil)
        let span=Int(ceil(advance))+12
        if x+span>width {x=0;y+=68}
        precondition(y+67<=height)
        c.textPosition=CGPoint(x:x+6,y:height-y-48)
        CTLineDraw(line,c)
        map[s]=[Double(x),Double(y),Double(span),66,advance]
        x+=span+2
    }
}
try Data(bytes).write(to:URL(fileURLWithPath:"mac/text.coverage"))
try JSONSerialization.data(withJSONObject:map,options:[.sortedKeys]).write(to:URL(fileURLWithPath:"mac/glyphs.json"))
print("Text coverage:",map.count,"glyphs")

