import SwiftUI

struct BagLine: Identifiable, Hashable {
  let dish: Dish
  var count: Int
  var id: String { dish.id }
}

/// Something on its way from a card to the bag.
struct Toss: Identifiable {
  let id = UUID()
  let dish: Dish
  let from: CGRect
  let to: CGPoint
  /// How big it is when it gets there.
  let end: CGFloat
}

@Observable
final class ShopModel {
  enum Dunk { case waiting, perfect, lost }

  let scene: ShopScene
  let bag = BagMotion()
  var world = World.all
  var place: Place
  var isOnline: Bool
  var lines: [BagLine] = []
  var tosses: [Toss] = []
  var isVegOnly = false
  var isCouponOn = false
  /// Only this, in the menu at the bottom.
  var craving: Craving?
  /// Goes up each time someone asks for more than they can have.
  var refusals = 0
  var refused: String?
  /// The last thing taken out, when that left nothing.
  private(set) var lastOut: Dish?
  var dunk = Dunk.waiting
  /// Asked to be told when these are back.
  var waitingFor: Set<String> = []
  var isConnecting = false

  static let coupon = "CHASKA50"
  let freeFrom = 199
  /// When this menu was last up to date.
  let savedAt = Date.now.adding(minutes: -25)
  /// When sold-out dishes come back.
  let restocks = Date.now.adding(minutes: 90).rounded(up: 30)

  init(_ scene: ShopScene) {
    self.scene = scene
    place = scene == .away ? .mysuru : .home
    isOnline = scene != .offline
  }

  func reconnect() async {
    Haptic.tick()
    withAnimation(.swap) { isConnecting = true }
    try? await Task.sleep(for: .seconds(1.4))
    Haptic.success()
    withAnimation(.surface) {
      isConnecting = false
      isOnline = true
    }
  }

  var isOpen: Bool { scene != .closed }
  var reaches: Bool { place.minutes != nil }
  var isRaining: Bool { scene == .rain }
  var minutes: Int? { place.minutes.map { $0 + (isRaining ? 12 : 0) } }

  /// When it gets to the door.
  var arrival: Date? {
    guard let minutes else { return nil }
    return isOpen ? Date.now.adding(minutes: minutes) : .today(6, minutes, plus: Calendar.current.component(.hour, from: .now) < 6 ? 0 : 1)
  }

  /// The dishes you want to see.
  func shown(_ dishes: [Dish]) -> [Dish] { isVegOnly ? dishes.filter(\.isVeg) : dishes }

  // The bag
  var count: Int { lines.reduce(0) { $0 + $1.count } }
  var items: Int { lines.reduce(0) { $0 + price(of: $1.dish) * $1.count } }
  /// What the coupon takes off.
  var off: Int { isCouponOn ? min(items / 2, 100) : 0 }
  var delivery: Int { items >= freeFrom ? 0 : 25 }
  var rainFee: Int { isRaining ? 15 : 0 }
  /// For the food.
  var due: Int { items - off }
  var total: Int { due + delivery + rainFee }
  var toFree: Int { max(freeFrom - items, 0) }
  var saved: Int {
    lines.reduce(0) { $0 + ((was($1.dish) ?? $1.dish.price) - price(of: $1.dish)) * $1.count } + off + (items >= freeFrom ? 25 : 0)
  }

  // What's landed in the bag. Anything still in the air doesn't count yet.
  var landedCount: Int { max(count - tosses.count, 0) }
  var landedItems: Int { max(items - tosses.reduce(0) { $0 + price(of: $1.dish) }, 0) }
  var landedDue: Int { landedItems - (isCouponOn ? min(landedItems / 2, 100) : 0) }
  var landedToFree: Int { max(freeFrom - landedItems, 0) }
  /// The last thing to go in that's still there.
  var top: Dish? {
    let air = Dictionary(grouping: tosses, by: \.dish).mapValues(\.count)
    return lines.last { $0.count > air[$0.dish, default: 0] }?.dish
  }

  func price(of dish: Dish) -> Int { dish == .chai && dunk == .perfect ? dish.price - 10 : dish.price }
  func was(_ dish: Dish) -> Int? { dish == .chai && dunk == .perfect ? dish.price : dish.was }
  func inBag(_ dish: Dish) -> Int { lines.first { $0.dish == dish }?.count ?? 0 }
  func has(_ dish: Dish) -> Bool { !(scene == .soldOut && (dish == .momos || dish == .dimsum)) }

  /// A dish, read out loud.
  func spoken(_ dish: Dish) -> String {
    var parts = [dish.name, dish.isVeg ? "vegetarian" : "not vegetarian"]
    if !has(dish) {
      parts.append("sold out, back at \(restocks.clock)")
    } else if dish.isLoved {
      parts.append("bestseller")
    }
    parts.append("rated \(dish.rating.formatted())")
    parts.append(dish.note)
    parts.append(price(of: dish).rupees)
    if let was = was(dish) { parts.append("was \(was.rupees)") }
    return parts.joined(separator: ", ")
  }

  /// Things people add at the last minute, that aren't in it already.
  var pairings: [Dish] {
    let all: [Dish] = [.gulab, .coldcoffee, .fries, .brownie, .mango, .cake, .samosa]
    return Array(all.filter { inBag($0) == 0 && has($0) }.prefix(4))
  }

  /// The same bag, kept as it is now.
  func copy() -> ShopModel {
    let other = ShopModel(scene)
    other.place = place
    other.isOnline = isOnline
    other.lines = lines
    other.dunk = dunk
    other.isCouponOn = isCouponOn
    return other
  }

  /// Puts things back, on top of anything that's been added since.
  func put(_ back: [BagLine]) {
    for line in back {
      if let i = lines.firstIndex(where: { $0.dish == line.dish }) {
        lines[i].count = min(lines[i].count + line.count, line.dish.most)
      } else {
        lines.append(line)
      }
    }
    if count > 0 { bag.settle() }
  }

  func empty() {
    lines = []
    bag.leave()
  }

  func add(_ dish: Dish, from: CGRect? = nil) {
    guard has(dish) else { return }
    if let i = lines.firstIndex(where: { $0.dish == dish }) {
      guard lines[i].count < dish.most else {
        refused = dish.id
        refusals += 1
        Haptic.edge()
        return
      }
      lines[i].count += 1
    } else {
      lines.append(BagLine(dish: dish, count: 1))
    }
    Haptic.tick()
    bag.expect()
    if let from, !UIAccessibility.isReduceMotionEnabled {
      tosses.append(Toss(dish: dish, from: from, to: bag.mouth, end: bag.morsel))
    } else {
      bag.land(isLast: tosses.isEmpty)
    }
  }

  func remove(_ dish: Dish) {
    guard let i = lines.firstIndex(where: { $0.dish == dish }) else { return }
    Haptic.tick()
    lines[i].count -= 1
    if lines[i].count == 0 { lines.remove(at: i) }
    if lines.isEmpty {
      lastOut = dish
      bag.leave()
    }
  }

  func land(_ toss: Toss) {
    tosses.removeAll { $0.id == toss.id }
    bag.land(isLast: tosses.isEmpty)
  }

  func useCoupon() {
    guard !isCouponOn else { return }
    Haptic.success()
    withAnimation(.surface) { isCouponOn = true }
  }
}
