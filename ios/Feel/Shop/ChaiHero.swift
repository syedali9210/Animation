import SwiftUI

/// Chai time. Drag the biscuit into the glass: long enough and it's perfect, too long and you lose it.
struct ChaiHero: View {
  let model: ShopModel
  let width: CGFloat

  private enum Mood { case resting, held, soaking, ready, weak, broken }

  @State private var mood = Mood.resting
  @State private var at: CGPoint
  @State private var grip: CGSize?
  @State private var isInside = false
  /// How much of it has gone soft, from the bottom up.
  @State private var wet: CGFloat = 0
  @State private var soaked = 0.0
  @State private var soaking: Task<Void, Never>?
  @State private var sunk = false
  @State private var hops = 0
  /// It came out perfect, and it's still in your hand.
  @State private var isDone = false

  private static let sign = Sign([.init("DUNK", 70, .wide), .init("O'CLOCK", 52)], gap: 7, lean: -4)

  init(model: ShopModel, width: CGFloat) {
    self.model = model
    self.width = width
    _at = State(initialValue: CGPoint(x: -80, y: 178))
  }

  // Everything below is measured from the photo of the glass.
  private var glass: CGRect { CGRect(x: width - 150, y: 30, width: 128, height: 199) }
  private var tea: CGPoint { CGPoint(x: glass.minX + glass.width * 0.494, y: glass.minY + glass.height * 0.214) }
  private var rim: CGFloat { glass.minY + glass.height * 0.04 }
  private var rest: CGPoint { CGPoint(x: glass.minX - 46, y: 186) }
  private let biscuit = CGSize(width: 88, height: 61)

  var body: some View {
    ZStack(alignment: .topLeading) {
      Rays(color: World.chai.look.ray.opacity(0.6))
        .position(x: tea.x, y: tea.y)
        .frame(height: Hero.height)
        .clipShape(Sag())

      Slab(sign: Self.sign, faces: [0xFFE9BE, 0xFFC24A], edge: 0x04261E, near: 0x053A2E, far: 0x03251D, drop: 230, depth: 0.12, wait: 0.35)
        .frame(width: Self.sign.size.width + 60, height: Self.sign.size.height + 270, alignment: .topLeading)
        .offset(x: -10, y: 0)

      Text(line)
        .anek(16, .semibold)
        .foregroundStyle(.white)
        .contentTransition(.opacity)
        .animation(.swap, value: line)
        .fixedSize(horizontal: false, vertical: true)
        .frame(width: 190, alignment: .leading)
        .offset(x: 22, y: 124)
        .arrives(after: 0.7)

      ZStack(alignment: .topLeading) {
        Image("chai")
          .resizable()
          .frame(width: glass.width, height: glass.height)
          .shadow(color: .black.opacity(0.35), radius: 12, y: 8)
          .position(x: glass.midX, y: glass.midY)
          .modifier(DropIn(wait: 0.12, from: -160))

        SteamView(strength: 0.85)
          .frame(width: 130, height: 150)
          .position(x: tea.x, y: tea.y - 62)
          .arrives(after: 0.6)

        Ripples(isOn: isInside && tip > tea.y)
          .frame(width: 84, height: 24)
          .position(x: at.x, y: tea.y)

        if sunk {
          Sinking(size: biscuit, part: wet)
            .position(x: at.x, y: at.y)
            .mask(alignment: .top) { underwater }
        }

        dunker
          .mask(alignment: .top) { underwater }

        if isInside {
          // The near side of the glass passes in front of whatever's in it.
          Image("chai")
            .resizable()
            .frame(width: glass.width, height: glass.height)
            .mask { NearRim().stroke(lineWidth: 9) }
            .position(x: glass.midX, y: glass.midY)
            .allowsHitTesting(false)
        }
      }
    }
    .frame(width: width, height: Hero.height, alignment: .topLeading)
    .task {
      try? await Task.sleep(for: .seconds(0.6))
      arrive()
      // Until someone tries it, it hops now and then.
      while !Task.isCancelled {
        try? await Task.sleep(for: .seconds(3.4))
        if mood == .resting, model.dunk == .waiting { hops += 1 }
      }
    }
    .onDisappear { soaking?.cancel() }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Dunk o'clock. \(line)")
    .accessibilityAction(named: "Dunk the biscuit") { finish(true) }
  }

  private var line: String {
    switch mood {
    case .soaking: "Hold it there"
    case .ready: "Now, pull it out"
    case .weak: "Quick, it's going"
    case .broken: "Lost it. Have another"
    case .resting, .held:
      switch model.dunk {
      case .waiting: soaked > 0 ? "Too quick, give it a second" : "Dunk the biscuit,\nget ₹10 off your chai"
      case .perfect: "Perfect dunk.\n₹10 off your chai"
      case .lost: "Dunk the biscuit,\nget ₹10 off your chai"
      }
    }
  }

