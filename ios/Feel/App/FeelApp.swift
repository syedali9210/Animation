import SwiftUI

@main
final class FeelApp: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication,
    configurationForConnecting session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
    configuration.delegateClass = FeelScene.self
    return configuration
  }
}

final class FeelScene: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let scene = scene as? UIWindowScene else { return }
    let window = UIWindow(windowScene: scene)
    let host = Host(rootView: Root())
    StatusBar.host = host
    window.rootViewController = host
    window.makeKeyAndVisible()
    self.window = window
  }
}

/// Holds the whole app, and lets a screen choose how the clock at the top looks.
private final class Host: UIHostingController<Root> {
  override var preferredStatusBarStyle: UIStatusBarStyle { StatusBar.style }
}

/// One piece, filling the phone. It grows out of its picture, and a swipe from the left edge puts it back.
final class Screen: UIHostingController<Takes> {
  override var preferredStatusBarStyle: UIStatusBarStyle { StatusBar.style }

  static func show(_ showing: Showing, from picture: UIView) {
    guard let host = picture.window?.rootViewController, host.presentedViewController == nil else { return }
    let screen = Screen(rootView: Takes(showing) { [weak host] in host?.dismiss(animated: true) })
    let zoom = UIViewController.Transition.ZoomOptions()
    // A drag anywhere else belongs to the piece.
    zoom.interactiveDismissShouldBegin = { $0.location.x < 24 }
    screen.preferredTransition = .zoom(options: zoom) { [weak picture] _ in picture }
    screen.modalPresentationStyle = .fullScreen
    host.present(screen, animated: true)
  }
}

/// The clock and battery at the top: light over something dark, dark over something light.
enum StatusBar {
  fileprivate static weak var host: UIViewController?

  fileprivate(set) static var style = UIStatusBarStyle.default {
    didSet {
      guard style != oldValue else { return }
      UIView.animate(withDuration: 0.25) { (host?.presentedViewController ?? host)?.setNeedsStatusBarAppearanceUpdate() }
    }
  }
}

extension View {
  func statusBar(_ style: UIStatusBarStyle) -> some View {
    onChange(of: style, initial: true) { StatusBar.style = style }
      .onDisappear { StatusBar.style = .default }
  }
}

struct Root: View {
  @State private var launched = Showing.fromLaunch

  var body: some View {
    if let launched {
      Takes(launched) { self.launched = nil }
    } else {
      Deck()
    }
  }
}

/// A piece, from the top each time another situation is picked.
struct Takes: View {
  let close: () -> Void
  @State private var showing: Showing
  @State private var take = 0

  init(_ showing: Showing, close: @escaping () -> Void) {
    _showing = State(initialValue: showing)
    self.close = close
  }

  var body: some View {
    PieceView(stage: Stage(
      piece: showing.piece,
      state: showing.state,
      close: close,
      open: { state in
        take += 1
        showing = Showing(showing.piece, state)
      }
    ))
    .id(take)
  }
}
