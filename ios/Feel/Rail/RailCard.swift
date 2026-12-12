import SwiftUI

/// The bottom of the screen: the train, and whatever you need to know or do right now.
struct RailCard: View {
  @Bindable var model: RailModel
  let look: Double?
  /// Where the middle of the screen is, along the platform.
  let middle: Double
  let drag: (Double) -> Void
  let drop: () -> Void
  let show: (Double) -> Void
  let stand: () -> Void

  @Environment(\.dynamicTypeSize) private var textSize
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    VStack(spacing: 0) {
      switch model.mood {
      case .late: late
      case .missed: missed
      case .aboard: aboard
      default: finding
      }
    }
    .foregroundStyle(Rail.ink)
    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    .padding(.horizontal, 20)
    .padding(.top, 20)
    .padding(.bottom, 16)
    .frame(maxWidth: .infinity)
    .background {
      let shape = RoundedRectangle(cornerRadius: 46, style: .continuous)
      shape.fill(Rail.card).shadow(color: .black.opacity(0.14), radius: 20, y: 6)
      shape.strokeBorder(.white.opacity(scheme == .dark ? 0.08 : 0), lineWidth: 1)
    }
  }

  // MARK: Finding it

  private var finding: some View {
    VStack(spacing: 14) {
      RailStrip(model: model, flip: model.isFlipped ? 1 : 0, look: look, drag: drag, drop: drop)
      Divider().overlay(Rail.line)
      if model.isLost {
        Button {
          stand()
        } label: {
          Text("I'm under \(model.board(at: middle).code)").contentTransition(.numericText())
        }
        .buttonStyle(RailButton())
      } else {
        facts
        if model.train == .stopped {
          Button("I'm on the train") { model.getOn() }
            .buttonStyle(RailButton())
            .transition(.move(edge: .bottom).combined(with: .opacity))
        }
      }
    }
  }

  private var facts: some View {
    let columns = textSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(alignment: .top, spacing: 8))
    return columns {
      switch model.train {
      case .away: fact("Comes in", "\(model.minutes) min", Double(-model.minutes))
      case .coming: fact("Comes in", "Now", 0)
      default: fact("Leaves in", model.seconds.asTimer, Double(-model.seconds), isUrgent: model.seconds <= 30)
      }
      fact("Platform", "\(model.platform)", Double(-model.platform), isNew: model.isCrossing)
      if model.isRushed {
        fact("Then walk", "\(model.coachesAway) coaches", 0)
      } else {
        fact("Berth \(RailModel.mine.code)", "\(RailModel.berth) lower", 0)
      }
    }
  }

  private func fact(_ label: String, _ value: String, _ count: Double, isUrgent: Bool = false, isNew: Bool = false) -> some View {
    let isBig = textSize.isAccessibilitySize
    let pair = isBig ? AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 8)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 1))
    return pair {
      Text(label)
        .font(.footnote)
        .foregroundStyle(Rail.quiet)
        .contentTransition(.opacity)
        .frame(maxWidth: isBig ? .infinity : nil, alignment: .leading)
      Text(value)
        .font(isBig ? .body.weight(.semibold) : .title3.weight(.semibold))
        .monospacedDigit()
        .foregroundStyle(isUrgent ? Rail.bad : isNew ? Rail.onYellow : Rail.ink)
        .contentTransition(.numericText(value: count))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .background { RoundedRectangle(cornerRadius: 6).fill(Rail.yellow).padding(.horizontal, -7).padding(.vertical, -1).opacity(isNew ? 1 : 0) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }

  // MARK: It's late

  private var late: some View {
    VStack(spacing: 4) {
      place("chair.lounge.fill", "Waiting hall", "It's air conditioned", 372)
      place("cup.and.saucer.fill", "Tea stall", "Open all night", 186)
      place("toilet.fill", "Toilets", "Near the lift", 250)
      Divider().overlay(Rail.line).padding(.vertical, 8)
      Toggle(isOn: $model.callsMe) {
        VStack(alignment: .leading, spacing: 1) {
          Text("Tell me when to get up").font(.body)
          if !textSize.isAccessibilitySize {
            Text("At \(model.due.adding(minutes: RailModel.late - 6).clock), so there's time to walk").font(.subheadline).foregroundStyle(Rail.quiet)
          }
        }
      }
      .tint(Rail.good)
      .padding(.bottom, 6)
    }
  }

  private func place(_ symbol: String, _ name: String, _ detail: String, _ metres: Double) -> some View {
    let gap = metres - model.you(at: .now)
    return Button {
      Haptic.tick()
      show(metres)
    } label: {
      HStack(spacing: 14) {
        Image(systemName: symbol)
          .font(.system(size: 17, weight: .medium))
          .foregroundStyle(.white)
          .frame(width: 40, height: 40)
          .background(Color(hex: 0x155AB0), in: .rect(cornerRadius: 8))
        VStack(alignment: .leading, spacing: 1) {
          Text(name).font(.body)
          if !textSize.isAccessibilitySize { Text(detail).font(.subheadline).foregroundStyle(Rail.quiet) }
        }
        Spacer(minLength: 8)
        Label("\(Int((abs(gap) / 5).rounded()) * 5) m", systemImage: gap < 0 ? "arrow.left" : "arrow.right")
          .font(.subheadline.weight(.medium))
          .monospacedDigit()
          .foregroundStyle(Rail.quiet)
          .fixedSize()
      }
      .frame(minHeight: 56)
      .contentShape(.rect)
    }
    .buttonStyle(.pressed)
    .accessibilityLabel("\(name), \(Int(abs(gap))) metres to your \(gap < 0 ? "left" : "right")")
    .accessibilityHint("Shows it on the platform")
  }

  // MARK: It's gone

  private var missed: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Next to Chennai").font(.headline)
      next("Brindavan Express", 48, 1, 41)
      Divider().overlay(Rail.line)
      next("Shatabdi Express", 125, 3, 6)
      Text("A ticket can't be refunded once its train has left.")
        .font(.footnote)
        .foregroundStyle(Rail.quiet)
        .padding(.top, 8)
        .padding(.bottom, 14)
      Link(destination: URL(string: "https://www.irctc.co.in")!) {
        Label("Book on IRCTC", systemImage: "arrow.up.right").labelStyle(Trailing())
      }
      .buttonStyle(RailButton())
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// The picture after the words.
  private struct Trailing: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
      HStack(spacing: 7) {
        configuration.title
        configuration.icon.font(.footnote.weight(.bold))
      }
    }
  }

  private func next(_ name: String, _ minutes: Int, _ platform: Int, _ seats: Int) -> some View {
    HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 1) {
        Text(name).font(.body)
        Text("\(model.due.adding(minutes: minutes).clock), platform \(platform)").font(.subheadline).foregroundStyle(Rail.quiet)
      }
      Spacer(minLength: 8)
      Text("\(seats) seats left")
        .font(.subheadline.weight(.medium))
        .multilineTextAlignment(.trailing)
        .foregroundStyle(seats < 10 ? Rail.bad : Rail.good)
    }
    .frame(minHeight: 58)
    .accessibilityElement(children: .combine)
  }

  // MARK: You're on

  private var aboard: some View {
    VStack(spacing: 14) {
      BerthPlan(isFlipped: model.isFlipped)
      Divider().overlay(Rail.line)
      Toggle(isOn: $model.wakesMe) {
        VStack(alignment: .leading, spacing: 1) {
          Text("Wake me before Chennai").font(.body)
          if !textSize.isAccessibilitySize { Text("At \(model.due.adding(minutes: 305).clock), 20 min before it gets there").font(.subheadline).foregroundStyle(Rail.quiet) }
        }
      }
      .tint(Rail.good)
      .padding(.bottom, 6)
    }
  }
}

