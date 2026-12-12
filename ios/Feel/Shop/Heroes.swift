import SwiftUI

/// The big picture at the top, one for each tab.
struct Hero: View {
  let model: ShopModel
  let wall: ShopWall
  let size: HeaderSize

  static let height: CGFloat = 238
  private static let above: CGFloat = 700
  @Environment(\.accessibilityReduceMotion) private var still

  /// It comes in with the paint, so it's never on the last tab's colour.
  private var arrival: AnyTransition {
    guard !still, let from = wall.coats.last?.from else { return .opacity.animation(.easeOut(duration: 0.25)) }
    let center = CGPoint(x: from.x, y: from.y - size.tall)
    return .modifier(active: Reveal(center: center, radius: 0), identity: Reveal(center: center, radius: 1250)).animation(.paint)
  }

  var body: some View {
    ZStack(alignment: .top) {
      if !model.isOpen {
        ShutHero(width: size.width)
      } else {
        Group {
          switch model.world {
          case .all: OfferHero(model: model, width: size.width)
          case .night: NightHero(width: size.width)
          case .sweet: SweetHero(width: size.width)
          case .chai: ChaiHero(model: model, width: size.width)
          }
        }
        .id(model.world)
        .transition(.asymmetric(insertion: arrival, removal: .opacity.combined(with: .offset(y: 14)).animation(.easeIn(duration: 0.16))))
      }
    }
    .frame(width: size.width, height: Self.height, alignment: .top)
    .background {
      WallPaint(wall: wall, color: \.body, origin: CGPoint(x: 0, y: size.tall - Self.above), isDim: !model.isOpen)
        .padding(.top, -Self.above)
        .clipShape(Below(Sag(), above: Self.above))
    }
    .overlay { if model.isRaining { Rain().clipShape(Sag()).allowsHitTesting(false) } }
    .dynamicTypeSize(...DynamicTypeSize.large)
  }
}

private struct Reveal: ViewModifier {
  let center: CGPoint
  let radius: CGFloat

  func body(content: Content) -> some View { content.clipShape(Bloom(center: center, radius: radius)) }
}

/// The same shape, with room above it for when you pull the page down.
private nonisolated struct Below<S: Shape>: Shape {
  let shape: S
  let above: CGFloat

  init(_ shape: S, above: CGFloat) {
    self.shape = shape
    self.above = above
  }

  func path(in rect: CGRect) -> Path {
    let full = CGRect(x: rect.minX, y: rect.minY - above, width: rect.width, height: rect.height + above)
    return shape.path(in: full)
  }
}

// MARK: Half price

struct OfferHero: View {
  let model: ShopModel
  let width: CGFloat

  private static let sign = Sign([.init("50% OFF", 74), .init("EVERYTHING", 47.5)], gap: 8, lean: -4)

  var body: some View {
    let mid = width / 2
    ZStack(alignment: .topLeading) {
      Rays(color: World.all.look.ray)
        .position(x: mid, y: 70)
        .mask {
          RadialGradient(colors: [.white, .white.opacity(0)], center: UnitPoint(x: 0.5, y: 0.34), startRadius: 30, endRadius: 330)
            .mask { LinearGradient(colors: [.clear, .white], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.36)) }
        }
        .frame(height: Hero.height)
        .clipShape(Sag())
      Ellipse()
        .fill(Color(hex: 0xFF6A48).opacity(0.75))
        .frame(width: 330, height: 190)
        .blur(radius: 50)
        .position(x: mid, y: 80)
        .allowsHitTesting(false)

      Turning(name: "pizza", seconds: 70)
        .frame(width: 162, height: 162)
        .shadow(color: Brand.ox.opacity(0.45), radius: 10, y: 8)
        .modifier(SwingIn(wait: 0.5, from: CGSize(width: -150, height: 30)))
        .position(x: 18, y: 172)

      Bobbing {
        Image("burger").resizable().scaledToFit()
      }
      .frame(width: 150)
      .shadow(color: Brand.ox.opacity(0.4), radius: 10, y: 9)
      .modifier(SwingIn(wait: 0.6, from: CGSize(width: 150, height: 30)))
      .position(x: width - 60, y: 177)

      Slab(sign: Self.sign, faces: [0xFFD42A, 0xFFFFFF], edge: 0x3A0806, near: 0x6B0E0A, far: 0x2A0504, drop: 108, depth: 0.7, wait: 0.12)
        .position(x: mid, y: 18 + (Self.sign.size.height + 40 + 108) / 2 - 20)

      Text("up to ₹100")
        .anek(15, .bold)
        .foregroundStyle(.white)
        .fixedSize()
        .position(x: mid, y: 146)
        .arrives(after: 0.9)

      Coupon(model: model)
        .modifier(DropIn(wait: 0.85, from: -24))
        .position(x: mid, y: 188)

      Glints(places: [(0.10, 0.12, 15), (0.90, 0.10, 17), (0.955, 0.36, 10), (0.045, 0.34, 10)])
    }
    .frame(width: width, height: Hero.height, alignment: .topLeading)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("50% off everything, up to ₹100")
  }
}

