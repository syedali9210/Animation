// What gets drawn: one line per picture, with the camera and what's printed on it.
import AppKit

nonisolated(unsafe) let shots: [Shot] = [
  Shot(name: "biscuit", w: 600, h: 420, yaw: 0, pitch: 0, aim: [0, 0, 0], span: 1.02, lo: [-0.75, -0.55, -0.2], hi: [0.75, 0.55, 0.2], floor: false, fov: 8, label: press, labelSize: CGSize(width: 680, height: 460)),
] + (0..<24).map {
  // Every 15 degrees, so it can face any way on a map.
  Shot(name: "rider\($0)", item: "scooter", w: 336, h: 336, yaw: (Float($0) * 15 - 90) * .pi / 180, pitch: 0.80, aim: [-0.05, 0.74, 0], span: 2.75, lo: [-1.3, 0, -0.6], hi: [1.1, 2.0, 0.6], spp: 2000, label: name, labelSize: CGSize(width: 400, height: 400))
}

/// The name, in the app's own type.
@Sendable func name(_ l: Label) {
  let file = src.appendingPathComponent("../Feel/Fonts/AnekLatin.ttf") as CFURL
  let found = (CTFontManagerCreateFontDescriptorsFromURL(file) as? [CTFontDescriptor])?.first
  let heavy = found.map { CTFontDescriptorCreateCopyWithAttributes($0, [kCTFontVariationAttribute: [2_003_265_652: 800]] as CFDictionary) }
  let font = heavy.map { CTFontCreateWithFontDescriptor($0, 100, nil) as NSFont } ?? .systemFont(ofSize: 100, weight: .black)
  l.text("chaska", 200, 194, 0xFFFFFF, font: font, fit: 356)
}

@Sendable func press(_ l: Label) {
  l.fill(0x000000)
  let c = NSBezierPath(roundedRect: CGRect(x: 52, y: 52, width: 576, height: 356), xRadius: 26, yRadius: 26); c.lineWidth = 9; l.color(0xFFFFFF).setStroke(); c.stroke()
  l.text("BISKUT", 340, 230, 0xFFFFFF, font: NSFont(name: "GillSans-UltraBold", size: 100) ?? .systemFont(ofSize: 100, weight: .black), fit: 470)
  for x in stride(from: 120.0, through: 560.0, by: 73.3) { l.oval(0xFFFFFF, x, 112, 11); l.oval(0xFFFFFF, x, 348, 11) }
}
