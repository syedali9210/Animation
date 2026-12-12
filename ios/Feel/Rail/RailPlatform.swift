import SwiftUI

/// The platform you're standing on, looking across it at the train.
struct RailPlatform: View, Animatable {
  let model: RailModel
  /// Metres along from you that it's looking.
  var pan: Double
  /// Where the roof ends, and where the platform does.
  var roof: CGFloat
  var edge: CGFloat
  /// How much of the way round the train's been turned.
  var flip: Double

  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  var animatableData: AnimatablePair<Double, AnimatablePair<CGFloat, AnimatablePair<CGFloat, Double>>> {
    get { AnimatablePair(pan, AnimatablePair(roof, AnimatablePair(edge, flip))) }
    set {
      pan = newValue.first
      roof = newValue.second.first
      edge = newValue.second.second.first
      flip = newValue.second.second.second
    }
  }

  var body: some View {
    let isNight = scheme == .dark
    let art = RailArt.all(isNight: isNight)
    TimelineView(.animation) { time in
      Canvas(opaque: true) { context, size in
        let now = time.date, you = model.you(at: now), back = model.back(at: now)
        let ride = model.isAboard ? (back ?? 0) : 0
        RailPainter(
          size: size, look: (model.isAboard ? model.target + ride : you) + pan, roof: roof, edge: edge, isNight: isNight, art: art,
          clock: still ? 0 : time.date.timeIntervalSinceReferenceDate
        )
        .paint(context, model: model, you: you, back: back, flip: flip)
      }
    }
    .accessibilityHidden(true)
  }
}

/// The train's pictures, kept once they're drawn.
enum RailArt {
  private static var kept: [Bool: [Coach.Kind: Image]] = [:]

  static func all(isNight: Bool) -> [Coach.Kind: Image] {
    if let art = kept[isNight] { return art }
    var art: [Coach.Kind: Image] = [:]
    for kind in Coach.Kind.allCases { art[kind] = CoachArt.picture(kind, isNight: isNight) }
    kept[isNight] = art
    return art
  }
}

private struct RailPainter {
  let size: CGSize
  /// Metres along the platform, in the middle of the screen.
  let look: Double
  let roof: CGFloat
  let edge: CGFloat
  let isNight: Bool
  let art: [Coach.Kind: Image]
  let clock: Double

  /// How far the platform runs, in metres.
  private static let from = 2.0
  private static let to = 592.0

  private var scale: CGFloat { CoachArt.scale }
  private var mid: CGFloat { size.width / 2 }

  /// Things nearer you are bigger.
  private func near(_ y: CGFloat) -> CGFloat { 1 + max(0, y - edge) / 180 * 0.55 }
  private func x(_ metres: Double, _ y: CGFloat) -> CGFloat { mid + CGFloat(metres - look) * scale * near(y) }
  /// Something behind the train, so it goes by more slowly.
  private func far(_ metres: Double, _ depth: CGFloat) -> CGFloat { mid + CGFloat(metres - look) * scale * depth }
  /// Every so many metres, as far as can be seen.
  private func every(_ step: Double, _ depth: CGFloat = 1) -> StrideThrough<Double> {
    let reach = Double(mid / (scale * depth)) + step
    return stride(from: ((look - reach) / step).rounded(.down) * step, through: look + reach, by: step)
  }
  private func color(_ light: UInt32, _ dark: UInt32) -> Color { Color(hex: isNight ? dark : light) }
  private func glow(_ c: GraphicsContext, _ at: CGPoint, _ size: CGSize, _ color: Color) {
    var g = c
    g.translateBy(x: at.x, y: at.y)
    g.scaleBy(x: 1, y: size.height / size.width)
    let r = size.width / 2
    g.fill(Path(ellipseIn: CGRect(x: -r, y: -r, width: r * 2, height: r * 2)), with: .radialGradient(Gradient(colors: [color, color.opacity(0.35), color.opacity(0)]), center: .zero, startRadius: 0, endRadius: r))
  }
  private func grain(_ i: Double) -> Double {
    let v = sin(i * 127.1 + 11.7) * 43758.5453
    return v - v.rounded(.down)
  }

  func paint(_ c: GraphicsContext, model: RailModel, you: Double, back: Double?, flip: Double) {
    sky(c)
    beyond(c)
    tracks(c)
    if !model.isAboard { ghosts(c, model, flip) }
    if let back { train(c, model, back) }
    floor(c)
    if let back, isOpen { wheels(c, model, back) }
    signs(c, model, flip)
    pillars(c)
    if !model.isAboard { steps(c, model, you) }
    ceiling(c)
  }

