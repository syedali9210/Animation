import SwiftUI

/// Black on white, with green kept for money you don't spend.
enum RideColor {
  static let paper = Color(light: 0xFFFFFF, dark: 0x141415)
  static let ink = Color(light: 0x0B0B0C, dark: 0xF6F6F4)
  static let quiet = Color(light: 0x66666B, dark: 0x9C9CA2)
  static let line = Color(light: 0xE8E8EA, dark: 0x2B2B2E)
  static let column = Color(light: 0xF2F2F4, dark: 0x212124)
  static let bar = Color(light: 0xD6D6DB, dark: 0x3D3D42)
  static let soft = Color(light: 0xEFEFF1, dark: 0x262629)
  static let saving = Color(light: 0x0A7638, dark: 0x4BD584)
  static let saved = Color(light: 0xB4E2C3, dark: 0x1F5234)
  static let warn = Color(light: 0x8F5400, dark: 0xF2B44A)
  static let bad = Color(light: 0xC4281C, dark: 0xFF7468)
  static let jam = Color(light: 0xF0931B, dark: 0xF2A53C)
}

extension RideModel.Notice.Tone {
  var color: Color {
    switch self {
    case .plain: RideColor.ink
    case .good: RideColor.saving
    case .warn: RideColor.warn
    case .bad: RideColor.bad
    }
  }
}

struct RideButton: ButtonStyle {
  enum Weight { case main, second }
  var weight = Weight.main
  @Environment(\.isEnabled) private var enabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.body.weight(.semibold))
      .foregroundStyle(text)
      .frame(maxWidth: .infinity, minHeight: 54)
      .background(fill, in: .rect(cornerRadius: 16, style: .continuous))
      .scaleEffect(configuration.isPressed ? 0.97 : 1)
      .animation(.press, value: configuration.isPressed)
  }

  private var text: Color {
    guard enabled else { return RideColor.quiet }
    return weight == .main ? RideColor.paper : RideColor.ink
  }

  private var fill: Color {
    guard enabled else { return RideColor.soft }
    return weight == .main ? RideColor.ink : RideColor.soft
  }
}

/// Diagonal lines, for times that are no use to you.
nonisolated struct Hatch: Shape {
  var gap: CGFloat = 5

  func path(in rect: CGRect) -> Path {
    var path = Path()
    var x = rect.minX - rect.height
    while x < rect.maxX {
      path.move(to: CGPoint(x: x, y: rect.maxY))
      path.addLine(to: CGPoint(x: x + rect.height, y: rect.minY))
      x += gap
    }
    return path
  }
}

/// A car from above, facing up.
struct TopCar: View {
  var paint = Color.white

  var body: some View {
    Canvas { context, size in
      let w = size.width
      let h = size.height
      func box(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat) -> CGRect {
        CGRect(x: x * w, y: y * h, width: width * w, height: height * h)
      }
      let glass = Color(hex: 0x20242B)

      // Mirrors
      context.fill(Path(ellipseIn: box(0.02, 0.29, 0.2, 0.055)), with: .color(paint))
      context.fill(Path(ellipseIn: box(0.78, 0.29, 0.2, 0.055)), with: .color(paint))

      // Body
      var shell = Path()
      shell.addRoundedRect(
        in: box(0.12, 0, 0.76, 1),
        cornerRadii: RectangleCornerRadii(topLeading: w * 0.34, bottomLeading: w * 0.24, bottomTrailing: w * 0.24, topTrailing: w * 0.34),
        style: .continuous
      )
      context.fill(shell, with: .color(paint))
      context.stroke(shell, with: .color(.black.opacity(0.22)), lineWidth: 0.75)

      // Windscreen
      var screen = Path()
      screen.move(to: CGPoint(x: 0.2 * w, y: 0.33 * h))
      screen.addQuadCurve(to: CGPoint(x: 0.8 * w, y: 0.33 * h), control: CGPoint(x: 0.5 * w, y: 0.22 * h))
      screen.addLine(to: CGPoint(x: 0.73 * w, y: 0.43 * h))
      screen.addQuadCurve(to: CGPoint(x: 0.27 * w, y: 0.43 * h), control: CGPoint(x: 0.5 * w, y: 0.39 * h))
      screen.closeSubpath()
      context.fill(screen, with: .color(glass))

      // Back window
      var back = Path()
      back.move(to: CGPoint(x: 0.27 * w, y: 0.76 * h))
      back.addLine(to: CGPoint(x: 0.73 * w, y: 0.76 * h))
      back.addLine(to: CGPoint(x: 0.79 * w, y: 0.86 * h))
      back.addQuadCurve(to: CGPoint(x: 0.21 * w, y: 0.86 * h), control: CGPoint(x: 0.5 * w, y: 0.9 * h))
      back.closeSubpath()
      context.fill(back, with: .color(glass))

      // Side windows
      context.fill(Path(roundedRect: box(0.165, 0.44, 0.07, 0.3), cornerRadius: w * 0.03), with: .color(glass))
      context.fill(Path(roundedRect: box(0.765, 0.44, 0.07, 0.3), cornerRadius: w * 0.03), with: .color(glass))

      // Lights
      context.fill(Path(ellipseIn: box(0.18, 0.02, 0.16, 0.045)), with: .color(Color(hex: 0xFFE9A8)))
      context.fill(Path(ellipseIn: box(0.66, 0.02, 0.16, 0.045)), with: .color(Color(hex: 0xFFE9A8)))
      context.fill(Path(roundedRect: box(0.17, 0.955, 0.18, 0.028), cornerRadius: 1), with: .color(Color(hex: 0xD93A2B)))
      context.fill(Path(roundedRect: box(0.65, 0.955, 0.18, 0.028), cornerRadius: 1), with: .color(Color(hex: 0xD93A2B)))
    }
    .frame(width: 20, height: 38)
    .shadow(color: .black.opacity(0.3), radius: 3, y: 1)
  }
}

/// A taxi plate: black on yellow, as they are in India.
struct Plate: View {
  let number: String

  var body: some View {
    Text(number)
      .font(.subheadline.weight(.bold))
      .fontWidth(.condensed)
      .tracking(0.4)
      .lineLimit(1)
      .fixedSize()
      .foregroundStyle(.black)
      .padding(.horizontal, 8)
      .padding(.vertical, 4)
      .background(Color(hex: 0xF7C325), in: .rect(cornerRadius: 5, style: .continuous))
      .overlay {
        RoundedRectangle(cornerRadius: 5, style: .continuous)
          .strokeBorder(.black, lineWidth: 1.25)
          .padding(1)
      }
      .accessibilityLabel("Number plate \(number)")
  }
}
