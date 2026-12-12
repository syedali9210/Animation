import SwiftUI

/// The whole train, with you beside it. Drag along it to look down the platform.
struct RailStrip: View, Animatable {
  let model: RailModel
  /// How much of the way round the train's been turned.
  var flip: Double
  /// Where it's looking, while that's not where you are.
  let look: Double?
  let drag: (Double) -> Void
  let drop: () -> Void

  @State private var over: Int?
  @Environment(\.colorScheme) private var scheme

  var animatableData: Double {
    get { flip }
    set { flip = newValue }
  }

  static let height: CGFloat = 92
  private static let top: CGFloat = 26
  private static let tall: CGFloat = 24
  private static let line: CGFloat = 62

  var body: some View {
    GeometryReader { geo in
      TimelineView(.animation(minimumInterval: 1 / 30, paused: !model.isWalking)) { time in
        Canvas { context, size in paint(context, size, model.you(at: time.date)) }
      }
      .contentShape(.rect)
      .gesture(
        DragGesture(minimumDistance: 0)
          .onChanged { value in
            let metres = Coach.front + Double((value.location.x / geo.size.width).clamped(to: 0...1)) * (Coach.end - Coach.front)
            let here = Coach.train.last { $0.start(isFlipped: model.isFlipped) <= metres }?.id
            if here != over {
              if over != nil { Haptic.tick() }
              over = here
            }
            drag(metres)
          }
          .onEnded { _ in
            over = nil
            drop()
          }
      )
    }
    .frame(height: Self.height)
    .accessibilityElement()
    .accessibilityLabel(spoken)
  }

  private var spoken: String {
    let place = RailModel.mine.slot(isFlipped: model.isFlipped)
    let where_ = model.isLost ? "" : model.isHere ? " You're beside it." : " It's \(model.metres) metres to your \(model.isLeft ? "left" : "right")."
    return "\(RailModel.mine.code) is coach \(place) of \(Coach.train.count - 1), from the front.\(where_)"
  }

