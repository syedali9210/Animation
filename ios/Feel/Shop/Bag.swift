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
      withAnimation(.spring(response: 0.52, dampingFraction: 0.64)) { form = .bar }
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

/// The inside of the bag, behind whatever's going in.
struct BagBack: View {
  let model: ShopModel
  let width: CGFloat

  var body: some View {
    BagBody(model: model, width: width) { isBar in
      PaperBag(open: isBar ? 0 : 1, teeth: 9)
        .fill(Color(hex: 0x8E120D))
        .overlay {
          PaperBag(open: isBar ? 0 : 1, teeth: 9)
            .fill(.linearGradient(colors: [.black.opacity(0.05), .black.opacity(0.4)], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.3)))
        }
        .padding(.top, isBar ? 0 : -13)
        .padding(.horizontal, isBar ? 0 : 4)
        .opacity(isBar ? 0 : 1)
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// The front of it, and everything it says once it's a bar.
struct BagFront: View {
  let model: ShopModel
  let width: CGFloat
  let open: () -> Void

  var body: some View {
    let isBar = model.bag.form == .bar
    Button(action: open) {
      BagBody(model: model, width: width) { isBar in
        PaperBag(open: isBar ? 0 : 1, teeth: 9)
          .fill(Brand.red)
          .overlay {
            // Where the paper's folded.
            HStack {
              LinearGradient(colors: [.black.opacity(0.22), .black.opacity(0)], startPoint: .leading, endPoint: .trailing).frame(width: 18)
              Spacer()
              LinearGradient(colors: [.black.opacity(0), .black.opacity(0.22)], startPoint: .leading, endPoint: .trailing).frame(width: 18)
            }
            .clipShape(PaperBag(open: isBar ? 0 : 1, teeth: 9))
            .opacity(isBar ? 0 : 1)
          }
          .overlay {
            Wordmark()
              .fill(.white)
              .frame(width: 88, height: 30)
              .fixedSize()
              .offset(y: isBar ? 0 : 10)
              .animation(.easeOut(duration: 0.12)) { $0.opacity(isBar ? 0 : 1) }
          }
          .overlay {
            BarWords(model: model, isShown: isBar)
              .frame(width: max(width - 24, 0), height: BagMotion.bar)
              .fixedSize()
          }
          .clipShape(PaperBag(open: isBar ? 0 : 1, teeth: 9))
      }
    }
    .buttonStyle(.pressed(0.98))
    .disabled(!isBar)
    .accessibilityElement(children: .ignore)
    .accessibilityAddTraits(.isButton)
    .accessibilityLabel("Your bag, \(model.count) \(model.count == 1 ? "item" : "items"), \(model.due.rupees). \(BarWords.free(model))")
    .accessibilityHidden(!isBar)
    .onChange(of: model.landedToFree == 0) { _, isFree in
      if isFree, model.landedCount > 0 { Haptic.success() }
    }
  }
}

/// The bag with nothing in it yet.
struct EmptyBag: View {
  var body: some View {
    ZStack {
      PaperBag(open: 1, teeth: 9)
        .fill(Color(hex: 0x8E120D))
        .padding(.top, -13)
        .padding(.horizontal, 4)
      PaperBag(open: 1, teeth: 9)
        .fill(Brand.red)
        .overlay { Wordmark().fill(.white).frame(width: 88, height: 30).offset(y: 10) }
    }
    .frame(width: BagMotion.bag.width, height: BagMotion.bag.height)
    .accessibilityHidden(true)
  }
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

/// What the bag says once it's a bar.
struct BarWords: View {
  let model: ShopModel
  let isShown: Bool

  static func free(_ model: ShopModel) -> String {
    model.landedToFree > 0 ? "\(model.landedToFree.rupees) more for free delivery" : "Delivery's free now"
  }

  var body: some View {
    HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 5) {
        HStack(spacing: 5) {
          if model.landedToFree == 0 {
            Image(systemName: "checkmark.seal.fill")
              .font(.system(size: 14, weight: .bold))
              .foregroundStyle(Brand.butter)
              .transition(.scale(scale: 0.2).combined(with: .opacity))
          }
          Text(Self.free(model))
            .anek(16, .semibold)
            .contentTransition(.numericText(value: Double(model.landedToFree)))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
        }
        line
      }
      .modifier(Late(isShown: isShown, wait: 0.12))

      HStack(spacing: 9) {
        VStack(alignment: .trailing, spacing: -2) {
          Text(model.landedDue.rupees)
            .anek(19, .heavy)
            .contentTransition(.numericText(value: Double(model.landedDue)))
          Text("\(model.landedCount) \(model.landedCount == 1 ? "item" : "items")")
            .anek(13, .medium)
            .contentTransition(.numericText(value: Double(model.landedCount)))
        }
        .fixedSize()
        ZStack {
          Circle().fill(.white)
          if let top = model.top {
            Image(top.id)
              .resizable()
              .scaledToFit()
              .padding(5)
              .id(top.id)
              .transition(.asymmetric(insertion: .offset(y: -30).combined(with: .scale(scale: 0.5)), removal: .opacity))
          }
        }
        .frame(width: 46, height: 46)
        .clipShape(.circle)
        Image(systemName: "chevron.right")
          .font(.system(size: 13, weight: .heavy))
      }
      .modifier(Late(isShown: isShown, wait: 0.2))
    }
    .foregroundStyle(.white)
    .monospacedDigit()
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .padding(.leading, 20)
    .padding(.trailing, 14)
    .animation(.swap, value: model.landedDue)
    .animation(.flick, value: model.top)
    .animation(.flick, value: model.landedToFree == 0)
  }

  private var line: some View {
    GeometryReader { geo in
      let t = model.landedItems == 0 ? 0 : min(CGFloat(model.landedItems) / CGFloat(model.freeFrom), 1)
      ZStack(alignment: .leading) {
        Capsule().fill(.black.opacity(0.25))
        Capsule()
          .fill(Brand.butter)
          .frame(width: max(geo.size.width * t, 6))
          .overlay(alignment: .trailing) {
            Circle()
              .fill(.white)
              .frame(width: 9, height: 9)
              .shadow(color: Brand.butter, radius: 5)
              .offset(x: 3)
              .opacity(t < 1 ? 1 : 0)
          }
      }
      .animation(.surface, value: t)
    }
    .frame(height: 5)
    .accessibilityHidden(true)
  }
}

private struct Late: ViewModifier {
  let isShown: Bool
  let wait: Double

  func body(content: Content) -> some View {
    // Only this fades late. Where it is keeps up with the bar.
    content
      .animation(isShown ? .easeOut(duration: 0.26).delay(wait) : .easeOut(duration: 0.08)) {
        $0.opacity(isShown ? 1 : 0).offset(y: isShown ? 0 : 8)
      }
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
        withAnimation(.timingCurve(0.36, 0.02, 0.72, 0.86, duration: 0.64)) { t = 1 } completion: { landed() }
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
    let top = min(a.y - 60, d.y - 190)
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
