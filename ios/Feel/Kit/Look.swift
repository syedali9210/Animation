import SwiftUI

extension Color {
  /// One color for light, another for dark.
  nonisolated init(light: UInt32, dark: UInt32) {
    self.init(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
  }

  nonisolated init(hex: UInt32) { self.init(uiColor: UIColor(hex: hex)) }
}

extension UIColor {
  nonisolated convenience init(hex: UInt32) {
    self.init(
      red: CGFloat((hex >> 16) & 0xFF) / 255,
      green: CGFloat((hex >> 8) & 0xFF) / 255,
      blue: CGFloat(hex & 0xFF) / 255,
      alpha: 1
    )
  }
}

/// Shrinks a touch under the finger, the moment the finger lands.
struct PressStyle: ButtonStyle {
  var scale: CGFloat = 0.97

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed ? scale : 1)
      .opacity(configuration.isPressed ? 0.88 : 1)
      .animation(.press, value: configuration.isPressed)
  }
}

extension ButtonStyle where Self == PressStyle {
  static var pressed: PressStyle { PressStyle() }
  static func pressed(_ scale: CGFloat) -> PressStyle { PressStyle(scale: scale) }
}

/// Fades something in a moment after a surface starts changing, so old and new words never cross.
private struct Arrival: ViewModifier {
  let wait: Double
  @State private var here = false
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content
      .opacity(here ? 1 : 0)
      .offset(y: here || still ? 0 : 8)
      .onAppear {
        withAnimation(.easeOut(duration: 0.3).delay(wait)) { here = true }
      }
  }
}

extension View {
  func arrives(after wait: Double) -> some View { modifier(Arrival(wait: wait)) }
}

extension Date {
  /// Today at a given time.
  static func today(_ hour: Int, _ minute: Int, plus days: Int = 0) -> Date {
    let start = Calendar.current.startOfDay(for: .now)
    let day = Calendar.current.date(byAdding: .day, value: days, to: start) ?? start
    return Calendar.current.date(bySettingHour: hour, minute: minute, second: 0, of: day) ?? day
  }

  /// The next time on a given step, such as the next quarter hour.
  func rounded(up minutes: Int) -> Date {
    let step = Double(minutes) * 60
    return Date(timeIntervalSince1970: (timeIntervalSince1970 / step).rounded(.up) * step)
  }

  func adding(minutes: Int) -> Date { addingTimeInterval(Double(minutes) * 60) }

  /// Whole minutes from now until then. Negative when it has passed.
  func minutes(until other: Date) -> Int { Int((other.timeIntervalSince(self) / 60).rounded(.down)) }

  /// "10:10"
  var digits: String {
    let parts = Calendar.current.dateComponents([.hour, .minute], from: self)
    let hour = (parts.hour ?? 0) % 12
    return "\(hour == 0 ? 12 : hour):\(String(format: "%02d", parts.minute ?? 0))"
  }

  /// "AM" or "PM"
  var half: String { Calendar.current.component(.hour, from: self) < 12 ? "AM" : "PM" }

  /// "10:10 AM", kept on one line.
  var clock: String { "\(digits)\u{00A0}\(half)" }
}

extension Int {
  /// "42 min", or "2 hr 7 min" once it's past an hour.
  var asMinutes: String {
    guard self >= 60 else { return "\(self) min" }
    return self % 60 == 0 ? "\(self / 60) hr" : "\(self / 60) hr \(self % 60) min"
  }

  /// "₹1,142", grouped the Indian way.
  var rupees: String { "₹" + formatted(.number.grouping(.automatic).locale(Locale(identifier: "en_IN"))) }
}
