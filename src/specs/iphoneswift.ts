import type { CodeCtx } from "./types";

/*
 * The phone screens’ own Swift, cut out of ios/Feel: just the part that moves. The numbers you can change here are live.
 * String.raw, because Swift’s as fond of a backslash as JavaScript is.
 */

export const carnival = (c: CodeCtx) => String.raw`
import SwiftUI

/// The wheel. What it lands on is decided before it moves, so a spin is planned backwards from there:
/// it leaves at the speed it was flicked, and slows on one curve that ends on the right slice.
final class WheelMotion {
  private(set) var angle = 0.0
  private(set) var flap = 0.0
  private var plan: Plan?

  static let seg = 2 * Double.pi / 6

  private struct Plan {
    let start, windUp, origin, from, to, duration: Double
    let done: () -> Void
  }

  /// With no velocity it winds back a little first, as if somebody pulled it.
  func spin(at t: Double, landing slice: Int, velocity: Double?, done: @escaping () -> Void) {
    let way: Double = (velocity ?? 1) >= 0 ? 1 : -1
    let fast = min(max(abs(velocity ?? 17), 10), 30)
    let from = angle - way * (velocity == nil ? 0.16 : 0)
    // A little off the middle, or it looks placed.
    let want = -Double(slice) * Self.seg + Double.random(in: -0.28...0.28) * Self.seg
    let travel = fast * ${c.n("spin")} / 3
    let k = (from + way * travel - want) / (2 * .pi)
    let to = want + 2 * .pi * (way > 0 ? ceil(k) : floor(k))
    plan = Plan(
      start: t, windUp: velocity == nil ? 0.32 : 0, origin: angle,
      from: from, to: to, duration: 3 * abs(to - from) / fast, done: done
    )
  }

  func pose(at t: Double) -> (angle: Double, flap: Double) {
    guard let plan else { return (angle, flap) }
    let u = t - plan.start
    if u < plan.windUp {
      angle = plan.origin + (plan.from - plan.origin) * smooth(u / plan.windUp)
    } else {
      let v = min((u - plan.windUp) / plan.duration, 1)
      angle = plan.from + (plan.to - plan.from) * (1 - pow(1 - v, 3))
      if v >= 1 {
        self.plan = nil
        DispatchQueue.main.async(execute: plan.done)
      }
    }
    return (angle, flap)
  }
}

extension SlotMotion {
  /// When the first two match, the last reel takes its time.
  func spin(at t: Double, to charms: [Charm], caught: @escaping (Int) -> Void) {
    let holdsOut = charms[0] == charms[1]
    for i in 0..<3 {
      let isLast = holdsOut && i == 2
      let stop = [1.15, 1.6, 2.05][i] + (isLast ? ${c.n("hold")} : 0)
      plan(reel: i, onto: charms[i], stop: stop, slowing: isLast ? 1.7 : 0.55, at: t + 0.06 * Double(i))
    }
  }
}

extension DropMotion {
  /// One hop of the bauble, from one light to the next. It's a real arc.
  func hop(from a: CGPoint, to b: CGPoint, duration u: CGFloat) -> CGVector {
    CGVector(dx: (b.x - a.x) / u, dy: (b.y - a.y) / u - ${c.n("gravity")} * u / 2)
  }
}

extension Animation {
  /// A prize coming out of wherever you won it.
  static let prize = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})
}
`;