/// A paper coupon. Tap it and the stub tears off.
struct Coupon: View {
  let model: ShopModel
  @State private var isTorn = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let isOn = model.isCouponOn
    Button {
      withAnimation(still ? .easeOut(duration: 0.2) : .easeIn(duration: 0.5)) { isTorn = true }
      model.useCoupon()
    } label: {
      HStack(spacing: 0) {
        HStack(spacing: 5) {
          if isOn {
            Image(systemName: "checkmark")
              .font(.system(size: 12, weight: .heavy))
              .foregroundStyle(Color(hex: 0x0B8040))
              .transition(.scale.combined(with: .opacity))
          }
          Text(isOn ? "CHASKA50 is on" : ShopModel.coupon)
            .anek(16, .heavy)
            .foregroundStyle(Color(hex: isOn ? 0x0B8040 : 0x1C1A19))
            .fixedSize()
            .contentTransition(.opacity)
        }
        .padding(.horizontal, 14)
        .frame(height: 38)
        .background(.white, in: Ticket(side: isOn ? .whole : .left))

        if !isOn || isTorn {
          Text("USE")
            .anek(15, .heavy)
            .foregroundStyle(Brand.red)
            .padding(.leading, 12)
            .padding(.trailing, 14)
            .frame(height: 38)
            .background(.white, in: Ticket(side: .right))
            .overlay(alignment: .leading) {
              Dashes().stroke(Color(hex: 0xD9CFCA), style: StrokeStyle(lineWidth: 1.5, dash: [3, 3])).frame(width: 1.5).padding(.vertical, 6)
            }
            .rotationEffect(.degrees(isTorn ? 64 : 0), anchor: .bottomLeading)
            .offset(x: isTorn ? 26 : 0, y: isTorn ? 130 : 0)
            .opacity(isTorn ? 0 : 1)
            .frame(width: isOn ? 0 : nil, alignment: .leading)
        }
      }
      .shadow(color: Brand.ox.opacity(0.3), radius: 8, y: 4)
      .frame(minHeight: 44)
      .contentShape(.rect)
    }
    .buttonStyle(.pressed(0.96))
    .disabled(isOn)
    .accessibilityLabel(isOn ? "CHASKA50 is on" : "Use CHASKA50, 50% off up to ₹100")
  }
}

private nonisolated struct Dashes: Shape {
  func path(in rect: CGRect) -> Path {
    Path { $0.move(to: CGPoint(x: rect.midX, y: rect.minY)); $0.addLine(to: CGPoint(x: rect.midX, y: rect.maxY)) }
  }
}

/// Half of a ticket, with a bite where it tears.
private nonisolated struct Ticket: Shape {
  enum Side { case left, right, whole }
  let side: Side

  func path(in rect: CGRect) -> Path {
    let r: CGFloat = 10, hole: CGFloat = 5
    switch side {
    case .whole: return Path(roundedRect: rect, cornerRadius: r, style: .continuous)
    case .left, .right:
      let isLeft = side == .left
      let body = Path(roundedRect: rect, cornerRadii: isLeft ? .init(topLeading: r, bottomLeading: r) : .init(bottomTrailing: r, topTrailing: r), style: .continuous)
      let x = isLeft ? rect.maxX : rect.minX
      var holes = Path()
      for y in [rect.minY, rect.maxY] { holes.addEllipse(in: CGRect(x: x - hole, y: y - hole, width: hole * 2, height: hole * 2)) }
      return body.subtracting(holes)
    }
  }
}

