// Renders the app's 3D pictures. usage: art <out folder> [--draft] [names…]
import AppKit
import Metal
import simd

struct Shot {
  var name: String
  var item: String? = nil
  var w = 480, h = 480
  var yaw: Float = 0.50, pitch: Float = 0.30
  var aim = SIMD3<Float>(0, 0.9, 0)
  var span: Float = 2.5
  var lo = SIMD3<Float>(-1.3, 0, -1.3), hi = SIMD3<Float>(1.3, 2.3, 1.3)
  var floor = true
  var fov: Float = 20
  var exposure: Float = 0.47
  var shadow: Float = 0.62
  var seed: Float = 0
  var glass = false
  /// Only the layer numbered by the seed.
  var solo = false
  var warm = false
  var spp = 384
  var label: ((Label) -> Void)? = nil
  var labelSize = CGSize(width: 512, height: 512)
}

/// Draws a pack's label. Origin top left.
final class Label {
  let cg: CGContext, w: CGFloat, h: CGFloat
  init(_ size: CGSize) {
    w = size.width; h = size.height
    cg = CGContext(data: nil, width: Int(w), height: Int(h), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    cg.translateBy(x: 0, y: h); cg.scaleBy(x: 1, y: -1)
    NSGraphicsContext.current = NSGraphicsContext(cgContext: cg, flipped: true)
  }
  func color(_ hex: UInt32, _ a: CGFloat = 1) -> NSColor { NSColor(srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: a) }
  func fill(_ hex: UInt32, _ r: CGRect? = nil, radius: CGFloat = 0, _ a: CGFloat = 1) { color(hex, a).setFill(); NSBezierPath(roundedRect: r ?? CGRect(x: 0, y: 0, width: w, height: h), xRadius: radius, yRadius: radius).fill() }
  func oval(_ hex: UInt32, _ cx: CGFloat, _ cy: CGFloat, _ rx: CGFloat, _ ry: CGFloat? = nil) { color(hex).setFill(); NSBezierPath(ovalIn: CGRect(x: cx - rx, y: cy - (ry ?? rx), width: rx * 2, height: (ry ?? rx) * 2)).fill() }
  func text(_ s: String, _ cx: CGFloat, _ cy: CGFloat, _ hex: UInt32, font: NSFont, fit: CGFloat) {
    let wide = NSAttributedString(string: s, attributes: [.font: font]).size().width
    let str = NSAttributedString(string: s, attributes: [.font: NSFont(descriptor: font.fontDescriptor, size: font.pointSize * fit / wide)!, .foregroundColor: color(hex)])
    let z = str.size(); str.draw(at: CGPoint(x: cx - z.width / 2, y: cy - z.height / 2))
  }
}

struct Params { var cam, right, up, fwd, lo, hi, tune: SIMD4<Float>; var misc: SIMD4<UInt32> }

let here = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent()
var args = Array(CommandLine.arguments.dropFirst())
let draft = args.contains("--draft"); args.removeAll { $0 == "--draft" }
let src = URL(fileURLWithPath: ProcessInfo.processInfo.environment["ART_SRC"] ?? ".")
let out = URL(fileURLWithPath: args.removeFirst())
try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)

let device = MTLCreateSystemDefaultDevice()!
let queue = device.makeCommandQueue()!
func read(_ f: String) -> String { try! String(contentsOf: src.appendingPathComponent(f), encoding: .utf8) }
let code = read("kit.metal") + "\n" + read("items.metal") + "\n" + read("trace.metal")

func texture(_ shot: Shot) -> MTLTexture {
  let l = Label(shot.labelSize); shot.label?(l)
  let img = l.cg.makeImage()!, W = img.width, H = img.height
  let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm_srgb, width: W, height: H, mipmapped: false)
  let t = device.makeTexture(descriptor: d)!
  t.replace(region: MTLRegionMake2D(0, 0, W, H), mipmapLevel: 0, withBytes: l.cg.data!, bytesPerRow: l.cg.bytesPerRow)
  return t
}
func neutral(_ c: SIMD3<Float>) -> SIMD3<Float> {
  var c = c; let start: Float = 0.76, desat: Float = 0.15
  let x = c.min(); c -= x < 0.08 ? x - 6.25 * x * x : 0.04
  let peak = c.max(); if peak < start { return c }
  let d = 1 - start, np = 1 - d * d / (peak + d - start)
  c *= np / peak; let g = 1 - 1 / (desat * (peak - np) + 1)
  return c * (1 - g) + SIMD3(repeating: np) * g
}
func srgb(_ v: Float) -> Float { let x = min(max(v, 0), 1); return x <= 0.0031308 ? x * 12.92 : 1.055 * pow(x, 1 / 2.4) - 0.055 }