export const shop = (c: CodeCtx) => String.raw`
import SwiftUI

/// The bag. It pops up when you add something, catches it, and stretches out into a bar.
@Observable
final class BagMotion {
  enum Form { case away, bag, bar }

  private(set) var form = Form.away
  /// Goes up each time something lands in it.
  private(set) var landings = 0

  @ObservationIgnored var screen = CGSize(width: 402, height: 874)
  /// How far off the bottom it sits.
  @ObservationIgnored var gap: CGFloat = 26
  @ObservationIgnored private var next: Task<Void, Never>?

  static let bag = CGSize(width: 122, height: 118)
  static let bar: CGFloat = 68

  /// Where to throw things. It's behind the front of the bag, so they go out of sight on the way.
  var mouth: CGPoint {
    let floor = screen.height - gap
    return form == .bar
      ? CGPoint(x: screen.width / 2, y: floor - Self.bar / 2 + 4)
      : CGPoint(x: screen.width / 2, y: floor - Self.bag.height / 2 + 14)
  }

  /// How small something has to be to fit.
  var morsel: CGFloat { form == .bar ? 40 : 72 }

  /// Something's coming.
  func expect() {
    next?.cancel()
    guard form == .away else { return }
    if UIAccessibility.isReduceMotionEnabled {
      withAnimation(.easeOut(duration: 0.25)) { form = .bar }
    } else {
      withAnimation(.spring(response: 0.44, dampingFraction: 0.6)) { form = .bag }
    }
  }

  func land(isLast: Bool) {
    landings += 1
    Haptic.bump(0.8)
    guard isLast, form == .bag else { return }
    next?.cancel()
    next = Task {
      try? await Task.sleep(for: .seconds(0.46))
      guard !Task.isCancelled else { return }
      Haptic.land()
      withAnimation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})) { form = .bar }
    }
  }

  /// Nothing left in it.
  func leave() {
    next?.cancel()
    withAnimation(.spring(response: 0.42, dampingFraction: 0.9)) { form = .away }
  }

  /// Already had something in it.
  func settle() { form = .bar }
}

/// Both halves move as one.
private struct BagBody<Content: View>: View {
  let model: ShopModel
  let width: CGFloat
  @ViewBuilder let content: (Bool) -> Content
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let form = model.bag.form, isBar = form == .bar
    let size = isBar ? CGSize(width: width - 24, height: BagMotion.bar) : BagMotion.bag
    content(isBar)
      .frame(width: size.width, height: size.height)
      .shadow(color: Brand.ox.opacity(0.28), radius: 18, y: 8)
      .keyframeAnimator(initialValue: Squash(), trigger: model.bag.landings) { view, squash in
        view
          .scaleEffect(x: 1 + squash.x * (isBar ? 0.14 : 1), y: 1 + squash.y * (isBar ? 0.5 : 1), anchor: .bottom)
          .offset(y: squash.drop * (isBar ? 0.5 : 1))
      } keyframes: { _ in
        KeyframeTrack(\.drop) {
          CubicKeyframe(still ? 0 : 15, duration: 0.1)
          SpringKeyframe(0, duration: 0.6, spring: .bouncy(duration: 0.4, extraBounce: 0.12))
        }
        KeyframeTrack(\.x) {
          CubicKeyframe(still ? 0 : 0.11, duration: 0.1)
          CubicKeyframe(still ? 0 : -0.05, duration: 0.14)
          SpringKeyframe(0, duration: 0.5, spring: .bouncy)
        }
        KeyframeTrack(\.y) {
          CubicKeyframe(still ? 0 : -0.13, duration: 0.1)
          CubicKeyframe(still ? 0 : 0.07, duration: 0.14)
          SpringKeyframe(0, duration: 0.5, spring: .bouncy)
        }
      }
      .offset(y: form == .away ? 240 : 0)
      .opacity(form == .away && still ? 0 : 1)
  }

  private struct Squash {
    var x = 0.0
    var y = 0.0
    var drop = 0.0
  }
}

/// A paper bag with a pinked edge, or a bar.
private nonisolated struct PaperBag: Shape {
  /// 1 a bag, 0 a bar.
  var open: CGFloat
  let teeth: Int

  var animatableData: CGFloat {
    get { open }
    set { open = newValue }
  }

  func path(in rect: CGRect) -> Path {
    let o = min(max(open, 0), 1)
    let r = mix(22, 14, o), top = mix(22, 0, smooth(o * 1.4)), zig = 7 * o, taper = 5 * o
    let tl = rect.minX + taper, tr = rect.maxX - taper
    var path = Path()
    path.move(to: CGPoint(x: tl, y: rect.minY + top + zig * 0.5))
    path.addQuadCurve(to: CGPoint(x: tl + top, y: rect.minY + zig * 0.5), control: CGPoint(x: tl, y: rect.minY + zig * 0.5))
    let a = tl + top, b = tr - top, step = (b - a) / CGFloat(teeth)
    for i in 0..<teeth {
      path.addLine(to: CGPoint(x: a + step * (CGFloat(i) + 0.5), y: rect.minY - zig * 0.5))
      path.addLine(to: CGPoint(x: a + step * CGFloat(i + 1), y: rect.minY + zig * 0.5))
    }
    path.addQuadCurve(to: CGPoint(x: tr, y: rect.minY + top + zig * 0.5), control: CGPoint(x: tr, y: rect.minY + zig * 0.5))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - r))
    path.addQuadCurve(to: CGPoint(x: rect.maxX - r, y: rect.maxY), control: CGPoint(x: rect.maxX, y: rect.maxY))
    path.addLine(to: CGPoint(x: rect.minX + r, y: rect.maxY))
    path.addQuadCurve(to: CGPoint(x: rect.minX, y: rect.maxY - r), control: CGPoint(x: rect.minX, y: rect.maxY))
    path.closeSubpath()
    return path
  }
}

/// Something on its way into the bag: up off its card, across, and straight down.
struct TossView: View {
  let toss: Toss
  let landed: () -> Void
  @State private var t: CGFloat = 0

  var body: some View {
    Image(toss.dish.id)
      .resizable()
      .scaledToFit()
      .modifier(Throw(t: t, toss: toss))
      .allowsHitTesting(false)
      .accessibilityHidden(true)
      .onAppear {
        withAnimation(.timingCurve(0.36, 0.02, 0.72, 0.86, duration: ${c.n("secs")})) { t = 1 } completion: { landed() }
      }
  }
}

private struct Throw: ViewModifier, Animatable {
  var t: CGFloat
  let toss: Toss

  var animatableData: CGFloat {
    get { t }
    set { t = newValue }
  }

  func body(content: Content) -> some View {
    let a = CGPoint(x: toss.from.midX, y: toss.from.midY), d = toss.to
    let top = min(a.y - ${c.n("arc")}, d.y - 190)
    let b = CGPoint(x: mix(a.x, d.x, 0.12), y: top - 30), c = CGPoint(x: d.x, y: top)
    let u = 1 - t
    let p = CGPoint(
      x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
      y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y
    )
    let start = min(toss.from.width, toss.from.height) * 0.92
    let side = mix(start * (1 + 0.14 * sin(min(t * 6, 1) * .pi)), toss.end, smooth(t))
    content
      .frame(width: side, height: side)
      .rotationEffect(.degrees(Double(sin(t * .pi)) * (d.x < a.x ? -24 : 24)))
      .shadow(color: .black.opacity(0.25 * Double(sin(t * .pi))), radius: 10, y: 12)
      .opacity(min(Double(t) * 14, 1))
      .position(p)
  }
}
`.trim();

