import SwiftUI

enum RailScene: String, CaseIterable {
  case normal, arriving, platform, flipped, lost, rush, late, missed

  var name: String {
    switch self {
    case .normal: "Walk to your coach"
    case .arriving: "The train's coming in"
    case .platform: "The platform changes"
    case .flipped: "The train's the other way round"
    case .lost: "It can't tell where you are"
    case .rush: "30 seconds left"
    case .late: "The train's late"
    case .missed: "You missed it"
    }
  }
}

/// Two minutes to find one coach out of twenty.
@Observable
final class RailModel {
  enum Train { case away, coming, stopped, leaving, gone }

  static let name = "Chennai Mail"
  static let number = "12658"
  static let berth = 20
  static let mine = Coach.train.first { $0.code == "B4" }!
  /// Where the stairs up to the footbridge are.
  static let stairs = 324.0
  /// How long it stops for, in seconds.
  static let halt = 120

  let scene: RailScene
  /// When it was meant to come.
  let due: Date
  private(set) var train = Train.away
  /// The platform it's coming to, and the one you're on.
  private(set) var platform = 2
  private(set) var standing = 2
  private(set) var isFlipped = false
  private(set) var isLost = false
  private(set) var isAboard = false
  /// On your way to another platform.
  private(set) var isCrossing = false
  private(set) var isWalking = false
  /// Metres to go. Less than nothing is to the left.
  private(set) var gap = 0
  /// Minutes until it comes.
  private(set) var minutes = 6
  /// Seconds until it goes.
  private(set) var seconds = RailModel.halt
  /// Buzzes you when it's time to walk.
  var callsMe = true
  /// And when you're nearly there.
  var wakesMe = true

  // Where things are, asked on every frame

  /// When it went without you.
  @ObservationIgnored private var leaves = Date.now
  @ObservationIgnored private var from: Double
  @ObservationIgnored private var to: Double
  @ObservationIgnored private var leftAt: Date?
  @ObservationIgnored private var movedAt = Date.now
  @ObservationIgnored private var comesAt: Date?
  @ObservationIgnored private var goesAt: Date?
  @ObservationIgnored private var joints = 0

  /// Quicker than you'd really walk, so it isn't a long wait.
  private static let pace = 9.5
  private static let braking = 8.5

  init(_ scene: RailScene) {
    self.scene = scene
    due = Date.now.adding(minutes: scene == .missed ? 0 : scene == .rush ? -1 : 6)
    from = scene == .arriving ? 197 : scene == .rush || scene == .missed ? 338 : 312
    to = from
    switch scene {
    case .lost: isLost = true
    case .rush:
      train = .stopped
      seconds = 30
      goesAt = .now.addingTimeInterval(30)
    case .missed: train = .stopped
    case .late: minutes = 48
    default: break
    }
    gap = Int((target - from).rounded())
  }

  // MARK: Where

  /// Your own coach's door, the one nearer your berth.
  var door: Double { Self.mine.start(isFlipped: isFlipped) + (isFlipped ? Coach.long - Coach.doorIn : Coach.doorIn) }

  /// When there's no time, the nearest one will do.
  var nearest: (car: Coach, door: Double) {
    var best = (car: Self.mine, door: door)
    for car in Coach.train where !car.code.isEmpty {
      let start = car.start(isFlipped: isFlipped)
      for door in [start + Coach.doorIn, start + Coach.long - Coach.doorIn] where abs(door - from) < abs(best.door - from) {
        best = (car, door)
      }
    }
    return best
  }

  var isRushed: Bool { scene == .rush }
  /// What the bottom of the screen is for.
  enum Mood { case finding, late, missed, aboard }
  var mood: Mood {
    if isAboard { return .aboard }
    if scene == .late { return .late }
    return train == .leaving || train == .gone ? .missed : .finding
  }
  var startsAtCoach: Bool { [.normal, .platform, .flipped].contains(scene) }
  /// How many coaches you'd have to walk through, inside.
  var coachesAway: Int { abs(nearest.car.slot(isFlipped: isFlipped) - Self.mine.slot(isFlipped: isFlipped)) }
  /// The coach whose board is over this part of the platform.
  func board(at metres: Double) -> Coach {
    Coach.train.filter { !$0.code.isEmpty }.min { abs($0.start(isFlipped: isFlipped) + 11.75 - metres) < abs($1.start(isFlipped: isFlipped) + 11.75 - metres) }!
  }
  /// The coach to get on.
  var ride: Coach { isRushed ? nearest.car : Self.mine }
  var target: Double { isCrossing ? Self.stairs : isRushed ? nearest.door : door }
  var isLeft: Bool { gap < 0 }
  var isHere: Bool { abs(gap) < 2 && !isLost && !isCrossing }
  /// Metres, as you'd say it.
  var metres: Int {
    let m = abs(gap)
    return m > 20 ? Int((Double(m) / 5).rounded()) * 5 : m
  }