// MARK: Late night

struct NightHero: View {
  let width: CGFloat
  @State private var glow = 0.0
  @State private var late = 0.0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack(alignment: .topLeading) {
      ZStack(alignment: .topLeading) {
        Stars()
        Crescent()
          .fill(Color(hex: 0xFFF1C9))
          .frame(width: 34, height: 34)
          .shadow(color: Color(hex: 0xFFE7A6).opacity(0.6), radius: 18)
          .position(x: width - 44, y: 34)
          .arrives(after: 0.3)
        Skyline(seed: 4, low: 0.36, high: 0.72).fill(Color(hex: 0x1A2148)).frame(height: 150).frame(height: Hero.height, alignment: .bottom)
        Skyline(seed: 9, low: 0.18, high: 0.46).fill(Color(hex: 0x0A0E26)).frame(height: 150).frame(height: Hero.height, alignment: .bottom)
        Windows().frame(height: 150).frame(height: Hero.height, alignment: .bottom)
        // What the sign does to everything round it.
        Ellipse()
          .fill(Color(hex: 0xFF3B2F).opacity(0.5 * glow))
          .frame(width: 320, height: 190)
          .blur(radius: 60)
          .position(x: 130, y: 84)
      }
      .clipShape(Sag())

      Neon(sign: Neon.open, color: 0xFF4433, glow: glow)
        .offset(x: 22, y: 20)
      Neon(sign: Neon.late, color: 0xFFD84A, glow: late)
        .offset(x: 40, y: 98)

      ZStack(alignment: .top) {
        Image("noodles").resizable().scaledToFit().frame(width: 188)
          .shadow(color: .black.opacity(0.5), radius: 14, y: 10)
        SteamView(strength: 0.8).frame(width: 170, height: 170).offset(y: -92)
      }
      .modifier(SwingIn(wait: 0.15, from: CGSize(width: 160, height: 40)))
      .position(x: width - 74, y: 178)
    }
    .frame(width: width, height: Hero.height, alignment: .topLeading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Open till 4 am")
    .task { await light() }
  }

  /// Neon never comes on first time.
  private func light() async {
    guard !still else {
      glow = 1
      late = 1
      return
    }
    try? await Task.sleep(for: .seconds(0.35))
    for (value, wait) in [(0.9, 0.06), (0.1, 0.10), (0.8, 0.05), (0.15, 0.16), (1, 0.0)] {
      glow = value
      if value > 0.5 { Haptic.pat(0.5) }
      try? await Task.sleep(for: .seconds(wait))
    }
    try? await Task.sleep(for: .seconds(0.28))
    for (value, wait) in [(0.8, 0.05), (0.1, 0.12), (1, 0.0)] {
      late = value
      try? await Task.sleep(for: .seconds(wait))
    }
    // And now and then it stutters.
    var turn = 0
    while !Task.isCancelled {
      try? await Task.sleep(for: .seconds(3.2 + 2.4 * hash(turn, 60)))
      for value in [0.45, 1, 0.6, 1] {
        glow = value
        try? await Task.sleep(for: .seconds(0.06))
      }
      turn += 1
    }
  }
}

/// A glass tube, bent into words and lit.
struct Neon: View {
  let sign: Sign
  let color: UInt32
  let glow: Double

  static let open = Sign([.init("OPEN", 92)], slant: 0.06, lean: -3, isTube: true)
  static let late = Sign([.init("till 4 am", 62)], slant: 0, lean: -6, font: "SnellRoundhand-Black", isTube: true)

  var body: some View {
    let shape = sign.outline, tube = Color(hex: color), core = blend(color, 0xFFFFFF, 0.72)
    ZStack(alignment: .topLeading) {
      // Off, it's only a grey tube.
      shape.stroke(Color(hex: 0x46507F), style: StrokeStyle(lineWidth: 3, lineJoin: .round)).opacity(1 - glow * 0.9)
      Group {
        shape.stroke(tube, style: StrokeStyle(lineWidth: 12, lineJoin: .round)).blur(radius: 14).opacity(0.75)
        shape.stroke(tube, style: StrokeStyle(lineWidth: 6, lineJoin: .round)).blur(radius: 4).opacity(0.9)
        shape.stroke(tube, style: StrokeStyle(lineWidth: 4.5, lineJoin: .round))
        shape.stroke(core, style: StrokeStyle(lineWidth: 1.8, lineJoin: .round))
      }
      .opacity(glow)
    }
    .frame(width: sign.size.width, height: sign.size.height, alignment: .topLeading)
    .allowsHitTesting(false)
  }
}