export const placed = (c: CodeCtx) => String.raw`
import SwiftUI

/// The order goes through. Green floods out of the button, what you ordered bursts out of a tick,
/// and the tick unbends into the road from the kitchen to your door.
struct PlacedView: View {
  let order: OrderModel
  let lens: Lens
  /// The button it all comes out of.
  let from: CGRect
  let pictures: [UIImage]
  let bottom: CGFloat
  @Binding var covered: CGFloat
  @Binding var isLoose: Bool
  let done: () -> Void

  @State private var heart = CGPoint.zero
  @State private var flood: CGFloat = 0
  @State private var isWall = false
  @State private var drawn: CGFloat = 0
  @State private var road: CGFloat = 0
  @State private var way: [CGPoint] = []
  @State private var punch = 0
  @State private var burst: Date?
  @State private var isSigned = false
  @State private var isSheetUp = false
  @Environment(\.accessibilityReduceMotion) private var still

  // The body’s left out. It’s a green wall, the tick, what’s thrown out of it, and the sheet.

  private func celebrate(_ size: CGSize) async {
    guard flood == 0 else { return }
    heart = CGPoint(x: from.midX, y: from.midY)
    // Already placed, and opened again from the shop.
    guard order.phase == .placed else {
      isSheetUp = true
      order.isWallUp = false
      order.isMapUp = true
      order.isOnMap = true
      return
    }
    isWall = true
    flood = 28
    if still {
      withAnimation(.easeOut(duration: 0.25)) {
        flood = 1200
        drawn = 1
      }
      order.isWallUp = true
      isSigned = true
      Haptic.success()
      try? await Task.sleep(for: .seconds(0.3))
      order.isMapUp = true
      return
    }
    Haptic.bump(0.8)
    withAnimation(.timingCurve(0.55, 0.02, 0.35, 1, duration: ${c.n("secs")})) { flood = 1200 }
    try? await Task.sleep(for: .seconds(0.24))
    order.isWallUp = true
    withAnimation(.timingCurve(0.5, 0, 0.2, 1, duration: 0.4)) { drawn = 1 }
    try? await Task.sleep(for: .seconds(0.28))
    burst = .now
    punch += 1
    isSigned = true
    Haptic.success()
    try? await Task.sleep(for: .seconds(0.2))
    order.isMapUp = true
    try? await Task.sleep(for: .seconds(3))
    burst = nil
  }

  /// The wall closes round your door, and there's the map.
  private func build(_ size: CGSize) {
    order.isMapUp = true
    way = Tick.spread(Road.points.map(lens.point))
    let door = lens.point(Road.home), pin = CGPoint(x: door.x, y: door.y - 30)
    withAnimation { isSigned = false }
    if still {
      order.isOnMap = true
      order.isWallUp = false
      withAnimation(.easeOut(duration: 0.25)) {
        isWall = false
        isSheetUp = true
      }
      return
    }
    heart = pin
    flood = hypot(max(pin.x, size.width - pin.x), max(pin.y, size.height - pin.y)) + 4
    let close = Animation.timingCurve(0.45, 0, 0.12, 1, duration: ${c.n("close")})
    withAnimation(close) { road = 1 }
    withAnimation(close) { flood = 22 } completion: {
      order.isOnMap = true
      Haptic.bump(0.7)
      Task {
        // Long enough for the map to have drawn the road itself.
        try? await Task.sleep(for: .seconds(0.12))
        isWall = false
      }
    }
    withAnimation(.spring(response: 0.62, dampingFraction: 0.88).delay(0.22)) { isSheetUp = true }
    Task {
      try? await Task.sleep(for: .seconds(0.3))
      order.isWallUp = false
    }
  }
}

/// The tick, and how it turns into a road.
nonisolated enum Tick {
  static let y: CGFloat = 278
  static let count = 160

  /// From the top of the long stroke back to the start of the short one, which is the way the rider will come.
  static func points(_ width: CGFloat) -> [CGPoint] {
    let x = width / 2
    return spread([CGPoint(x: x + 90, y: y - 59), CGPoint(x: x - 23, y: y + 69), CGPoint(x: x - 80, y: y + 14)])
  }

  /// The same line, as evenly spaced points. Corners stay sharp.
  static func spread(_ line: [CGPoint]) -> [CGPoint] {
    guard line.count > 1 else { return [] }
    var along: [CGFloat] = [0]
    for (a, b) in zip(line, line.dropFirst()) { along.append(along[along.count - 1] + hypot(b.x - a.x, b.y - a.y)) }
    let all = max(along[along.count - 1], 0.01)
    var i = 0
    return (0..<count).map { n in
      let d = all * CGFloat(n) / CGFloat(count - 1)
      while i < line.count - 2, along[i + 1] < d { i += 1 }
      let t = (d - along[i]) / max(along[i + 1] - along[i], 0.001)
      return CGPoint(x: mix(line[i].x, line[i + 1].x, t), y: mix(line[i].y, line[i + 1].y, t))
    }
  }
}

private struct TickRoad: View, Animatable {
  let tick: [CGPoint]
  let way: [CGPoint]
  /// How much of the tick's been drawn.
  var drawn: CGFloat
  /// 0 a tick, 1 a road.
  var t: CGFloat

  var animatableData: AnimatablePair<CGFloat, CGFloat> {
    get { AnimatablePair(drawn, t) }
    set { (drawn, t) = (newValue.first, newValue.second) }
  }

  var body: some View {
    Canvas { context, _ in
      guard drawn > 0.001 else { return }
      let line = path, thin = smooth(t * 1.5)
      let deep = max(1 - Double(t) * 4, 0)
      if deep > 0 {
        for i in 1..<9 {
          var here = context
          here.opacity = deep
          here.translateBy(x: 0.65 * CGFloat(i), y: 1.05 * CGFloat(i))
          here.stroke(line, with: .color(Color(hex: 0x053A20)), style: pen(34))
        }
      }
      context.stroke(line, with: .color(.white), style: pen(mix(34, MapGuide.OrderLine.edge, thin)))
      if t > 0.02 {
        context.stroke(line, with: .color(Brand.red), style: pen(mix(0, MapGuide.OrderLine.width, thin)))
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private var path: Path {
    let to = way.count == tick.count ? way : tick
    var path = Path()
    path.addLines(zip(tick, to).map { CGPoint(x: mix($0.x, $1.x, t), y: mix($0.y, $1.y, t)) })
    return drawn >= 1 ? path : path.trimmedPath(from: 1 - drawn, to: 1)
  }

  private func pen(_ width: CGFloat) -> StrokeStyle { StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round) }
}
`.trim();

