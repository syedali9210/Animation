import CoreText
import SwiftUI

/// A few lines of heavy, slanted lettering, letter by letter.
nonisolated struct Sign: Sendable {
  struct Line: Sendable {
    let text: String
    let size: CGFloat
    let width: Anek.Width

    init(_ text: String, _ size: CGFloat, _ width: Anek.Width = .normal) {
      self.text = text
      self.size = size
      self.width = width
    }
  }

  struct Letter: Sendable {
    let path: Path
    let row: Int
    let order: Int
    /// Where it stands.
    let foot: CGPoint
    /// Its edges, as short straight lines.
    let edges: [[CGPoint]]
  }

  let letters: [Letter]
  let rows: Int
  let size: CGSize
  /// The two ends of what the last line stands on.
  let ground: [CGPoint]
  /// Round the outside only, for a tube of glass. Letters that touch run into each other.
  let outline: Path

  init(_ lines: [Line], slant: CGFloat = 0.15, gap: CGFloat = 7, lean: CGFloat = 0, font: String? = nil, isTube: Bool = false) {
    var widths: [CGFloat] = [], tops: [CGFloat] = [], caps: [CGFloat] = []
    var drawn: [(CGPath, CGPoint, CGFloat, Int)] = []
    var y: CGFloat = 0

    for (row, line) in lines.enumerated() {
      let face = font.map { CTFontCreateWithName($0 as CFString, line.size, nil) } ?? Anek.cut(line.size, .heavy, line.width)
      let cap = CTFontGetCapHeight(face)
      let text = NSAttributedString(string: line.text, attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): face,
        NSAttributedString.Key(kCTKernAttributeName as String): line.size * -0.012,
      ])
      let typed = CTLineCreateWithAttributedString(text)
      widths.append(CTLineGetTypographicBounds(typed, nil, nil, nil))
      tops.append(y)
      caps.append(cap)
      for run in CTLineGetGlyphRuns(typed) as! [CTRun] {
        let count = CTRunGetGlyphCount(run)
        var glyphs = [CGGlyph](repeating: 0, count: count), places = [CGPoint](repeating: .zero, count: count)
        var steps = [CGSize](repeating: .zero, count: count)
        CTRunGetGlyphs(run, CFRange(), &glyphs)
        CTRunGetPositions(run, CFRange(), &places)
        CTRunGetAdvances(run, CFRange(), &steps)
        let attributes = CTRunGetAttributes(run) as NSDictionary
        let runFont = attributes[kCTFontAttributeName as String] as! CTFont
        for i in 0..<count {
          var place = CGAffineTransform(a: 1, b: 0, c: slant, d: -1, tx: places[i].x, ty: y + cap)
          guard let shape = CTFontCreatePathForGlyph(runFont, glyphs[i], &place) else { continue }
          drawn.append((shape, CGPoint(x: places[i].x + steps[i].width / 2, y: y + cap), steps[i].width, row))
        }
      }
      y += cap + gap
    }

    let widest = widths.max() ?? 0, tall = max(y - gap, 1)
    size = CGSize(width: widest, height: tall)
    rows = lines.count
    let turn = CGAffineTransform(translationX: widest / 2, y: tall / 2).rotated(by: lean * .pi / 180).translatedBy(x: -widest / 2, y: -tall / 2)
    letters = drawn.enumerated().map { order, item in
      let (shape, foot, _, row) = item
      let place = CGAffineTransform(translationX: (widest - widths[row]) / 2, y: 0).concatenating(turn)
      let path = Path(shape).applying(place)
      return Letter(path: path, row: row, order: order, foot: foot.applying(place), edges: Self.edges(of: path))
    }
    let base = tops.last.map { $0 + (caps.last ?? 0) } ?? 0, last = widths.last ?? 0
    ground = [CGPoint(x: (widest - last) / 2 + 3, y: base - 5), CGPoint(x: (widest + last) / 2 - 3, y: base - 5)].map { $0.applying(turn) }
    outline = isTube ? letters.reduce(Path()) { $0.union($1.path.normalized(eoFill: false), eoFill: false) } : Path()
  }

  private static func edges(of path: Path) -> [[CGPoint]] {
    var all: [[CGPoint]] = [], now: [CGPoint] = []
    func finish() {
      if now.count > 1 { all.append(now) }
      now = []
    }
    path.forEach { element in
      let at = now.last ?? .zero
      switch element {
      case .move(let to):
        finish()
        now = [to]
      case .line(let to): now.append(to)
      case .quadCurve(let to, let c):
        for i in 1...6 {
          let t = CGFloat(i) / 6, u = 1 - t
          now.append(CGPoint(x: u * u * at.x + 2 * u * t * c.x + t * t * to.x, y: u * u * at.y + 2 * u * t * c.y + t * t * to.y))
        }
      case .curve(let to, let c, let d):
        for i in 1...8 {
          let t = CGFloat(i) / 8, u = 1 - t
          let a = u * u * u, b = 3 * u * u * t, e = 3 * u * t * t, f = t * t * t
          now.append(CGPoint(x: a * at.x + b * c.x + e * d.x + f * to.x, y: a * at.y + b * c.y + e * d.y + f * to.y))
        }
      case .closeSubpath:
        if let first = now.first { now.append(first) }
        finish()
      }
    }
    finish()
    return all
  }

  var whole: Path {
    letters.reduce(into: Path()) { $0.addPath($1.path) }
  }
}