func render(_ s: Shot) throws {
  let t0 = Date()
  let o = MTLCompileOptions(); o.fastMathEnabled = true
  var macros: [String: NSObject] = ["ITEM_\(s.item ?? s.name)": 1 as NSNumber, "SEED": s.seed as NSNumber]
  if s.glass { macros["GLASS"] = 1 as NSNumber }
  if s.solo { macros["SOLO"] = 1 as NSNumber }
  if s.warm { macros["WARM"] = 1 as NSNumber }
  o.preprocessorMacros = macros
  let lib = try device.makeLibrary(source: code, options: o)
  let pipe = try device.makeComputePipelineState(function: lib.makeFunction(name: "trace")!)
  let scale = draft ? 2 : 1, W = s.w / scale, H = s.h / scale, spp = draft ? 96 : s.spp
  let acc = device.makeBuffer(length: W * H * 16)!, sh = device.makeBuffer(length: W * H * 16)!
  memset(acc.contents(), 0, acc.length); memset(sh.contents(), 0, sh.length)
  let tex = texture(s)
  let th = tan(s.fov / 2 * .pi / 180), dist = s.span / 2 / th
  let dir = SIMD3<Float>(sin(s.yaw) * cos(s.pitch), sin(s.pitch), cos(s.yaw) * cos(s.pitch))
  let fwd = -dir, right = simd_normalize(simd_cross(fwd, SIMD3(0, 1, 0))), up = simd_cross(right, fwd)
  let per = 4
  var p = Params(cam: SIMD4(s.aim + dir * dist, 0), right: SIMD4(right, Float(W) / Float(H)), up: SIMD4(up, th), fwd: SIMD4(fwd, 0), lo: SIMD4(s.lo, 0), hi: SIMD4(s.hi, 0), tune: SIMD4(s.exposure, s.shadow, s.floor ? 1 : 0, s.seed), misc: SIMD4(UInt32(W), UInt32(H), 0, UInt32(per)))
  for f in 0..<(spp / per) {
    p.misc.z = UInt32(f)
    let cb = queue.makeCommandBuffer()!, e = cb.makeComputeCommandEncoder()!
    e.setComputePipelineState(pipe); e.setBuffer(acc, offset: 0, index: 0); e.setBuffer(sh, offset: 0, index: 1)
    e.setBytes(&p, length: MemoryLayout<Params>.stride, index: 2); e.setTexture(tex, index: 0)
    e.dispatchThreads(MTLSize(width: W, height: H, depth: 1), threadsPerThreadgroup: MTLSize(width: 16, height: 16, depth: 1))
    e.endEncoding(); cb.commit(); cb.waitUntilCompleted()
    if let err = cb.error { print("gpu", err); break }
  }
  let a = acc.contents().bindMemory(to: SIMD4<Float>.self, capacity: W * H), b = sh.contents().bindMemory(to: SIMD4<Float>.self, capacity: W * H)
  let N = Float(spp / per * per)
  var px = [UInt8](repeating: 0, count: W * H * 4)
  for i in 0..<(W * H) {
    let v = a[i], A = min(v.w / N, 1)
    var c = SIMD3<Float>(0, 0, 0)
    if A > 0 { let m = neutral(SIMD3(v.x, v.y, v.z) / v.w * s.exposure); c = SIMD3(srgb(m.x), srgb(m.y), srgb(m.z)) }
    var sa: Float = 0
    if s.floor, b[i].x > 0 { let X = Float(i % W) / Float(W), Y = Float(i / W) / Float(H)
      let e = min(min(X, 1 - X), min(Y, 1 - Y)) / 0.10, f = min(max(e, 0), 1)   // the shadow is gone before the picture's edge
      sa = max(0, 1 - b[i].y / b[i].x - 0.015) * s.shadow * (1 - A) * f * f * (3 - 2 * f) }
    let al = A + sa
    px[i * 4] = UInt8(min(255, c.x * A * 255 + 0.5)); px[i * 4 + 1] = UInt8(min(255, c.y * A * 255 + 0.5)); px[i * 4 + 2] = UInt8(min(255, c.z * A * 255 + 0.5)); px[i * 4 + 3] = UInt8(min(255, al * 255 + 0.5))
  }
  let cg = CGContext(data: &px, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  let rep = NSBitmapImageRep(cgImage: cg.makeImage()!)
  try rep.representation(using: .png, properties: [:])!.write(to: out.appendingPathComponent(s.name + ".png"))
  print(s.name, String(format: "%.1fs", Date().timeIntervalSince(t0)))
}

/// Lays pictures out on coloured tiles, to look at them together.
func sheet(_ names: [String], _ file: String, cols: Int, tile: Int) {
  let rows = (names.count + cols - 1) / cols
  let cg = CGContext(data: nil, width: cols * tile, height: rows * tile, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  let bg: [UInt32] = [0xF1F4F6, 0xFFF1D6, 0xE6F4E4, 0xFFE3E3, 0xE4EEFB, 0xF3E9FF]
  for (i, n) in names.enumerated() {
    let r = CGRect(x: (i % cols) * tile, y: (rows - 1 - i / cols) * tile, width: tile, height: tile)
    let c = bg[i % bg.count]; cg.setFillColor(red: CGFloat((c >> 16) & 255) / 255, green: CGFloat((c >> 8) & 255) / 255, blue: CGFloat(c & 255) / 255, alpha: 1); cg.fill(r)
    guard let im = NSImage(contentsOf: out.appendingPathComponent(n + ".png"))?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
    let k = min(CGFloat(tile) / CGFloat(im.width), CGFloat(tile) / CGFloat(im.height)), w = CGFloat(im.width) * k, h = CGFloat(im.height) * k
    cg.interpolationQuality = .high
    cg.draw(im, in: CGRect(x: r.midX - w / 2, y: r.midY - h / 2, width: w, height: h))
  }
  let rep = NSBitmapImageRep(cgImage: cg.makeImage()!)
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: file))
}

if args.first == "--sheet" {
  let file = args[1], cols = Int(args[2])!, tile = Int(args[3])!
  let names = args.count > 4 ? Array(args[4...]) : shots.map(\.name)
  sheet(names, file, cols: cols, tile: tile)
} else {
  for s in shots where args.isEmpty || args.contains(s.name) { do { try render(s) } catch { print(s.name, "FAILED", String("\(error)".prefix(1500))) } }
}
