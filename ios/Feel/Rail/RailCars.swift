import SwiftUI

/// One thing on the rails.
struct Coach: Identifiable, Equatable {
  enum Kind: CaseIterable { case engine, ac, sleeper, general, van }

  let id: Int
  let code: String
  let kind: Kind

  /// Metres, end to end.
  var length: Double { kind == .engine ? Self.engine : Self.long }

  static let engine = 20.6
  static let long = 23.5
  /// Between one and the next.
  static let gap = 0.7
  /// From the end of a coach to the middle of its door.
  static let doorIn = 1.05
  /// Where the front of the train stops, in metres along the platform.
  static let front = 22.0

  /// The whole train, from the front.
  static let train: [Coach] = {
    let codes = ["GS", "GS", "A2", "A1", "H1", "B5", "B4", "B3", "B2", "B1", "S7", "S6", "S5", "S4", "S3", "S2", "S1", "GS", "GS", ""]
    var cars = [Coach(id: 0, code: "", kind: .engine)]
    for (i, code) in codes.enumerated() {
      let kind: Kind = code.isEmpty ? .van : code == "GS" ? .general : code.hasPrefix("S") ? .sleeper : .ac
      cars.append(Coach(id: i + 1, code: code, kind: kind))
    }
    return cars
  }()

  /// Where it starts once the train's stopped, if it's this far back.
  static func start(_ slot: Int) -> Double { slot == 0 ? front : front + engine + gap + Double(slot - 1) * (long + gap) }

  /// How far back it is. Sometimes the whole train's turned round, all but the engine.
  func slot(isFlipped: Bool) -> Int { id == 0 || !isFlipped ? id : Self.train.count - id }

  func start(isFlipped: Bool) -> Double { Self.start(slot(isFlipped: isFlipped)) }

  /// Part of the way between one and the other.
  func start(flip: Double) -> Double { start(isFlipped: false) * (1 - flip) + start(isFlipped: true) * flip }

  static var end: Double { start(train.count - 1) + long }
}

/// What each kind looks like from the platform.
struct CoachArt: View {
  let kind: Coach.Kind
  let isNight: Bool

  /// Points for every metre.
  static let scale: CGFloat = 28
  static let height: CGFloat = 104
  /// Room above the roof, for the engine's arm up to the wire.
  static let above: CGFloat = 40

  static func width(_ kind: Coach.Kind) -> CGFloat { (kind == .engine ? Coach.engine : Coach.long) * scale }

  /// Drawn once, then slid around as a picture.
  static func picture(_ kind: Coach.Kind, isNight: Bool) -> Image {
    let renderer = ImageRenderer(content: CoachArt(kind: kind, isNight: isNight))
    renderer.scale = 3
    return renderer.cgImage.map { Image(decorative: $0, scale: 3) } ?? Image(systemName: "train.side.middle.car")
  }

  private var dim: Double { isNight ? 0.62 : 1 }
  private func color(_ hex: UInt32) -> Color {
    let part = { (shift: UInt32) in Double((hex >> shift) & 0xFF) / 255 * dim }
    return Color(.sRGB, red: part(16), green: part(8), blue: part(0))
  }

  var body: some View {
    Canvas { context, size in
      context.translateBy(x: 0, y: Self.above)
      if kind == .engine { engine(context, size.width) } else { coach(context, size.width) }
    }
    .frame(width: Self.width(kind), height: Self.height + Self.above)
  }

  // MARK: A coach

