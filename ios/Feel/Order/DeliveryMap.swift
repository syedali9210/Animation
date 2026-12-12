import MapKit
import SwiftUI

/// Turns a place in the world into a point on the screen.
final class Lens {
  fileprivate weak var map: MKMapView?

  func point(_ place: CLLocationCoordinate2D) -> CGPoint {
    guard let map else { return .zero }
    return map.convert(place, toPointTo: map)
  }
}

/// The streets between you and your order. Your door stays near the bottom, the kitchen's up ahead,
/// and the map comes in closer each time Ravi crosses a ring.
struct DeliveryMap: UIViewRepresentable {
  let order: OrderModel
  let lens: Lens
  /// How much of the bottom is under something.
  let covered: CGFloat
  /// Whether you've moved it yourself.
  @Binding var isLoose: Bool
  @Environment(\.accessibilityReduceMotion) private var still

  func makeUIView(context: Context) -> MKMapView {
    let map = MKMapView()
    let style = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
    style.pointOfInterestFilter = .excludingAll
    style.showsTraffic = false
    map.preferredConfiguration = style
    map.showsCompass = false
    map.showsScale = false
    map.isRotateEnabled = false
    map.isPitchEnabled = false
    map.insetsLayoutMarginsFromSafeArea = false
    map.delegate = context.coordinator
    lens.map = map
    context.coordinator.set(up: map)
    return map
  }

  func updateUIView(_ map: MKMapView, context: Context) {
    lens.map = map
    let guide = context.coordinator
    guide.covered = covered
    guide.still = still
    guide.isDark = context.environment.colorScheme == .dark
    guide.loosen = { isLoose = true }
    guide.show(order, isLoose: isLoose)
  }

  func makeCoordinator() -> MapGuide { MapGuide(order: order) }

  static func dismantleUIView(_ map: MKMapView, coordinator: MapGuide) { coordinator.stop() }
}

/// Where the map is looking from.
private struct Look: Equatable {
  /// How far off the camera is. Kept as a logarithm, so coming closer feels even.
  var far: Double
  /// Which way is up.
  var up: Double
  /// How far down the screen your door is.
  var door: Double
  /// How far over it leans.
  var lean: Double
}

final class MapGuide: NSObject, MKMapViewDelegate {
  var covered: CGFloat = 0
  var still = false
  var isDark = false
  var loosen: () -> Void = {}

  private let order: OrderModel
  private weak var map: MKMapView?
  private var link: CADisplayLink?
  private var last: CFTimeInterval = 0
  private var now: Look?
  private var speed = Look(far: 0, up: 0, door: 0, lean: 0)
  private var isLoose = false
  private var step = 0
  private var aim: (wants: [Double], look: Look)?
  private var landings = 0
  private var shown = -1.0

  private let rider = Spot(Road.shop, .rider)
  private let home = Spot(Road.home, .home)
  private let shop = Spot(Road.shop, .shop)
  private let light = Spot(Road.place(Road.signal), .light)
  private let line = Spot(Road.home, .line)
  private var labels: [Spot] = []
  private var areLinesOn = false
  /// When the rider set off again.
  private var leftAt: CFTimeInterval?

  static let rings = [250.0, 500, 1000]
  /// How to look at it from this far along. It's turned so the rest of the road runs up the screen. From more than
  /// 3.7 km up, the map won't lean past 35 degrees. Ask for more and it jumps when it comes closer.
  private static let stops: [(from: Double, up: Double, lean: Double)] = [
    (0, 305, 35), (1175, 311, 35), (2105, 299, 45), (2440, 326, 45), (2640, 341, 45),
  ]

  init(order: OrderModel) { self.order = order }