export const location = (c: CodeCtx) => String.raw`
import SwiftUI

/// What "share" turns into: a button, then a card where you choose how long, then a message.
/// It's one thing the whole way, so you can see where it went.
struct ShareSurface: View, Animatable {
  let model: HomeModel
  let picture: MapPicture
  let isUp: Bool
  /// 0 it's the button, 1 it's the card.
  var open: CGFloat
  /// 0 it's the card, 1 it's a message.
  var sent: CGFloat
  /// Where the button is.
  let button: CGRect
  let screen: CGSize
  /// Where the bottom of the message ends up.
  let floor: CGFloat
  @Binding var cardHeight: CGFloat
  let close: () -> Void
  let send: () -> Void

  @State private var controls: CGFloat = 320
  @State private var footer: CGFloat = 120
  @State private var pulled: CGFloat = 0

  var animatableData: AnimatablePair<CGFloat, CGFloat> {
    get { AnimatablePair(open, sent) }
    set {
      open = newValue.first
      sent = newValue.second
    }
  }

  /// Smaller when the words need the room.
  private var mapHeight: CGFloat { (screen.height - controls - 78).clamped(to: 120...236) }
  @Environment(\.accessibilityReduceMotion) private var still
  static let radius: CGFloat = 46

  var body: some View {
    // It fades in and out where it is, rather than going anywhere.
    let open = still ? (self.open > 0 ? 1 : 0) : self.open
    let sent = still ? (self.sent > 0.5 ? 1 : 0) : self.sent
    let fade = still ? Double(self.open * abs(1 - 2 * self.sent)) : 1
    let tall = mapHeight + controls
    let card = CGRect(x: 8, y: screen.height - 8 - tall + pulled, width: screen.width - 16, height: tall)
    let message = CGRect(x: screen.width - Chat.margin - TripBubble.width, y: floor - TripBubble.map - footer, width: TripBubble.width, height: TripBubble.map + footer)
    let frame = button.mixed(with: card, open).mixed(with: message, sent)
    let map = max(mix(mix(button.height * 0.5, mapHeight, open), TripBubble.map, sent), 0)
    let radius = mix(mix(button.height / 2, Self.radius, open), TripBubble.radius, sent)
    let shown = smooth((open - 0.12) / 0.5)

    ZStack(alignment: .top) {
      if isUp {
        TripMap(model: model, picture: picture, drawn: smooth((open - 0.45) / 0.55))
          .blur(radius: model.isAllowed ? 0 : 9)
          .overlay {
            if !model.isAllowed {
              Image(systemName: "location.slash.fill")
                .font(.system(size: 26, weight: .semibold))
                .foregroundStyle(Chat.ink)
                .frame(width: 68, height: 68)
                .background(Chat.card, in: .circle)
                .shadow(color: .black.opacity(0.16), radius: 12, y: 4)
                .accessibilityHidden(true)
            }
          }
          .overlay(alignment: .topTrailing) {
            RoundButton(symbol: "xmark", label: "Close", action: close)
              .padding(12)
              .opacity(smooth((open - 0.75) / 0.25) * (1 - smooth(sent * 4)))
          }
          .frame(width: max(frame.width, 1), height: map)
          .contentShape(.rect)
          .gesture(pull)
          .opacity(shown)
          .transition(.identity)
      }

      ShareControls(model: model, send: send)
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .frame(width: card.width)
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { controls = $0 }
        .scaleEffect(frame.width / card.width, anchor: .top)
        .offset(y: map)
        .opacity(smooth((open - 0.4) / 0.5) * (1 - smooth(sent * 3.2)))

      TripFooter(model: model, stop: {})
        .frame(width: TripBubble.width)
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { footer = $0 }
        .scaleEffect(frame.width / TripBubble.width, anchor: .top)
        .offset(y: map)
        .opacity(smooth((sent - 0.4) / 0.45))
        .allowsHitTesting(false)
        .accessibilityHidden(true)

      ShareLabel()
        .frame(width: button.width, height: button.height)
        .opacity(1 - smooth(open * 3.5))
        .accessibilityHidden(true)
    }
    .frame(width: max(frame.width, 1), height: max(frame.height, 1), alignment: .top)
    .background {
      ZStack {
        Chat.card
        Chat.mine.opacity(smooth(sent * 1.6))
      }
    }
    .clipShape(.rect(cornerRadius: radius, style: .continuous))
    .background(Speech(radius: radius, tail: smooth((sent - 0.6) / 0.4), isMine: true).fill(sent > 0.5 ? Chat.mine : Chat.card))
    .shadow(color: .black.opacity(0.1 + 0.14 * Double(open * (1 - sent))), radius: mix(5, 30, open * (1 - sent)), y: mix(2, 12, open * (1 - sent)))
    .offset(x: frame.minX, y: frame.minY)
    .opacity(isUp ? fade : 0)
    .allowsHitTesting(isUp && sent == 0)
    .onChange(of: tall, initial: true) { cardHeight = tall }
    .accessibilityHidden(!isUp)
    .accessibilityAddTraits(isUp ? .isModal : [])
  }

  private var pull: some Gesture {
    DragGesture(minimumDistance: 8, coordinateSpace: .global)
      .onChanged { drag in
        let y = drag.translation.height
        pulled = y > 0 ? y : -12 * (1 - exp(y / 60))
      }
      .onEnded { drag in
        if drag.predictedEndTranslation.height > 180 {
          close()
          withAnimation(.surface) { pulled = 0 }
        } else {
          withAnimation(.flick) { pulled = 0 }
        }
      }
  }
}

// MARK: In the chat, which moves it

  private var spring: Animation { still ? .easeOut(duration: 0.25) : .spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}) }

  private func choose() {
    guard canShare else { return }
    isWriting = false
    Haptic.land()
    Haptic.prepare()
    open = 0
    sent = 0
    model.choose()
    withAnimation(spring) {
      open = 1
      isRaised = true
    }
  }

  private func close() {
    guard model.step == .choosing else { return }
    withAnimation(spring) {
      open = 0
      isRaised = false
    } completion: {
      if open == 0 { model.dismiss() }
    }
  }

  private func send() {
    guard model.isAllowed else {
      close()
      model.sendCab()
      return
    }
    Haptic.bump()
    withAnimation(still ? .easeOut(duration: 0.25) : .spring(response: ${c.n("response", { mul: 1.1 })}, dampingFraction: ${c.n("damping")})) {
      model.send()
      sent = 1
      isRaised = false
    } completion: {
      model.sent()
      open = 0
      sent = 0
    }
  }

// MARK: The ruler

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
`.trim();