private nonisolated struct Crescent: Shape {
  func path(in rect: CGRect) -> Path {
    let moon = Path(ellipseIn: rect)
    return moon.subtracting(Path(ellipseIn: rect.insetBy(dx: rect.width * 0.05, dy: rect.height * 0.05).offsetBy(dx: rect.width * 0.27, dy: -rect.height * 0.17)))
  }
}

private struct Stars: View {
  var body: some View {
    Canvas { context, size in
      for i in 0..<42 {
        let x = hash(i, 11) * size.width, y = hash(i, 12) * size.height * 0.6, r = 0.5 + hash(i, 13) * 0.9
        context.fill(Path(ellipseIn: CGRect(x: x, y: y, width: r * 2, height: r * 2)), with: .color(.white.opacity(0.25 + 0.5 * hash(i, 14))))
      }
    }
    .allowsHitTesting(false)
  }
}

/// Rooftops, with a water tank or an aerial on some of them.
private nonisolated struct Skyline: Shape {
  let seed: Int
  let low: CGFloat
  let high: CGFloat

  func path(in rect: CGRect) -> Path {
    var path = Path()
    var x = rect.minX - 8
    var i = 0
    while x < rect.maxX {
      let w = 28 + 36 * hash(i, seed), h = rect.height * (low + (high - low) * hash(i, seed + 1))
      path.addRect(CGRect(x: x, y: rect.maxY - h, width: w + 1, height: h))
      if hash(i, seed + 2) > 0.5 {
        path.addRoundedRect(in: CGRect(x: x + w * 0.2, y: rect.maxY - h - 12, width: 15, height: 10), cornerSize: CGSize(width: 2.5, height: 2.5))
        path.addRect(CGRect(x: x + w * 0.2 + 2, y: rect.maxY - h - 3, width: 2, height: 3))
        path.addRect(CGRect(x: x + w * 0.2 + 11, y: rect.maxY - h - 3, width: 2, height: 3))
      } else if hash(i, seed + 3) > 0.5 {
        path.addRect(CGRect(x: x + w * 0.7, y: rect.maxY - h - 18, width: 1.5, height: 18))
        path.addRect(CGRect(x: x + w * 0.7 - 5, y: rect.maxY - h - 15, width: 11.5, height: 1.5))
        path.addRect(CGRect(x: x + w * 0.7 - 3, y: rect.maxY - h - 11, width: 7.5, height: 1.5))
      }
      x += w
      i += 1
    }
    return path
  }
}

/// Somebody's still up.
private struct Windows: View {
  var body: some View {
    Canvas { context, size in
      for i in 0..<26 {
        let x = (hash(i, 21) * size.width / 9).rounded() * 9, y = size.height * (0.58 + 0.34 * hash(i, 22))
        let warm = hash(i, 23) > 0.3
        context.fill(
          Path(CGRect(x: x, y: (y / 11).rounded() * 11, width: 4, height: 5.5)),
          with: .color(Color(hex: warm ? 0xFFCF7A : 0xA9C4FF).opacity(0.85))
        )
      }
    }
    .allowsHitTesting(false)
  }
}

// MARK: Sweet

struct SweetHero: View {
  let width: CGFloat
  @State private var started = Date.now
  @Environment(\.accessibilityReduceMotion) private var still