  func you(at now: Date) -> Double {
    guard let leftAt else { return from }
    let t = (now.timeIntervalSince(leftAt) / (abs(to - from) / Self.pace + 0.8)).clamped(to: 0...1)
    return from + (to - from) * (t + (Double(smooth(t)) - t) * 0.6)
  }

  /// How many metres the train still has to come. Less than nothing once it's pulling out.
  func back(at now: Date) -> Double? {
    let t = now.timeIntervalSince(movedAt)
    switch train {
    case .away, .gone: return nil
    case .coming: return seen * pow(1 - (t / Self.braking).clamped(to: 0...1), 2)
    case .stopped: return 0
    case .leaving:
      // Faster and faster, then steady.
      let top = 6.5
      return t < top ? -1.2 * t * t : -1.2 * top * top - 2.4 * top * (t - top)
    }
  }

  /// Far enough back not to be seen yet.
  private var seen: Double { max(target - Coach.front + 60, 250) }

  // MARK: What happens

  func run() async {
    do {
      switch scene {
      case .normal:
        try await wait(2.6)
        walk()
        try await comeIn(after: 17)
      case .arriving:
        try await wait(1.2)
        walk()
        try await comeIn(after: 0.6)
      case .platform:
        try await wait(2.6)
        walk()
        try await wait(4.2)
        change()
        try await wait(1.1)
        walk()
        try await wait(6.4)
        cross()
        try await wait(1.6)
        walk()
        try await comeIn(after: 15)
      case .flipped:
        try await wait(2.6)
        walk()
        try await wait(4.6)
        turnRound()
        try await wait(1.9)
        walk()
        try await comeIn(after: 12)
      case .missed:
        try await wait(0.7)
        leave()
      case .rush:
        try await wait(1.8)
        walk()
      case .lost, .late: break
      }
    } catch {}
  }

  private func wait(_ seconds: Double) async throws { try await Task.sleep(for: .seconds(seconds)) }

  private func walk() {
    from = you(at: .now)
    to = target
    leftAt = .now
    withAnimation(.move) { isWalking = true }
  }

  private func comeIn(after seconds: Double) async throws {
    comesAt = .now.addingTimeInterval(seconds + Self.braking)
    try await wait(seconds)
    movedAt = .now
    joints = 0
    Haptic.bump(0.5)
    withAnimation(.surface) { train = .coming }
    // Every coach that goes by, until it stops.
    let began = Date.now
    while Date.now.timeIntervalSince(began) < Self.braking {
      try await Task.sleep(for: .milliseconds(12))
      feelItPass()
    }
    Haptic.success()
    goesAt = .now.addingTimeInterval(Double(Self.halt))
    withAnimation(.surface) { train = .stopped }
  }

  private func feelItPass() {
    let now = Date.now
    guard let back = back(at: now) else { return }
    let here = you(at: now)
    let passed = Coach.train.count(where: { Coach.start($0.id) + back < here })
    if passed != joints {
      joints = passed
      let t = now.timeIntervalSince(movedAt) / Self.braking
      Haptic.bump(0.35 + 0.5 * (1 - t))
    }
  }

  private func change() {
    Haptic.warning()
    stopHere()
    withAnimation(.surface) {
      platform = 1
      isCrossing = true
      isWalking = false
      measure()
    }
  }

  private func cross() {
    Haptic.land()
    from = Self.stairs
    to = from
    leftAt = nil
    withAnimation(.smooth(duration: 0.8)) {
      standing = platform
      isCrossing = false
      isWalking = false
      measure()
    }
  }

