import CoreLocation

/// The way from the kitchen in Ulsoor to your door in Indiranagar, street by street.
nonisolated enum Road {
  static let points: [CLLocationCoordinate2D] = [
    (12.97742, 77.62549), (12.97740, 77.62560), (12.97718, 77.62554), (12.97696, 77.62548), (12.97691, 77.62567), (12.97673, 77.62634),
    (12.97659, 77.62672), (12.97738, 77.62725), (12.97753, 77.62739), (12.97759, 77.62747), (12.97767, 77.62761), (12.97775, 77.62784),
    (12.97787, 77.62811), (12.97801, 77.62832), (12.97823, 77.62856), (12.97843, 77.62870), (12.97847, 77.62879), (12.97850, 77.62889),
    (12.97851, 77.62934), (12.97850, 77.62979), (12.97840, 77.63062), (12.97822, 77.63241), (12.97820, 77.63296), (12.97825, 77.63488),
    (12.97827, 77.63525), (12.97832, 77.63675), (12.97830, 77.63675), (12.97756, 77.63665), (12.97594, 77.63635), (12.97494, 77.63619),
    (12.97463, 77.63612), (12.97448, 77.63606), (12.97416, 77.63591), (12.97401, 77.63588), (12.97375, 77.63588), (12.97276, 77.63598),
    (12.97171, 77.63603), (12.97176, 77.63613), (12.97244, 77.63774), (12.97247, 77.63784), (12.97252, 77.63818), (12.97259, 77.63958),
    (12.97264, 77.64054), (12.97254, 77.64053), (12.97244, 77.64052), (12.97121, 77.64057),
  ].map { CLLocationCoordinate2D(latitude: $0.0, longitude: $0.1) }

  static let shop = points[0]
  static let home = points[points.count - 1]

  /// The streets, and the point each one starts at.
  private static let streets: [(Int, String)] = [
    (0, "RK Mutt Road"), (6, "Old Madras Road"), (17, "CMH Road"), (26, "Yogananda Road"), (36, "7th Main Road"), (42, "1st Cross"),
  ]
  /// The signal where CMH Road ends.
  static let signal = along[25]

  /// Metres from the shop to each point.
  private static let along: [Double] = points.indices.dropFirst().reduce(into: [0]) { so, i in
    so.append(so[so.count - 1] + metres(points[i - 1], points[i]))
  }
  static let length = along[along.count - 1]
  /// Where the scooter stops, a few steps short of your door.
  static let gate = length - 24

  /// Where you are after so many metres.
  static func place(_ d: Double) -> CLLocationCoordinate2D {
    let i = leg(d), a = points[i], b = points[i + 1]
    let t = ((d - along[i]) / max(along[i + 1] - along[i], 0.01)).clamped(to: 0...1)
    return CLLocationCoordinate2D(latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t)
  }

  /// Which way you're facing, in degrees from north. Turns are taken over a few metres.
  static func heading(_ d: Double) -> Double { bearing(place(max(d - 9, 0)), place(min(d + 9, length))) }

  /// What's left of it.
  static func rest(_ d: Double) -> [CLLocationCoordinate2D] { [place(d)] + points.dropFirst(leg(d) + 1) }

  /// How sharp the corner here is, up to 1.
  static func bend(_ d: Double) -> Double {
    let turn = abs(bearing(place(max(d - 26, 0)), place(d)) - bearing(place(d), place(min(d + 26, length))))
    return min(min(turn, 360 - turn) / 70, 1)
  }

  static func street(_ d: Double) -> String {
    let i = leg(d)
    return streets.last { $0.0 <= i }?.1 ?? streets[0].1
  }

  /// Metres from your door, as the crow flies.
  static func away(_ d: Double) -> Double { metres(place(d), home) }

  private static func leg(_ d: Double) -> Int { max((along.firstIndex { $0 > d } ?? points.count - 1) - 1, 0) }

  /// East and north, in metres, of one place from another.
  static func offset(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> (east: Double, north: Double) {
    ((b.longitude - a.longitude) * 111_320 * cos(a.latitude * .pi / 180), (b.latitude - a.latitude) * 110_574)
  }

  static func metres(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> Double {
    let o = offset(a, b)
    return hypot(o.east, o.north)
  }

  static func bearing(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> Double {
    let o = offset(a, b)
    return atan2(o.east, o.north) * 180 / .pi
  }

  /// So many metres from a place, in a direction.
  static func from(_ a: CLLocationCoordinate2D, _ metres: Double, toward bearing: Double) -> CLLocationCoordinate2D {
    let r = bearing * .pi / 180
    return CLLocationCoordinate2D(
      latitude: a.latitude + metres * cos(r) / 110_574,
      longitude: a.longitude + metres * sin(r) / (111_320 * cos(a.latitude * .pi / 180))
    )
  }
}
