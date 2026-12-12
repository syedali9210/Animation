import CoreLocation
import SwiftUI

enum HomeScene: String, CaseIterable {
  case normal, close, traffic, wrong, quiet, battery, rough, off

  var name: String {
    switch self {
    case .normal: "Heading home"
    case .close: "Almost home"
    case .traffic: "Stuck in traffic"
    case .wrong: "The cab goes the wrong way"
    case .quiet: "No signal"
    case .battery: "The phone's about to die"
    case .rough: "Only a rough location"
    case .off: "Location is off"
    }
  }

  /// Already sharing when it opens.
  var isUnderway: Bool { [.close, .traffic, .wrong, .quiet].contains(self) }
}

struct ChatLine: Identifiable, Equatable {
  enum What: Equatable {
    case words(String)
    /// Where you are, for as long as you share it.
    case trip
    /// What's left of one that you stopped.
    case over(String, String)
    case time(String)
    case note(String, symbol: String)
  }

  let id = UUID()
  var what: What
  var isMine = false

  var isBubble: Bool {
    switch what {
    case .words, .trip, .over: true
    default: false
    }
  }
}

/// A chat with Amma, and a trip home they can watch.
@Observable
final class HomeModel {
  enum Step { case chatting, choosing, sending, sharing }
  enum Ending: Equatable { case home(Date), stopped, timeUp }
  /// Being asked if you're all right.
  enum Check { case asking, help, told }
  enum Call: Equatable { case none, calling, ringing, talking(Date) }

  static let cab = "KA 05 AH 7213"
  static let patience = 20

  let scene: HomeScene
  private(set) var step: Step
  private(set) var lines: [ChatLine]
  private(set) var isAmmaTyping = false
  /// Under the last thing you sent.
  private(set) var receipt = ""
  /// How long to share for, in minutes. Not a whole number while it's being dragged.
  var span: Double
  /// Ask if you're all right when you should be home and aren't.
  var checksIn = true
  var isExact: Bool
  var isAllowed: Bool

  // While it's being shared

  /// Minutes from home.
  private(set) var left: Int
  private(set) var street: String
  /// Metres along the road, when it's only roughly.
  private(set) var around = 0.0
  /// Minutes since Amma's heard from this phone, if that's been a while.
  private(set) var silence: Int?
  /// Minutes it's running late.
  private(set) var delay = 0
  private(set) var isAstray = false
  private(set) var isHome = false
  private(set) var ending: Ending?
  private(set) var isFolded = false
  private(set) var check: Check?
  private(set) var secondsLeft = HomeModel.patience
  private(set) var call = Call.none

  @ObservationIgnored private(set) var drive: Drive
  /// How long it takes when nothing's in the way.
  @ObservationIgnored private let usual: Double
  /// Minutes into the trip when it was last started, and when that was.
  @ObservationIgnored private var head: Double
  @ObservationIgnored private var began: Date?
  /// Minutes on the road for each second here.
  @ObservationIgnored private var pace = 1.0
  /// Whether it stops at your door, or so many minutes into the trip.
  @ObservationIgnored private var endsHome = true
  @ObservationIgnored private var endsAt = 0.0
  @ObservationIgnored private var wasAsked = false
  @ObservationIgnored private var asked: Date?
  @ObservationIgnored private var replies = ["Okay kanna", "Seri. Call me when you reach", "Okay"]

  static let jam = 4920.0...6822.0
  private static let quiet = 9.0...17.0

  init(_ scene: HomeScene) {
    self.scene = scene
    usual = 26
    switch scene {
    case .wrong: drive = Drive(WayHome.wrong, minutes: 34)
    case .traffic: drive = Drive(WayHome.usual, minutes: 26, slow: (Self.jam, 12))
    default: drive = Drive(WayHome.usual, minutes: 26)
    }
    switch scene {
    case .close: head = 21.6
    case .traffic: head = 6
    case .wrong: head = 2.2
    case .quiet: head = 5
    default: head = 0
    }
    isExact = scene != .rough
    isAllowed = scene != .off
    span = scene == .rough ? 60 : usual
    left = Int((usual - head).rounded(.up))
    street = drive.way.street(drive.metres(at: head))
    step = scene.isUnderway ? .sharing : .chatting
    lines = Self.talk
    if scene.isUnderway {
      lines.append(ChatLine(what: .trip, isMine: true))
      receipt = "Read"
      pace = scene == .wrong ? 0.45 : scene == .close ? 0.55 : 1
    }
  }

  private static var talk: [ChatLine] {
    let calendar = Calendar.current
    let yesterday = calendar.date(byAdding: .day, value: -1, to: .now) ?? .now
    let earlier = calendar.date(bySettingHour: 18, minute: 42, second: 0, of: yesterday) ?? yesterday
    return [
      ChatLine(what: .time("Yesterday \(earlier.clock)")),
      ChatLine(what: .words("Did the plumber come?")),
      ChatLine(what: .words("Came and fixed the tap. Charged 400"), isMine: true),
      ChatLine(what: .words("400 for one tap!")),
      ChatLine(what: .time("Today \(Date.now.adding(minutes: -34).clock)")),
      ChatLine(what: .words("When are you leaving?")),
      ChatLine(what: .words("Half an hour, ma"), isMine: true),
      ChatLine(what: .words("Started?")),
      ChatLine(what: .words("Yes, just got in the cab"), isMine: true),
      ChatLine(what: .words("Send me your location, kanna")),
    ]
  }