  // The biscuit

  /// Standing up over the glass, lying down next to it.
  private var turn: Double {
    let away = max(abs(at.x - tea.x) - 26, 0)
    return Double(mix(84, -14, smooth(away / 80)))
  }

  private var tip: CGFloat { at.y + abs(CGFloat(sin(turn * .pi / 180))) * biscuit.width * 0.46 }

  private var dunker: some View {
    ZStack {
      Image("biscuit").resizable()
      Image("biscuit").resizable()
        .colorMultiply(Color(hex: 0xA9683A))
        .mask(alignment: .trailing) {
          LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.2)], startPoint: .leading, endPoint: .trailing)
            .frame(width: biscuit.width * wet)
        }
    }
    .frame(width: biscuit.width, height: biscuit.height)
    .mask(alignment: .leading) { if mood == .broken { Snapped().frame(width: biscuit.width * (1 - wet)) } else { Rectangle() } }
    .contentShape(.rect.inset(by: -12))
    .shadow(color: .black.opacity(isInside ? 0 : 0.3), radius: 6, y: grip == nil ? 4 : 12)
    .scaleEffect(grip == nil ? 1 : 1.06)
    .rotationEffect(.degrees(turn))
    .rotationEffect(.degrees(mood == .weak ? 3 : 0))
    .animation(mood == .weak ? .linear(duration: 0.06).repeatForever() : .default, value: mood == .weak)
    .keyframeAnimator(initialValue: Hop(), trigger: hops) { view, hop in
      view.rotationEffect(.degrees(hop.turn)).offset(x: hop.x, y: hop.y)
    } keyframes: { _ in
      KeyframeTrack(\.y) {
        CubicKeyframe(-16, duration: 0.2)
        CubicKeyframe(0, duration: 0.18)
        CubicKeyframe(-10, duration: 0.16)
        SpringKeyframe(0, duration: 0.4, spring: .bouncy)
      }
      KeyframeTrack(\.turn) {
        CubicKeyframe(14, duration: 0.2)
        CubicKeyframe(-4, duration: 0.18)
        CubicKeyframe(8, duration: 0.16)
        SpringKeyframe(0, duration: 0.4, spring: .bouncy)
      }
    }
    .position(at)
    .gesture(Grab(in: .named("shop"), moved: drag) { drop() })
    .allowsHitTesting(mood != .broken)
  }

  private struct Hop {
    var x: CGFloat = 0
    var y: CGFloat = 0
    var turn = 0.0
  }

  /// Nothing below the surface of the chai can be seen.
  private var underwater: some View {
    Rectangle()
      .frame(width: 2000, height: isInside ? 600 + tea.y + 5 : 2000)
      .offset(y: -600)
  }

  private func arrive() {
    mood = .resting
    soaked = model.dunk == .waiting ? soaked : 0
    wet = 0
    sunk = false
    isInside = false
    at = CGPoint(x: -70, y: rest.y)
    withAnimation(.spring(response: 0.6, dampingFraction: 0.72)) { at = rest }
  }

  private func drag(_ finger: CGPoint, _ isFirst: Bool) {
    if isFirst {
      grip = CGSize(width: at.x - finger.x, height: at.y - finger.y)
      mood = .held
      isDone = false
      Haptic.tick()
    }
    guard mood != .broken, let grip else { return }
    var to = CGPoint(x: finger.x + grip.width, y: finger.y + grip.height)
    let wasAbove = tip <= rim + 26

    if isInside {
      to.x = to.x.clamped(to: tea.x - 24...tea.x + 24)
      to.y = min(to.y, tea.y + 10)
    }
    withAnimation(.follow) { at = to }

    let isOver = abs(to.x - tea.x) < 46
    if !isInside, isOver, tip > rim + 10 {
      isInside = true
      // Brought in from the side, it hops over the rim and straight in.
      if !wasAbove {
        to = CGPoint(x: to.x.clamped(to: tea.x - 24...tea.x + 24), y: tea.y + 10)
        self.grip = CGSize(width: to.x - finger.x, height: to.y - finger.y)
        withAnimation(.follow) { at = to }
      }
    }
    if isInside, tip < rim { isInside = false }
    if isInside, tip > tea.y + 5 { soak() } else { lift() }
  }

  private func soak() {
    guard soaking == nil, !isDone else { return }
    mood = .soaking
    Haptic.land()
    let start = Date.now
    soaking = Task {
      var lastTick = 0.0
      while !Task.isCancelled {
        let t = Date.now.timeIntervalSince(start)
        soaked = t
        wet = min(0.34 + CGFloat(t) * 0.09, 0.58)
        if t > 2.7 {
          snap()
          return
        }
        if t > 1.9 {
          mood = .weak
          if t - lastTick > 0.14 {
            lastTick = t
            Haptic.edge(0.4)
          }
        } else if t > 0.9, mood != .ready {
          mood = .ready
          Haptic.bump(0.7)
        }
        try? await Task.sleep(for: .milliseconds(16))
      }
    }
  }

  private func lift() {
    guard soaking != nil else { return }
    soaking?.cancel()
    soaking = nil
    finish(soaked > 0.9)
    if mood != .broken { mood = .held }
  }

  private func finish(_ isPerfect: Bool) {
    guard isPerfect else { return }
    isDone = true
    guard model.dunk != .perfect else { return }
    Haptic.success()
    withAnimation(.surface) { model.dunk = .perfect }
  }

  private func snap() {
    soaking = nil
    mood = .broken
    sunk = true
    Haptic.failure()
    if model.dunk == .waiting { model.dunk = .lost }
    Task {
      try? await Task.sleep(for: .seconds(0.5))
      drop()
    }
  }

  private func drop() {
    grip = nil
    if mood == .broken {
      // What's left falls away, and another one comes out of the packet.
      withAnimation(.easeIn(duration: 0.32)) { at = CGPoint(x: at.x - 40, y: 420) }
      Task {
        try? await Task.sleep(for: .seconds(0.9))
        arrive()
      }
      return
    }
    soaking?.cancel()
    soaking = nil
    if isInside {
      if soaked > 0.9 { finish(true) }
      // Out the way it came in.
      withAnimation(.spring(response: 0.3, dampingFraction: 0.9)) { at = CGPoint(x: tea.x, y: rim - 60) } completion: { home() }
    } else {
      home()
    }
  }

  private func home() {
    guard grip == nil else { return }
    isInside = false
    mood = .resting
    withAnimation(.spring(response: 0.5, dampingFraction: 0.74)) { at = rest }
    Task {
      try? await Task.sleep(for: .seconds(1.6))
      guard mood == .resting else { return }
      withAnimation(.easeOut(duration: 0.5)) { wet = 0 }
    }
  }
}

