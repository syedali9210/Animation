import SwiftUI

/// Minutes, laid out along a road. The house stands at the one that gets you home, and the ruler likes to stop there.
struct TimeRuler: View {
  @Binding var minutes: Double
  /// When you're home, if it can tell.
  let home: Double?

  private static let gap: CGFloat = 9
  private static let range = 5.0...180.0

  @State private var position: ScrollPosition
  @State private var last: Int
  @Environment(\.accessibilityReduceMotion) private var still

  init(minutes: Binding<Double>, home: Double?) {
    _minutes = minutes
    self.home = home
    _position = State(initialValue: ScrollPosition(x: Self.x(minutes.wrappedValue)))
    _last = State(initialValue: Int(minutes.wrappedValue.rounded()))
  }

  private static func x(_ minutes: Double) -> CGFloat { (minutes - range.lowerBound) * gap }

  var body: some View {
    GeometryReader { geo in
      ZStack {
        Canvas { context, size in draw(context, size) }
        ScrollView(.horizontal) {
          Color.clear.frame(width: geo.size.width + Self.x(Self.range.upperBound), height: geo.size.height)
        }
        .scrollIndicators(.hidden)
        .scrollPosition($position)
        .scrollTargetBehavior(Notches(gap: Self.gap, home: home.map(Self.x)))
        .onScrollGeometryChange(for: CGFloat.self) { $0.contentOffset.x } action: { _, x in moved(x) }
      }
    }
    .frame(height: 74)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .onChange(of: minutes) {
      // Something else moved it.
      if abs(Self.x(minutes) - (position.point?.x ?? Self.x(minutes))) > 1, !position.isPositionedByUser {
        withAnimation(still ? nil : .move) { position.scrollTo(x: Self.x(minutes)) }
      }
    }
    .accessibilityElement()
    .accessibilityLabel("How long")
    .accessibilityValue(spoken)
    .accessibilityAdjustableAction { way in
      let next = (minutes + (way == .increment ? 5 : -5)).clamped(to: Self.range)
      position.scrollTo(x: Self.x(next))
      minutes = next
    }
  }

  private var spoken: String {
    let whole = Int(minutes.rounded())
    if let home, abs(minutes - home) < 0.5 { return "Until you're home, \(whole) minutes" }
    return whole.asMinutes
  }

  private func moved(_ x: CGFloat) {
    let now = (Self.range.lowerBound + x / Self.gap).clamped(to: Self.range)
    guard abs(now - minutes) > 0.001 else { return }
    minutes = now
    let notch = Int(now.rounded())
    guard notch != last else { return }
    last = notch
    if let home, notch == Int(home.rounded()) { Haptic.bump() } else { Haptic.tick() }
  }

  // MARK: Drawing it

  private func draw(_ context: GraphicsContext, _ size: CGSize) {
    let middle = size.width / 2, top: CGFloat = 30
    let isHome = home.map { abs($0 - minutes) < 0.5 } ?? false
    func x(_ m: Double) -> CGFloat { middle + (m - minutes) * Self.gap }
    func fade(_ x: CGFloat) -> Double { 1 - Double(smooth((abs(x - middle) - middle * 0.5) / (middle * 0.5))) }

    let reach = Double(middle / Self.gap) + 4
    let from = max(Int((minutes - reach).rounded(.down)), 0), to = min(Int((minutes + reach).rounded(.up)), Int(Self.range.upperBound))
    for m in from...max(to, from) {
      let at = x(Double(m)), isPast = Double(m) <= minutes + 0.02
      let tall: CGFloat = m % 15 == 0 ? 20 : m % 5 == 0 ? 15 : 10
      let tick = Path(roundedRect: CGRect(x: at - 1, y: top, width: 2, height: tall), cornerRadius: 1)
      let color = isPast ? Chat.mine.opacity(m % 5 == 0 ? 1 : 0.65) : m % 5 == 0 ? Chat.quiet : Chat.faint
      context.fill(tick, with: .color(color.opacity(fade(at))))
    }

    // The names of a few of them, kept clear of home.
    for m in stride(from: 15, through: Int(Self.range.upperBound), by: 15) where m <= 60 || m % 30 == 0 {
      if let home, abs(Double(m) - home) < 6 { continue }
      let at = x(Double(m))
      guard at > -40, at < size.width + 40 else { continue }
      context.draw(
        Text(Self.name(m)).font(.footnote).foregroundStyle(Chat.quiet.opacity(fade(at))),
        at: CGPoint(x: at, y: top + 34)
      )
    }

    if let home {
      let at = x(home), alpha = fade(at)
      if alpha > 0.01 {
        var house = context
        house.opacity = alpha
        let color = isHome ? Chat.mine : Chat.ink
        let box = CGRect(x: at - 10, y: 3, width: 20, height: 18)
        let shape = HouseShape().path(in: box)
        house.fill(shape, with: .color(color))
        house.stroke(shape, with: .color(color), style: StrokeStyle(lineWidth: 1.6, lineJoin: .round))
        house.fill(Path(roundedRect: CGRect(x: at - 3.2, y: 11, width: 6.4, height: 6), cornerRadius: 1), with: .color(isHome ? Chat.lamp : Chat.card))
        house.draw(Text("Home").font(.footnote.weight(.semibold)).foregroundStyle(isHome ? Chat.link : Chat.ink), at: CGPoint(x: at, y: top + 34))
      }
    }

    // The needle.
    let needle = Path(roundedRect: CGRect(x: middle - 2, y: top - 5, width: 4, height: 30), cornerRadius: 2)
    context.stroke(needle, with: .color(Chat.card), lineWidth: 4)
    context.fill(needle, with: .color(Chat.mine))
  }

  private static func name(_ m: Int) -> String {
    switch m {
    case ..<60: "\(m) min"
    case 60: "1 hr"
    default: m % 60 == 0 ? "\(m / 60) hr" : "\(m / 60)½ hr"
    }
  }
}

/// Stops on a whole minute, or at home if it was going to stop close to it.
private struct Notches: ScrollTargetBehavior {
  let gap: CGFloat
  let home: CGFloat?

  func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
    let x = target.rect.minX
    if let home, abs(x - home) < gap * 2.6 {
      target.rect.origin.x = home
    } else {
      target.rect.origin.x = (x / gap).rounded() * gap
    }
  }
}
