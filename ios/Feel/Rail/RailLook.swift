import SwiftUI

/// A railway platform in India. Station-sign yellow is yours, blue is you.
enum Rail {
  static let yellow = Color(hex: 0xFFC61A)
  static let onYellow = Color(hex: 0x14120A)
  static let you = Color(light: 0x0B6BF2, dark: 0x2F7DF6)

  /// Behind the words at the top: the underside of the platform's roof.
  static let roof = Color(light: 0xF3F4F6, dark: 0x0B0D10)
  static let card = Color(light: 0xFFFFFF, dark: 0x24282E)
  static let ink = Color(light: 0x101214, dark: 0xFFFFFF)
  static let quiet = Color(light: 0x59606A, dark: 0xA7AEB8)
  static let line = Color(light: 0xE3E6EA, dark: 0x3A3F46)
  static let soft = Color(light: 0xEEF0F3, dark: 0x292D33)
  static let block = Color(light: 0xCBD1D9, dark: 0x454B54)
  static let good = Color(light: 0x17803D, dark: 0x4CC277)
  static let bad = Color(light: 0xC4261D, dark: 0xFF6961)

  static let margin: CGFloat = 20
}

/// The big button. Yellow, because it's always about your coach.
struct RailButton: ButtonStyle {
  var isMain = true

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.body.weight(.semibold))
      .foregroundStyle(isMain ? Rail.onYellow : Rail.ink)
      .multilineTextAlignment(.center)
      .padding(.vertical, 8)
      .padding(.horizontal, 16)
      .frame(maxWidth: .infinity, minHeight: 54)
      .background(isMain ? Rail.yellow : Rail.soft, in: .capsule)
      .contentShape(.capsule)
      .scaleEffect(configuration.isPressed ? 0.97 : 1)
      .opacity(configuration.isPressed ? 0.88 : 1)
      .animation(.press, value: configuration.isPressed)
  }
}

/// The dots on a station's signs.
enum LED {
  private static let letters: [Character: [String]] = [
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ]

  static func size(_ words: String, pitch: CGFloat) -> CGSize {
    CGSize(width: CGFloat(words.count * 6 - 1) * pitch, height: 7 * pitch)
  }

  /// Every dot that's lit, or every one that isn't.
  static func dots(_ words: String, pitch: CGFloat, dot: CGFloat, isLit: Bool = true) -> Path {
    var path = Path()
    for (i, letter) in words.enumerated() {
      for (row, dots) in (letters[letter] ?? []).enumerated() {
        for (column, on) in dots.enumerated() where (on == "1") == isLit {
          let x = CGFloat(i * 6 + column) * pitch + (pitch - dot) / 2, y = CGFloat(row) * pitch + (pitch - dot) / 2
          path.addEllipse(in: CGRect(x: x, y: y, width: dot, height: dot))
        }
      }
    }
    return path
  }
}
