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

  var body: some View {
    GeometryReader { geo in
      let size = geo.size, tick = Tick.points(size.width)
      let middle = CGPoint(x: size.width / 2, y: Tick.y)
      ZStack(alignment: .topLeading) {
        if order.isRaining, isSheetUp {
          MapRain().transition(.opacity)
        }

        if isWall {
          wall(size)
            .clipShape(Bloom(center: heart, radius: flood))

          if let burst { Feast(started: burst, pictures: pictures, from: middle, isFront: false) }

          TickRoad(tick: tick, way: way, drawn: drawn, t: road)
            .keyframeAnimator(initialValue: 1.0, trigger: punch) { view, k in
              view.scaleEffect(k, anchor: UnitPoint(x: 0.5, y: middle.y / size.height))
            } keyframes: { _ in
              KeyframeTrack {
                CubicKeyframe(1.16, duration: 0.1)
                SpringKeyframe(1, duration: 0.55, spring: .bouncy)
              }
            }
        }

        if isSigned {
          sign(size.width)
            .transition(.asymmetric(insertion: .identity, removal: .opacity.combined(with: .offset(y: 24)).animation(.easeIn(duration: 0.16))))
        }

        if let burst { Feast(started: burst, pictures: pictures, from: middle, isFront: true) }

        // Only while there's something to tap past, so the map can be moved afterwards.
        if isSigned { Color.clear.contentShape(.rect).onTapGesture { skip() }.accessibilityHidden(true) }

        VStack(spacing: 0) {
          Spacer(minLength: 0)
          if isLoose, isSheetUp {
            RoundButton(symbol: "location.fill", label: "Back to Ravi") { isLoose = false }
              .frame(maxWidth: .infinity, alignment: .trailing)
              .padding(.trailing, 16)
              .padding(.bottom, 14)
              .transition(.scale(scale: 0.6).combined(with: .opacity))
          }
          OrderSheet(order: order, bottom: bottom, limit: size.height * 0.66, done: done)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { covered = $0 }
            .offset(y: isSheetUp ? 0 : covered + 60)
        }
        .animation(.flick, value: isLoose)

        ForEach(order.tosses) { toss in
          TossView(toss: toss) { order.land(toss) }
        }
      }
      .onAppear { order.kitchen = { lens.point(Road.shop) } }
      .task { await celebrate(size) }
      .onChange(of: order.isUnwinding) { if order.isUnwinding { Task { await unwind(size) } } }
      .onChange(of: order.phase) { if order.phase == .packing { build(size) } }
    }
  }

  private func wall(_ size: CGSize) -> some View {
    ZStack {
      Brand.deepGreen
      Rays(color: Color(hex: 0x128A4E), reach: 800)
        .position(x: size.width / 2, y: Tick.y)
    }
    .frame(width: size.width, height: size.height)
    .clipped()
    .contentShape(.rect)
  }

  private static let words = Sign([.init("ORDER", 78), .init("PLACED", 78)], slant: 0.14, gap: 9, lean: -4)

  private func sign(_ width: CGFloat) -> some View {
    VStack(spacing: 0) {
      Slab(sign: Self.words, faces: [0xFFD42A, 0xFFFFFF], edge: 0x053A20, near: 0x053A20, far: 0x0A6B3A, drop: 120, depth: 0.22)
        .frame(height: Self.words.size.height + 66, alignment: .top)
      VStack(spacing: -2) {
        Text(order.promise)
          .anek(27, .heavy, like: .title2)
          .monospacedDigit()
        Text(order.shop.place.line)
          .anek(17.5, .medium)
          .opacity(0.85)
      }
      .foregroundStyle(.white)
      .arrives(after: 0.4)
    }
    .frame(width: width)
    .padding(.top, Tick.y + 104)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Order placed. \(order.promise)")
  }

  // MARK: What happens when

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
    withAnimation(.timingCurve(0.55, 0.02, 0.35, 1, duration: 0.62)) { flood = 1200 }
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

  /// Someone who's seen it before can tap past it.
  private func skip() {
    guard order.phase == .placed, isSigned else { return }
    order.startPacking()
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
    let close = Animation.timingCurve(0.45, 0, 0.12, 1, duration: 0.9)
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

  private func unwind(_ size: CGSize) async {
    burst = nil
    isLoose = false
    withAnimation(.easeIn(duration: still ? 0.2 : 0.28)) { isSheetUp = false }
    guard !still else {
      try? await Task.sleep(for: .seconds(0.2))
      order.isOnMap = false
      order.isMapUp = false
      return order.unwound()
    }
    try? await Task.sleep(for: .seconds(0.2))
    way = Tick.spread(Road.points.map(lens.point))
    isWall = true
    order.isOnMap = false
    withAnimation(.timingCurve(0.6, 0, 0.4, 1, duration: 0.55)) {
      flood = 900
      road = 0
    }
    try? await Task.sleep(for: .seconds(0.24))
    order.isWallUp = true
    try? await Task.sleep(for: .seconds(0.36))
    order.isMapUp = false
    withAnimation(.timingCurve(0.5, 0, 0.5, 1, duration: 0.34)) { drawn = 0 }
    try? await Task.sleep(for: .seconds(0.24))
    heart = CGPoint(x: from.midX, y: from.midY)
    flood = 900
    withAnimation(.timingCurve(0.5, 0, 0.3, 1, duration: 0.5)) { flood = 28 } completion: { order.unwound() }
    try? await Task.sleep(for: .seconds(0.16))
    order.isWallUp = false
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

/// What you ordered, thrown in the air. Small ones go up behind the tick, big ones in front of it.
private struct Feast: View {
  let started: Date
  let pictures: [UIImage]
  let from: CGPoint
  let isFront: Bool

  private let count = 24

  var body: some View {
    TimelineView(.animation) { time in
      let t = time.date.timeIntervalSince(started)
      Canvas { context, _ in
        if !isFront { paper(context, t) }
        guard !pictures.isEmpty else { return }
        for i in 0..<count where i.isMultiple(of: 3) == isFront { toss(i, context, t) }
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func toss(_ i: Int, _ context: GraphicsContext, _ time: Double) {
    let a = hash(i, 31), b = hash(i, 32), c = hash(i, 33)
    let t = time - 0.14 * c
    guard t > 0 else { return }
    // Spread evenly from side to side, however many there are.
    let side = (Double(i) * 0.618).truncatingRemainder(dividingBy: 1) * 2 - 1
    let x = from.x + side * (34 + 205 * t)
    let y = from.y - (960 + 360 * b) * t + 0.5 * 1500 * t * t
    let size = (isFront ? 110 + 38 * c : 64 + 22 * c) * min(1, 0.3 + t * 5)
    var here = context
    here.translateBy(x: x, y: y)
    here.rotate(by: .radians((a - 0.5) * 1.2 + (b - 0.5) * 6 * t))
    here.draw(Image(uiImage: pictures[i % pictures.count]), in: CGRect(x: -size / 2, y: -size / 2, width: size, height: size))
  }

  private func paper(_ context: GraphicsContext, _ t: Double) {
    let colors: [Color] = [Brand.butter, .white, Brand.red, Color(hex: 0xFF8A1F)]
    for i in 0..<56 {
      let a = hash(i, 41), b = hash(i, 42), c = hash(i, 43)
      let angle = -Double.pi * (-0.08 + 1.16 * a), speed = 320 + 860 * b
      // Paper slows down in the air, then drifts.
      let drag = (1 - exp(-2.4 * t)) / 2.4
      let x = from.x + cos(angle) * speed * drag + sin(t * 5 + a * 9) * 8
      let y = from.y + sin(angle) * speed * drag + 165 * t * t
      var here = context
      here.translateBy(x: x, y: y)
      here.rotate(by: .radians(a * 6 + t * (b - 0.5) * 12))
      here.scaleBy(x: 1, y: cos(t * (6 + 8 * c) + a * 6))
      here.opacity = min(1, max(0, (3 - t) * 2))
      here.fill(Path(CGRect(x: -4.5, y: -6.5, width: 9, height: 13)), with: .color(colors[i % colors.count]))
    }
  }
}

/// Rain between you and the streets.
private struct MapRain: View {
  var body: some View {
    ZStack {
      Color(hex: 0x28435A).opacity(0.16)
      Rain(color: Color(light: 0x44617A, dark: 0xFFFFFF))
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}