export const rail = (c: CodeCtx) => String.raw`
import SwiftUI

/// Where you are, and where the train is. Asked on every frame.
extension RailModel {
  /// Quicker than you'd really walk, so it isn't a long wait.
  private static let pace = 9.5
  private static let braking = ${c.n("brake")}

  func you(at now: Date) -> Double {
    guard let leftAt else { return from }
    let t = (now.timeIntervalSince(leftAt) / (abs(to - from) / Self.pace + 0.8)).clamped(to: 0...1)
    return from + (to - from) * (t + (Double(smooth(t)) - t) * 0.6)
  }

  /// How many metres the train still has to come. Less than nothing once it's pulling out.
  func back(at now: Date) -> Double? {
    let t = now.timeIntervalSince(movedAt)
    switch train {
    case .away, .gone: return nil
    case .coming: return seen * pow(1 - (t / Self.braking).clamped(to: 0...1), 2)
    case .stopped: return 0
    case .leaving:
      // Faster and faster, then steady.
      let top = 6.5
      return t < top ? -1.2 * t * t : -1.2 * top * top - 2.4 * top * (t - top)
    }
  }

  /// Far enough back not to be seen yet.
  private var seen: Double { max(target - Coach.front + 60, 250) }

  private func comeIn(after seconds: Double) async throws {
    comesAt = .now.addingTimeInterval(seconds + Self.braking)
    try await wait(seconds)
    movedAt = .now
    joints = 0
    Haptic.bump(0.5)
    withAnimation(.surface) { train = .coming }
    // Every coach that goes by, until it stops.
    let began = Date.now
    while Date.now.timeIntervalSince(began) < Self.braking {
      try await Task.sleep(for: .milliseconds(12))
      feelItPass()
    }
    Haptic.success()
    goesAt = .now.addingTimeInterval(Double(Self.halt))
    withAnimation(.surface) { train = .stopped }
  }

  private func feelItPass() {
    let now = Date.now
    guard let back = back(at: now) else { return }
    let here = you(at: now)
    let passed = Coach.train.count(where: { Coach.start($0.id) + back < here })
    if passed != joints {
      joints = passed
      let t = now.timeIntervalSince(movedAt) / Self.braking
      Haptic.bump(0.35 + 0.5 * (1 - t))
    }
  }
}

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

// MARK: Looking around

  private var drag: some Gesture {
    DragGesture(minimumDistance: 6)
      .onChanged { value in
        let start = held ?? pan
        if held == nil {
          held = start
          hold()
        }
        pan = kept(start - value.translation.width / CoachArt.scale)
      }
      .onEnded { value in
        let start = held ?? pan
        held = nil
        withAnimation(.smooth(duration: 0.7)) { pan = kept(start - value.predictedEndTranslation.width / CoachArt.scale) }
        letGo()
      }
  }

  /// Doesn't run off either end of the platform.
  private func kept(_ pan: Double) -> Double {
    let you = model.you(at: .now)
    return (you + pan).clamped(to: 18...560) - you
  }

  private func hold() {
    backSoon?.cancel()
    if !isLoose { withAnimation(.swap) { isLoose = true } }
  }

  /// Comes back to you by itself.
  private func letGo() {
    guard !model.isLost else { return }
    backSoon?.cancel()
    backSoon = Task {
      try? await Task.sleep(for: .seconds(2.6))
      guard !Task.isCancelled else { return }
      comeBack()
    }
  }

  private func comeBack() {
    guard !model.isLost, held == nil else { return }
    backSoon?.cancel()
    withAnimation(.swap) { isLoose = false }
    // A little further the way you're going.
    let ahead = model.isWalking ? (model.target < model.you(at: .now) ? -${c.n("lead")} : ${c.n("lead")}) : 0
    withAnimation(still ? nil : .spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})) { pan = ahead }
  }
`.trim();