  // MARK: Behind the train

  private func sky(_ c: GraphicsContext) {
    c.fill(Path(CGRect(x: 0, y: roof - 20, width: size.width, height: edge - roof + 20)), with: .linearGradient(
      Gradient(colors: isNight ? [Color(hex: 0x0B1017), Color(hex: 0x1B2430)] : [Color(hex: 0xBFD6E8), Color(hex: 0xEDF2F4)]),
      startPoint: CGPoint(x: 0, y: roof), endPoint: CGPoint(x: 0, y: edge - 20)
    ))
    // Trees, and the odd building
    let ground = edge - 30
    for m in every(9, 0.16) {
      let x = far(m, 0.16), g = grain(m)
      if g > 0.72 {
        let h = 46 + CGFloat(grain(m + 3)) * 44
        c.fill(Path(CGRect(x: x - 22, y: ground - h, width: 44, height: h)), with: .color(color(0xCBD8E0, 0x18212B)))
      }
      let r = 17 + CGFloat(g) * 15
      c.fill(Path(ellipseIn: CGRect(x: x - r, y: ground - r * 1.5, width: r * 2, height: r * 2)), with: .color(color(0xBCCFC6, 0x151E24)))
    }
  }

  /// The platform across the tracks.
  private func beyond(_ c: GraphicsContext) {
    let top = edge - 128, ground = edge - 40, depth: CGFloat = 0.55
    let left = max(far(Self.from, depth), -20), right = min(far(Self.to, depth), size.width + 20)
    c.fill(Path(CGRect(x: 0, y: ground, width: size.width, height: 16)), with: .color(color(0xAEB694, 0x151B1C)))
    guard right > left else { return masts(c) }
    defer { masts(c) }
    for m in every(13, depth) where m > Self.from && m < Self.to {
      let x = far(m, depth)
      c.fill(Path(CGRect(x: x - 2.5, y: top, width: 5, height: ground - top)), with: .color(color(0x9AA9B4, 0x26303B)))
      if isNight {
        glow(c, CGPoint(x: x, y: top + 14), CGSize(width: 110, height: 110), Color(hex: 0xFFE3A8).opacity(0.2))
      }
    }
    c.fill(Path(CGRect(x: left, y: top - 5, width: right - left, height: 8)), with: .color(color(0x9AA9B4, 0x2A3540)))
    // Where you are, on yellow, in three languages
    for m in every(88, depth) where m + 46 > Self.from && m + 46 < Self.to {
      let x = far(m + 46, depth), board = CGRect(x: x - 62, y: ground - 62, width: 124, height: 46)
      for post in [x - 40, x + 37] { c.fill(Path(CGRect(x: post, y: ground - 62, width: 3, height: 62)), with: .color(color(0x7F8A93, 0x2A333C))) }
      c.fill(Path(roundedRect: board, cornerRadius: 2), with: .color(isNight ? Color(hex: 0xCFA21C) : Color(hex: 0xFFC61A)))
      let black = Color(hex: 0x1A1608)
      c.draw(Text("ಬೆಂಗಳೂರು ದಂಡು").font(.system(size: 9, weight: .bold)).foregroundStyle(black), at: CGPoint(x: x, y: board.minY + 10))
      c.draw(Text("बेंगलूरु छावनी").font(.system(size: 9, weight: .bold)).foregroundStyle(black), at: CGPoint(x: x, y: board.minY + 23))
      c.draw(Text("BENGALURU CANTT").font(.system(size: 9.5, weight: .heavy)).foregroundStyle(black), at: CGPoint(x: x, y: board.minY + 36))
    }
    c.fill(Path(CGRect(x: left, y: ground, width: right - left, height: 14)), with: .linearGradient(
      Gradient(colors: [color(0xC9CFD1, 0x2B333B), color(0x9DA5A8, 0x1C2229)]), startPoint: CGPoint(x: 0, y: ground), endPoint: CGPoint(x: 0, y: ground + 14)
    ))
  }

  /// What holds the wire up, out in the open.
  private func masts(_ c: GraphicsContext) {
    for m in every(42, 0.8) where m < Self.from - 6 || m > Self.to + 6 {
      let x = far(m, 0.8), ink = color(0x8C98A2, 0x2B343D)
      c.fill(Path(CGRect(x: x - 2.5, y: edge - 168, width: 5, height: 142)), with: .color(ink))
      c.fill(Path(CGRect(x: x - 2, y: edge - 154, width: 54, height: 2.5)), with: .color(ink))
    }
  }

