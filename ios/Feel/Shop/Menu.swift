import SwiftUI

/// Something to eat. Its id is also the name of its pictures: one cut out, one for a card.
struct Dish: Identifiable, Hashable {
  let id: String
  let name: String
  let note: String
  let price: Int
  let was: Int?
  let isVeg: Bool
  let craving: Craving
  let rating: Double
  /// More people get this one than anything like it.
  let isLoved: Bool
  /// Other words people look for it with.
  let words: String

  var photo: String { id + "-photo" }
  /// How much of it you get.
  var portion: String { String(note.prefix { $0 != "," }) }
  /// How many one person can take.
  var most: Int { 6 }

  init(
    _ id: String, _ name: String, _ note: String, _ price: Int, was: Int? = nil, veg: Bool = true, _ craving: Craving,
    _ rating: Double, loved: Bool = false, words: String = ""
  ) {
    self.id = id
    self.name = name
    self.note = note
    self.price = price
    self.was = was
    isVeg = veg
    self.craving = craving
    self.rating = rating
    isLoved = loved
    self.words = words
  }

  static let burger = Dish("burger", "Chicken burger", "Serves 1", 149, was: 189, veg: false, .burgers, 4.5, loved: true, words: "bun cheese classic")
  static let chicken = Dish("chicken", "Chicken box", "4 pieces, wedges and dip", 189, was: 229, veg: false, .burgers, 4.4, words: "crispy fried wings")
  static let fries = Dish("fries", "Peri peri fries", "Serves 1", 99, .burgers, 4.3, words: "french potato snack")
  static let biryani = Dish("biryani", "Chicken biryani", "Serves 1, with salan", 229, was: 279, veg: false, .biryani, 4.6, loved: true, words: "rice dum")
  static let kadhai = Dish("kadhai", "Kadhai biryani", "Serves 2, with raita", 349, veg: false, .biryani, 4.5, words: "chicken rice hyderabadi")
  static let pulao = Dish("pulao", "Kashmiri pulao", "Serves 1", 149, .biryani, 4.2, words: "rice veg kesar")
  static let dosa = Dish("dosa", "Ghee roast dosa", "1 big one, 3 chutneys", 119, .south, 4.6, loved: true, words: "masala breakfast")
  static let idli = Dish("idli", "Idli sambar", "3 pieces", 79, .south, 4.4, words: "breakfast light")
  static let momos = Dish("momos", "Veg momos", "7 pieces, chilli chutney", 119, .momos, 4.4, loved: true, words: "steamed dumplings")
  static let dimsum = Dish("dimsum", "Chicken dim sum", "4 pieces, steamed", 149, veg: false, .momos, 4.3, words: "momos dumplings")
  static let noodles = Dish("noodles", "Chilli noodles", "Serves 1", 149, was: 169, .momos, 4.3, words: "garlic hakka maggi chinese")
  static let pizza = Dish("pizza", "Margherita", "8 inch, wood-fired", 199, was: 259, .pizza, 4.5, loved: true, words: "pizza cheese")
  static let roll = Dish("roll", "Veg kathi roll", "2 pieces", 129, .pizza, 4.2, words: "wrap frankie")
  static let samosa = Dish("samosa", "Samosa plate", "5 pieces, 2 chutneys", 89, .chaat, 4.5, loved: true, words: "chai snack")
  static let vadapav = Dish("vadapav", "Vada pav", "2 pieces", 59, .chaat, 4.6, words: "bombay mumbai snack")
  static let panipuri = Dish("panipuri", "Pani puri", "8 puris, fresh pani", 79, .chaat, 4.3, words: "golgappa puchka")
  static let pavbhaji = Dish("pavbhaji", "Pav bhaji", "4 pav, extra butter", 129, .chaat, 4.5, words: "bombay mumbai")
  static let butterchicken = Dish("butterchicken", "Butter chicken", "Serves 1", 249, was: 289, veg: false, .curries, 4.6, words: "murgh makhani curry")
  static let paneer = Dish("paneer", "Paneer makhani", "Serves 1", 219, .curries, 4.4, words: "butter masala curry sabzi")
  static let dal = Dish("dal", "Dal makhani", "Serves 1, cooked overnight", 179, .curries, 4.4, words: "curry daal")
  static let gulab = Dish("gulab", "Gulab jamun", "8 pieces, warm", 99, was: 129, .sweets, 4.7, loved: true, words: "mithai meetha")
  static let brownie = Dish("brownie", "Fudge brownies", "4 pieces", 149, was: 179, .sweets, 4.5, words: "chocolate cake dessert")
  static let cake = Dish("cake", "Chocolate pastry", "1 slice", 99, .sweets, 4.4, words: "cake dessert")
  static let sundae = Dish("sundae", "Brownie sundae", "Serves 1", 159, .sweets, 4.6, words: "ice cream dessert")
  static let donut = Dish("donut", "Strawberry donut", "1 piece", 79, .sweets, 4.3, words: "dessert doughnut")
  static let coldcoffee = Dish("coldcoffee", "Cold coffee", "300 ml", 129, .shakes, 4.5, loved: true, words: "iced latte")
  static let mango = Dish("mango", "Alphonso shake", "300 ml", 99, .shakes, 4.5, words: "mango aam")
  static let chai = Dish("chai", "Adrak chai", "150 ml", 35, .chai, 4.6, loved: true, words: "tea ginger")
  static let kaapi = Dish("kaapi", "Filter kaapi", "150 ml", 45, .chai, 4.6, words: "coffee")