export const rides = (c: CodeCtx) => String.raw`
import SwiftUI

extension Animation {
  /// Stays with a finger.
  static let follow = Animation.interactiveSpring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})
  /// A bar turning into a trip.
  static let surface = Animation.spring(response: ${c.n("turn")}, dampingFraction: 0.86)
}

/// Every time you could leave, as tall as it costs. Run a finger along it.
struct FareBars: View {
  let model: RideModel
  let space: Namespace.ID
  @State private var finger: CGFloat?

  private let tall: CGFloat = 116
  private let top: CGFloat = 22
  private let foot: CGFloat = 30

  var body: some View {
    GeometryReader { geometry in
      let step = geometry.size.width / CGFloat(model.slots.count)

      ZStack(alignment: .topLeading) {
        RoundedRectangle(cornerRadius: 11, style: .continuous)
          .fill(RideColor.column)
          .frame(width: step, height: top + tall + foot)
          .offset(x: columnX(step))
          .animation(.follow, value: columnX(step))

        HStack(alignment: .bottom, spacing: 0) {
          ForEach(model.slots) { slot in
            bar(slot).frame(width: step)
          }
        }
        .frame(height: tall, alignment: .bottom)
        .offset(y: top)

        deadline(step)

        ForEach(model.slots) { slot in
          label(slot)
            .position(x: step * (CGFloat(slot.id) + 0.5), y: top + tall + foot / 2 + 1)
        }
      }
      .contentShape(.rect)
      .gesture(scrub(step))
      .onAppear { Haptic.prepare() }
    }
    .frame(height: top + tall + foot)
    .opacity(model.online ? 1 : 0.5)
    .accessibilityElement()
    .accessibilityLabel("Pickup time")
    .accessibilityValue(spoken)
    .accessibilityAdjustableAction { direction in
      let next = model.chosen + (direction == .increment ? 1 : -1)
      if model.slots.indices.contains(next) { model.choose(next) }
    }
  }

  // MARK: One bar

  private func bar(_ slot: Slot) -> some View {
    let picked = slot.id == model.chosen
    let late = slot.id >= model.firstLate
    let height = model.height(of: model.fare(slot)) * tall
    let saved = picked && !slot.full ? max(0, model.height(of: model.saving) * tall) : 0

    return VStack(spacing: 2) {
      // What you don't pay, stacked on what you do.
      RoundedRectangle(cornerRadius: 5, style: .continuous)
        .fill(RideColor.saved)
        .frame(height: max(0, saved - 2))
        .opacity(saved > 2 ? 1 : 0)

      ZStack {
        if slot.full {
          RoundedRectangle(cornerRadius: 6, style: .continuous)
            .strokeBorder(picked ? RideColor.ink : RideColor.bar, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
        } else {
          RoundedRectangle(cornerRadius: 6, style: .continuous)
            .fill(fill(picked: picked, late: late))
            .overlay {
              Hatch()
                .stroke(RideColor.bar, lineWidth: 1.75)
                .clipShape(.rect(cornerRadius: 6, style: .continuous))
                .opacity(late && !picked ? 1 : 0)
            }
        }
      }
      .matchedGeometryEffect(id: picked ? "ride" : "time \(slot.id)", in: space)
      .frame(height: height)
    }
    .frame(width: 22)
    .animation(.follow, value: model.chosen)
  }

  private func fill(picked: Bool, late: Bool) -> Color {
    if picked { return late ? RideColor.bad : RideColor.ink }
    return late ? RideColor.soft : RideColor.bar
  }

  // MARK: Under and over

  private func label(_ slot: Slot) -> some View {
    let picked = slot.id == model.chosen
    let crowded = abs(slot.id - model.chosen) == 1
    return Text(slot.id == 0 ? "Now" : slot.pickup.digits)
      .font(.caption.weight(picked ? .semibold : .regular))
      .monospacedDigit()
      .foregroundStyle(picked ? RideColor.ink : RideColor.quiet)
      .fixedSize()
      .opacity(picked || (slot.id.isMultiple(of: 2) && !crowded) ? 1 : 0)
      .animation(.swap, value: model.chosen)
      .dynamicTypeSize(...DynamicTypeSize.large)
  }

  /// Leave after this line and you miss bag drop.
  private func deadline(_ step: CGFloat) -> some View {
    let shown = model.firstLate < model.slots.count
    return VStack(spacing: 3) {
      Image(systemName: "suitcase.rolling.fill")
        .font(.system(size: 12))
        .frame(height: 15)
      UnevenRoundedRectangle(topLeadingRadius: 1, bottomLeadingRadius: 1, bottomTrailingRadius: 1, topTrailingRadius: 1)
        .frame(width: 1.5)
    }
    .foregroundStyle(RideColor.ink)
    .frame(width: 20, height: top + tall)
    .offset(x: step * CGFloat(model.firstLate) - 10)
    .opacity(shown && model.firstLate > 0 ? 1 : 0)
  }

  // MARK: Running a finger along it

  private func scrub(_ step: CGFloat) -> some Gesture {
    DragGesture(minimumDistance: 0)
      .onChanged { drag in
        guard model.online else { return }
        finger = drag.location.x
        model.choose(Int((drag.location.x / step).rounded(.down)).clamped(to: 0...(model.slots.count - 1)))
      }
      .onEnded { _ in finger = nil }
  }

  /// The column sits on the chosen time and leans a little towards the finger.
  private func columnX(_ step: CGFloat) -> CGFloat {
    let home = step * CGFloat(model.chosen)
    guard let finger else { return home }
    let lean = (finger - home - step / 2) * 0.22
    return home + lean.clamped(to: -step * 0.3...step * 0.3)
  }

  private var spoken: String {
    let slot = model.slot
    if slot.full { return "\(slot.pickup.clock), full" }
    let late = slot.id >= model.firstLate ? ", too late for bag drop" : ""
    return "\(slot.pickup.clock), \(model.fare(slot).rupees), there by \(slot.arrival.clock)\(late)"
  }
}

// MARK: Once it’s booked

  private var trip: some View {
    HStack(alignment: .top, spacing: 12) {
      VStack(spacing: 5) {
        Circle().fill(RideColor.ink).frame(width: 10, height: 10).arrives(after: 0.22)
        RoundedRectangle(cornerRadius: 1.5, style: .continuous)
          .fill(RideColor.ink)
          .matchedGeometryEffect(id: "ride", in: space)
          .frame(width: 3)
        RoundedRectangle(cornerRadius: 2).fill(RideColor.ink).frame(width: 10, height: 10).arrives(after: 0.22)
      }
      .frame(width: RideColumn.icons)
      .padding(.vertical, 6)

      VStack(alignment: .leading, spacing: 18) {
        stop(model.slot.pickup.clock, "5th Block, Koramangala", "Outside Jyoti Nivas College")
        stop(model.slot.arrival.clock, "Terminal 2, Departures", beforeBags)
      }
      .arrives(after: 0.16)
    }
    .fixedSize(horizontal: false, vertical: true)
  }
`.trim();