/// A shot that goes past and comes back.
nonisolated func overshoot(_ u: CGFloat, _ much: CGFloat = 1.7) -> CGFloat {
  let x = min(max(u, 0), 1) - 1
  return 1 + (much + 1) * x * x * x + much * x * x
}

/// Lettering that pops up letter by letter, then comes out of the wall at you.
struct Slab: View {
  let sign: Sign
  /// One for each line.
  let faces: [UInt32]
  let edge: UInt32
  /// The sides, close to you and far away.
  let near: UInt32
  let far: UInt32
  /// The sides run to a point this far under the lettering.
  var drop: CGFloat = 110
  /// How much of the way there they go.
  var depth: CGFloat = 0.6
  var wait = 0.0
  @State private var time: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    SlabDrawing(time: time, sign: sign, faces: faces, edge: edge, near: near, far: far, drop: drop, depth: depth)
      .frame(width: sign.size.width + 60, height: sign.size.height + 40 + drop)
      .opacity(still && time == 0 ? 0 : 1)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
      .onAppear {
        guard !still else { return withAnimation(.easeOut(duration: 0.25)) { time = 1.5 } }
        withAnimation(.linear(duration: 1.5).delay(wait)) { time = 1.5 }
      }
  }
}

private struct SlabDrawing: View, Animatable {
  var time: CGFloat
  let sign: Sign
  let faces: [UInt32]
  let edge: UInt32
  let near: UInt32
  let far: UInt32
  let drop: CGFloat
  let depth: CGFloat

  var animatableData: CGFloat {
    get { time }
    set { time = newValue }
  }

  var body: some View {
    Canvas { context, _ in
      context.translateBy(x: 30, y: 20)
      let out = time > 0.5 ? depth * overshoot((time - 0.5) / 0.5, 1.2) : 0
      let to = CGPoint(x: sign.size.width / 2, y: sign.size.height + drop), s = 1 - out
      func back(_ p: CGPoint) -> CGPoint { CGPoint(x: to.x + (p.x - to.x) * s, y: to.y + (p.y - to.y) * s) }

      var lines = [Path](repeating: Path(), count: sign.rows), whole = Path(), sides = Path()
      for letter in sign.letters {
        let u = (time - CGFloat(letter.order) * 0.034) / 0.42
        guard u > 0 else { continue }
        let k = overshoot(u, 2.2)
        let place = CGAffineTransform(translationX: letter.foot.x, y: letter.foot.y).scaledBy(x: k, y: k)
          .rotated(by: Double(1 - min(u, 1)) * (letter.order.isMultiple(of: 2) ? -0.4 : 0.4))
          .translatedBy(x: -letter.foot.x, y: -letter.foot.y)
        lines[letter.row].addPath(letter.path, transform: place)
        whole.addPath(letter.path, transform: place)
        guard out > 0.001 else { continue }
        for edge in letter.edges {
          let points = edge.map { $0.applying(place) }
          for (a, b) in zip(points, points.dropFirst()) {
            let c = back(b), d = back(a)
            // All the same way round, so where they cross they don't cut holes in each other.
            let turns = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
            sides.addLines(turns >= 0 ? [a, b, c, d] : [a, d, c, b])
            sides.closeSubpath()
          }
        }
      }
      guard !whole.isEmpty else { return }

      if out > 0.001 {
        if depth > 0.3 {
          sides.addLines([sign.ground[0], sign.ground[1], back(sign.ground[1]), back(sign.ground[0])])
          sides.closeSubpath()
        }
        let top = sign.size.height * 0.3, bottom = to.y - (to.y - sign.size.height) * s
        context.fill(sides, with: .linearGradient(
          Gradient(colors: [Color(hex: near), Color(hex: far)]), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: bottom)
        ))
      }
      context.stroke(whole, with: .color(Color(hex: edge)), style: StrokeStyle(lineWidth: 5, lineJoin: .round))
      for (i, line) in lines.enumerated() {
        context.fill(line, with: .color(Color(hex: faces[min(i, faces.count - 1)])))
      }
    }
  }
}

nonisolated func blend(_ a: UInt32, _ b: UInt32, _ t: CGFloat) -> Color {
  func part(_ shift: UInt32) -> Double {
    mix(CGFloat((a >> shift) & 0xFF), CGFloat((b >> shift) & 0xFF), t) / 255
  }
  return Color(red: part(16), green: part(8), blue: part(0))
}

/// The same, with no depth: for a heading on a page.
struct SignShape: Shape {
  nonisolated let sign: Sign

  nonisolated func path(in rect: CGRect) -> Path {
    let k = min(rect.width / sign.size.width, rect.height / sign.size.height)
    return sign.whole.applying(
      CGAffineTransform(translationX: rect.midX - sign.size.width * k / 2, y: rect.midY - sign.size.height * k / 2).scaledBy(x: k, y: k)
    )
  }
}
