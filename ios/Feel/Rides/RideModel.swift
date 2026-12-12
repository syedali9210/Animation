import Observation
import SwiftUI

@Observable
final class RideModel {
  enum Phase: Equatable { case choosing, booking, booked }

  /// Who's driving, once there's a ride.
  enum Driving: Equatable {
    /// Booked ahead, so nobody has been picked yet.
    case later
    case finding
    case coming(Driver)
    case dropped(Driver)
  }

  struct Notice: Hashable {
    enum Tone { case plain, good, warn, bad }
    let symbol: String
    let text: String
    var tone = Tone.plain
  }

  let scene: RideScene
  private(set) var slots: [Slot]
  private(set) var flight: Flight
  private(set) var chosen: Int
  private(set) var car = Car.sedan
  private(set) var phase = Phase.choosing
  private(set) var driving = Driving.later
  private(set) var notice: Notice?
  private(set) var online = true
  /// Full times you asked to hear about.
  private(set) var watching: Set<Int> = []
  /// How far the driver has come, 0…1.
  private(set) var approach = 0.12
  /// Minutes until they're with you.
  private(set) var eta = 0
  private(set) var isHere = false
  private var failures = 0
  private let opened: Date

  init(scene: RideScene) {
    let now = Date.now
    let first = now.adding(minutes: 8).rounded(up: 15)
    self.scene = scene
    opened = now

    let fares: [Int]
    let minutes: [Int]
    if scene == .rain {
      fares = [2140, 2068, 1916, 1742, 1538, 1364, 1271, 1248, 1263, 1231, 1176]
      minutes = [104, 106, 101, 96, 90, 84, 78, 74, 71, 68, 66]
    } else {
      fares = [1462, 1438, 1386, 1297, 1214, 1142, 1158, 1189, 1246, 1231, 1176]
      minutes = [71, 74, 78, 82, 80, 78, 74, 72, 70, 68, 66]
    }
    slots = fares.indices.map { i in
      Slot(
        id: i,
        pickup: i == 0 ? now.adding(minutes: 4) : first.adding(minutes: 15 * (i - 1)),
        minutes: minutes[i],
        fare: fares[i],
        full: scene == .noCars && (2...4).contains(i)
      )
    }
    flight = Flight(leaves: scene == .tooLate ? now.adding(minutes: 122).rounded(up: 5) : first.adding(minutes: 240))
    chosen = 5

    switch scene {
    case .rain:
      chosen = 6
      notice = Notice(symbol: "cloud.rain.fill", text: "Heavy rain until about \(slots[5].pickup.clock). Fares drop after that.")
    case .noCars:
      chosen = 3
    case .tooLate:
      chosen = 0
      notice = Notice(symbol: "exclamationmark.triangle.fill", text: "Even if you leave now, you'd get there \(-spare(slots[0])) min after bag drop closes.", tone: .bad)
    case .offline:
      online = false
      notice = Notice(symbol: "wifi.slash", text: "No signal. These fares are from \(now.adding(minutes: -3).clock).", tone: .warn)
    case .cancelled:
      chosen = 0
      phase = .booked
      driving = .coming(.suresh)
      eta = Driver.suresh.minutes
    case .normal, .priceMoves, .delayed, .fails:
      break
    }
  }

  // MARK: What the screen asks for

  var slot: Slot { slots[chosen] }

  func fare(_ slot: Slot) -> Int { Int((Double(slot.fare) * car.rate).rounded()) }

  func fare(_ slot: Slot, in car: Car) -> Int { Int((Double(slot.fare) * car.rate).rounded()) }

  /// What you'd save by waiting. Negative when waiting costs more.
  var saving: Int { fare(slots[0]) - fare(slot) }

  /// Minutes between getting there and bag drop closing.
  func spare(_ slot: Slot) -> Int { slot.arrival.minutes(until: flight.bagDrop) }

  /// The first time that gets you there too late.
  var firstLate: Int { slots.firstIndex { spare($0) < 0 } ?? slots.count }

  /// A bar's height, as a share of the dearest one.
  func height(of fare: Int) -> CGFloat {
    let dearest = slots.map(self.fare).max() ?? 1
    return CGFloat(fare) / CGFloat(dearest)
  }

  /// The next time with a car free.
  var nextFree: Slot? { slots.first { !$0.full && $0.id > chosen } }

  // MARK: What the person does

  func choose(_ index: Int) {
    guard index != chosen, phase == .choosing else { return }
    let wasLate = chosen >= firstLate
    withAnimation(.swap) { chosen = index }
    if index >= firstLate, !wasLate { Haptic.edge() } else { Haptic.tick() }
  }

  func take(_ car: Car) {
    Haptic.tick()
    withAnimation(.surface) { self.car = car }
  }