  private static let sign = Sign([.init("SWEET", 61, .wide), .init("EMERGENCY", 40)], gap: 6, lean: -4)

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      Sag().fill(Color(hex: 0xFFF3DA)).arrives(after: 0.25)
      Rays(color: Color(hex: 0xFFE4AE).opacity(0.7))
        .position(x: 130, y: 150)
        .frame(height: Hero.height)
        .clipShape(Sag())
        .arrives(after: 0.35)
    }
    .frame(width: width, height: Hero.height)
    .overlay(alignment: .topTrailing) {
      Bobbing {
        Image("gulab").resizable().scaledToFit()
      }
      .frame(width: 176)
      .shadow(color: Color(hex: 0x6A3A06).opacity(0.4), radius: 12, y: 8)
      .modifier(SwingIn(wait: 0.4, from: CGSize(width: 150, height: 40)))
      .offset(x: 26, y: 88)
    }
    .overlay(alignment: .topLeading) {
      Slab(sign: Self.sign, faces: [0xC4122B, 0xC4122B], edge: 0xFFFFFF, near: 0x8A0A1D, far: 0x5C0512, drop: 220, depth: 0.085, wait: 0.5)
        .offset(x: -12, y: 78)
    }
    .overlay(alignment: .top) {
      TimelineView(.animation(paused: still)) { time in
        let t = time.date.timeIntervalSince(started)
        Rectangle()
          .fill(.white)
          .colorEffect(ShaderLibrary.syrup(
            .float2(width, Hero.height), .float(t), .float(6),
            .float(still ? 1 : Double(overshoot(CGFloat(t - 0.35) / 1.1, 0.8))), .color(World.sweet.look.body)
          ))
      }
      .frame(width: width, height: Hero.height - 8)
      .allowsHitTesting(false)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Sweet emergency")
  }
}

// MARK: Shut

/// The awning's down and there's a sign on the door.
struct ShutHero: View {
  let width: CGFloat
  @State private var nudges = 0
  @State private var glow = 0.0

  private static let back = Sign([.init("Back at", 46)], slant: 0, lean: -5, font: "SnellRoundhand-Black", isTube: true)
  private static let six = Sign([.init("6 am", 78)], slant: 0.1, lean: -5, isTube: true)

  var body: some View {
    ZStack(alignment: .top) {
      Color(hex: 0x160606).clipShape(Sag())
      ZStack(alignment: .top) {
        Path { path in
          path.move(to: CGPoint(x: 110, y: 0))
          path.addLine(to: CGPoint(x: 70, y: 46))
          path.move(to: CGPoint(x: 110, y: 0))
          path.addLine(to: CGPoint(x: 150, y: 46))
        }
        .stroke(Color(hex: 0x8A7672), lineWidth: 1.5)
        ZStack(alignment: .topLeading) {
          Neon(sign: Self.back, color: 0xFFD84A, glow: glow).offset(x: 10, y: 6)
          Neon(sign: Self.six, color: 0xFF4433, glow: glow).offset(x: 34, y: 56)
        }
        .frame(width: 220, height: 130, alignment: .topLeading)
        .padding(.top, 44)
      }
      .frame(width: 220)
      .keyframeAnimator(initialValue: 0.0, trigger: nudges) { view, turn in
        view.rotationEffect(.degrees(turn), anchor: .top)
      } keyframes: { _ in
        KeyframeTrack {
          CubicKeyframe(7, duration: 0.35)
          CubicKeyframe(-5, duration: 0.6)
          CubicKeyframe(3.4, duration: 0.6)
          CubicKeyframe(-2, duration: 0.6)
          CubicKeyframe(1, duration: 0.6)
          CubicKeyframe(0, duration: 0.6)
        }
      }
      .contentShape(.rect)
      .onTapGesture {
        Haptic.tick()
        nudges += 1
      }
      .padding(.top, 8)
      Awning(scallops: 12, depth: 14)
        .fill(Color(hex: 0xB21911))
        .frame(height: 26)
        .shadow(color: .black.opacity(0.5), radius: 6, y: 4)
    }
    .frame(width: width, height: Hero.height, alignment: .top)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Back at 6 am")
    .task {
      try? await Task.sleep(for: .seconds(0.4))
      for value in [0.8, 0.1, 0.7, 0.2, 1] {
        glow = value
        try? await Task.sleep(for: .seconds(0.08))
      }
      nudges += 1
    }
  }
}

// MARK: Parts

