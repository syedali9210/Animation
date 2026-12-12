import SwiftUI

/// Blue is you. Yellow is the light in the window at home.
enum Chat {
  static let page = Color(light: 0xFFFFFF, dark: 0x000000)
  static let card = Color(light: 0xFFFFFF, dark: 0x1C1C1E)
  static let mine = Color(light: 0x0B6BF2, dark: 0x0B6BF2)
  static let theirs = Color(light: 0xE9E9EB, dark: 0x262629)
  static let ink = Color(light: 0x0C0D0F, dark: 0xF5F5F7)
  static let quiet = Color(light: 0x66686E, dark: 0x9D9EA5)
  static let faint = Color(light: 0xC9CAD0, dark: 0x48494E)
  static let line = Color(light: 0xE4E4E8, dark: 0x323236)
  static let soft = Color(light: 0xF0F0F3, dark: 0x2C2C30)
  static let link = Color(light: 0x0B5FDB, dark: 0x5AA2FF)
  static let night = Color(hex: 0x14233D)
  static let lamp = Color(hex: 0xFFC83A)
  static let amber = Color(light: 0x9A5B00, dark: 0xFFB84D)
  static let road = Color(hex: 0xF29A1F)
  static let red = Color(light: 0xC92A1E, dark: 0xFF6B5E)
  static let alarm = Color(hex: 0xD93025)
  static let amma = Color(hex: 0xB9562F)

  /// From one side of the chat to the other.
  static let margin: CGFloat = 16
}

/// A message, with a tail on the last of a few.
nonisolated struct Speech: Shape {
  var radius: CGFloat = 18
  var tail: CGFloat = 1
  let isMine: Bool

  var animatableData: AnimatablePair<CGFloat, CGFloat> {
    get { AnimatablePair(radius, tail) }
    set {
      radius = newValue.first
      tail = newValue.second
    }
  }

  func path(in rect: CGRect) -> Path {
    let body = Path(roundedRect: rect, cornerRadius: min(radius, rect.height / 2), style: .continuous)
    guard tail > 0.02, rect.height > 24 else { return body }
    let x = rect.maxX, y = rect.maxY, out = 5.6 * tail
    var tip = Path()
    tip.move(to: CGPoint(x: x, y: y - 19))
    tip.addCurve(to: CGPoint(x: x + out, y: y - 0.4), control1: CGPoint(x: x, y: y - 9), control2: CGPoint(x: x + out * 0.22, y: y - 3.4))
    tip.addCurve(to: CGPoint(x: x - 9, y: y - 4.4), control1: CGPoint(x: x + out * 0.2, y: y + 0.2), control2: CGPoint(x: x - 5, y: y - 1.6))
    tip.addLine(to: CGPoint(x: x - 19, y: y - 19))
    tip.closeSubpath()
    let whole = body.union(tip)
    guard !isMine else { return whole }
    return whole.applying(CGAffineTransform(translationX: rect.midX * 2, y: 0).scaledBy(x: -1, y: 1))
  }
}

/// Home. The window lights up once you're there.
struct House: View {
  let isLit: Bool
  var side: CGFloat = 34
  /// Lights up the street too.
  var glows = true

  var body: some View {
    Circle()
      .fill(Chat.night)
      .stroke(.white, lineWidth: side * 0.075)
      .shadow(color: .black.opacity(0.28), radius: 4, y: 2)
      .overlay {
        HouseShape()
          .fill(.white)
          .stroke(.white, style: StrokeStyle(lineWidth: side * 0.047, lineJoin: .round))
          .frame(width: side * 0.54, height: side * 0.5)
          .offset(y: -side * 0.025)
      }
      .overlay {
        RoundedRectangle(cornerRadius: side * 0.035)
          .fill(isLit ? Chat.lamp : Chat.night)
          .frame(width: side * 0.19, height: side * 0.19)
          .offset(y: side * 0.06)
      }
      .frame(width: side, height: side)
      .background {
        Circle()
          .fill(RadialGradient(colors: [Chat.lamp.opacity(0.8), Chat.lamp.opacity(0)], center: .center, startRadius: side * 0.3, endRadius: side * 1.15))
          .frame(width: side * 2.3, height: side * 2.3)
          .scaleEffect(isLit ? 1 : 0.4)
          .opacity(isLit && glows ? 1 : 0)
      }
  }
}

nonisolated struct HouseShape: Shape {
  func path(in r: CGRect) -> Path {
    func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: r.minX + r.width * x, y: r.minY + r.height * y) }
    var path = Path()
    path.addLines([at(0.5, 0.04), at(1, 0.5), at(0.85, 0.5), at(0.85, 0.96), at(0.15, 0.96), at(0.15, 0.5), at(0, 0.5)])
    path.closeSubpath()
    return path
  }
}

struct Monogram: View {
  var side: CGFloat = 52

  var body: some View {
    Text("A")
      .font(.system(size: side * 0.46, weight: .semibold, design: .rounded))
      .foregroundStyle(.white)
      .frame(width: side, height: side)
      .background(Chat.amma, in: .circle)
      .accessibilityHidden(true)
  }
}

/// A wide button along the bottom of something.
struct WideButton: ButtonStyle {
  enum Kind { case main, plain, danger, ink }
  var kind = Kind.main

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.headline)
      .multilineTextAlignment(.center)
      .foregroundStyle(text)
      .padding(.horizontal, 12)
      .frame(maxWidth: .infinity, minHeight: 54)
      .background(fill, in: .capsule)
      .contentShape(.capsule)
      .scaleEffect(configuration.isPressed ? 0.97 : 1)
      .animation(.press, value: configuration.isPressed)
  }

  private var text: Color {
    switch kind {
    case .main: .white
    case .plain: Chat.ink
    case .danger: Chat.red
    case .ink: Chat.card
    }
  }

  private var fill: Color {
    switch kind {
    case .main: Chat.mine
    case .plain, .danger: Chat.soft
    case .ink: Chat.ink
    }
  }
}

extension CGRect {
  nonisolated func mixed(with other: CGRect, _ t: CGFloat) -> CGRect {
    CGRect(x: mix(minX, other.minX, t), y: mix(minY, other.minY, t), width: mix(width, other.width, t), height: mix(height, other.height, t))
  }
}