export const gold = (c: CodeCtx) => String.raw`
import SwiftUI

/// One purchase, and the layer it left in the bar. GST is paid on top of the metal, so it buys no gold.
struct Purchase: Identifiable, Equatable {
  let id = UUID()
  var date: Date, rupees: Int, price: Double
  var grams: Double { Double(rupees) / (1 + Gold.gst) / price }
}

@Observable
final class Gold {
  static let gst = 0.03
  private(set) var purchases: [Purchase]
  private(set) var step: Step = .resting
  private(set) var amount = 0
  let stage = StageEngine()

  var grams: Double { purchases.reduce(0) { $0 + $1.grams } }
  var adding: Double { Double(amount) / (1 + Self.gst) / price }
  /// What it takes to fill the bar, GST in.
  var toFill: Int { Int(((1 - grams) * price * (1 + Self.gst)).rounded(.up)) }
  /// How full the mould is drawn, melt included. Declined gold has already drained.
  var level: Double { step == .declined ? grams : min(1, grams + adding) }

  func choose(_ rupees: Int) {
    amount = max(0, min(rupees, toFill))
    step = amount == 0 ? .resting : .pouring
    stage.pour(to: Float(level))          // molten: not yours yet
  }

  func pay() {
    step = .paying
    stage.wait()                          // the room drops; the melt is all there is to look at
    work = Task {
      switch await bank.pay(amount) {
      case .declined: step = .declined; stage.drain(to: Float(grams))   // what you owned never moves
      case .pending: step = .pending; stage.simmer()                    // stays molten until the bank says
      case .paid: settle()
      }
    }
  }

  private func settle() {
    let before = grams, full = amount >= toFill
    purchases.append(Purchase(date: .now, rupees: amount, price: price))
    stage.set(tops: tops, from: before, to: min(1, grams))             // it cools, and it's yours
    step = .set; amount = 0
    guard full else { return }
    work = Task {
      try? await Task.sleep(for: .seconds(1.75))
      stage.strike()                      // the hallmark goes in with one blow
      try? await Task.sleep(for: .seconds(0.78))
      step = .finished
    }
  }
}

/// The physical side: gold falls, fills, slops, sets and is struck. Nothing here redraws SwiftUI.
final class StageEngine: NSObject, MTKViewDelegate {
  func set(tops: [Float], from: Double, to: Double) {
    aim = Float(to)
    count = (from, to, CACurrentMediaTime() + 0.25)
    move(\.lamp, to: 1, over: 0.9)
    // Heat leaves from the walls inwards; the shader reads it.
    move(\.heat, to: 0, over: reduceMotion ? 0.5 : ${c.n("cool")}, curve: Self.out) { [self] in
      state.solid = Float(to); state.level = Float(to)
      state.setLayers(tops)
    }
  }

  func strike() {
    move(\.lamp, to: 0.16, over: 0.16, curve: Self.out)
    move(\.strike, to: 1, over: 0.07, curve: Self.out, after: 0.14) { [self] in
      state.flash = 1; move(\.flash, to: 0, over: 0.7, curve: Self.out)
    }
    move(\.lift, to: 1, over: 0.95, curve: Self.back, after: 0.46)
    move(\.spin, to: 2 * .pi - 0.30, over: 2.1, curve: { 1 - pow(1 - $0, 4) }, after: 0.52)
  }

  private func advance(_ dt: Float) {
    // The stream: on while the melt is short of where it should be. It falls; gravity has its own curve.
    let surface = -0.66 + 1.96 * state.level
    let wants = aim > state.level + 0.0035 && state.heat > 0.5
    if wants, !isFalling { isFalling = true; state.tail = 2.75; state.head = 2.75; fall = 3.5 }
    if isFalling {
      if state.head > surface { fall += 26 * dt; state.head = max(surface, state.head - fall * dt) }
      else if !wants { tailFall += 26 * dt; state.tail -= tailFall * dt }
      if state.tail <= state.head { isFalling = false }
    }
    // Filling follows the finger, with a little weight; draining runs out faster.
    let filling = aim > state.level
    let k: Float = filling ? ${c.k()} : 70, c: Float = filling ? ${c.c()} : 17
    speed += ((aim - state.level) * k - speed * c) * dt
    state.level = max(0, min(1, state.level + speed * dt))

    // The surface tips against the hand and settles.
    sloshSpeed += (-state.slosh * 90 - sloshSpeed * 4.2 + speed * 46 * sin(clock * 9) - lean.x * 5) * dt
    state.slosh += sloshSpeed * dt
  }
}
`;
