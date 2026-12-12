import SwiftUI

/// Picks something up the moment a finger lands on it. Scrolling waits, so the page doesn't move instead.
struct Grab<Space: CoordinateSpaceProtocol>: UIGestureRecognizerRepresentable {
  let space: Space
  let moved: (_ to: CGPoint, _ isFirst: Bool) -> Void
  let ended: () -> Void

  init(in space: Space, moved: @escaping (CGPoint, Bool) -> Void, ended: @escaping () -> Void) {
    self.space = space
    self.moved = moved
    self.ended = ended
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UILongPressGestureRecognizer {
    let press = UILongPressGestureRecognizer()
    press.minimumPressDuration = 0
    press.allowableMovement = .greatestFiniteMagnitude
    press.delegate = context.coordinator
    return press
  }

  func handleUIGestureRecognizerAction(_ recognizer: UILongPressGestureRecognizer, context: Context) {
    switch recognizer.state {
    case .began: moved(context.converter.location(in: space), true)
    case .changed: moved(context.converter.location(in: space), false)
    case .ended, .cancelled, .failed: ended()
    default: break
    }
  }

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer
    }
  }
}