/// The half that didn't make it.
private struct Sinking: View {
  let size: CGSize
  let part: CGFloat
  @State private var isGone = false

  var body: some View {
    Image("biscuit").resizable()
      .colorMultiply(Color(hex: 0x8F4F22))
      .frame(width: size.width, height: size.height)
      .mask(alignment: .trailing) { Rectangle().frame(width: size.width * part) }
      .rotationEffect(.degrees(isGone ? 110 : 84))
      .offset(y: isGone ? 60 : 0)
      .onAppear { withAnimation(.easeIn(duration: 0.7)) { isGone = true } }
  }
}

/// A broken edge.
private nonisolated struct Snapped: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.move(to: .zero)
    let teeth = 6
    for i in 0...teeth {
      let y = rect.height * CGFloat(i) / CGFloat(teeth)
      path.addLine(to: CGPoint(x: rect.maxX - (i.isMultiple(of: 2) ? 7 : 0), y: y))
    }
    path.addLine(to: CGPoint(x: 0, y: rect.maxY))
    path.closeSubpath()
    return path
  }
}

/// The half of the glass's rim that's nearer to you.
private nonisolated struct NearRim: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    let c = CGPoint(x: rect.minX + rect.width * 0.503, y: rect.minY + rect.height * 0.098)
    let rx = rect.width * 0.468, ry = rect.height * 0.084
    for i in 0...24 {
      let a = Double(i) / 24 * .pi
      let p = CGPoint(x: c.x + cos(a) * rx, y: c.y + sin(a) * ry)
      if i == 0 { path.move(to: p) } else { path.addLine(to: p) }
    }
    return path
  }
}

private struct Ripples: View {
  let isOn: Bool

  var body: some View {
    TimelineView(.animation(paused: !isOn)) { time in
      let t = time.date.timeIntervalSinceReferenceDate
      Canvas { context, size in
        guard isOn else { return }
        for i in 0..<2 {
          let u = (t * 0.9 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1)
          let w = size.width * (0.5 + 0.5 * u), h = size.height * (0.5 + 0.5 * u)
          let ring = Path(ellipseIn: CGRect(x: (size.width - w) / 2, y: (size.height - h) / 2, width: w, height: h))
          context.stroke(ring, with: .color(.white.opacity(0.5 * (1 - u))), lineWidth: 1.5)
        }
      }
    }
    .allowsHitTesting(false)
  }
}