  func set(up map: MKMapView) {
    self.map = map
    for kind in Spot.Kind.allCases {
      map.register(kind == .line ? LineView.self : SpotView.self, forAnnotationViewWithReuseIdentifier: kind.rawValue)
    }
    labels = Self.rings.map { ring in
      let label = Spot(Road.home, .label)
      label.title = Ride.words(ring)
      label.ring = ring
      return label
    }
    map.addAnnotation(line)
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

  @objc private func touched(_ touch: UIGestureRecognizer) {
    guard touch.state == .began, order.isOnMap, !isLoose else { return }
    isLoose = true
    loosen()
  }

  func show(_ order: OrderModel, isLoose: Bool) {
    guard let map else { return }
    if self.isLoose, !isLoose {
      // Back to following.
      map.setCamera(camera(target), animated: !still)
      now = target
      place(labels: target)
    }
    self.isLoose = isLoose
    map.layoutMargins = UIEdgeInsets(top: covered + 4, left: 16, bottom: covered + 4, right: 16)

    let isOn = order.isOnMap
    // Nobody's riding until the kitchen's open.
    let pins = [home, shop] + (order.isForMorning ? [] : [rider]) + labels
    if isOn, !areLinesOn {
      map.addAnnotations(pins)
    } else if !isOn, areLinesOn {
      map.removeAnnotations(pins + [light])
    }
    areLinesOn = isOn
    lines?.isHidden = !isOn || order.phase == .delivered
    lines?.dress(isDark: isDark)
    guard isOn else { return }
    let isRed = order.ride.isStopped
    if isRed, !map.annotations.contains(where: { $0 === light }) { map.addAnnotation(light) }
    if !isRed, order.ride.metres > Road.signal + 60 { map.removeAnnotation(light) }
    (map.view(for: light) as? SpotView)?.setLight(isRed: isRed)
    (map.view(for: rider) as? SpotView)?.setTag(order.riderTag, isLost: order.ride.silence != nil)
    if order.phase == .delivered { (map.view(for: home) as? SpotView)?.setDone(still) }
    if order.landings != landings {
      landings = order.landings
      (map.view(for: rider) as? SpotView)?.bounce()
    }
  }

  private var lines: LineView? { map?.view(for: line) as? LineView }

  // MARK: The camera

  private var size: CGSize { map.map(\.bounds.size) ?? CGSize(width: 402, height: 874) }
  /// What the camera sees is thirty degrees tall.
  private var focal: Double { size.height / 2 / tan(15 * .pi / 180) }

  /// How far ahead of the middle of the map a point this far down the screen is, for each metre the camera's off.
  private func ground(_ y: Double, _ lean: Double) -> Double {
    let u = size.height / 2 - y, p = lean * .pi / 180
    return u / (focal * cos(p) - u * sin(p))
  }

  private var target: Look {
    let wants = [Double(step), covered, size.height, order.phase == .packing ? 1 : 0]
    if let aim, aim.wants == wants { return aim.look }
    let look = frame()
    aim = (wants, look)
    return look
  }

  /// As close as it can get with the rest of the ride in view.
  private func frame() -> Look {
    let stop = Self.stops[step]
    let door = size.height - covered - (covered > size.height * 0.45 ? 52 : 82)
    let r = stop.up * .pi / 180, p = stop.lean * .pi / 180
    let low = ground(door, stop.lean), high = ground(172, stop.lean), reach = size.width / 2 - 66
    var far = 420.0
    for metres in stride(from: stop.from, through: Road.length, by: 20) {
      let o = Road.offset(Road.home, Road.place(metres))
      let ahead = o.north * cos(r) + o.east * sin(r), side = o.east * cos(r) - o.north * sin(r)
      far = max(far, ahead / (high - low), (focal * abs(side) / reach - ahead * sin(p)) / (1 + low * sin(p)))
    }
    return Look(far: log(far), up: stop.up, door: door, lean: stop.lean)
  }

  private func camera(_ look: Look) -> MKMapCamera {
    let far = exp(look.far)
    return MKMapCamera(
      lookingAtCenter: Road.from(Road.home, -ground(look.door, look.lean) * far, toward: look.up), fromDistance: far, pitch: look.lean,
      heading: look.up
    )
  }

  @objc private func tick(_ link: CADisplayLink) {
    guard let map, map.bounds.height > 0 else { return }
    let dt = min(link.targetTimestamp - (last == 0 ? link.timestamp : last), 1.0 / 20)
    last = link.targetTimestamp

    let metres = order.ride.metres
    if order.phase == .riding || order.phase == .gate {
      let next = Self.stops.lastIndex { $0.from <= metres } ?? 0
      if next > step {
        step = next
        Haptic.pat(0.6)
        pulse()
      }
    }
    let bike = map.view(for: rider) as? SpotView
    if order.phase == .delivered {
      // Off to the next one.
      let t = link.timestamp - (leftAt ?? link.timestamp)
      leftAt = leftAt ?? link.timestamp
      rider.coordinate = Road.from(Road.place(Road.gate), still ? 0 : 16 * t * t, toward: Road.heading(Road.gate))
      bike?.alpha = 1 - Double(smooth((t - 0.9) / 0.8))
    } else if abs(metres - shown) > 0.05 {
      shown = metres
      rider.coordinate = Road.place(metres)
    }
    bike?.face(Road.heading(metres) - map.camera.heading)
    bike?.idle(isMoving: order.ride.isMoving, at: link.timestamp)
    follow(map, dt)
    if areLinesOn { lines?.draw(on: map, from: metres) }
  }

  private func follow(_ map: MKMapView, _ dt: Double) {
    let goal = target
    guard !isLoose else { return }
    guard var at = now, !still else {
      if now != goal {
        now = goal
        map.camera = camera(goal)
        place(labels: goal)
      }
      return
    }
    guard at != goal else { return }
    // A spring that doesn't overshoot, a little over a second long.
    let k = 2 * Double.pi / 1.15
    func pull(_ path: WritableKeyPath<Look, Double>) {
      let x = at[keyPath: path] - goal[keyPath: path], v = speed[keyPath: path]
      let b = v + k * x, e = exp(-k * dt)
      at[keyPath: path] = goal[keyPath: path] + (x + b * dt) * e
      speed[keyPath: path] = (v - k * b * dt) * e
    }
    pull(\.far)
    pull(\.up)
    pull(\.door)
    pull(\.lean)
    if abs(at.far - goal.far) < 0.0004, abs(at.up - goal.up) < 0.03, abs(at.door - goal.door) < 0.1, abs(at.lean - goal.lean) < 0.02 {
      at = goal
      speed = Look(far: 0, up: 0, door: 0, lean: 0)
    }
    now = at
    map.camera = camera(at)
    place(labels: at)
  }

  /// The distances sit on the rings, on the side away from the road, and stay on the screen.
  private func place(labels look: Look) {
    guard let map else { return }
    let far = exp(look.far), p = look.lean * .pi / 180, low = ground(look.door, look.lean)
    for label in labels {
      var turn = 58.0, y = 0.0
      while turn > 4 {
        let t = turn * .pi / 180, ahead = label.ring * cos(t), side = label.ring * sin(t)
        let depth = far * (1 + low * sin(p)) + ahead * sin(p)
        y = size.height / 2 - focal * (low * far + ahead) * cos(p) / depth
        if focal * side / depth < size.width / 2 - 46 { break }
        turn -= 2
      }
      label.coordinate = Road.from(Road.home, label.ring, toward: look.up - turn)
      map.view(for: label)?.alpha = y > 124 ? 1 : 0
    }
  }

  /// The rider's crossed a ring.
  private func pulse() {
    guard step > 0, step <= Self.rings.count else { return }
    lines?.pulse(Self.rings[Self.rings.count - step])
  }

  func mapView(_ mapView: MKMapView, viewFor annotation: any MKAnnotation) -> MKAnnotationView? {
    guard let spot = annotation as? Spot else { return nil }
    let view = mapView.dequeueReusableAnnotationView(withIdentifier: spot.kind.rawValue, for: spot)
    if let view = view as? LineView {
      view.isHidden = !areLinesOn
      view.dress(isDark: isDark)
    }
    (view as? SpotView)?.dress(spot, still: still)
    if spot === rider { (view as? SpotView)?.setTag(order.riderTag, isLost: false) }
    return view
  }

  /// How thick the road is drawn, so the tick can turn into exactly that.
  enum OrderLine {
    static let width: CGFloat = 6, edge: CGFloat = 10
  }
}

extension MapGuide: UIGestureRecognizerDelegate {
  func gestureRecognizer(_ one: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
}

/// Something on the map.
final class Spot: NSObject, MKAnnotation {
  enum Kind: String, CaseIterable { case line, rider, home, shop, light, label }

