import SwiftUI

/// How far down the page you've gone.
@Observable
final class ShopScroll {
  var y: CGFloat = 0
}

/// One coat of paint, spreading out from where you tapped.
struct Coat: Identifiable {
  let id: Int
  let world: World
  let from: CGPoint
}

@Observable
final class ShopWall {
  private(set) var coats: [Coat]
  @ObservationIgnored private var next = 1

  init(_ world: World) { coats = [Coat(id: 0, world: world, from: .zero)] }

  func paint(_ world: World, from: CGPoint) {
    coats.append(Coat(id: next, world: world, from: from))
    next += 1
  }

  /// It covers everything now, so whatever's under it can go.
  func dry(_ id: Int) {
    if let i = coats.firstIndex(where: { $0.id == id }) { coats.removeFirst(i) }
  }
}

struct WallPaint: View {
  let wall: ShopWall
  let color: KeyPath<WorldLook, Color>
  /// The top left of this wall, on screen.
  var origin = CGPoint.zero
  /// It's shut, so the lights are off.
  var isDim = false

  var body: some View {
    ZStack {
      ForEach(wall.coats) { coat in
        Spreading(isFirst: coat.id == 0, center: CGPoint(x: coat.from.x - origin.x, y: coat.from.y - origin.y)) {
          wall.dry(coat.id)
        } content: {
          coat.world.look[keyPath: color]
        }
      }
      if isDim { Color.black.opacity(0.62) }
    }
  }
}

private struct Spreading<Content: View>: View {
  let isFirst: Bool
  let center: CGPoint
  let dried: () -> Void
  @ViewBuilder let content: Content
  @State private var radius: CGFloat = 0
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    content
      .clipShape(Bloom(center: center, radius: isFirst || still ? 4000 : radius))
      .opacity(isFirst || !still || isIn ? 1 : 0)
      .onAppear {
        guard !isFirst else { return }
        withAnimation(still ? .easeOut(duration: 0.25) : .paint) {
          radius = 1250
          isIn = true
        } completion: {
          dried()
        }
      }
  }
}

extension Animation {
  /// Paint spreading across the screen.
  static let paint = Animation.timingCurve(0.5, 0.05, 0.3, 1, duration: 0.9)
}

/// A circle growing from a point.
nonisolated struct Bloom: Shape {
  var center: CGPoint
  var radius: CGFloat

  var animatableData: CGFloat {
    get { radius }
    set { radius = newValue }
  }

  func path(in rect: CGRect) -> Path {
    Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
  }
}

/// A bottom edge that sags.
nonisolated struct Sag: Shape {
  var depth: CGFloat = 22

  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - depth))
    path.addQuadCurve(to: CGPoint(x: rect.minX, y: rect.maxY - depth), control: CGPoint(x: rect.midX, y: rect.maxY + depth))
    path.closeSubpath()
    return path
  }
}

/// An awning's edge.
nonisolated struct Awning: Shape {
  var scallops = 14
  var depth: CGFloat = 12

  func path(in rect: CGRect) -> Path {
    var path = Path()
    let w = rect.width / CGFloat(scallops), y = rect.maxY - depth
    path.move(to: CGPoint(x: rect.minX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.maxX, y: y))
    for i in 0..<scallops {
      let x = rect.maxX - CGFloat(i) * w
      path.addCurve(
        to: CGPoint(x: x - w, y: y),
        control1: CGPoint(x: x - w * 0.04, y: y + depth * 1.32),
        control2: CGPoint(x: x - w * 0.96, y: y + depth * 1.32)
      )
    }
    path.closeSubpath()
    return path
  }
}

/// Sunrays turning slowly.
struct Rays: View {
  let color: Color
  var isTurning = true
  var reach: CGFloat = 500
  @State private var turned = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    RayShape(count: 16)
      .fill(color)
      .frame(width: reach * 2, height: reach * 2)
      .rotationEffect(.degrees(turned ? 360 : 0))
      .animation(isTurning && !still ? .linear(duration: 110).repeatForever(autoreverses: false) : .default, value: turned)
      .onAppear { turned = !still }
      .allowsHitTesting(false)
  }
}

private nonisolated struct RayShape: Shape {
  let count: Int

  func path(in rect: CGRect) -> Path {
    var path = Path()
    let c = CGPoint(x: rect.midX, y: rect.midY), r = rect.width / 2
    for i in 0..<count {
      let a = Double(i) / Double(count) * 2 * .pi, d = .pi / Double(count) / 2
      path.move(to: c)
      path.addLine(to: CGPoint(x: c.x + cos(a - d) * r, y: c.y + sin(a - d) * r))
      path.addLine(to: CGPoint(x: c.x + cos(a + d) * r, y: c.y + sin(a + d) * r))
      path.closeSubpath()
    }
    return path
  }
}

/// A four-pointed glint.
nonisolated struct Glint: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    let c = CGPoint(x: rect.midX, y: rect.midY)
    let points = [CGPoint(x: c.x, y: rect.minY), CGPoint(x: rect.maxX, y: c.y), CGPoint(x: c.x, y: rect.maxY), CGPoint(x: rect.minX, y: c.y)]
    path.move(to: points[0])
    for i in 1...4 { path.addQuadCurve(to: points[i % 4], control: c) }
    return path
  }
}

/// Where something is on screen, kept without redrawing anything.
final class FrameBox {
  var rect = CGRect.zero
}

extension View {
  /// Remembers where this is, so something can fly from there.
  func remembers(_ box: FrameBox, in space: String = "shop") -> some View {
    onGeometryChange(for: CGRect.self) { $0.frame(in: .named(space)) } action: { box.rect = $0 }
  }
}

/// A short "no".
struct Refuse: ViewModifier {
  let trigger: Int

  func body(content: Content) -> some View {
    content.keyframeAnimator(initialValue: 0.0, trigger: trigger) { view, x in
      view.offset(x: x)
    } keyframes: { _ in
      KeyframeTrack {
        LinearKeyframe(-5, duration: 0.06)
        LinearKeyframe(5, duration: 0.09)
        LinearKeyframe(-3, duration: 0.08)
        SpringKeyframe(0, duration: 0.25, spring: .snappy)
      }
    }
  }
}

/// The same random number every time, from 0 to 1.
nonisolated func hash(_ i: Int, _ k: Int) -> Double {
  let x = sin(Double(i) * 127.1 + Double(k) * 311.7) * 43758.5453
  return x - x.rounded(.down)
}
