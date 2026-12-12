import MapKit
import SwiftUI

/// The trip, filling the screen. You see what Amma sees.
struct TripBig: View {
  let model: HomeModel
  let close: () -> Void
  @State private var isWhole = false
  /// You've moved the map yourself.
  @State private var isLoose = false
  @State private var covered: CGFloat = 200
  @State private var isStopping = false

  var body: some View {
    ZStack(alignment: .bottom) {
      BigMap(model: model, covered: covered, isWhole: isWhole, isLoose: $isLoose)
        .ignoresSafeArea()
        .accessibilityLabel("Map. \(model.title)")
      VStack(spacing: 14) {
        if isLoose {
          RoundButton(symbol: "location.fill", label: "Back to where you are") {
            isWhole = false
            isLoose = false
          }
          .frame(maxWidth: .infinity, alignment: .trailing)
          .padding(.trailing, 16)
          .transition(.scale(scale: 0.5).combined(with: .opacity))
        }
        Group {
          if model.check != nil {
            CheckCard(model: model).transition(.move(edge: .bottom).combined(with: .opacity))
          } else {
            card.transition(.opacity)
          }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { covered = $0 }
        .padding(.bottom, -26)
      }
      .animation(.flick, value: isLoose)
    }
    .overlay(alignment: .top) {
      HStack {
        RoundButton(symbol: "xmark", label: "Close", action: close)
        Spacer()
        if model.isExact {
          RoundButton(symbol: isWhole ? "location.north.fill" : "map.fill", label: isWhole ? "Follow the cab" : "The whole way") {
            Haptic.tick()
            isLoose = false
            isWhole.toggle()
          }
          .contentTransition(.symbolEffect(.replace))
        }
      }
      .padding(.horizontal, 16)
    }
    .overlay(alignment: .top) {
      if model.call != .none {
        CallBanner(model: model).transition(.move(edge: .top).combined(with: .opacity))
      }
    }
    .onChange(of: model.ending) {
      if model.ending != nil { close() }
    }
  }

  private var isSeen: Bool { model.silence == nil }

  private var card: some View {
    VStack(spacing: 16) {
      HStack(spacing: 14) {
        VStack(alignment: .leading, spacing: 2) {
          Text(model.title)
            .font(.title2.bold())
            .contentTransition(.numericText(value: Double(-model.left)))
          Text(model.detail)
            .font(.subheadline)
            .foregroundStyle(Chat.quiet)
            .contentTransition(.opacity)
        }
        .monospacedDigit()
        .accessibilityElement(children: .combine)
        Spacer(minLength: 0)
        Monogram(side: 44)
          .overlay(alignment: .bottomTrailing) {
            Image(systemName: isSeen ? "eye.fill" : "eye.slash.fill")
              .font(.system(size: 9, weight: .bold))
              .foregroundStyle(.white)
              .frame(width: 20, height: 20)
              .background(isSeen ? Chat.mine : Color(hex: 0x6E737C), in: .circle)
              .contentTransition(.symbolEffect(.replace))
              .overlay { Circle().strokeBorder(Chat.card, lineWidth: 2) }
              .offset(x: 5, y: 4)
          }
          .accessibilityHidden(false)
          .accessibilityElement()
          .accessibilityLabel(isSeen ? "Amma can see this" : "Amma can't see you right now")
      }
      .padding(.horizontal, 4)
      Button("Stop sharing") { isStopping = true }
        .buttonStyle(WideButton(kind: .plain))
        .modifier(StopSharing(isAsking: $isStopping) {
          close()
          model.stop()
        })
    }
    .foregroundStyle(Chat.ink)
    .padding(16)
    .padding(.top, 4)
    .background {
      RoundedRectangle(cornerRadius: 43, style: .continuous).fill(Chat.card).shadow(color: .black.opacity(0.18), radius: 24, y: 8)
    }
    .padding(.horizontal, 8)
  }
}

private struct BigMap: UIViewRepresentable {
  let model: HomeModel
  let covered: CGFloat
  let isWhole: Bool
  @Binding var isLoose: Bool
  @Environment(\.accessibilityReduceMotion) private var still

  func makeUIView(context: Context) -> MKMapView {
    let map = MKMapView()
    let style = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
    style.pointOfInterestFilter = .excludingAll
    map.preferredConfiguration = style
    map.showsCompass = false
    map.isRotateEnabled = false
    map.isPitchEnabled = false
    map.insetsLayoutMarginsFromSafeArea = false
    map.delegate = context.coordinator
    context.coordinator.set(up: map)
    return map
  }