  // MARK: Choosing how long

  /// Minutes to your door from here.
  var homeIn: Double { known - head }
  /// Whether it'll stop when you get home, rather than at a set time.
  var isUntilHome: Bool { isExact && abs(span - homeIn) < 0.5 }
  /// Where you'd be when it stops.
  var reach: Double { drive.metres(at: head + span) }
  var here: Double { drive.metres(at: head) }
  var whole: Int { Int(isUntilHome ? homeIn.rounded(.up) : span.rounded()) }

  func choose() {
    guard step == .chatting else { return }
    step = .choosing
    if ending != nil { span = homeIn }
  }

  func dismiss() {
    if step == .choosing { step = .chatting }
  }

  /// Turns on the exact spot, so it knows when you're home.
  func beExact() {
    Haptic.land()
    withAnimation(.surface) {
      isExact = true
      span = homeIn
    }
  }

  // MARK: Sharing

  func send() {
    guard step == .choosing else { return }
    step = .sending
    endsHome = isUntilHome
    endsAt = head + span
    if let old = lines.firstIndex(where: { $0.what == .trip }) { lines[old].what = .over(title, detail) }
    ending = nil
    isFolded = false
    isHome = false
    left = Int(homeIn.rounded(.up))
    receipt = ""
    lines.append(ChatLine(what: .trip, isMine: true))
  }

  /// The card's become a message.
  func sent() {
    guard step == .sending else { return }
    step = .sharing
    begin()
    withAnimation(.swap) { receipt = "Delivered" }
    Task {
      try? await Task.sleep(for: .seconds(1.8))
      withAnimation(.swap) { receipt = "Read" }
    }
  }

  func begin() {
    guard began == nil, ending == nil else { return }
    began = .now
  }

  /// Minutes into the trip.
  private var minute: Double { began.map { head + Date.now.timeIntervalSince($0) * pace } ?? head }
  /// What the clock says out there. Trips here go by faster than real ones.
  var now: Date { Date.now.addingTimeInterval(skipped + skipping) }
  private var skipping: TimeInterval { (minute - head) * (60 - 1 / pace) }
  @ObservationIgnored private var skipped: TimeInterval = 0

  /// How far along the road Amma can see you. Asked on every frame.
  var metres: Double {
    let m = minute
    if scene == .quiet, m > Self.quiet.lowerBound {
      let last = drive.metres(at: Self.quiet.lowerBound)
      guard m > Self.quiet.upperBound else { return last }
      // Heard from again, so it catches up.
      return last + (drive.metres(at: m) - last) * Double(smooth((m - Self.quiet.upperBound) / 1.4))
    }
    if scene == .battery, began != nil {
      // Only every third minute.
      let third = (m / 3).rounded(.down) * 3
      let a = drive.metres(at: max(third - 3, head)), b = drive.metres(at: max(third, head))
      return a + (b - a) * Double(smooth((m - third) / 0.7))
    }
    return drive.metres(at: m)
  }

  /// Roughly where you are: somewhere in a circle this many metres across from the middle of it.
  static let blur = 1900.0
  var area: CLLocationCoordinate2D { Road.from(drive.way.place(step == .sharing ? around : here), 600, toward: 140) }

  /// It's only known to be longer once it's happened.
  private var known: Double { scene == .traffic && delay > 0 || scene == .wrong && wasAsked ? drive.minutes : usual }

  /// Keeps the words up to date with the road.
  func look() {
    guard began != nil, ending == nil else { return }
    let m = minute
    if scene == .traffic, delay == 0, m > 9 {
      Haptic.warning()
      withAnimation(.surface) {
        delay = 12
        lines.append(ChatLine(what: .note("Traffic ahead. You'll be home by \(now.adding(minutes: Int(drive.minutes - m)).clock)", symbol: "car.2.fill")))
      }
    }
    set(\.left, max(Int((known - m).rounded(.up)), 0))
    set(\.street, drive.way.street(metres))
    set(\.silence, scene == .quiet && Self.quiet.contains(m) ? Int(m - Self.quiet.lowerBound) + 1 : nil)
    if scene == .wrong { watch() }
    if !isExact { set(\.around, drive.metres(at: (m / 3).rounded(.down) * 3)) }
    if isExact, !isHome, m >= drive.minutes { arrive() }
    if !endsHome, m >= endsAt { finish(isHome ? .home(now) : .timeUp) }
  }

  private func set<V: Equatable>(_ path: ReferenceWritableKeyPath<HomeModel, V>, _ value: V) {
    guard self[keyPath: path] != value else { return }
    withAnimation(.swap) { self[keyPath: path] = value }
  }

  private func arrive() {
    let at = now
    Haptic.success()
    withAnimation(.surface) {
      isHome = true
      left = 0
    }
    guard endsHome else { return }
    Task {
      try? await Task.sleep(for: .seconds(1.5))
      guard ending == nil else { return }
      finish(.home(at))
    }
  }

