import UIKit

/// Small taps, kept warm so they land on the same frame as the thing they belong to.
enum Haptic {
  private static let selection = UISelectionFeedbackGenerator()
  private static let soft = UIImpactFeedbackGenerator(style: .soft)
  private static let firm = UIImpactFeedbackGenerator(style: .medium)
  private static let rigid = UIImpactFeedbackGenerator(style: .rigid)
  private static let note = UINotificationFeedbackGenerator()

  /// One notch going past.
  static func tick() { selection.selectionChanged() }
  /// Something light being put down.
  static func land() { soft.impactOccurred() }
  /// Something small landing. Quieter the softer it lands.
  static func pat(_ strength: CGFloat) { soft.impactOccurred(intensity: strength) }
  /// Something with weight stopping.
  static func bump(_ strength: CGFloat = 1) { firm.impactOccurred(intensity: strength) }
  /// A hard edge.
  static func edge(_ strength: CGFloat = 0.7) { rigid.impactOccurred(intensity: strength) }

  static func success() { note.notificationOccurred(.success) }
  static func warning() { note.notificationOccurred(.warning) }
  static func failure() { note.notificationOccurred(.error) }

  static func prepare() {
    selection.prepare()
    soft.prepare()
    firm.prepare()
  }
}