  private func coach(_ c: GraphicsContext, _ w: CGFloat) {
    let top: CGFloat = 8, base = Self.height
    if kind == .ac {
      for x: CGFloat in [78, w - 182] {
        c.fill(Path(roundedRect: CGRect(x: x, y: top - 4, width: 104, height: 9), cornerRadius: 3), with: .color(color(0x9BA2AA)))
      }
    }
    let shell = Path(roundedRect: CGRect(x: 0, y: top, width: w, height: base - top), cornerRadii: .init(topLeading: 13, topTrailing: 13))
    var b = c
    b.clip(to: shell)
    let all = CGRect(x: 0, y: top, width: w, height: base - top)
    b.fill(Path(all), with: .color(color(0xB5232B)))
    // The roof
    b.fill(Path(CGRect(x: 0, y: top, width: w, height: 13)), with: .linearGradient(
      Gradient(colors: [color(0xD5D9DD), color(0x9299A1)]), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: top + 13)
    ))
    // The pale band the windows are in
    b.fill(Path(CGRect(x: 0, y: 34, width: w, height: 37)), with: .color(color(0xDDDFE0)))
    for y: CGFloat in [32.6, 71] { b.fill(Path(CGRect(x: 0, y: y, width: w, height: 1.4)), with: .color(color(0xF0E3C4))) }
    if kind == .van { van(b, w) } else { windows(b, w) }
    for x: CGFloat in [14, w - 44] { door(b, x) }
    // Round at the top, darker underneath
    b.fill(Path(all), with: .linearGradient(
      Gradient(stops: [
        .init(color: .white.opacity(isNight ? 0.04 : 0.16), location: 0.1), .init(color: .clear, location: 0.36),
        .init(color: .clear, location: 0.62), .init(color: .black.opacity(0.28), location: 1),
      ]), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: base)
    ))
    // Its ends turn away
    for (a, z) in [(0.0, 9.0), (w, w - 9)] {
      b.fill(Path(CGRect(x: min(a, z), y: top, width: 9, height: base - top)), with: .linearGradient(
        Gradient(colors: [.black.opacity(0.3), .clear]), startPoint: CGPoint(x: a, y: 0), endPoint: CGPoint(x: z, y: 0)
      ))
    }
    let (hindi, english) = kind == .ac ? ("वातानुकूलित", "AC 3 TIER") : kind == .sleeper ? ("शयनयान", "SLEEPER") : kind == .van ? ("सामान", "LUGGAGE") : ("सामान्य", "GENERAL")
    c.draw(Text(hindi).font(.system(size: 7.5, weight: .semibold)).foregroundStyle(color(0xF3E7CD).opacity(0.9)), at: CGPoint(x: w / 2 - 34, y: 86))
    c.draw(Text(english).font(.system(size: 7.5, weight: .bold)).foregroundStyle(color(0xF3E7CD).opacity(0.9)), at: CGPoint(x: w / 2 + 22, y: 86))
  }

  private func windows(_ c: GraphicsContext, _ w: CGFloat) {
    // Small frosted ones, for the washrooms
    for x: CGFloat in [58, w - 72] {
      c.fill(Path(roundedRect: CGRect(x: x, y: 40, width: 14, height: 17), cornerRadius: 3), with: .color(isNight ? Color(hex: 0xCFC9B4) : color(0xB9C2CA)))
    }
    let from: CGFloat = 92, pitch = (w - 184) / 9
    for i in 0..<9 {
      let x = from + CGFloat(i) * pitch
      if kind == .ac {
        pane(c, CGRect(x: x + 5, y: 39, width: pitch - 10, height: 27), i)
      } else {
        for half in 0..<2 {
          barred(c, CGRect(x: x + 4 + CGFloat(half) * (pitch / 2), y: 40, width: pitch / 2 - 7, height: 25))
        }
      }
    }
  }

  /// A wide sealed window.
  private func pane(_ c: GraphicsContext, _ r: CGRect, _ i: Int) {
    let shape = Path(roundedRect: r, cornerRadius: 4.5)
    var g = c
    g.clip(to: shape)
    if isNight {
      g.fill(Path(r), with: .linearGradient(Gradient(colors: [Color(hex: 0xFFE7B0), Color(hex: 0xF0B860)]), startPoint: r.origin, endPoint: CGPoint(x: r.minX, y: r.maxY)))
      // Curtains, some of them drawn
      let drawn: CGFloat = [0.22, 0.62, 0.3, 0.18, 0.8, 0.24, 0.45, 0.2, 0.3][i]
      g.fill(Path(CGRect(x: r.minX, y: r.minY, width: r.width * drawn, height: r.height)), with: .color(Color(hex: 0x6E4A2A).opacity(0.62)))
      g.fill(Path(CGRect(x: r.minX, y: r.maxY - 5, width: r.width, height: 5)), with: .color(Color(hex: 0x5C3B20).opacity(0.5)))
    } else {
      g.fill(Path(r), with: .linearGradient(Gradient(colors: [Color(hex: 0x222B35), Color(hex: 0x3C4855)]), startPoint: r.origin, endPoint: CGPoint(x: r.minX, y: r.maxY)))
      // The sky, in the glass
      var shine = Path()
      shine.move(to: CGPoint(x: r.minX + 8, y: r.maxY))
      shine.addLine(to: CGPoint(x: r.minX + 22, y: r.minY))
      shine.addLine(to: CGPoint(x: r.minX + 34, y: r.minY))
      shine.addLine(to: CGPoint(x: r.minX + 20, y: r.maxY))
      g.fill(shine, with: .color(.white.opacity(0.13)))
    }
    c.stroke(shape, with: .color(.black.opacity(0.35)), lineWidth: 1)
  }

  /// One you can open, with bars across it.
  private func barred(_ c: GraphicsContext, _ r: CGRect) {
    c.fill(Path(roundedRect: r, cornerRadius: 2.5), with: .color(isNight ? Color(hex: 0xE9D7A8) : Color(hex: 0x30373F)))
    for k in 1..<5 {
      c.fill(Path(CGRect(x: r.minX, y: r.minY + r.height * CGFloat(k) / 5 - 0.6, width: r.width, height: 1.2)), with: .color(isNight ? Color(hex: 0x6B5A36) : Color(hex: 0x9AA2AB)))
    }
    c.stroke(Path(roundedRect: r, cornerRadius: 2.5), with: .color(.black.opacity(0.3)), lineWidth: 1)
  }

  private func van(_ c: GraphicsContext, _ w: CGFloat) {
    for x: CGFloat in [150, 300, 430] {
      for k in 0..<5 {
        c.fill(Path(CGRect(x: x, y: 40 + CGFloat(k) * 5.4, width: 78, height: 2.6)), with: .color(color(0x9AA1A8)))
      }
    }
    for x: CGFloat in [248, 388] { c.fill(Path(roundedRect: CGRect(x: x, y: 26, width: 4, height: 78), cornerRadius: 1), with: .color(.black.opacity(0.16))) }
  }

  private func door(_ c: GraphicsContext, _ x: CGFloat) {
    let r = CGRect(x: x, y: 24, width: 30, height: 80)
    c.fill(Path(roundedRect: r, cornerRadii: .init(topLeading: 4, topTrailing: 4)), with: .color(color(0x8A1A21)))
    c.fill(Path(roundedRect: r.insetBy(dx: 2.5, dy: 2.5), cornerRadii: .init(topLeading: 3, topTrailing: 3)), with: .color(color(0xA3212A)))
    let pane = CGRect(x: x + 8, y: 38, width: 14, height: 24)
    c.fill(Path(roundedRect: pane, cornerRadius: 3), with: .color(isNight ? Color(hex: 0xF2CE86) : Color(hex: 0x2A333D)))
    c.fill(Path(roundedRect: CGRect(x: x + 22, y: 70, width: 2.4, height: 9), cornerRadius: 1.2), with: .color(color(0xE4E7EA)))
    for rail in [x - 4.5, x + 32.5] {
      c.fill(Path(roundedRect: CGRect(x: rail, y: 48, width: 2.4, height: 46), cornerRadius: 1.2), with: .color(color(0xE6E9EC)))
    }
  }

  // MARK: The engine

  private func engine(_ c: GraphicsContext, _ w: CGFloat) {
    let base = Self.height
    // The arm up to the wire
    var arm = Path()
    arm.move(to: CGPoint(x: w * 0.74, y: 16))
    arm.addLine(to: CGPoint(x: w * 0.66, y: -10))
    arm.addLine(to: CGPoint(x: w * 0.72, y: -32))
    c.stroke(arm, with: .color(color(0x5A626B)), style: StrokeStyle(lineWidth: 2.4, lineCap: .round, lineJoin: .round))
    c.fill(Path(roundedRect: CGRect(x: w * 0.72 - 20, y: -34, width: 40, height: 3), cornerRadius: 1.5), with: .color(color(0x5A626B)))
    for (x, wide) in [(120.0, 90.0), (236.0, 60.0), (w * 0.74 - 22, 60.0)] {
      c.fill(Path(roundedRect: CGRect(x: x, y: 6, width: wide, height: 12), cornerRadius: 3), with: .color(color(0x8E959D)))
    }
    var shell = Path()
    shell.move(to: CGPoint(x: 4, y: base))
    shell.addLine(to: CGPoint(x: 2, y: 66))
    shell.addQuadCurve(to: CGPoint(x: 34, y: 14), control: CGPoint(x: 10, y: 22))
    shell.addLine(to: CGPoint(x: w - 34, y: 14))
    shell.addQuadCurve(to: CGPoint(x: w - 2, y: 66), control: CGPoint(x: w - 10, y: 22))
    shell.addLine(to: CGPoint(x: w - 4, y: base))
    shell.closeSubpath()
    var b = c
    b.clip(to: shell)
    b.fill(Path(CGRect(x: 0, y: 0, width: w, height: base)), with: .color(color(0xF1F2F2)))
    b.fill(Path(CGRect(x: 0, y: 60, width: w, height: 22)), with: .color(color(0xB5232B)))
    b.fill(Path(CGRect(x: 0, y: 84, width: w, height: 3)), with: .color(color(0xB5232B)))
    b.fill(Path(CGRect(x: 0, y: 92, width: w, height: 14)), with: .color(color(0x4E565F)))
    for k in 0..<9 {
      let x = 148 + CGFloat(k) * 32
      for row in 0..<5 {
        b.fill(Path(CGRect(x: x, y: 28 + CGFloat(row) * 5, width: 24, height: 2.4)), with: .color(color(0xAEB4BA)))
      }
    }
    for isFar in [false, true] {
      var cab = Path()
      let x = { (v: CGFloat) in isFar ? w - v : v }
      cab.move(to: CGPoint(x: x(24), y: 28))
      cab.addLine(to: CGPoint(x: x(62), y: 28))
      cab.addLine(to: CGPoint(x: x(62), y: 50))
      cab.addLine(to: CGPoint(x: x(13), y: 50))
      cab.closeSubpath()
      b.fill(cab, with: .color(isNight ? Color(hex: 0x3B3A30) : Color(hex: 0x232B34)))
      b.fill(Path(roundedRect: CGRect(x: isFar ? w - 106 : 78, y: 26, width: 28, height: 78), cornerRadius: 3), with: .color(.black.opacity(0.1)))
    }
    b.fill(Path(ellipseIn: CGRect(x: 1, y: 66, width: 9, height: 12)), with: .color(Color(hex: 0xFFF6D8)))
    b.fill(Path(CGRect(x: 0, y: 14, width: w, height: base - 14)), with: .linearGradient(
      Gradient(stops: [.init(color: .white.opacity(isNight ? 0 : 0.4), location: 0), .init(color: .clear, location: 0.3), .init(color: .black.opacity(0.24), location: 1)]),
      startPoint: CGPoint(x: 0, y: 14), endPoint: CGPoint(x: 0, y: base)
    ))
    c.draw(Text("WAP-7  30627").font(.system(size: 11, weight: .heavy)).foregroundStyle(color(0xFFFFFF)), at: CGPoint(x: w / 2, y: 71))
  }
}
