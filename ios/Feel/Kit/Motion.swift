import SwiftUI

/// The springs every piece shares, named for what they're for.
/// With Reduce Motion on, they all become a short ease with nothing left to swing.
extension Animation {
  /// Something already on screen going somewhere else. No overshoot.
  static var move: Animation { gentle ?? .spring(response: 0.42, dampingFraction: 1) }
  /// A surface opening, closing or changing size.
  static var surface: Animation { gentle ?? .spring(response: 0.46, dampingFraction: 0.86) }
  /// Something a finger let go of.
  static var flick: Animation { gentle ?? .spring(response: 0.36, dampingFraction: 0.78) }
  /// A finger going down or coming up.
  static let press = Animation.spring(response: 0.22, dampingFraction: 0.9)
  /// Words and numbers swapping where they stand.
  static let swap = Animation.spring(response: 0.3, dampingFraction: 1)
  /// Something following a finger that's still down.
  static let follow = Animation.interactiveSpring(response: 0.16, dampingFraction: 0.86)

  private static var gentle: Animation? {
    UIAccessibility.isReduceMotionEnabled ? .easeOut(duration: 0.2) : nil
  }
}

extension Comparable {
  nonisolated func clamped(to range: ClosedRange<Self>) -> Self { min(max(self, range.lowerBound), range.upperBound) }
}

nonisolated func mix(_ a: CGFloat, _ b: CGFloat, _ t: CGFloat) -> CGFloat { a + (b - a) * t }

/// Eases in and out of 0…1.
nonisolated func smooth(_ t: CGFloat) -> CGFloat {
  let x = min(max(t, 0), 1)
  return x * x * (3 - 2 * x)
}