  func watch() {
    Haptic.land()
    withAnimation(.swap) {
      if watching.contains(chosen) { watching.remove(chosen) } else { watching.insert(chosen) }
    }
  }

  func book() async {
    guard phase == .choosing, online, !slot.full else { return }
    Haptic.land()
    withAnimation(.swap) {
      phase = .booking
      if notice?.tone == .bad { notice = nil }
    }
    guard await pause(1.3) else { return }

    if scene == .fails, failures < 3 {
      failures += 1
      Haptic.failure()
      withAnimation(.surface) {
        phase = .choosing
        notice = failures < 3
          ? Notice(symbol: "exclamationmark.circle.fill", text: "That didn't go through. You haven't been charged.", tone: .bad)
          : Notice(symbol: "exclamationmark.circle.fill", text: "Still not going through. Give it a minute, then try once more.", tone: .bad)
      }
      return
    }

    Haptic.success()
    withAnimation(.surface) {
      phase = .booked
      notice = nil
      driving = chosen == 0 ? .finding : .later
    }
    guard chosen == 0, await pause(2.6), phase == .booked else { return }
    send(.suresh, from: 0.12)
    Haptic.success()
    await drive()
  }

  func change() {
    Haptic.land()
    withAnimation(.surface) {
      phase = .choosing
      notice = nil
    }
  }

  func cancel() {
    Haptic.warning()
    let words = if case .coming(let driver) = driving { "Cancelled. The ₹50 goes to \(driver.name)." } else { "Cancelled. You weren't charged." }
    withAnimation(.surface) {
      phase = .choosing
      driving = .later
      notice = Notice(symbol: "checkmark", text: words, tone: .good)
    }
  }

  // MARK: What happens on its own

  func run() async {
    Haptic.prepare()
    switch scene {
    case .normal, .rain, .noCars, .tooLate, .fails:
      break
    case .priceMoves:
      guard await pause(3.2), phase == .choosing else { return }
      raiseFares()
    case .delayed:
      guard await pause(2.6), phase == .choosing else { return }
      delayFlight()
    case .offline:
      guard await pause(7) else { return }
      reconnect()
    case .cancelled:
      await loseDriver()
    }
  }

  private func raiseFares() {
    let before = fare(slot)
    Haptic.bump(0.6)
    withAnimation(.surface) {
      for i in slots.indices { slots[i].fare = Int(Double(slots[i].fare) * (1.032 + 0.004 * Double(i))) }
      notice = Notice(symbol: "arrow.up.right", text: "Fares just went up. This one is \((fare(slot) - before).rupees) more.", tone: .warn)
    }
  }

  private func delayFlight() {
    Haptic.bump()
    withAnimation(.surface) {
      flight.late = 40
      notice = Notice(symbol: "checkmark", text: "Your flight is 40 min late, so every time here works.", tone: .good)
    }
  }

  private func reconnect() {
    Haptic.success()
    withAnimation(.surface) {
      online = true
      for i in slots.indices { slots[i].fare += [0, 18, -12, 24, 9, -16, 21, -8, 14, 6, -10][i] }
      notice = Notice(symbol: "checkmark", text: "You're back online. Fares are up to date.", tone: .good)
    }
  }

  private func loseDriver() async {
    async let driving: Void = drive(for: 3.6)
    guard await pause(3.6) else { return }
    await driving
    guard phase == .booked else { return }
    Haptic.warning()
    withAnimation(.surface) { self.driving = .dropped(.suresh) }
    guard await pause(3.2), phase == .booked else { return }
    send(.ramesh, from: 0.4)
    Haptic.success()
    await drive()
  }

  private func send(_ driver: Driver, from start: Double) {
    approach = start
    isHere = false
    eta = driver.minutes
    withAnimation(.surface) { driving = .coming(driver) }
  }

  /// Brings the driver closer, a little at a time.
  private func drive(for seconds: Double = 90) async {
    guard case .coming(let driver) = driving else { return }
    let end = Date.now.addingTimeInterval(seconds), start = approach
    while Date.now < end, !isHere, phase == .booked {
      guard await pause(0.05), driving == .coming(driver) else { return }
      withAnimation(.linear(duration: 0.05)) { approach = min(approach + 0.0011, 1) }
      let left = max(Int((Double(driver.minutes) * (1 - approach) / (1 - start)).rounded(.up)), 1)
      if left != eta { withAnimation(.swap) { eta = left } }
      if approach >= 0.99 {
        Haptic.success()
        withAnimation(.surface) { isHere = true }
      }
    }
  }

  /// False when the screen closed while waiting.
  private func pause(_ seconds: Double) async -> Bool {
    (try? await Task.sleep(for: .seconds(seconds))) != nil
  }
}
