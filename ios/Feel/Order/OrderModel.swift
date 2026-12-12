import SwiftUI

enum OrderScene: String, CaseIterable {
  case normal, riding, missing, rain, lost, unsure, fails

  var name: String {
    switch self {
    case .normal: "It goes through"
    case .riding: "It's on the way"
    case .missing: "Something runs out"
    case .rain: "It starts to rain"
    case .lost: "The rider's signal drops"
    case .unsure: "Your signal drops"
    case .fails: "It doesn't go through"
    }
  }
}

/// One order, from a full bag to your door.
@Observable
final class OrderModel {
  enum Phase: Int, Comparable {
    /// Still choosing.
    case bag
    /// It didn't work.
    case stuck
    /// Asking the kitchen.
    case placing
    /// The signal went, so we don't know yet.
    case checking
    /// It worked.
    case placed
    /// Being cooked and packed.
    case packing
    /// Ravi's got it.
    case riding
    /// Downstairs, at your gate.
    case gate
    case delivered

    static func < (a: Phase, b: Phase) -> Bool { a.rawValue < b.rawValue }
  }

  /// What's being ordered. Once it's placed, the order keeps its own copy.
  private(set) var shop: ShopModel
  let scene: OrderScene
  private(set) var ride: Ride
  private(set) var phase = Phase.bag
  private(set) var arrival = Date.now
  /// It was placed, then taken back.
  private(set) var wasCancelled = false
  /// Being taken back right now.
  private(set) var isUnwinding = false
  /// Ran out while it was being packed.
  private(set) var missing: Dish?
  private(set) var isRaining = false
  /// Seconds left to add something.
  private(set) var secondsLeft = OrderModel.window
  /// Goes up each time it doesn't go through.
  private(set) var failures = 0
  /// You said you're on your way down.
  private(set) var isComing = false
  /// The green has reached the top of the screen.
  var isWallUp = false
  /// The map's all that's under the order now.
  var isMapUp = false
  /// Ravi, the road and your door are on it.
  var isOnMap = false
  @ObservationIgnored private var droppedAt = Date.now
  /// Someone's asleep.
  var isQuiet = false
  var stars = 0
  /// What went wrong, if it did.
  var wrong: Set<String> = []
  /// Goes up each time something lands on the scooter.
  var landings = 0
  var tosses: [Toss] = []
  /// Where the kitchen is on the screen.
  @ObservationIgnored var kitchen: () -> CGPoint = { .zero }

  static let window = 15
  /// Things people add at the last minute, that you haven't got already.
  private(set) var extras: [Dish] = []
  let swap = Dish.samosa

  /// The shop's bag, which starts again once this is on its way.
  @ObservationIgnored private let bag: ShopModel
  @ObservationIgnored private var tries = 0
  @ObservationIgnored private var work: Task<Void, Never>?

  init(shop: ShopModel, scene: OrderScene) {
    self.shop = shop
    self.scene = scene
    bag = shop
    ride = Ride(slowly: scene == .rain || shop.isRaining, losesSignal: scene == .lost)
  }

  var isPlaced: Bool { phase >= .placed }
  var hasLeft: Bool { phase >= .riding }
  /// Ordered while the shop's shut.
  var isForMorning: Bool { !shop.isOpen }

  /// "Home by 5:24 pm"
  var promise: String { "\(shop.place.name) by \(arrival.clock.lowercased())" }

  /// The one thing you'd want to know.
  var headline: String {
    switch phase {
    case .riding: ride.minutes == 1 ? "1 minute" : "\(ride.minutes) minutes"
    case .gate: "Ravi's at your gate"
    case .delivered: "Dig in"
    default: promise
    }
  }

  /// What's happening to it now.
  var doing: String {
    switch phase {
    case .riding:
      if ride.silence != nil { return "Lost Ravi's signal on \(ride.street)" }
      if ride.isStopped { return "Waiting at the \(ride.street) signal" }
      return isRaining ? "\(ride.distance) away, riding slowly in the rain" : "\(ride.distance) away, on \(ride.street)"
    case .gate: return "\(shop.total.rupees) at the door, cash or UPI"
    case .delivered: return "Dropped off at \(droppedAt.clock.lowercased())"
    default:
      if missing != nil { return "The kitchen needs to know one thing" }
      if isForMorning { return "The kitchen opens at 6, and yours goes first" }
      if isRaining { return "It's raining, so it'll take a bit longer" }
      return "It's on the stove"
    }
  }

  /// Something to see before you read it.
  var sign: String? {
    if isRaining, phase <= .riding { return "cloud.rain.fill" }
    switch phase {
    case .packing: return missing != nil ? "exclamationmark.circle.fill" : isForMorning ? "moon.fill" : "frying.pan.fill"
    case .riding: return ride.silence == nil ? nil : "antenna.radiowaves.left.and.right.slash"
    default: return nil
    }
  }

  /// What it says above the rider.
  var riderTag: String {
    switch phase {
    case .riding: ride.silence.map { "Seen \($0) s ago" } ?? (ride.isStopped ? "Red light" : ride.distance)
    case .gate: "Here"
    case .delivered: ""
    default: "Ravi"
    }
  }