  func updateUIView(_ map: MKMapView, context: Context) {
    let guide = context.coordinator
    // As much at the top as at the bottom, or the map's middle moves up the screen.
    map.layoutMargins = UIEdgeInsets(top: covered + 4, left: 16, bottom: covered + 4, right: 16)
    guide.covered = covered
    guide.still = still
    guide.isDark = context.environment.colorScheme == .dark
    guide.isWhole = isWhole
    guide.isLoose = isLoose
    guide.loosen = { isLoose = true }
  }

  func makeCoordinator() -> BigGuide { BigGuide(model: model) }

  static func dismantleUIView(_ map: MKMapView, coordinator: BigGuide) { coordinator.stop() }
}

/// Where the map's looking.
private struct Gaze {
  var north: Double
  var east: Double
  /// How far off it is, as a logarithm.
  var far: Double
  var lean: Double
  var up: Double
}

final class BigGuide: NSObject, MKMapViewDelegate, UIGestureRecognizerDelegate {
  var covered: CGFloat = 200
  var still = false
  var isDark = false
  var isWhole = false
  var isLoose = false
  var loosen: () -> Void = {}

  private let model: HomeModel
  private let you: BigSpot
  private let home: BigSpot
  private weak var map: MKMapView?
  private var link: CADisplayLink?
  private var last: CFTimeInterval = 0
  private var now: Gaze?
  private var speed = Gaze(north: 0, east: 0, far: 0, lean: 0, up: 0)
  /// Roughly where you are, if that's all Amma gets.
  private var ring: MKCircle?

  init(model: HomeModel) {
    self.model = model
    you = BigSpot(model.drive.way.place(model.metres), isHome: false)
    home = BigSpot(model.drive.way.end, isHome: true)
  }