  private func finish(_ how: Ending) {
    let m = minute
    withAnimation(.surface) {
      ending = how
      isFolded = true
      check = nil
      silence = nil
      step = .chatting
    }
    skipped += skipping
    began = nil
    head = min(m, drive.minutes)
    guard case .home = how else { return }
    Task {
      try? await Task.sleep(for: .seconds(1))
      await answer("Good. Now eat something", after: 1.9)
    }
  }

  func stop() {
    Haptic.land()
    finish(.stopped)
  }

  // MARK: The wrong way

  /// Nobody's said to go any other way, so the way home is still the usual one, wherever the cab's going.
  /// Until it's back on it.
  var isGuessing: Bool { scene == .wrong && !isSettled && metres < WayHome.astray.upperBound }
  private(set) var isSettled = false

  private func watch() {
    let d = drive.metres(at: minute)
    set(\.isAstray, WayHome.astray.contains(d) && check != nil || isAstray && d < WayHome.astray.upperBound)
    if !wasAsked, d > WayHome.astray.lowerBound + 520 {
      wasAsked = true
      asked = .now
      Haptic.warning()
      withAnimation(.surface) {
        isAstray = true
        check = .asking
      }
      AccessibilityNotification.Announcement("Is this the right way? Your cab turned onto Old Airport Road. If you don't answer, we'll tell Amma in \(Self.patience) seconds.").post()
    }
    if check == .asking, let asked {
      set(\.secondsLeft, max(Self.patience - Int(Date.now.timeIntervalSince(asked)), 0))
      if secondsLeft == 0 { tell() }
    }
  }

  func imFine() {
    Haptic.success()
    withAnimation(.surface) {
      check = nil
      isSettled = true
    }
    quicken()
  }

  func getHelp() {
    Haptic.bump()
    withAnimation(.surface) { check = .help }
  }

  /// You didn't answer.
  private func tell() {
    Haptic.failure()
    withAnimation(.surface) {
      check = .told
      lines.append(ChatLine(what: .note("Amma was told the cab left the usual road", symbol: "bell.fill")))
    }
    Task {
      try? await Task.sleep(for: .seconds(2.4))
      guard call == .none else { return }
      Haptic.warning()
      withAnimation(.surface) { call = .ringing }
    }
  }

  private func quicken() {
    guard began != nil else { return }
    skipped += skipping
    head = minute
    began = .now
    pace = 1
  }

  // MARK: Calls

  func ring() {
    guard call == .none else { return }
    Haptic.land()
    withAnimation(.surface) { call = .calling }
    Task {
      try? await Task.sleep(for: .seconds(2.6))
      if call == .calling { pickUp() }
    }
  }

  func pickUp() {
    Haptic.success()
    withAnimation(.surface) {
      call = .talking(.now)
      if check == .told { check = nil }
    }
    quicken()
  }

  func hangUp() {
    Haptic.land()
    withAnimation(.surface) { call = .none }
  }

  // MARK: Saying things

  func say(_ words: String, isAnswered: Bool = true) {
    withAnimation(.flick) {
      receipt = "Delivered"
      lines.append(ChatLine(what: .words(words), isMine: true))
    }
    Haptic.land()
    Task {
      try? await Task.sleep(for: .seconds(1.2))
      withAnimation(.swap) { receipt = "Read" }
      guard isAnswered, let reply = replies.first else { return }
      replies.removeFirst()
      await answer(reply, after: 1.6)
    }
  }

  private func answer(_ words: String, after seconds: Double) async {
    withAnimation(.surface) { isAmmaTyping = true }
    try? await Task.sleep(for: .seconds(seconds))
    Haptic.land()
    withAnimation(.flick) {
      isAmmaTyping = false
      lines.append(ChatLine(what: .words(words)))
    }
  }

  func sendCab() { say("The cab is \(Self.cab), a white Dzire", isAnswered: false) }
  func sendArrival() { say("Home by \(now.adding(minutes: Int((known - minute).rounded(.up))).clock)", isAnswered: false) }

  // MARK: The words on it

  var title: String {
    switch ending {
    case .home(let at): "Home at \(at.clock)"
    case .stopped: "You stopped sharing"
    case .timeUp: "Sharing's over"
    case nil where !isExact: "Sharing for \(Int(endsAt - minute).clamped(to: 0...180).asMinutes)"
    case nil: silence != nil ? "No signal" : isHome ? "You're home" : "\(left) min from home"
    }
  }

  var detail: String {
    switch ending {
    case .home: return "Amma can't see you any more"
    case .stopped, .timeUp: return isExact ? "\(left) min before home" : "Amma can't see you any more"
    case nil: break
    }
    if !isExact { return "Only roughly where you are" }
    if let silence { return "Amma last saw you \(silence) min ago" }
    if isHome { return endsHome ? "Turning it off" : "Sharing a bit longer" }
    if isAstray { return "Not the usual way" }
    if delay > 0 { return "Traffic, \(delay) min longer" }
    if scene == .battery { return "6% left, so every 3 min" }
    return street
  }
}