  private func paint(_ c: GraphicsContext, _ size: CGSize, _ you: Double) {
    let wide = size.width, all = Coach.end - Coach.front
    func x(_ metres: Double) -> CGFloat { CGFloat((metres - Coach.front) / all) * wide }
    let isNight = scheme == .dark
    let fill = Color(hex: isNight ? 0x545B66 : 0xC6CDD6), ink = isNight ? Color.white : Color(hex: 0x101214)
    let yellow = Color(hex: 0xFFC61A), blue = Color(hex: isNight ? 0x2F7DF6 : 0x0B6BF2)

    // If it's the other way round it swings round, as if on a turntable.
    let turn = flip * .pi, per = wide / CGFloat(all)
    let pivot = (Coach.start(1) + Coach.end) / 2
    struct Block { let coach: Coach, box: CGRect, depth: CGFloat }
    let blocks = Coach.train.map { coach -> Block in
      let start = coach.start(isFlipped: false)
      guard coach.kind != .engine else {
        return Block(coach: coach, box: CGRect(x: x(start) + 1, y: Self.top, width: CGFloat(coach.length) * per - 2, height: Self.tall), depth: -100)
      }
      let off = CGFloat(start + coach.length / 2 - pivot) * per, depth = sin(turn) * off * 0.11
      let w = (CGFloat(coach.length) * per - 2) * max(abs(cos(turn)), 0.16), grow = 1 + depth / 110
      let middle = CGPoint(x: x(pivot) + cos(turn) * off, y: Self.top + Self.tall / 2 + depth)
      return Block(coach: coach, box: CGRect(x: middle.x - w * grow / 2, y: middle.y - Self.tall * grow / 2, width: w * grow, height: Self.tall * grow), depth: depth)
    }
    var groups: [(String, [CGFloat])] = []
    for block in blocks.sorted(by: { $0.depth < $1.depth }) {
      let coach = block.coach, isMine = coach == RailModel.mine, isRide = coach == model.ride && model.isRushed
      var box = block.box
      if isMine { box = box.insetBy(dx: -1, dy: -3) }
      if coach.kind == .engine {
        c.fill(Path(roundedRect: box, cornerRadii: .init(topLeading: 10, bottomLeading: 4, bottomTrailing: 3, topTrailing: 3)), with: .color(Color(hex: isNight ? 0x8C95A1 : 0x6A7480)))
      } else {
        c.fill(Path(roundedRect: box, cornerRadius: min(3.5, box.width / 2)), with: .color(isMine ? yellow : block.depth < -0.5 ? Color(hex: isNight ? 0x474D57 : 0xB4BCC6) : fill))
        if isRide { c.stroke(Path(roundedRect: box.insetBy(dx: -1, dy: -1), cornerRadius: 4.5), with: .color(yellow), lineWidth: 2.5) }
      }
      if isMine {
        let tag = CGRect(x: box.midX - 15, y: max(box.minY - 23, 0), width: 30, height: 18)
        c.fill(Path(roundedRect: tag, cornerRadius: 5), with: .color(yellow))
        c.draw(Text(coach.code).font(.system(size: 12, weight: .heavy)).foregroundStyle(Color(hex: 0x14120A)), at: CGPoint(x: tag.midX, y: tag.midY))
      }
      let group = coach.kind == .ac ? "AC" : coach.kind == .sleeper ? "Sleeper" : coach.kind == .general ? (coach.id < 5 ? "General" : "General ") : ""
      if !group.isEmpty {
        if let k = groups.firstIndex(where: { $0.0 == group }) { groups[k].1.append(box.midX) } else { groups.append((group, [box.midX])) }
      }
    }
    var captions = c
    captions.opacity = pow(cos(turn), 2)
    for (name, at) in groups {
      let middle = at.reduce(0, +) / CGFloat(at.count)
      let word = captions.resolve(Text(name.trimmingCharacters(in: .whitespaces)).font(.system(size: 11, weight: .medium)).foregroundStyle(Color(hex: isNight ? 0xA7AEB8 : 0x59606A)))
      let half = word.measure(in: size).width / 2
      captions.draw(word, at: CGPoint(x: middle.clamped(to: half...(wide - half)), y: Self.line + 22))
    }

    // Along the platform
    c.fill(Path(roundedRect: CGRect(x: 0, y: Self.line - 1.5, width: wide, height: 3), cornerRadius: 1.5), with: .color(Color(hex: isNight ? 0x3C4249 : 0xE3E6EA)))
    let here = model.isLost ? look ?? you : you
    if model.isRushed {
      // Along the inside instead
      let from = x(model.target), to = x(model.door), y = Self.top + Self.tall / 2
      var way = Path()
      way.move(to: CGPoint(x: from, y: y))
      way.addLine(to: CGPoint(x: to + 12, y: y))
      c.stroke(way, with: .color(ink), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
      var tip = Path()
      tip.move(to: CGPoint(x: to + 18, y: y - 5))
      tip.addLine(to: CGPoint(x: to + 12, y: y))
      tip.addLine(to: CGPoint(x: to + 18, y: y + 5))
      c.stroke(tip, with: .color(ink), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
    } else if !model.isLost, !model.isAboard {
      let a = x(here), b = x(model.target)
      c.fill(Path(roundedRect: CGRect(x: min(a, b), y: Self.line - 1.5, width: abs(a - b), height: 3), cornerRadius: 1.5), with: .color(blue))
      c.fill(Path(ellipseIn: CGRect(x: b - 5, y: Self.line - 5, width: 10, height: 10)), with: .color(Color(hex: isNight ? 0x24282E : 0xFFFFFF)))
      c.fill(Path(ellipseIn: CGRect(x: b - 3.5, y: Self.line - 3.5, width: 7, height: 7)), with: .color(model.isCrossing ? blue : Color(hex: 0xE5A800)))
    }
    let at = x(model.isAboard ? model.door : here)
    c.fill(Path(ellipseIn: CGRect(x: at - 9, y: Self.line - 9, width: 18, height: 18)), with: .color(Color(hex: isNight ? 0x24282E : 0xFFFFFF)))
    c.fill(Path(ellipseIn: CGRect(x: at - 6.5, y: Self.line - 6.5, width: 13, height: 13)), with: .color(model.isLost ? Color(hex: 0x8A929C) : blue))
    if !model.isLost, let look {
      let w = wide * CGFloat(14.4 / all)
      c.stroke(Path(roundedRect: CGRect(x: x(look) - w / 2 - 2, y: Self.top - 5, width: w + 4, height: Self.tall + 10), cornerRadius: 5), with: .color(ink), lineWidth: 2)
    }
  }
}