  private func turnRound() {
    Haptic.warning()
    stopHere()
    withAnimation(.smooth(duration: 1.5)) {
      isFlipped = true
      isWalking = false
      measure()
    }
  }

  private func stopHere() {
    from = you(at: .now)
    to = from
    leftAt = nil
  }

  private func leave() {
    movedAt = .now
    leaves = .now
    withAnimation(.surface) { train = .leaving }
    guard !isAboard else { return }
    Task {
      try? await Task.sleep(for: .seconds(14))
      withAnimation(.surface) { train = .gone }
    }
  }

  /// You're under this coach's board.
  func stand(at metres: Double) {
    Haptic.success()
    from = metres
    to = metres
    leftAt = nil
    withAnimation(.surface) { isLost = false }
    look()
    Task {
      try? await wait(1.4)
      walk()
      try? await comeIn(after: abs(target - from) / Self.pace + 3)
    }
  }

  func getOn() {
    Haptic.success()
    withAnimation(.surface) { isAboard = true }
    Task {
      try? await wait(1.8)
      leave()
    }
  }

  private func measure() { gap = Int((target - you(at: .now)).rounded()) }

  /// Keeps the words up to date.
  func look() {
    let now = Date.now
    set(\.gap, Int((target - you(at: now)).rounded()))
    if isWalking, abs(gap) < 1, leftAt != nil {
      Haptic.success()
      withAnimation(.surface) { isWalking = false }
    }
    if let comesAt, train == .away { set(\.minutes, max(Int((comesAt.timeIntervalSince(now) / 4.2).rounded(.up)), 1)) }
    if let goesAt, train == .stopped {
      set(\.seconds, max(Int(goesAt.timeIntervalSince(now).rounded(.up)), 0))
      if seconds == 0, !isAboard { leave() }
    }
  }

  private func set<V: Equatable>(_ path: ReferenceWritableKeyPath<RailModel, V>, _ value: V) {
    guard self[keyPath: path] != value else { return }
    withAnimation(.swap) { self[keyPath: path] = value }
  }

  // MARK: The words on it

  static let late = 42

  var title: String {
    if isAboard { return "You're on" }
    if isLost { return "Where are you?" }
    if scene == .late { return "\(Self.late) min late" }
    if isCrossing { return "Go to platform \(platform)" }
    switch train {
    case .leaving, .gone: return "You missed it"
    case .stopped where isRushed: return "Get on at \(ride.code)"
    case .stopped where isHere: return "Get on"
    case .coming where isHere: return "Here it comes"
    default: return isHere ? "Wait here" : "Walk \(metres) m \(isLeft ? "left" : "right")"
    }
  }

  var detail: String {
    if isAboard { return "Berth \(Self.berth) is in the third bay" }
    if isLost { return "Look up. Which board are you under?" }
    if scene == .late { return "Now coming at \(due.adding(minutes: Self.late).clock)" }
    if isCrossing { return abs(gap) < 2 ? "Up the stairs and over" : "It's changed. The stairs are \(metres) m \(isLeft ? "left" : "right")" }
    switch train {
    case .leaving, .gone: return "It left at \(leaves.clock)"
    case .stopped where isRushed: return "\(Self.mine.code) is too far now. Walk there inside"
    case .stopped where isHere: return "Berth \(Self.berth), third bay in"
    case .coming where isHere: return "Stay behind the yellow line"
    case .coming: return "It's coming in now"
    default:
      if isHere { return "\(Self.mine.code)'s door opens right here" }
      return isFlipped ? "The train's the other way round today" : "\(Self.mine.code) stops by the tea stall"
    }
  }

  var symbol: String {
    if isAboard { return "bed.double.fill" }
    if isLost { return "questionmark" }
    if scene == .late { return "clock.fill" }
    if isCrossing { return abs(gap) < 2 ? "figure.stairs" : isLeft ? "arrow.left" : "arrow.right" }
    switch train {
    case .leaving, .gone: return "xmark"
    case .stopped where isHere: return "figure.walk.arrival"
    case .coming where isHere: return "tram.fill"
    default: return isHere ? "checkmark" : isLeft ? "arrow.left" : "arrow.right"
    }
  }
}