  private func tracks(_ c: GraphicsContext) {
    let top = edge - 27
    c.fill(Path(CGRect(x: 0, y: top, width: size.width, height: edge - top + 2)), with: .linearGradient(
      Gradient(colors: [color(0x8D857B, 0x171A1E), color(0xA59C90, 0x22262B)]), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: edge)
    ))
    for m in every(0.7, 0.92) {
      let x = far(m, 0.92)
      c.fill(Path(CGRect(x: x - 3, y: top + 6, width: 6, height: 15)), with: .color(color(0x7B736A, 0x101316)))
    }
    for y in [top + 8, top + 18] {
      c.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 2.6)), with: .color(color(0x5B5752, 0x4B535C)))
      c.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 0.8)), with: .color(color(0xD8D8D6, 0x8E99A5)))
    }
    // The wire
    c.fill(Path(CGRect(x: 0, y: edge - 139, width: size.width, height: 1)), with: .color(color(0x6F7A84, 0x4A545F)))
  }

  // MARK: The train

  /// Where yours is going to stop.
  private func ghosts(_ c: GraphicsContext, _ model: RailModel, _ flip: Double) {
    guard model.train == .away || model.train == .coming, !model.isLost else { return }
    // If the train's turned round, it fades out here and in over there.
    for (isFlipped, shown) in [(false, 1 - flip * 2), (true, flip * 2 - 1)] where shown > 0 {
      var g = c
      g.opacity = shown
      shell(g, x(RailModel.mine.start(isFlipped: isFlipped), edge))
    }
  }

  /// Your own coach, before it's there.
  private func shell(_ c: GraphicsContext, _ left: CGFloat) {
    let body = Path(roundedRect: CGRect(x: left, y: edge - 96, width: CoachArt.width(.ac), height: 96), cornerRadii: .init(topLeading: 13, topTrailing: 13))
    c.fill(body, with: .color(Color(hex: 0xFFC61A).opacity(isNight ? 0.22 : 0.42)))
    c.stroke(body, with: .color(Color(hex: isNight ? 0xFFC61A : 0xE0A400)), style: StrokeStyle(lineWidth: 2, dash: [8, 6]))
  }

  private func train(_ c: GraphicsContext, _ model: RailModel, _ back: Double) {
    for car in Coach.train {
      let start = car.start(isFlipped: model.isFlipped) + back, left = x(start, edge), wide = CoachArt.width(car.kind)
      guard left < size.width + 30, left + wide > -30, let picture = art[car.kind] else { continue }
      if car.id > 0 {
        c.fill(Path(CGRect(x: left - 22, y: edge - 80, width: 24, height: 80)), with: .color(color(0x2B2F35, 0x0E1013)))
      }
      c.draw(picture, in: CGRect(x: left, y: edge - CoachArt.height - CoachArt.above, width: wide, height: CoachArt.height + CoachArt.above))
      if !car.code.isEmpty, car != model.ride {
        for at in [left + 50, left + wide - 50 - 36] { plate(c, car.code, CGPoint(x: at, y: edge - 92 + 4)) }
      }
      if car == model.ride { mark(c, car, left, wide, model) }
    }
    if isNight, model.train == .coming {
      let nose = x(Coach.front + back, edge)
      glow(c, CGPoint(x: nose - 40, y: edge - 32), CGSize(width: 420, height: 190), Color(hex: 0xFFF1C9).opacity(0.5))
    }
  }

  /// The little lit sign by a coach's door.
  private func plate(_ c: GraphicsContext, _ code: String, _ at: CGPoint) {
    let lit = LED.size(code, pitch: 1.5), box = CGRect(x: at.x, y: at.y, width: lit.width + 10, height: lit.height + 6)
    c.fill(Path(roundedRect: box, cornerRadius: 1.5), with: .color(Color(hex: 0x121416)))
    c.fill(LED.dots(code, pitch: 1.5, dot: 1.25).offsetBy(dx: box.minX + 5, dy: box.minY + 3), with: .color(Color(hex: 0xFFB01A)))
  }

  /// Yours, marked so you can't miss it.
  private func mark(_ c: GraphicsContext, _ car: Coach, _ left: CGFloat, _ wide: CGFloat, _ model: RailModel) {
    c.fill(Path(CGRect(x: left + 1, y: edge - 83, width: wide - 2, height: 12)), with: .color(Color(hex: 0xFFC61A)))
    for k in 0..<5 {
      c.draw(Text(car.code).font(.system(size: 10, weight: .heavy)).foregroundStyle(Color(hex: 0x14120A)), at: CGPoint(x: left + 66 + CGFloat(k) * (wide - 132) / 4, y: edge - 77))
    }
    // Your window
    let start = car.start(isFlipped: model.isFlipped), isFarEnd = model.target - start > Coach.long / 2
    if car == RailModel.mine {
      let pitch = (wide - 184) / 9, bay: CGFloat = model.isFlipped ? 6 : 2
      let pane = CGRect(x: left + 92 + bay * pitch + 5, y: edge - 65, width: pitch - 10, height: 27)
      c.stroke(Path(roundedRect: pane.insetBy(dx: -2, dy: -2), cornerRadius: 6), with: .color(Color(hex: 0xFFC61A)), lineWidth: 3)
      if model.isAboard { dot(c, CGPoint(x: pane.midX, y: pane.midY)) }
    }
    guard model.train == .stopped else { return }
    // Its door's open.
    let r = CGRect(x: isFarEnd ? left + wide - 44 : left + 14, y: edge - 80, width: 30, height: 80)
    let hole = Path(roundedRect: r, cornerRadii: .init(topLeading: 4, topTrailing: 4))
    var inside = c
    inside.clip(to: hole)
    inside.fill(hole, with: .color(Color(hex: 0x2A211A)))
    inside.fill(Path(CGRect(x: r.minX + 3, y: r.minY + 3, width: 18, height: 68)), with: .linearGradient(
      Gradient(colors: [Color(hex: 0xFFE7B5), Color(hex: 0xC99A5C)]), startPoint: r.origin, endPoint: CGPoint(x: r.minX, y: r.maxY)
    ))
    inside.fill(Path(roundedRect: CGRect(x: r.minX + 6.5, y: r.minY + 16, width: 11, height: 55), cornerRadius: 1.5), with: .color(Color(hex: 0x8C6134)))
    inside.fill(Path(roundedRect: CGRect(x: r.minX + 8.5, y: r.minY + 20, width: 7, height: 16), cornerRadius: 1), with: .color(Color(hex: 0xFFDF9E)))
    var leaf = Path()
    leaf.move(to: CGPoint(x: r.maxX, y: r.minY))
    leaf.addLine(to: CGPoint(x: r.maxX - 8, y: r.minY + 5))
    leaf.addLine(to: CGPoint(x: r.maxX - 8, y: r.maxY - 8))
    leaf.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
    inside.fill(leaf, with: .color(color(0x93202A, 0x57141A)))
    inside.fill(Path(CGRect(x: r.minX, y: r.maxY - 8, width: 30, height: 8)), with: .color(Color(hex: 0x4A4239)))
    inside.fill(Path(CGRect(x: r.minX, y: r.maxY - 3.5, width: 30, height: 3.5)), with: .color(Color(hex: 0xFFC61A)))
    c.stroke(Path(roundedRect: r.insetBy(dx: -2, dy: -2), cornerRadii: .init(topLeading: 5, topTrailing: 5)), with: .color(Color(hex: 0xFFC61A)), lineWidth: 3)
  }

  private func dot(_ c: GraphicsContext, _ at: CGPoint) {
    c.fill(Path(ellipseIn: CGRect(x: at.x - 8, y: at.y - 8, width: 16, height: 16)), with: .color(.white))
    c.fill(Path(ellipseIn: CGRect(x: at.x - 5.5, y: at.y - 5.5, width: 11, height: 11)), with: .color(Color(hex: isNight ? 0x2F7DF6 : 0x0B6BF2)))
  }

  /// What's under it, once there's no platform in the way.
  private func wheels(_ c: GraphicsContext, _ model: RailModel, _ back: Double) {
    let from = x(Self.from, edge), to = x(Self.to, edge), rail = edge + 27
    var c = c
    var open = Path(CGRect(x: -10, y: edge - 2, width: max(from + 10, 0), height: 60))
    open.addRect(CGRect(x: to, y: edge - 2, width: max(size.width + 10 - to, 0), height: 60))
    c.clip(to: open)
    c.fill(Path(CGRect(x: 0, y: edge - 2, width: size.width, height: 44)), with: .color(color(0x978E83, 0x1B1E22)))
    for car in Coach.train {
      let left = x(car.start(isFlipped: model.isFlipped) + back, edge), wide = CoachArt.width(car.kind)
      guard left < size.width + 30, left + wide > -30 else { continue }
      c.fill(Path(roundedRect: CGRect(x: left + 150, y: edge - 2, width: wide - 300, height: 16), cornerRadius: 3), with: .color(color(0x2E3238, 0x0F1114)))
      for at in [left + 88, left + wide - 88] {
        c.fill(Path(roundedRect: CGRect(x: at - 56, y: edge + 4, width: 112, height: 10), cornerRadius: 4), with: .color(color(0x3A3F46, 0x14171B)))
        for wheel in [at - 34, at + 34] {
          c.fill(Path(ellipseIn: CGRect(x: wheel - 13, y: rail - 25, width: 26, height: 26)), with: .color(color(0x3F444B, 0x1A1D22)))
          c.fill(Path(ellipseIn: CGRect(x: wheel - 6, y: rail - 18, width: 12, height: 12)), with: .color(color(0x8A9097, 0x3A4048)))
        }
      }
    }
    c.fill(Path(CGRect(x: 0, y: rail, width: size.width, height: 4)), with: .color(color(0x5B5752, 0x4B535C)))
    c.fill(Path(CGRect(x: 0, y: rail, width: size.width, height: 1)), with: .color(color(0xD8D8D6, 0x8E99A5)))
    for m in every(0.7) {
      c.fill(Path(CGRect(x: x(m, rail) - 5, y: rail + 4, width: 10, height: 6)), with: .color(color(0x6E665D, 0x101316)))
    }
  }

  // MARK: The platform

  /// Whether you can see past either end of it.
  private var isOpen: Bool { x(Self.from, size.height) > 0 || x(Self.to, size.height) < size.width }

  private func floor(_ c: GraphicsContext) {
    let all = CGRect(x: 0, y: edge, width: size.width, height: size.height - edge)
    let left = x(Self.from, edge), right = x(Self.to, edge)
    var c = c
    if isOpen {
      // Past the end of it there's only the ground.
      c.fill(Path(all), with: .linearGradient(
        Gradient(colors: [color(0xA6AE8B, 0x141A1A), color(0xBCC2A2, 0x101415)]), startPoint: CGPoint(x: 0, y: edge), endPoint: CGPoint(x: 0, y: edge + 260)
      ))
      for m in every(2.3) where m < Self.from || m > Self.to {
        let deep = 24 + CGFloat(grain(m)) * 190, at = x(m + grain(m + 5) * 2, edge + deep), h = 5 * near(edge + deep)
        var tuft = Path()
        for k: CGFloat in [-1, 0, 1] {
          tuft.move(to: CGPoint(x: at + k * 3, y: edge + deep))
          tuft.addLine(to: CGPoint(x: at + k * 5, y: edge + deep - h * (k == 0 ? 1.4 : 1)))
        }
        c.stroke(tuft, with: .color(color(0x8A9470, 0x1F2827)), style: StrokeStyle(lineWidth: 1.6, lineCap: .round))
      }
      guard left < size.width + 200, right > -200 else { return }
      var slab = Path()
      slab.move(to: CGPoint(x: left, y: edge))
      slab.addLine(to: CGPoint(x: right, y: edge))
      slab.addLine(to: CGPoint(x: x(Self.to, size.height), y: size.height))
      slab.addLine(to: CGPoint(x: x(Self.from, size.height), y: size.height))
      slab.closeSubpath()
      c.clip(to: slab)
    }
    c.fill(Path(all), with: .linearGradient(
      Gradient(colors: [color(0xD9D4CC, 0x24272C), color(0xE9E6E1, 0x1B1D21)]), startPoint: CGPoint(x: 0, y: edge), endPoint: CGPoint(x: 0, y: edge + 200)
    ))
    // Tiles
    let joint = color(0xC6C0B7, 0x30343A), from = edge + 34
    var lines = Path()
    var y = from, gap: CGFloat = 20
    while y < size.height {
      lines.move(to: CGPoint(x: 0, y: y))
      lines.addLine(to: CGPoint(x: size.width, y: y))
      y += gap
      gap *= 1.36
    }
    for m in every(1.5) {
      lines.move(to: CGPoint(x: x(m, from), y: from))
      lines.addLine(to: CGPoint(x: x(m, size.height), y: size.height))
    }
    c.stroke(lines, with: .color(joint), lineWidth: 0.8)
    if isNight {
      for m in every(14) {
        let spot = x(m + 7, edge + 80)
        glow(c, CGPoint(x: spot, y: edge + 84), CGSize(width: 420, height: 190), Color(hex: 0xFFE3A8).opacity(0.17))
      }
    }
    // The edge, and the yellow line to stay behind
    c.fill(Path(CGRect(x: 0, y: edge, width: size.width, height: 9)), with: .color(color(0xF4F1EC, 0x3D4249)))
    c.fill(Path(CGRect(x: 0, y: edge, width: size.width, height: 2.5)), with: .color(.black.opacity(isNight ? 0.5 : 0.28)))
    let strip = CGRect(x: 0, y: edge + 18, width: size.width, height: 15)
    c.fill(Path(strip), with: .color(color(0xF0B71C, 0xB98E17)))
    var bumps = Path()
    for m in every(0.3) {
      for row in [strip.minY + 4, strip.minY + 10.5] {
        let here = x(m, row)
        bumps.addEllipse(in: CGRect(x: here - 2.2, y: row - 1.3, width: 4.4, height: 2.6))
      }
    }
    c.fill(bumps, with: .color(color(0xD69C08, 0x8F6C0C)))
  }

  private func pillars(_ c: GraphicsContext) {
    let foot = edge + 46
    for m in every(14) where m > Self.from && m < Self.to {
      let x = x(m, edge + 30), post = CGRect(x: x - 7.5, y: roof, width: 15, height: foot - roof)
      c.fill(Path(ellipseIn: CGRect(x: x - 16, y: foot - 5, width: 32, height: 11)), with: .color(.black.opacity(0.16)))
      var brace = Path()
      brace.move(to: CGPoint(x: x - 34, y: roof))
      brace.addLine(to: CGPoint(x: x + 34, y: roof))
      brace.addLine(to: CGPoint(x: x + 7.5, y: roof + 30))
      brace.addLine(to: CGPoint(x: x - 7.5, y: roof + 30))
      brace.closeSubpath()
      let body = Gradient(colors: [color(0x53606C, 0x333B44), color(0x74818C, 0x3F4852), color(0x475360, 0x272E36)])
      for shape in [brace, Path(post)] {
        c.fill(shape, with: .linearGradient(body, startPoint: CGPoint(x: post.minX, y: 0), endPoint: CGPoint(x: post.maxX, y: 0)))
      }
      var base = c
      base.clip(to: Path(CGRect(x: post.minX, y: foot - 26, width: 15, height: 26)))
      base.fill(Path(CGRect(x: post.minX, y: foot - 26, width: 15, height: 26)), with: .color(isNight ? Color(hex: 0xC59718) : Color(hex: 0xF4BC1C)))
      for k in 0..<4 {
        var stripe = Path()
        let y = foot - 34 + CGFloat(k) * 12
        stripe.move(to: CGPoint(x: post.minX, y: y + 10))
        stripe.addLine(to: CGPoint(x: post.maxX, y: y))
        stripe.addLine(to: CGPoint(x: post.maxX, y: y + 6))
        stripe.addLine(to: CGPoint(x: post.minX, y: y + 16))
        base.fill(stripe, with: .color(Color(hex: 0x1C1D20)))
      }
    }
  }

  /// What hangs from the roof: which coach stops here, and what's nearby.
  private func signs(_ c: GraphicsContext, _ model: RailModel, _ flip: Double) {
    let top = roof + 14
    func hang(_ box: CGRect) {
      for rod in [box.minX + 7, box.maxX - 8.5] {
        c.fill(Path(CGRect(x: rod, y: roof - 2, width: 1.5, height: box.minY - roof + 2)), with: .color(color(0x59636D, 0x4A535D)))
      }
    }
    let under = model.isLost ? model.board(at: look) : nil
    for slot in 1..<Coach.train.count {
      let was = Coach.train[slot], becomes = Coach.train[Coach.train.count - slot]
      for at in [4.0, 19.5] {
        let metres = Coach.start(slot) + at, x = x(metres, edge)
        guard x > -60, x < size.width + 60 else { continue }
        // The nearest ones change first.
        let turned = ((flip * 1.7 - min(abs(metres - look) / 12, 1) * 0.7) / 1.0).clamped(to: 0...1)
        let now = turned > 0.5 ? becomes : was, isMine = now == RailModel.mine && !model.isLost, isUnder = now == under
        let lit = LED.size("B4", pitch: 3.1), box = CGRect(x: x - lit.width / 2 - 10, y: top, width: lit.width + 20, height: lit.height + 15)
        hang(box)
        if isMine, isNight {
          glow(c, CGPoint(x: box.midX, y: box.midY), CGSize(width: 130, height: 104), Color(hex: 0xFFC61A).opacity(0.35))
        }
        let border = isMine ? Color(hex: 0xFFC61A) : isUnder ? Color.white : color(0x3B434C, 0x343B43)
        c.fill(Path(roundedRect: box, cornerRadius: 3), with: .color(Color(hex: 0x121416)))
        c.stroke(Path(roundedRect: box, cornerRadius: 3), with: .color(border), lineWidth: isMine || isUnder ? 2.5 : 1.2)
        c.fill(LED.dots("88", pitch: 3.1, dot: 2.5).offsetBy(dx: box.minX + 10, dy: box.minY + 7.5), with: .color(Color(hex: 0x26292D)))
        var words = c
        words.clip(to: Path(box.insetBy(dx: 3, dy: 5)))
        // It moves a whole row of dots at a time, as these signs do.
        let rows = (turned * 10).rounded()
        for (coach, row) in [(was, -rows), (becomes, 10 - rows)] where abs(row) < 10 {
          let tint = coach == RailModel.mine && !model.isLost ? Color(hex: 0xFFC61A) : Color(hex: 0xFF5A3C)
          words.fill(LED.dots(coach.code, pitch: 3.1, dot: 2.5).offsetBy(dx: box.minX + 10, dy: box.minY + 7.5 + CGFloat(row) * 3.1), with: .color(tint))
        }
      }
    }
    for (metres, symbol) in [(186.0, "cup.and.saucer.fill"), (RailModel.stairs, "figure.stairs"), (250, "toilet.fill"), (372, "chair.lounge.fill"), (402, "cup.and.saucer.fill"), (91, "figure.stairs")] {
      let x = x(metres, edge), box = CGRect(x: x - 18, y: top, width: 36, height: 36)
      guard x > -40, x < size.width + 40 else { continue }
      hang(box)
      c.fill(Path(roundedRect: box, cornerRadius: 5), with: .color(isNight ? Color(hex: 0x1B5FB0) : Color(hex: 0x155AB0)))
      var icon = c.resolve(Image(systemName: symbol))
      icon.shading = .color(.white)
      let fit = min(22 / icon.size.width, 22 / icon.size.height), side = CGSize(width: icon.size.width * fit, height: icon.size.height * fit)
      c.draw(icon, in: CGRect(x: box.midX - side.width / 2, y: box.midY - side.height / 2, width: side.width, height: side.height))
    }
  }

  // MARK: You

  private func steps(_ c: GraphicsContext, _ model: RailModel, _ you: Double) {
    let line = edge + 86
    if model.isLost {
      // Drag it either way.
      for way: CGFloat in [-1, 1] {
        let at = mid + way * (58 + CGFloat(sin(clock * 3)) * 3)
        c.stroke(chevron(CGPoint(x: at, y: line), way), with: .color(Color(hex: isNight ? 0x8A929C : 0x6A727C)), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
      }
      return puck(c, CGPoint(x: mid, y: line), isSure: false)
    }
    if model.scene == .late { return puck(c, CGPoint(x: x(you, line), y: line), isSure: true) }
    let goal = model.target
    if !model.isCrossing, model.train != .gone, model.train != .leaving { spot(c, goal, model) }
    if !model.isHere, model.train != .gone, model.train != .leaving {
      let way: Double = goal > you ? 1 : -1, gap = 1.5
      let flow = (clock * 1.3).truncatingRemainder(dividingBy: 1) * gap
      var k = 1.5 + flow
      while k < abs(goal - you) - 1.6, k < 17 {
        let m = you + way * k, at = x(m, line)
        let fade = min((k - 1.2) / 1.2, 1) * (1 - 0.75 * min(k / 15, 1))
        c.stroke(chevron(CGPoint(x: at, y: line), CGFloat(way)), with: .color(Color(hex: isNight ? 0x4A93FF : 0x0B6BF2).opacity(fade)), style: StrokeStyle(lineWidth: 5.5, lineCap: .round, lineJoin: .round))
        k += gap
      }
    }
    if model.isHere, model.train == .stopped {
      // In you get.
      for k in 0..<2 {
        let t = (clock / 1.1 + Double(k) / 2).truncatingRemainder(dividingBy: 1)
        let y = edge + 50 - CGFloat(t) * 34, at = x(goal, y)
        var mark = Path()
        mark.move(to: CGPoint(x: at - 11, y: y + 6))
        mark.addLine(to: CGPoint(x: at, y: y - 2))
        mark.addLine(to: CGPoint(x: at + 11, y: y + 6))
        c.stroke(mark, with: .color(Color(hex: isNight ? 0x4A93FF : 0x0B6BF2).opacity(sin(t * .pi))), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
      }
    }
    puck(c, CGPoint(x: x(you, line), y: line), isSure: true)
  }

  private func chevron(_ at: CGPoint, _ way: CGFloat) -> Path {
    var mark = Path()
    mark.move(to: CGPoint(x: at.x - 7 * way, y: at.y - 10))
    mark.addLine(to: CGPoint(x: at.x + 7 * way, y: at.y))
    mark.addLine(to: CGPoint(x: at.x - 7 * way, y: at.y + 11))
    return mark
  }

  /// Where to stand.
  private func spot(_ c: GraphicsContext, _ metres: Double, _ model: RailModel) {
    let top = edge + 58, bottom = edge + 116
    func quad(_ grow: Double) -> Path {
      var path = Path()
      path.move(to: CGPoint(x: x(metres - 1.35 - grow, top), y: top - CGFloat(grow) * 16))
      path.addLine(to: CGPoint(x: x(metres + 1.35 + grow, top), y: top - CGFloat(grow) * 16))
      path.addLine(to: CGPoint(x: x(metres + 1.35 + grow, bottom), y: bottom + CGFloat(grow) * 22))
      path.addLine(to: CGPoint(x: x(metres - 1.35 - grow, bottom), y: bottom + CGFloat(grow) * 22))
      path.closeSubpath()
      return path
    }
    if model.isHere {
      for k in 0..<2 {
        let t = ((clock / 1.8) + Double(k) / 2).truncatingRemainder(dividingBy: 1)
        c.stroke(quad(t * 0.85), with: .color(Color(hex: 0xFFC61A).opacity(1 - t)), lineWidth: 3)
      }
    }
    c.fill(quad(0), with: .color(Color(hex: 0xFFC61A)))
    c.stroke(quad(0), with: .color(Color(hex: 0xB88400).opacity(0.6)), lineWidth: 1)
    if !model.isHere {
      var word = c
      word.translateBy(x: x(metres, (top + bottom) / 2), y: (top + bottom) / 2)
      word.scaleBy(x: 1.15, y: 0.78)
      word.draw(Text(model.ride.code).font(.system(size: 38, weight: .heavy)).foregroundStyle(Color(hex: 0x14120A)), at: .zero)
    }
  }

  private func puck(_ c: GraphicsContext, _ at: CGPoint, isSure: Bool) {
    func disc(_ w: CGFloat, _ h: CGFloat, dy: CGFloat = 0) -> Path { Path(ellipseIn: CGRect(x: at.x - w / 2, y: at.y - h / 2 + dy, width: w, height: h)) }
    let blue = isSure ? Color(hex: isNight ? 0x2F7DF6 : 0x0B6BF2) : Color(hex: 0x8A929C)
    let t = (clock / 2.2).truncatingRemainder(dividingBy: 1)
    c.fill(disc(40 + 60 * t, 26 + 39 * t), with: .color(blue.opacity(0.28 * (1 - t))))
    c.fill(disc(46, 30, dy: 4), with: .color(.black.opacity(0.18)))
    c.fill(disc(42, 28), with: .color(.white))
    c.fill(disc(30, 20), with: .color(blue))
  }

  // MARK: Over your head

  private func ceiling(_ c: GraphicsContext) {
    let page = color(0xF3F4F6, 0x0B0D10)
    let left = max(x(Self.from - 1, edge), 0), right = min(x(Self.to + 1, edge), size.width)
    c.fill(Path(CGRect(x: 0, y: 0, width: size.width, height: roof - 12)), with: .color(page))
    guard right > left else { return }
    c.fill(Path(CGRect(x: left, y: roof, width: right - left, height: 26)), with: .linearGradient(
      Gradient(colors: [.black.opacity(isNight ? 0.45 : 0.2), .clear]), startPoint: CGPoint(x: 0, y: roof), endPoint: CGPoint(x: 0, y: roof + 26)
    ))
    c.fill(Path(CGRect(x: left, y: roof - 12, width: right - left, height: 12)), with: .linearGradient(
      Gradient(colors: [color(0x6A7681, 0x333B44), color(0x47525E, 0x20262C)]), startPoint: CGPoint(x: 0, y: roof - 12), endPoint: CGPoint(x: 0, y: roof)
    ))
  }
}