  func place() {
    guard phase <= .stuck, shop.isOnline, shop.count > 0 else { return }
    work?.cancel()
    work = Task { await run() }
  }

  /// Straight to the road.
  func jump() {
    guard phase == .bag else { return }
    arrival = shop.arrival ?? .now
    shop = bag.copy()
    isMapUp = true
    isOnMap = true
    phase = .packing
    secondsLeft = 0
    work = Task {
      guard await wait(0.9) else { return }
      await deliver()
    }
  }

  private func run() async {
    tries += 1
    Haptic.land()
    withAnimation(.surface) {
      wasCancelled = false
      phase = .placing
    }
    guard await wait(1.15) else { return }

    if scene == .fails, tries == 1 {
      Haptic.failure()
      failures += 1
      withAnimation(.flick) { phase = .stuck }
      return
    }
    if scene == .unsure, tries == 1 {
      Haptic.warning()
      withAnimation(.surface) { phase = .checking }
      guard await wait(3.4) else { return }
    }

    arrival = shop.arrival ?? .now
    secondsLeft = Self.window
    isRaining = shop.isRaining
    shop = bag.copy()
    bag.empty()
    extras = shop.pairings.filter { $0 != swap }
    phase = .placed
    AccessibilityNotification.Announcement("Order placed. \(promise)").post()
    guard await wait(2.7) else { return }
    startPacking()
    guard await pack() else { return }
    await deliver()
  }

  /// Straight on from the celebration.
  func startPacking() {
    guard phase == .placed else { return }
    phase = .packing
  }

  private func pack() async -> Bool {
    guard !isForMorning else { return false }
    var passed = 0
    while secondsLeft > 0 {
      guard await wait(1) else { return false }
      passed += 1
      if passed == 2 { await surprise() }
      // Nobody leaves until they know what to bring.
      if missing == nil { secondsLeft -= 1 }
    }
    return true
  }

  private func surprise() async {
    if scene == .missing, shop.inBag(.momos) > 0 {
      Haptic.warning()
      withAnimation(.surface) { missing = .momos }
    }
    if scene == .rain {
      Haptic.land()
      withAnimation(.easeInOut(duration: 0.8)) { isRaining = true }
      guard await wait(0.9) else { return }
      withAnimation(.surface) { arrival = arrival.adding(minutes: 12) }
    }
  }

  /// The ride, then your door.
  private func deliver() async {
    Haptic.bump(0.7)
    ride.start()
    withAnimation(.surface) { phase = .riding }
    AccessibilityNotification.Announcement("Ravi's left the kitchen").post()
    while !ride.isThere {
      guard await wait(0.1) else { return }
      ride.look()
    }
    Haptic.success()
    withAnimation(.surface) { phase = .gate }
    AccessibilityNotification.Announcement("Ravi's at your gate").post()
    for _ in 0..<70 where !isComing {
      guard await wait(0.2) else { return }
    }
    if isComing { guard await wait(2.4) else { return } }
    Haptic.success()
    droppedAt = .now
    withAnimation(.surface) { phase = .delivered }
  }

  private func wait(_ seconds: Double) async -> Bool {
    try? await Task.sleep(for: .seconds(seconds))
    return !Task.isCancelled
  }

  // After it's placed

  func comeDown() {
    guard !isComing else { return }
    Haptic.land()
    withAnimation(.surface) { isComing = true }
  }

  func takeSwap() {
    guard let missing else { return }
    Haptic.success()
    withAnimation(.surface) {
      for _ in 0..<shop.inBag(missing) { shop.remove(missing) }
      shop.add(swap)
      self.missing = nil
    }
  }

  func leaveOut() {
    guard let missing else { return }
    Haptic.land()
    withAnimation(.surface) {
      for _ in 0..<shop.inBag(missing) { shop.remove(missing) }
      self.missing = nil
    }
  }

  func addExtra(_ dish: Dish, from: CGRect) {
    let coming = tosses.filter { $0.dish == dish }.count
    guard !hasLeft, shop.inBag(dish) + coming < dish.most else {
      Haptic.edge()
      return
    }
    Haptic.tick()
    let toss = Toss(dish: dish, from: from, to: kitchen(), end: 26)
    if UIAccessibility.isReduceMotionEnabled { land(toss) } else { tosses.append(toss) }
  }

  func land(_ toss: Toss) {
    tosses.removeAll { $0.id == toss.id }
    withAnimation(.surface) { shop.add(toss.dish) }
    landings += 1
    Haptic.land()
  }

  func cancel() {
    guard !hasLeft else { return }
    work?.cancel()
    Haptic.warning()
    isUnwinding = true
  }

  /// It's off the road, so everything goes back in the bag.
  func unwound() {
    isUnwinding = false
    missing = nil
    bag.put(shop.lines)
    shop = bag
    withAnimation(.surface) {
      wasCancelled = true
      phase = .bag
    }
  }

  func stop() { work?.cancel() }
}