  @objc dynamic var coordinate: CLLocationCoordinate2D
  var title: String?
  var ring = 0.0
  let kind: Kind

  init(_ place: CLLocationCoordinate2D, _ kind: Kind) {
    coordinate = place
    self.kind = kind
  }
}

/// The road home, and the rings round your door. They're pinned to your door, so they move with the map,
/// and go over the buildings, which would hide them otherwise.
private final class LineView: MKAnnotationView {
  private let edge = CAShapeLayer(), way = CAShapeLayer()
  private var rings: [Double: CAShapeLayer] = [:]
  private static let side: CGFloat = 1600

  override init(annotation: (any MKAnnotation)?, reuseIdentifier: String?) {
    super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
    frame = CGRect(x: 0, y: 0, width: Self.side, height: Self.side)
    displayPriority = .required
    collisionMode = .none
    zPriority = .min
    isUserInteractionEnabled = false
    isAccessibilityElement = false
    for ring in MapGuide.rings {
      let layer = CAShapeLayer()
      layer.fillColor = nil
      layer.lineWidth = 1.2
      rings[ring] = layer
      self.layer.addSublayer(layer)
    }
    for (layer, color, width) in [(edge, UIColor.white, MapGuide.OrderLine.edge), (way, UIColor(Brand.red), MapGuide.OrderLine.width)] {
      layer.fillColor = nil
      layer.strokeColor = color.cgColor
      layer.lineWidth = width
      layer.lineCap = .round
      layer.lineJoin = .round
      self.layer.addSublayer(layer)
    }
  }