  func set(up map: MKMapView) {
    self.map = map
    map.register(WayView.self, forAnnotationViewWithReuseIdentifier: "you")
    map.register(MKAnnotationView.self, forAnnotationViewWithReuseIdentifier: "home")
    if model.isExact { map.addAnnotations([you, home]) }
    for kind: UIGestureRecognizer in [UIPanGestureRecognizer(), UIPinchGestureRecognizer()] {
      kind.addTarget(self, action: #selector(touched))
      kind.delegate = self
      map.addGestureRecognizer(kind)
    }
    let link = CADisplayLink(target: self, selector: #selector(tick))
    link.add(to: .main, forMode: .common)
    self.link = link
  }

  func stop() { link?.invalidate() }

  func gestureRecognizer(_ one: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

  @objc private func touched(_ touch: UIGestureRecognizer) {
    guard touch.state == .began, !isLoose else { return }
    isLoose = true
    loosen()
  }

  // MARK: The camera

  private var size: CGSize { map.map(\.bounds.size) ?? CGSize(width: 402, height: 874) }

  /// How many metres ahead of the middle of the map a point so far up from it is.
  private func ahead(_ u: Double, _ far: Double, _ lean: Double) -> Double {
    let focal = size.height / 2 / tan(15 * .pi / 180), p = lean * .pi / 180
    return far * u / (focal * cos(p) - u * sin(p))
  }

  private var goal: Gaze {
    guard model.isExact else {
      // The whole circle, in the middle of what's left above the card.
      let scale = HomeModel.blur * 2 / (size.width - 72), y = (size.height - covered + 90) / 2
      let middle = Road.from(model.area, (y - size.height / 2) * scale, toward: 0)
      return Gaze(north: middle.latitude, east: middle.longitude, far: log(scale * size.height / 2 / tan(15 * .pi / 180)), lean: 0, up: 0)
    }
    let way = model.drive.way, d = model.metres
    if isWhole {
      // Home at the top, you at the bottom, however far apart.
      let a = way.place(d), up = 177.0, r = up * .pi / 180
      var sides: [Double] = [0], steps: [Double] = [0]
      for p in way.stretch(d, way.length) {
        let o = Road.offset(a, p)
        sides.append(o.east * cos(r) - o.north * sin(r))
        steps.append(o.north * cos(r) + o.east * sin(r))
      }
      let left = sides.min() ?? 0, right = sides.max() ?? 0, near = steps.min() ?? 0, far = steps.max() ?? 0
      let top = 186.0, bottom = size.height - covered - 62
      let scale = max((far - near) / (bottom - top), (right - left) / (size.width - 110), 1.4)
      let middle = Road.from(Road.from(a, near + (bottom - size.height / 2) * scale, toward: up), (left + right) / 2, toward: up + 90)
      return Gaze(north: middle.latitude, east: middle.longitude, far: log(scale * size.height / 2 / tan(15 * .pi / 180)), lean: 0, up: up)
    }
    // Looking up the road, with you low down on the screen.
    let far = 1500.0, lean = 45.0
    let up = Road.bearing(way.place(max(d - 60, 0)), way.place(min(d + 260, way.length)))
    let y = size.height - covered - 150, u = size.height / 2 - y
    let middle = Road.from(way.place(d), -ahead(u, far, lean), toward: up)
    return Gaze(north: middle.latitude, east: middle.longitude, far: log(far), lean: lean, up: up)
  }

  private func camera(_ gaze: Gaze) -> MKMapCamera {
    MKMapCamera(
      lookingAtCenter: CLLocationCoordinate2D(latitude: gaze.north, longitude: gaze.east), fromDistance: exp(gaze.far), pitch: gaze.lean,
      heading: gaze.up
    )
  }

  @objc private func tick(_ link: CADisplayLink) {
    guard let map, map.bounds.height > 0 else { return }
    let dt = min(link.targetTimestamp - (last == 0 ? link.timestamp : last), 1.0 / 20)
    last = link.targetTimestamp
    you.coordinate = model.drive.way.place(model.metres)
    if !isLoose { follow(map, dt) } else { now = nil }
    guard model.isExact else { return circle(on: map) }
    let view = map.view(for: you) as? WayView
    view?.dress(isDark: isDark, isLost: model.silence != nil)
    view?.draw(on: map, model)
  }

  private func circle(on map: MKMapView) {
    let middle = model.area
    if let ring, ring.coordinate.latitude == middle.latitude, ring.coordinate.longitude == middle.longitude { return }
    if let ring { map.removeOverlay(ring) }
    let new = MKCircle(center: middle, radius: HomeModel.blur)
    map.addOverlay(new)
    ring = new
  }

  func mapView(_ mapView: MKMapView, rendererFor overlay: any MKOverlay) -> MKOverlayRenderer {
    let circle = MKCircleRenderer(overlay: overlay)
    circle.fillColor = UIColor(Chat.mine).withAlphaComponent(0.2)
    circle.strokeColor = UIColor(Chat.mine).withAlphaComponent(0.7)
    circle.lineWidth = 2
    return circle
  }

  private func follow(_ map: MKMapView, _ dt: Double) {
    var goal = goal
    guard var at = now, !still else {
      now = goal
      map.camera = camera(goal)
      return
    }
    // The short way round.
    while goal.up - at.up > 180 { goal.up -= 360 }
    while goal.up - at.up < -180 { goal.up += 360 }
    func pull(_ path: WritableKeyPath<Gaze, Double>, _ seconds: Double) {
      let k = 2 * Double.pi / seconds
      let x = at[keyPath: path] - goal[keyPath: path], v = speed[keyPath: path]
      let b = v + k * x, e = exp(-k * dt)
      at[keyPath: path] = goal[keyPath: path] + (x + b * dt) * e
      speed[keyPath: path] = (v - k * b * dt) * e
    }
    pull(\.north, 0.9)
    pull(\.east, 0.9)
    pull(\.far, 1.2)
    pull(\.lean, 1.2)
    pull(\.up, 1.8)
    now = at
    map.camera = camera(at)
  }

  func mapView(_ mapView: MKMapView, viewFor annotation: any MKAnnotation) -> MKAnnotationView? {
    guard let spot = annotation as? BigSpot else { return nil }
    let view = mapView.dequeueReusableAnnotationView(withIdentifier: spot.isHome ? "home" : "you", for: spot)
    view.displayPriority = .required
    view.collisionMode = .none
    view.canShowCallout = false
    view.isUserInteractionEnabled = false
    if spot.isHome {
      let picture = ImageRenderer(content: House(isLit: false, side: 44).padding(12))
      picture.scale = 3
      view.image = picture.uiImage
      view.zPriority = MKAnnotationViewZPriority(900)
    }
    return view
  }
}

final class BigSpot: NSObject, MKAnnotation {
  @objc dynamic var coordinate: CLLocationCoordinate2D
  let isHome: Bool

  init(_ place: CLLocationCoordinate2D, isHome: Bool) {
    coordinate = place
    self.isHome = isHome
  }
}

/// You, and the road ahead of you. It goes over the buildings, which would hide it otherwise.
private final class WayView: MKAnnotationView {
  private let edge = CAShapeLayer(), done = CAShapeLayer(), road = CAShapeLayer(), jam = CAShapeLayer()
  private let pulse = CALayer(), plate = CALayer(), dot = CALayer()
  private static let side: CGFloat = 2400

  override init(annotation: (any MKAnnotation)?, reuseIdentifier: String?) {
    super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
    frame = CGRect(x: 0, y: 0, width: Self.side, height: Self.side)
    isAccessibilityElement = false
    zPriority = .min
    for (line, color, width) in [(edge, UIColor.white, 11.0), (done, UIColor(hex: 0x9CC2F5), 6.5), (road, UIColor(Chat.mine), 6.5), (jam, UIColor(Chat.road), 6.5)] {
      line.fillColor = nil
      line.strokeColor = color.cgColor
      line.lineWidth = width
      line.lineCap = .round
      line.lineJoin = .round
      layer.addSublayer(line)
    }
    let middle = CGPoint(x: Self.side / 2, y: Self.side / 2)
    for (layer, side, color) in [(pulse, 64.0, UIColor(Chat.mine).withAlphaComponent(0.35)), (plate, 28.0, UIColor.white), (dot, 19.0, UIColor(Chat.mine))] {
      layer.bounds = CGRect(x: 0, y: 0, width: side, height: side)
      layer.cornerRadius = side / 2
      layer.position = middle
      layer.backgroundColor = color.cgColor
      self.layer.addSublayer(layer)
    }
    plate.shadowColor = UIColor.black.cgColor
    plate.shadowOpacity = 0.3
    plate.shadowRadius = 4
    plate.shadowOffset = CGSize(width: 0, height: 2)
    guard !UIAccessibility.isReduceMotionEnabled else {
      pulse.isHidden = true
      return
    }
    let grow = CABasicAnimation(keyPath: "transform.scale"), fade = CABasicAnimation(keyPath: "opacity")
    grow.fromValue = 0.3
    grow.toValue = 1.1
    fade.fromValue = 1
    fade.toValue = 0
    let both = CAAnimationGroup()
    both.animations = [grow, fade]
    both.duration = 2.2
    both.repeatCount = .infinity
    both.timingFunction = CAMediaTimingFunction(name: .easeOut)
    pulse.add(both, forKey: "pulse")
  }

  required init?(coder: NSCoder) { nil }

  func dress(isDark: Bool, isLost: Bool) {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    edge.strokeColor = (isDark ? UIColor(hex: 0x0E1726) : .white).cgColor
    done.strokeColor = UIColor(hex: isDark ? 0x5C7FB5 : 0x9CC2F5).cgColor
    dot.backgroundColor = isLost ? UIColor(hex: 0x8B909A).cgColor : UIColor(Chat.mine).cgColor
    pulse.isHidden = isLost || UIAccessibility.isReduceMotionEnabled
    CATransaction.commit()
  }

  func draw(on map: MKMapView, _ model: HomeModel) {
    let way = model.drive.way, d = model.metres
    let here = map.convert(way.place(d), toPointTo: map), half = Self.side / 2
    func line(_ places: [CLLocationCoordinate2D]) -> CGPath {
      let path = CGMutablePath()
      guard places.count > 1 else { return path }
      path.addLines(between: places.map {
        let p = map.convert($0, toPointTo: map)
        return CGPoint(x: p.x - here.x + half, y: p.y - here.y + half)
      })
      return path
    }
    // Only as far as can be seen from here.
    let reach = map.camera.centerCoordinateDistance * 1.6
    let behind = line(way.stretch(max(d - reach, 0), d))
    let road = model.isGuessing ? WayHome.usual : way, from = model.isGuessing ? min(d, WayHome.astray.lowerBound) : d
    let ahead = line(road.stretch(from, min(from + reach, road.length)))
    let all = CGMutablePath()
    all.addPath(behind)
    all.addPath(ahead)
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    edge.path = all
    done.path = behind
    self.road.path = ahead
    let slow = HomeModel.jam
    jam.path = if model.isAstray {
      line(way.stretch(max(WayHome.astray.lowerBound, d - reach), d))
    } else if model.delay > 0, d < slow.upperBound {
      line(way.stretch(max(d, slow.lowerBound), min(slow.upperBound, d + reach)))
    } else {
      nil
    }
    CATransaction.commit()
  }
}
