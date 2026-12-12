import CoreLocation
import SwiftUI

/// Ravi's ride, from the kitchen to your gate.
@Observable
final class Ride {
  /// The street it's on.
  private(set) var street = Road.street(0)
  /// Metres from your door, as the crow flies.
  private(set) var away = Road.away(0)
  private(set) var minutes: Int
  /// Waiting for a red light.
  private(set) var isStopped = false
  /// Seconds since the rider's phone last said where it was, if that's been a while.
  private(set) var silence: Int?
  private(set) var isThere = false

  /// How far along it is, every thirtieth of a second.
  @ObservationIgnored private let track: [Double]
  @ObservationIgnored private let quiet: ClosedRange<Double>?
  @ObservationIgnored private var started: Date?
  @ObservationIgnored private let longest: Int
  /// Where the signal is, in seconds.
  @ObservationIgnored private let red: ClosedRange<Double>

  init(slowly: Bool = false, losesSignal: Bool = false) {
    let drive = Self.drive(slowly: slowly)
    track = drive.track
    red = drive.red
    longest = slowly ? 10 : 7
    minutes = slowly ? 10 : 7
    quiet = losesSignal ? (drive.red.upperBound + 1.5)...(drive.red.upperBound + 9.5) : nil
  }

  var isMoving: Bool { started != nil && !isThere && !isStopped && silence == nil }

  func start() { started = .now }

  /// How far along the road the rider is, as far as we know. The map asks on every frame.
  var metres: Double {
    guard let started else { return 0 }
    let t = Date.now.timeIntervalSince(started)
    guard let quiet, t > quiet.lowerBound else { return at(t) }
    let last = at(quiet.lowerBound)
    guard t > quiet.upperBound else { return last }
    // Heard from again, so the scooter catches up.
    return last + (at(t) - last) * Double(smooth((t - quiet.upperBound) / 1.6))
  }

  /// Keeps the words up to date with the road.
  func look() {
    guard let started else { return }
    let t = Date.now.timeIntervalSince(started), d = metres, all = Double(track.count) / 30
    set(\.street, Road.street(d))
    set(\.away, Self.round(Road.away(d)))
    set(\.minutes, max(Int(((all - t) / all * Double(longest)).rounded(.up)), 1))
    set(\.isStopped, red.contains(t))
    // Ten seconds on the road for each of ours.
    set(\.silence, quiet.flatMap { $0.contains(t) ? Int((t - $0.lowerBound) * 5) + 20 : nil })
    set(\.isThere, t >= all)
  }

  private func set<V: Equatable>(_ path: ReferenceWritableKeyPath<Ride, V>, _ value: V) {
    guard self[keyPath: path] != value else { return }
    withAnimation(.swap) { self[keyPath: path] = value }
  }

  /// To the nearest thing you'd say out loud.
  private static func round(_ metres: Double) -> Double {
    let step = metres >= 1000 ? 100.0 : metres >= 200 ? 50 : 10
    return max((metres / step).rounded() * step, 10)
  }

  /// "1.2 km", "450 m"
  var distance: String { Self.words(away) }

  static func words(_ metres: Double) -> String {
    metres >= 1000 ? "\((metres / 1000).formatted(.number.precision(.fractionLength(0...1)))) km" : "\(Int(metres)) m"
  }

  private func at(_ t: Double) -> Double {
    let i = t * 30, a = Int(i)
    guard a < track.count - 1 else { return Road.gate }
    return track[max(a, 0)] + (track[a + 1] - track[a]) * (i - Double(a))
  }

  /// Rides the whole way once: slower round corners, stopping at the signal, easing up to the gate.
  private static func drive(slowly: Bool) -> (track: [Double], red: ClosedRange<Double>) {
    let step = 1.0 / 30
    var d = 0.0, v = 0.0, waited = 0.0, track = [0.0], stop = 0.0
    while d < Road.gate - 0.4, track.count < 30 * 150 {
      let rest = Road.gate - d
      // Fast while it's a dot on the map, and slower as it looks closer.
      var aim = 30 + 230 * pow(rest / Road.gate, 1.15)
      if slowly { aim *= 0.8 }
      aim *= 1 - 0.5 * Road.bend(d + v * 0.25)
      let gap = Road.signal - 14 - d
      if waited < 2.6, gap < 260 {
        if gap < 1.5 {
          if waited == 0 { stop = Double(track.count) * step }
          waited += step
          aim = 0
          v = 0
        } else {
          aim = min(aim, (2 * 62 * gap).squareRoot())
        }
      }
      aim = min(aim, (2 * 14 * rest).squareRoot() + 2)
      v += (aim - v).clamped(to: -150 * step...80 * step)
      d += max(v, 0) * step
      track.append(min(d, Road.gate))
    }
    return (track, stop...(stop + 2.6))
  }
}