/// Comes in from the side and settles.
struct SwingIn: ViewModifier {
  let wait: Double
  let from: CGSize
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content
      .rotationEffect(.degrees(isIn || still ? 0 : Double(from.width) * 0.12))
      .offset(isIn || still ? .zero : from)
      .opacity(isIn ? 1 : 0)
      .onAppear {
        withAnimation(still ? .easeOut(duration: 0.2) : .spring(response: 0.6, dampingFraction: 0.68).delay(wait)) { isIn = true }
      }
  }
}

/// Goes round and round, slowly.
struct Turning: View {
  let name: String
  let seconds: Double
  @State private var isOn = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Image(name)
      .resizable()
      .scaledToFit()
      .rotationEffect(.degrees(isOn ? 360 : 0))
      .onAppear {
        guard !still else { return }
        withAnimation(.linear(duration: seconds).repeatForever(autoreverses: false)) { isOn = true }
      }
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// Gives a little hop every few seconds, as if it can't wait.
struct Bobbing<Content: View>: View {
  @ViewBuilder let content: Content
  @State private var hops = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    content
      .keyframeAnimator(initialValue: 0.0, trigger: hops) { view, u in
        view.scaleEffect(x: 1 - 0.05 * u, y: 1 + 0.06 * u, anchor: .bottom).offset(y: -12 * max(u, 0))
      } keyframes: { _ in
        KeyframeTrack {
          CubicKeyframe(-0.8, duration: 0.14)
          CubicKeyframe(1, duration: 0.2)
          CubicKeyframe(-0.6, duration: 0.2)
          SpringKeyframe(0, duration: 0.5, spring: .bouncy)
        }
      }
      .allowsHitTesting(false)
      .accessibilityHidden(true)
      .task {
        guard !still else { return }
        while !Task.isCancelled {
          try? await Task.sleep(for: .seconds(3.6))
          hops += 1
        }
      }
  }
}

private struct Glints: View {
  /// Across, down, and how big.
  let places: [(CGFloat, CGFloat, CGFloat)]
  @State private var isOn = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { geo in
      ForEach(places.indices, id: \.self) { i in
        let (x, y, r) = places[i]
        Glint()
          .fill(.white)
          .frame(width: r, height: r)
          .scaleEffect(isOn ? 1 : 0.35)
          .opacity(isOn ? 1 : 0.35)
          .animation(still ? nil : .easeInOut(duration: 0.9).repeatForever().delay(Double(i) * 0.37), value: isOn)
          .position(x: x * geo.size.width, y: y * geo.size.height)
      }
    }
    .allowsHitTesting(false)
    .onAppear { isOn = true }
  }
}

/// Steam off something hot.
struct SteamView: View {
  var strength = 0.7
  @State private var started = Date.now
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { geo in
      TimelineView(.animation(minimumInterval: 1 / 60, paused: still)) { time in
        Rectangle()
          .fill(.white)
          .colorEffect(ShaderLibrary.steam(
            .float2(geo.size), .float(time.date.timeIntervalSince(started) + 20), .float(strength)
          ))
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// Falls into place with a bounce.
struct DropIn: ViewModifier {
  let wait: Double
  var from: CGFloat = -120
  @State private var isDown = false
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content
      .offset(y: isDown || still ? 0 : from)
      .opacity(isDown ? 1 : 0)
      .onAppear {
        withAnimation(still ? .easeOut(duration: 0.2) : .spring(response: 0.5, dampingFraction: 0.62).delay(wait)) { isDown = true }
      }
  }
}

struct Rain: View {
  var color = Color.white
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    TimelineView(.animation(paused: still)) { time in
      let t = time.date.timeIntervalSinceReferenceDate
      Canvas { context, size in
        for i in 0..<70 {
          let a = hash(i, 4), b = hash(i, 5), c = hash(i, 6)
          let fall = (b + t * (0.9 + 0.6 * c)).truncatingRemainder(dividingBy: 1)
          let x = a * (size.width + 60) - fall * 40, y = fall * (size.height + 60) - 30
          let length = 12 + 10 * c
          var line = Path()
          line.move(to: CGPoint(x: x, y: y))
          line.addLine(to: CGPoint(x: x - length * 0.1, y: y + length))
          context.stroke(line, with: .color(color.opacity(0.22 + 0.2 * c)), style: StrokeStyle(lineWidth: 1.4, lineCap: .round))
        }
      }
    }
    .accessibilityHidden(true)
  }
}