  required init?(coder: NSCoder) { nil }

  func dress(isDark: Bool) {
    let color = (isDark ? UIColor.white.withAlphaComponent(0.2) : UIColor(hex: 0x1C1A19).withAlphaComponent(0.18)).cgColor
    for ring in rings.values { ring.strokeColor = color }
  }

  /// Again, for where the map's looking from now.
  func draw(on map: MKMapView, from metres: Double) {
    let door = map.convert(Road.home, toPointTo: map), far = map.camera.centerCoordinateDistance, half = Self.side / 2
    func at(_ place: CLLocationCoordinate2D) -> CGPoint {
      let p = map.convert(place, toPointTo: map)
      return CGPoint(x: p.x - door.x + half, y: p.y - door.y + half)
    }
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    let line = CGMutablePath()
    line.addLines(between: Road.rest(metres).map(at))
    edge.path = line
    way.path = line
    for (metres, ring) in rings {
      // The back of a big one is behind the camera once it's close.
      ring.opacity = Float(1 - smooth((metres / far - 0.75) / 0.3))
      guard ring.opacity > 0 else { continue }
      let circle = CGMutablePath()
      circle.addLines(between: stride(from: 0.0, to: 360, by: 5).map { at(Road.from(Road.home, metres, toward: $0)) })
      circle.closeSubpath()
      ring.path = circle
    }
    CATransaction.commit()
  }

  func pulse(_ metres: Double) {
    guard let ring = rings[metres] else { return }
    let color = CABasicAnimation(keyPath: "strokeColor"), width = CABasicAnimation(keyPath: "lineWidth")
    color.fromValue = UIColor(Brand.deepGreen).cgColor
    width.fromValue = 3.5
    let both = CAAnimationGroup()
    both.animations = [color, width]
    both.duration = 1.4
    both.timingFunction = CAMediaTimingFunction(name: .easeIn)
    ring.add(both, forKey: "pulse")
  }
}

/// How each of them looks.
private final class SpotView: MKAnnotationView {
  private let picture = UIImageView()
  private let words = UILabel()
  private let plate = UIView()
  private let dot = UIView()
  private let pulse = CAShapeLayer()
  private var lamps: [UIView] = []
  private var kind = Spot.Kind.label
  private var facing = -1
  private var isSetUp = false
  private var isDone = false

  func dress(_ pin: Spot, still: Bool) {
    kind = pin.kind
    displayPriority = .required
    collisionMode = .none
    canShowCallout = false
    isAccessibilityElement = false
    isUserInteractionEnabled = false
    guard !isSetUp else {
      if kind == .label { write(pin.title ?? "") }
      return
    }
    isSetUp = true
    switch kind {
    case .rider: setRider(still)
    case .home: setDoor(still)
    case .shop: setKitchen(still)
    case .light: setSignal()
    case .label:
      zPriority = MKAnnotationViewZPriority(100)
      write(pin.title ?? "")
    case .line: break
    }
  }

  // The rider

  private static let sprites = (0..<24).map { UIImage(named: "rider\($0)") }

  private func setRider(_ still: Bool) {
    let side: CGFloat = 92
    frame = CGRect(x: 0, y: 0, width: side, height: side)
    centerOffset = CGPoint(x: 0, y: -side * 0.20)
    zPriority = .max
    picture.frame = bounds
    addSubview(picture)

    words.font = UIFont(anek: 15, .bold)
    words.textColor = UIColor(Brand.ink)
    plate.backgroundColor = UIColor(Brand.page)
    plate.layer.cornerCurve = .continuous
    plate.layer.shadowColor = UIColor.black.cgColor
    plate.layer.shadowOpacity = 0.2
    plate.layer.shadowRadius = 5
    plate.layer.shadowOffset = CGSize(width: 0, height: 2)
    plate.addSubview(words)
    addSubview(plate)
    arrive(still, wait: 0.15)
  }