  static let all: [Dish] = [
    burger, biryani, dosa, momos, pizza, butterchicken, samosa, gulab, noodles, vadapav, paneer, chicken, coldcoffee, chai,
    pavbhaji, kadhai, fries, idli, dimsum, roll, sundae, brownie, dal, panipuri, mango, kaapi, pulao, cake, donut,
  ]
}

/// What people come looking for.
enum Craving: String, CaseIterable, Identifiable {
  case biryani, south, momos, sweets, chaat, chai, curries, shakes, burgers, pizza

  var id: Self { self }

  var name: String {
    switch self {
    case .burgers: "Burgers & fries"
    case .south: "Dosa & idli"
    case .biryani: "Biryani"
    case .chaat: "Chaat"
    case .momos: "Momos & noodles"
    case .sweets: "Sweets"
    case .pizza: "Pizza & rolls"
    case .shakes: "Shakes"
    case .curries: "Curries"
    case .chai: "Chai & coffee"
    }
  }

  var picture: String {
    switch self {
    case .burgers: "burger"
    case .south: "dosa"
    case .biryani: "kadhai"
    case .chaat: "samosa"
    case .momos: "dimsum"
    case .sweets: "gulab"
    case .pizza: "pizza"
    case .shakes: "coldcoffee"
    case .curries: "butterchicken"
    case .chai: "chai"
    }
  }
}

struct Shelf: Identifiable, Hashable {
  let title: String
  let line: String
  let dishes: [Dish]
  var id: String { title }
}

/// The tabs along the top. Picking one repaints the place.
enum World: String, CaseIterable, Identifiable {
  case all, night, sweet, chai

  var id: Self { self }

  var name: String {
    switch self {
    case .all: "All"
    case .night: "Late night"
    case .sweet: "Sweet"
    case .chai: "Chai"
    }
  }

  var picture: String {
    switch self {
    case .all: "burger"
    case .night: "noodles"
    case .sweet: "gulab"
    case .chai: "chai"
    }
  }

  var shelves: [Shelf] {
    switch self {
    case .all: [
      Shelf(title: "Going fast in Indiranagar", line: "Ordered again and again today", dishes: [.biryani, .burger, .momos, .dosa, .coldcoffee, .pizza]),
      Shelf(title: "Room for dessert?", line: "Warm ones and cold ones", dishes: [.gulab, .sundae, .brownie, .donut, .cake]),
    ]
    case .night: [
      Shelf(title: "Hot at this hour", line: "Still coming off the fire", dishes: [.noodles, .burger, .chicken, .fries, .pizza, .biryani]),
      Shelf(title: "Awake for work?", line: "Nine minutes to your desk", dishes: [.kaapi, .coldcoffee, .brownie, .samosa]),
      Shelf(title: "Something sweet after", line: "Nobody's counting", dishes: [.sundae, .gulab, .cake, .donut]),
    ]
    case .sweet: [
      Shelf(title: "Warm right now", line: "And when it gets to you", dishes: [.gulab, .brownie, .sundae]),
      Shelf(title: "Two spoons or one", line: "We won't tell", dishes: [.sundae, .cake, .donut, .brownie]),
      Shelf(title: "To sip", line: "Cold, in a sealed glass", dishes: [.mango, .coldcoffee, .kaapi]),
    ]
    case .chai: [
      Shelf(title: "With your chai", line: "Fried after you order", dishes: [.samosa, .vadapav, .panipuri, .roll]),
      Shelf(title: "Not a chai person?", line: "No hard feelings", dishes: [.kaapi, .coldcoffee]),
      Shelf(title: "Make it breakfast", line: "Till 11, and after 5", dishes: [.idli, .dosa, .pavbhaji]),
    ]
    }
  }

  var look: WorldLook {
    switch self {
    case .all: WorldLook(body: 0xE3231A, deep: 0x8F0F0B, ray: 0xF2503B, ink: 0xFFFFFF, isDark: true)
    case .night: WorldLook(body: 0x111738, deep: 0x070A1E, ray: 0x1C2450, ink: 0xFFFFFF, isDark: true)
    case .sweet: WorldLook(body: 0xF2A61C, deep: 0xC57708, ray: 0xFFC14F, ink: 0x3F1405, isDark: false)
    case .chai: WorldLook(body: 0x0D5C49, deep: 0x07372C, ray: 0x177159, ink: 0xFFFFFF, isDark: true)
    }
  }
}

struct WorldLook {
  let body: Color
  let deep: Color
  let ray: Color
  let ink: Color
  /// Light words and a light clock at the top.
  let isDark: Bool

  init(body: UInt32, deep: UInt32, ray: UInt32, ink: UInt32, isDark: Bool) {
    self.body = Color(hex: body)
    self.deep = Color(hex: deep)
    self.ray = Color(hex: ray)
    self.ink = Color(hex: ink)
    self.isDark = isDark
  }
}

enum ShopScene: String, CaseIterable {
  case normal, rain, soldOut, closed, offline, away

  var name: String {
    switch self {
    case .normal: "It's open"
    case .rain: "It's pouring"
    case .soldOut: "Momos ran out"
    case .closed: "It's shut for the night"
    case .offline: "There's no internet"
    case .away: "You're too far"
    }
  }
}

enum Place: String, CaseIterable, Identifiable {
  case home, office, mysuru

  var id: Self { self }
  var name: String { self == .home ? "Home" : self == .office ? "Office" : "Amma's place" }
  var line: String { self == .home ? "1st Cross, Indiranagar" : self == .office ? "Embassy Golf Links" : "Gokulam, Mysuru" }
  var symbol: String { self == .home ? "house.fill" : self == .office ? "building.2.fill" : "figure.2" }
  /// Minutes on the scooter. None when it's too far.
  var minutes: Int? { self == .home ? 9 : self == .office ? 13 : nil }
}
