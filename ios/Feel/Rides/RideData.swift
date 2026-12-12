import CoreLocation
import Foundation
import MapKit

/// Everything that can happen while you book a ride.
enum RideScene: String, CaseIterable {
  case normal, rain, noCars, priceMoves, delayed, tooLate, offline, fails, cancelled

  var name: String {
    switch self {
    case .normal: "You've a flight to catch"
    case .rain: "It's raining hard"
    case .noCars: "Some times are full"
    case .priceMoves: "Fares go up as you look"
    case .delayed: "The flight is late"
    case .tooLate: "There isn't enough time"
    case .offline: "There's no signal"
    case .fails: "Booking won't go through"
    case .cancelled: "The driver cancels"
    }
  }
}

/// One time you could be picked up.
struct Slot: Identifiable, Equatable {
  let id: Int
  let pickup: Date
  /// How long the drive takes if you leave then.
  let minutes: Int
  /// In a sedan. Other cars are worked out from it.
  var fare: Int
  var full = false

  var arrival: Date { pickup.adding(minutes: minutes) }
}

struct Flight: Equatable {
  let name = "IndiGo to Delhi"
  var leaves: Date
  var late = 0

  /// IndiGo stops taking bags an hour before a domestic flight.
  var bagDrop: Date { leaves.adding(minutes: late - 60) }
  var departure: Date { leaves.adding(minutes: late) }
}

enum Car: String, CaseIterable, Identifiable {
  case hatchback, sedan, suv

  var id: Self { self }

  var name: String {
    switch self {
    case .hatchback: "Hatchback"
    case .sedan: "Sedan"
    case .suv: "SUV"
    }
  }

  var symbol: String { self == .suv ? "suv.side.fill" : "car.side.fill" }

  var room: String {
    switch self {
    case .hatchback: "4 seats, 1 bag"
    case .sedan: "4 seats, 2 bags"
    case .suv: "6 seats, 4 bags"
    }
  }

  var rate: Double {
    switch self {
    case .hatchback: 0.84
    case .sedan: 1
    case .suv: 1.47
    }
  }
}

struct Driver: Equatable {
  let name: String
  let paint: String
  /// What they come in, for each kind of car you can ask for.
  let makes: [Car: String]
  let plate: String
  let rating: String
  let minutes: Int

  func make(_ car: Car) -> String { makes[car] ?? "car" }

  static let suresh = Driver(
    name: "Suresh", paint: "white", makes: [.hatchback: "WagonR", .sedan: "Dzire", .suv: "Ertiga"],
    plate: "KA 05 AB 4412", rating: "4.86", minutes: 4
  )
  static let ramesh = Driver(
    name: "Ramesh", paint: "silver", makes: [.hatchback: "Celerio", .sedan: "Aura", .suv: "Carens"],
    plate: "KA 51 AA 2087", rating: "4.91", minutes: 4
  )
}

/// Koramangala to the airport, up through Hebbal.
enum RideRoute {
  static let points: [CLLocationCoordinate2D] = [
    (12.93462, 77.61896), (12.93472, 77.61700), (12.93629, 77.61731), (12.93627, 77.61652), (12.93434, 77.61233),
    (12.94198, 77.60823), (12.95186, 77.60514), (12.96192, 77.60669), (12.96584, 77.60679), (12.96796, 77.60625),
    (12.97228, 77.60425), (12.97285, 77.60329), (12.97301, 77.60142), (12.97579, 77.60168), (12.97654, 77.60088),
    (12.97657, 77.59926), (12.98107, 77.59703), (12.98256, 77.59260), (12.98304, 77.59226), (12.98467, 77.58833),
    (12.98657, 77.58887), (12.98905, 77.58600), (12.99344, 77.58505), (13.00050, 77.58410), (13.02037, 77.58389),
    (13.02796, 77.58585), (13.03314, 77.58813), (13.03631, 77.58914), (13.04071, 77.58969), (13.04433, 77.59099),
    (13.04666, 77.59142), (13.04926, 77.59262), (13.05278, 77.59348), (13.06537, 77.59323), (13.07361, 77.59262),
    (13.08152, 77.59319), (13.08314, 77.59355), (13.08978, 77.59628), (13.09446, 77.59741), (13.10479, 77.60084),
    (13.11826, 77.60891), (13.13592, 77.61729), (13.13695, 77.61750), (13.14376, 77.61740), (13.14782, 77.61812),
    (13.15440, 77.62168), (13.16552, 77.63000), (13.17455, 77.63422), (13.19098, 77.64627), (13.19244, 77.64786),
    (13.19888, 77.65724), (13.19981, 77.65797), (13.20204, 77.65873), (13.20253, 77.65947), (13.20224, 77.66054),
    (13.19913, 77.66302), (13.19841, 77.66516), (13.19813, 77.67928), (13.19972, 77.67933), (13.19948, 77.70600),
  ].map { CLLocationCoordinate2D(latitude: $0.0, longitude: $0.1) }

  static let start = points[0]
  static let end = points[points.count - 1]

  /// Palace Grounds to the Hebbal flyover, which jams first and clears last.
  static let hebbal = Array(points[22...32])
  /// Hosur Road into Richmond Town, which only jams at the worst of it.
  static let richmond = Array(points[4...11])

  /// The whole trip.
  static let frame: MKMapRect = {
    let box = MKPolyline(coordinates: points, count: points.count).boundingMapRect
    return box.insetBy(dx: -box.width * 0.34, dy: -box.height * 0.1)
  }()

  /// The last stretch the driver covers on the way to you.
  static let lastStretch = Array(points[0...5].reversed())

  /// The driver's way to you, with room for the tag on the right.
  static let nearby = MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 12.9384, longitude: 77.6151), latitudinalMeters: 1400, longitudinalMeters: 1860)

  /// Where the driver is, and which way they're facing, 0…1 along the last stretch.
  static func car(at progress: Double) -> (place: CLLocationCoordinate2D, heading: Double) {
    let legs = zip(lastStretch, lastStretch.dropFirst()).map { a, b in
      (a, b, MKMapPoint(a).distance(to: MKMapPoint(b)))
    }
    var left = legs.reduce(0) { $0 + $1.2 } * min(max(progress, 0), 1)
    for (a, b, length) in legs {
      if left <= length || b.latitude == lastStretch.last?.latitude {
        let t = length > 0 ? min(left / length, 1) : 0
        let place = CLLocationCoordinate2D(
          latitude: a.latitude + (b.latitude - a.latitude) * t,
          longitude: a.longitude + (b.longitude - a.longitude) * t
        )
        let east = (b.longitude - a.longitude) * cos(a.latitude * .pi / 180)
        return (place, atan2(east, b.latitude - a.latitude))
      }
      left -= length
    }
    return (start, 0)
  }

  /// That road in short pieces, so what's been driven can be taken up without redrawing the rest.
  static let pieces: [[CLLocationCoordinate2D]] = (0..<64).map { road(from: Double($0) / 64, to: Double($0 + 1) / 64) }

  private static func road(from a: Double, to b: Double) -> [CLLocationCoordinate2D] {
    let legs = zip(lastStretch, lastStretch.dropFirst()).map { (corner: $1, length: MKMapPoint($0).distance(to: MKMapPoint($1))) }
    let all = legs.reduce(0) { $0 + $1.length }
    var points = [car(at: a).place], run = 0.0
    for leg in legs {
      run += leg.length
      if run > a * all + 0.1, run < b * all - 0.1 { points.append(leg.corner) }
    }
    points.append(car(at: b).place)
    return points
  }
}
