import CoreLocation

/// A road, asked about by how many metres along it you are.
nonisolated struct Route: Sendable {
  let points: [CLLocationCoordinate2D]
  /// Where each street starts.
  let streets: [(from: Double, name: String)]
  /// Metres from the start to each point.
  private let along: [Double]

  init(_ points: [(Double, Double)], streets: [(from: Double, name: String)]) {
    let places = points.map { CLLocationCoordinate2D(latitude: $0.0, longitude: $0.1) }
    self.points = places
    self.streets = streets
    along = places.indices.dropFirst().reduce(into: [0]) { so, i in so.append(so[so.count - 1] + Road.metres(places[i - 1], places[i])) }
  }

  var start: CLLocationCoordinate2D { points[0] }
  var end: CLLocationCoordinate2D { points[points.count - 1] }
  var length: Double { along[along.count - 1] }

  func place(_ d: Double) -> CLLocationCoordinate2D {
    let i = leg(d), a = points[i], b = points[i + 1]
    let t = ((d - along[i]) / max(along[i + 1] - along[i], 0.01)).clamped(to: 0...1)
    return CLLocationCoordinate2D(latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t)
  }

  /// Which way you're facing, in degrees from north.
  func heading(_ d: Double) -> Double { Road.bearing(place(max(d - 20, 0)), place(min(d + 20, length))) }

  /// How sharp the corner here is, up to 1.
  func bend(_ d: Double) -> Double {
    let turn = abs(Road.bearing(place(max(d - 40, 0)), place(d)) - Road.bearing(place(d), place(min(d + 40, length))))
    return min(min(turn, 360 - turn) / 70, 1)
  }

  func street(_ d: Double) -> String { streets.last { $0.from <= d }?.name ?? streets[0].name }

  func stretch(_ from: Double, _ to: Double) -> [CLLocationCoordinate2D] {
    guard to > from else { return [] }
    return [place(from)] + zip(points, along).filter { $0.1 > from && $0.1 < to }.map(\.0) + [place(to)]
  }

  private func leg(_ d: Double) -> Int { max((along.firstIndex { $0 > d } ?? points.count - 1) - 1, 0) }
}

/// Home from work, across Bengaluru: Indiranagar to HSR Layout.
nonisolated enum WayHome {
  static let usual = Route(top + [
    (12.96157, 77.64177), (12.96051, 77.64175),
  ] + rest, streets: [
    (0, "100 Feet Road"), (1277, "Intermediate Ring Road"), (4920, "Srinivagilu Main Road"), (6574, "1st Main Road"),
    (6822, "Sarjapur Road"), (7141, "14th Main Road"), (8450, "17th Cross Road"),
  ])

  /// The same, but the cab turns off towards the old airport first.
  static let wrong = Route(top + [
    (12.96247, 77.64177), (12.96188, 77.64182), (12.96156, 77.64202), (12.96143, 77.64226), (12.96116, 77.64321), (12.96092, 77.64340),
    (12.96049, 77.64343), (12.96013, 77.64624), (12.95961, 77.65108), (12.95946, 77.65509), (12.95938, 77.65351), (12.95952, 77.65104),
    (12.96052, 77.64205), (12.96039, 77.64181),
  ] + rest, streets: [
    (0, "100 Feet Road"), (1387, "Old Airport Road"), (4222, "Intermediate Ring Road"), (7740, "Srinivagilu Main Road"), (9390, "1st Main Road"),
    (9640, "Sarjapur Road"), (9960, "14th Main Road"), (11270, "17th Cross Road"),
  ])
  /// Where it turns off, and where it's back.
  static let astray = 1039.0...4222.0

  private static let top: [(Double, Double)] = [(12.97205, 77.64126), (12.96742, 77.64152), (12.96266, 77.64170)]
  private static let rest: [(Double, Double)] = [
    (12.95941, 77.64155), (12.95816, 77.64144), (12.95587, 77.64149), (12.95437, 77.64138), (12.95326, 77.64085), (12.95104, 77.63956),
    (12.95062, 77.63936), (12.95022, 77.63926), (12.94987, 77.63931), (12.94952, 77.63949), (12.94826, 77.64079), (12.94778, 77.64094),
    (12.94731, 77.64090), (12.94606, 77.64019), (12.93988, 77.63639), (12.93914, 77.63568), (12.93882, 77.63519), (12.93850, 77.63434),
    (12.93844, 77.63382), (12.93843, 77.62954), (12.93826, 77.62879), (12.93806, 77.62829), (12.93771, 77.62764), (12.93727, 77.62702),
    (12.93656, 77.62762), (12.93161, 77.63259), (12.93085, 77.63299), (12.93046, 77.63312), (12.92987, 77.63320), (12.92985, 77.63354),
    (12.92970, 77.63391), (12.92835, 77.63657), (12.92809, 77.63698), (12.92740, 77.63768), (12.92736, 77.63778), (12.92515, 77.63740),
    (12.92443, 77.63864), (12.92387, 77.64003), (12.92251, 77.63941), (12.92153, 77.63889), (12.91989, 77.63844), (12.91235, 77.63815),
    (12.91219, 77.64440),
  ]
}

/// How far along a road you are, minute by minute.
nonisolated struct Drive: Sendable {
  let way: Route
  /// When you get to each step of the way, in minutes.
  private let clock: [Double]
  private static let step = 20.0

  /// `slow` is a stretch that's jammed, and how many minutes it adds.
  init(_ way: Route, minutes: Double, slow: (on: ClosedRange<Double>, by: Double)? = nil) {
    var times = [0.0]
    var d = 0.0
    while d < way.length {
      let ease = min(1, 0.4 + d / 200, 0.25 + (way.length - d) / 300)
      times.append(times[times.count - 1] + Self.step / (ease * (1 - 0.6 * way.bend(d))))
      d += Self.step
    }
    let scale = minutes / times[times.count - 1]
    times = times.map { $0 * scale }
    if let slow {
      let steps = times.indices.filter { slow.on.contains(Double($0) * Self.step) }
      for (n, i) in steps.enumerated() { times[i] += slow.by * Double(n + 1) / Double(steps.count) }
      if let last = steps.last { for i in (last + 1)..<times.count { times[i] += slow.by } }
    }
    self.way = way
    clock = times
  }

  var minutes: Double { clock[clock.count - 1] }

  func metres(at minute: Double) -> Double {
    guard minute > 0 else { return 0 }
    guard minute < minutes, let next = clock.firstIndex(where: { $0 > minute }) else { return way.length }
    let a = clock[next - 1], b = clock[next]
    return min((Double(next - 1) + (minute - a) / max(b - a, 0.0001)) * Self.step, way.length)
  }

  func minute(at metres: Double) -> Double {
    let i = (metres / Self.step).clamped(to: 0...Double(clock.count - 1)), low = Int(i)
    guard low < clock.count - 1 else { return minutes }
    return clock[low] + (clock[low + 1] - clock[low]) * (i - Double(low))
  }
}