/// Inside your coach, from above: which way to your berth.
private struct BerthPlan: View {
  let isFlipped: Bool
  @State private var walked: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 8) {
      Plan(walked: walked)
        .frame(height: 74)
        .scaleEffect(x: isFlipped ? -1 : 1)
      GeometryReader { geo in
        let at = Plan.berth(geo.size.width)
        HStack {
          Text("Your door").frame(maxWidth: .infinity, alignment: isFlipped ? .trailing : .leading)
          Text("Other door").frame(maxWidth: .infinity, alignment: isFlipped ? .leading : .trailing)
        }
        .frame(height: geo.size.height)
        .environment(\.layoutDirection, isFlipped ? .rightToLeft : .leftToRight)
        Text("Berth \(RailModel.berth)")
          .fontWeight(.semibold)
          .foregroundStyle(Rail.ink)
          .position(x: isFlipped ? geo.size.width - at : at, y: geo.size.height / 2)
      }
      .font(.footnote)
      .foregroundStyle(Rail.quiet)
      .lineLimit(1)
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .frame(height: 22)
    }
    .accessibilityElement()
    .accessibilityLabel("Berth \(RailModel.berth) is in the third bay from your door, the lower one")
    .onAppear {
      guard !still else { return walked = 1 }
      withAnimation(.smooth(duration: 1.8).delay(0.7)) { walked = 1 }
    }
  }

  private struct Plan: View, Animatable {
    var walked: CGFloat
    @Environment(\.colorScheme) private var scheme

    /// How far along your berth is.
    static func berth(_ width: CGFloat) -> CGFloat {
      let bay = (width - 68) / 9
      return 34 + 3 * bay - 8
    }

    var animatableData: CGFloat {
      get { walked }
      set { walked = newValue }
    }

    var body: some View {
      Canvas { c, size in
        let isNight = scheme == .dark
        let wall = Color(hex: isNight ? 0x4A5059 : 0xD5DAE0), seat = Color(hex: isNight ? 0x454B54 : 0xDDE2E8)
        let yellow = Color(hex: 0xFFC61A), blue = Color(hex: isNight ? 0x2F7DF6 : 0x0B6BF2)
        let shell = CGRect(x: 1, y: 1, width: size.width - 2, height: size.height - 2)
        c.stroke(Path(roundedRect: shell, cornerRadius: 12), with: .color(wall), lineWidth: 2)
        let end: CGFloat = 34, bay = (size.width - end * 2) / 9
        for wall_ in [end, size.width - end] { c.fill(Path(CGRect(x: wall_ - 0.75, y: 8, width: 1.5, height: size.height - 16)), with: .color(wall)) }
        for i in 0..<9 {
          let x = end + CGFloat(i) * bay
          for (k, at) in [x + 3.5, x + bay - 3.5 - 9].enumerated() {
            let isYours = i == 2 && k == 1
            c.fill(Path(roundedRect: CGRect(x: at, y: 8, width: 9, height: 32), cornerRadius: 3), with: .color(isYours ? yellow : seat))
          }
          c.fill(Path(roundedRect: CGRect(x: x + 4, y: size.height - 17, width: bay - 8, height: 9), cornerRadius: 3), with: .color(seat))
        }
        // In at the door, and down the middle
        let aisle = size.height - 26, goal = end + 2 * bay + bay / 2
        var way = Path()
        way.move(to: CGPoint(x: 17, y: 0))
        way.addLine(to: CGPoint(x: 17, y: aisle - 8))
        way.addQuadCurve(to: CGPoint(x: 25, y: aisle), control: CGPoint(x: 17, y: aisle))
        way.addLine(to: CGPoint(x: goal - 8, y: aisle))
        way.addQuadCurve(to: CGPoint(x: goal, y: aisle - 8), control: CGPoint(x: goal, y: aisle))
        way.addLine(to: CGPoint(x: goal, y: 26))
        c.fill(Path(CGRect(x: 6, y: -1, width: 22, height: 5)), with: .color(yellow))
        c.stroke(way, with: .color(blue.opacity(0.25)), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
        let part = way.trimmedPath(from: 0, to: max(walked, 0.001))
        c.stroke(part, with: .color(blue), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
        if let at = part.currentPoint {
          c.fill(Path(ellipseIn: CGRect(x: at.x - 7.5, y: at.y - 7.5, width: 15, height: 15)), with: .color(isNight ? Color(hex: 0x24282E) : .white))
          c.fill(Path(ellipseIn: CGRect(x: at.x - 5.5, y: at.y - 5.5, width: 11, height: 11)), with: .color(blue))
        }
      }
    }
  }
}

extension Int {
  /// "1:52"
  var asTimer: String { "\(self / 60):\(String(format: "%02d", self % 60))" }
}