  func setTag(_ text: String, isLost: Bool) {
    guard kind == .rider else { return }
    picture.alpha = isLost ? 0.5 : 1
    guard words.text != text else { return }
    words.text = text
    plate.isHidden = text.isEmpty
    words.textColor = isLost ? UIColor(Brand.amber) : UIColor(Brand.ink)
    words.sizeToFit()
    let size = CGSize(width: ceil(words.bounds.width) + 20, height: 28)
    plate.frame = CGRect(x: bounds.midX - size.width / 2, y: -18, width: size.width, height: size.height)
    plate.layer.cornerRadius = size.height / 2
    words.center = CGPoint(x: size.width / 2, y: size.height / 2 + 0.5)
  }

  /// Turns to face along the road.
  func face(_ degrees: Double) {
    let i = ((Int((degrees / 15).rounded()) % 24) + 24) % 24
    guard i != facing else { return }
    facing = i
    picture.image = Self.sprites[i]
  }

  func idle(isMoving: Bool, at time: CFTimeInterval) {
    picture.transform = isMoving ? CGAffineTransform(translationX: 0, y: CGFloat(sin(time * 34)) * 0.6) : .identity
  }

  func bounce() {
    let squash = CAKeyframeAnimation(keyPath: "transform.scale.y")
    squash.values = [1, 0.84, 1.07, 1]
    squash.keyTimes = [0, 0.25, 0.6, 1]
    squash.duration = 0.4
    picture.layer.add(squash, forKey: "bounce")
  }

  // Your door

