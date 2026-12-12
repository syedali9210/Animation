import CoreText
import SwiftUI

/// What makes it chaska: one red, one typeface, and the food.
enum Brand {
  static let red = Color(hex: 0xE3231A)
  static let deep = Color(hex: 0x98110D)
  static let ox = Color(hex: 0x3A0806)
  static let butter = Color(hex: 0xFFD42A)
  /// Red that's easy to read on the page.
  static let hot = Color(light: 0xD61D15, dark: 0xFF7364)
  static let hotWash = Color(light: 0xFFF1ED, dark: 0x331A19)

  static let page = Color(light: 0xFFFFFF, dark: 0x121011)
  static let card = Color(light: 0xFFFFFF, dark: 0x201B1C)
  static let tile = Color(light: 0xF6F3F1, dark: 0x272122)
  static let ink = Color(light: 0x1C1A19, dark: 0xF7F2EF)
  static let soft = Color(light: 0x6A6360, dark: 0xA9A09C)
  static let line = Color(light: 0xECE6E3, dark: 0x383031)

  /// Money saved, vegetarian, and things that went well.
  static let green = Color(light: 0x0B8040, dark: 0x45C07A)
  static let greenWash = Color(light: 0xE7F5EC, dark: 0x14301F)
  static let deepGreen = Color(hex: 0x0B7A43)
  static let amber = Color(light: 0xA85B00, dark: 0xFFB454)
}

/// Anek, drawn in Mumbai. It goes from narrow to wide, so one typeface does the lot.
nonisolated enum Anek {
  enum Weight: CGFloat { case regular = 430, medium = 530, semibold = 630, bold = 720, heavy = 800 }
  enum Width: CGFloat { case narrow = 80, normal = 100, wide = 120 }

  private static let weightAxis = 2_003_265_652, widthAxis = 2_003_072_104

  static func cut(_ size: CGFloat, _ weight: Weight, _ width: Width = .normal) -> CTFont {
    let descriptor = CTFontDescriptorCreateWithAttributes([
      kCTFontNameAttribute: "AnekLatin-Medium",
      kCTFontVariationAttribute: [weightAxis: weight.rawValue, widthAxis: width.rawValue],
    ] as CFDictionary)
    return CTFontCreateWithFontDescriptor(descriptor, size, nil)
  }
}

/// Type that grows with the reader's text size.
private struct AnekType: ViewModifier {
  @ScaledMetric private var size: CGFloat
  private let weight: Anek.Weight
  private let width: Anek.Width

  init(_ size: CGFloat, _ weight: Anek.Weight, _ width: Anek.Width, _ style: Font.TextStyle) {
    _size = ScaledMetric(wrappedValue: size, relativeTo: style)
    self.weight = weight
    self.width = width
  }

  func body(content: Content) -> some View {
    content.font(Font(Anek.cut(size, weight, width)))
  }
}

extension View {
  func anek(
    _ size: CGFloat, _ weight: Anek.Weight = .regular, _ width: Anek.Width = .normal, like style: Font.TextStyle = .body
  ) -> some View {
    modifier(AnekType(size, weight, width, style))
  }
}

/// The name, with a bite out of it.
nonisolated struct Wordmark: Shape {
  /// 0 whole, 1 bitten.
  var bite: CGFloat = 1

  static let shape: CGFloat = word.boundingRect.width / word.boundingRect.height

  private static let word: Path = {
    let sign = Sign([.init("chaska", 100)], slant: 0)
    var path = Path()
    for letter in sign.letters { path.addPath(letter.path) }
    let box = path.boundingRect
    return path.offsetBy(dx: -box.minX, dy: -box.minY)
  }()

  var animatableData: CGFloat {
    get { bite }
    set { bite = newValue }
  }

  func path(in rect: CGRect) -> Path {
    var word = Self.word
    let box = word.boundingRect
    if bite > 0.01 {
      // Three front teeth, out of the top corner of the last letter.
      let h = box.height, r = h * 0.135 * bite
      var teeth = Path()
      for (x, y) in [(0.30, 0.245), (0.10, 0.36), (-0.02, 0.56)] {
        teeth.addEllipse(in: CGRect(x: box.maxX - h * x - r, y: box.minY + h * y - r, width: r * 2, height: r * 2))
      }
      teeth.addRect(CGRect(x: box.maxX - h * 0.16 * bite, y: box.minY + h * 0.22, width: h, height: h * 0.30 * bite))
      word = word.subtracting(teeth)
    }
    let k = min(rect.width / box.width, rect.height / box.height)
    return word.applying(
      CGAffineTransform(translationX: rect.midX - box.width * k / 2, y: rect.midY - box.height * k / 2).scaledBy(x: k, y: k)
    )
  }
}

/// The green dot or the red triangle on everything you can eat in India.
struct VegMark: View {
  let isVeg: Bool
  var size: CGFloat = 15

  var body: some View {
    let color = isVeg ? Color(hex: 0x118A43) : Color(hex: 0xB0281E)
    RoundedRectangle(cornerRadius: size * 0.22, style: .continuous)
      .fill(.white)
      .strokeBorder(color, lineWidth: size * 0.11)
      .overlay {
        if isVeg {
          Circle().fill(color).frame(width: size * 0.5, height: size * 0.5)
        } else {
          Image(systemName: "triangle.fill").resizable().foregroundStyle(color).frame(width: size * 0.5, height: size * 0.44)
        }
      }
      .frame(width: size, height: size)
      .accessibilityLabel(isVeg ? "Vegetarian" : "Not vegetarian")
  }
}