  private func setDoor(_ still: Bool) {
    let side: CGFloat = 44
    frame = CGRect(x: 0, y: 0, width: 64, height: side + 8)
    centerOffset = CGPoint(x: 0, y: -(side + 8) / 2)
    zPriority = MKAnnotationViewZPriority(900)

    let ring = UIBezierPath(ovalIn: CGRect(x: -34, y: -24, width: 68, height: 48))
    pulse.path = ring.cgPath
    pulse.fillColor = UIColor(Brand.deepGreen).withAlphaComponent(0.28).cgColor
    pulse.position = CGPoint(x: bounds.midX, y: bounds.maxY)
    pulse.opacity = 0
    layer.addSublayer(pulse)
    if !still {
      let grow = CABasicAnimation(keyPath: "transform.scale")
      grow.fromValue = 0.2
      grow.toValue = 1.7
      let fade = CABasicAnimation(keyPath: "opacity")
      fade.fromValue = 1
      fade.toValue = 0
      let both = CAAnimationGroup()
      both.animations = [grow, fade]
      both.duration = 2.4
      both.repeatCount = .infinity
      both.timingFunction = CAMediaTimingFunction(name: .easeOut)
      pulse.add(both, forKey: "pulse")
    }

    let stem = CAShapeLayer()
    let path = UIBezierPath()
    path.move(to: CGPoint(x: bounds.midX - 9, y: side - 5))
    path.addLine(to: CGPoint(x: bounds.midX + 9, y: side - 5))
    path.addLine(to: CGPoint(x: bounds.midX, y: side + 8))
    path.close()
    stem.path = path.cgPath
    stem.fillColor = UIColor.white.cgColor
    layer.addSublayer(stem)

    dot.frame = CGRect(x: bounds.midX - side / 2, y: 0, width: side, height: side)
    dot.backgroundColor = UIColor(Brand.deepGreen)
    dot.layer.cornerRadius = side / 2
    dot.layer.borderColor = UIColor.white.cgColor
    dot.layer.borderWidth = 3.5
    addSubview(dot)
    layer.shadowColor = UIColor.black.cgColor
    layer.shadowOpacity = 0.28
    layer.shadowRadius = 6
    layer.shadowOffset = CGSize(width: 0, height: 4)

    picture.image = UIImage(systemName: "house.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold))
    picture.tintColor = .white
    picture.contentMode = .center
    picture.frame = dot.bounds
    dot.addSubview(picture)
  }

  /// It's got here.
  func setDone(_ still: Bool) {
    guard kind == .home, !isDone else { return }
    isDone = true
    let tick = UIImage(systemName: "checkmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 18, weight: .black))
    UIView.transition(with: picture, duration: 0.25, options: .transitionCrossDissolve) { self.picture.image = tick }
    guard !still else { return }
    UIView.animate(withDuration: 0.14) {
      self.transform = CGAffineTransform(translationX: 0, y: -10).scaledBy(x: 1.25, y: 1.25)
    } completion: { _ in
      UIView.animate(withDuration: 0.6, delay: 0, usingSpringWithDamping: 0.45, initialSpringVelocity: 0) { self.transform = .identity }
    }
  }

  private func setKitchen(_ still: Bool) {
    let side: CGFloat = 30
    frame = CGRect(x: 0, y: 0, width: side, height: side)
    dot.frame = bounds
    dot.backgroundColor = UIColor(Brand.red)
    dot.layer.cornerRadius = side / 2
    dot.layer.borderColor = UIColor.white.cgColor
    dot.layer.borderWidth = 2.5
    addSubview(dot)
    layer.shadowColor = UIColor.black.cgColor
    layer.shadowOpacity = 0.25
    layer.shadowRadius = 4
    layer.shadowOffset = CGSize(width: 0, height: 2)
    picture.image = UIImage(systemName: "fork.knife", withConfiguration: UIImage.SymbolConfiguration(pointSize: 12, weight: .bold))
    picture.tintColor = .white
    picture.contentMode = .center
    picture.frame = bounds
    addSubview(picture)
    arrive(still, wait: 0.05)
  }

  private func setSignal() {
    frame = CGRect(x: 0, y: 0, width: 16, height: 46)
    centerOffset = CGPoint(x: 26, y: -23)
    zPriority = MKAnnotationViewZPriority(400)
    let post = UIView(frame: CGRect(x: 7, y: 26, width: 2, height: 20))
    post.backgroundColor = UIColor(hex: 0x3A3F45)
    addSubview(post)
    let box = UIView(frame: CGRect(x: 1, y: 0, width: 14, height: 32))
    box.backgroundColor = UIColor(hex: 0x22262B)
    box.layer.cornerRadius = 4
    box.layer.cornerCurve = .continuous
    addSubview(box)
    for i in 0..<3 {
      let lamp = UIView(frame: CGRect(x: 4, y: 3.5 + CGFloat(i) * 9.2, width: 6.5, height: 6.5))
      lamp.layer.cornerRadius = 3.25
      box.addSubview(lamp)
      lamps.append(lamp)
    }
    setLight(isRed: true)
    arrive(false, wait: 0)
  }

  func setLight(isRed: Bool) {
    for (i, lamp) in lamps.enumerated() {
      let isLit = isRed ? i == 0 : i == 2
      lamp.backgroundColor = isLit ? UIColor(hex: i == 0 ? 0xFF4B3E : 0x35D46A) : UIColor(white: 1, alpha: 0.14)
    }
  }

  // Words on a ring

  private func write(_ text: String) {
    words.attributedText = NSAttributedString(string: text, attributes: [
      .font: UIFont(anek: 13.5, .semibold),
      .foregroundColor: UIColor(Brand.soft),
    ])
    words.sizeToFit()
    plate.frame = CGRect(x: 0, y: 0, width: ceil(words.bounds.width) + 10, height: 19)
    plate.backgroundColor = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 0.12, alpha: 0.8) : UIColor(white: 1, alpha: 0.82) }
    plate.layer.cornerRadius = 9.5
    words.center = CGPoint(x: plate.bounds.midX, y: plate.bounds.midY + 0.5)
    plate.addSubview(words)
    addSubview(plate)
    frame = plate.bounds
  }

  private func arrive(_ still: Bool, wait: Double) {
    guard !still else { return }
    alpha = 0
    transform = CGAffineTransform(scaleX: 0.2, y: 0.2)
    UIView.animate(withDuration: 0.5, delay: wait, usingSpringWithDamping: 0.6, initialSpringVelocity: 0) {
      self.alpha = 1
      self.transform = .identity
    }
  }
}

private extension UIFont {
  convenience init(anek size: CGFloat, _ weight: Anek.Weight) {
    let font = Anek.cut(size, weight) as UIFont
    self.init(descriptor: font.fontDescriptor, size: size)
  }
}
