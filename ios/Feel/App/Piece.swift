import SwiftUI

/// The pieces. Each one is a whole screen you could ship.
enum Piece: String, CaseIterable, Identifiable {
  case shop, placed, location, rail, rides

  var id: Self { self }

  var name: String {
    switch self {
    case .shop: "Quick commerce"
    case .placed: "Order placed"
    case .location: "Getting home safe"
    case .rail: "Find your coach"
    case .rides: "Pickup time"
    }
  }

  var line: String {
    switch self {
    case .shop: "A home screen that makes you hungry"
    case .placed: "From paid to your door"
    case .location: "Amma can see the cab, all the way"
    case .rail: "Stand where your door will stop"
    case .rides: "Leave when it's cheap, still make the flight"
    }
  }

  /// Every state this piece can be opened in. The first is the one you get by default.
  var states: [PieceState] {
    switch self {
    case .shop: ShopScene.allCases.map { PieceState(id: $0.rawValue, name: $0.name) }
    case .placed: OrderScene.allCases.map { PieceState(id: $0.rawValue, name: $0.name) }
    case .location: HomeScene.allCases.map { PieceState(id: $0.rawValue, name: $0.name) }
    case .rail: RailScene.allCases.map { PieceState(id: $0.rawValue, name: $0.name) }
    case .rides: RideScene.allCases.map { PieceState(id: $0.rawValue, name: $0.name) }
    }
  }
}

struct PieceState: Identifiable, Hashable {
  let id: String
  let name: String
}

/// What's open right now.
struct Showing: Identifiable, Hashable {
  let piece: Piece
  let state: String

  var id: String { piece.rawValue }

  init(_ piece: Piece, _ state: String? = nil) {
    self.piece = piece
    self.state = state ?? piece.states[0].id
  }

  /// `-piece rides -state rain` opens straight into that state.
  static var fromLaunch: Showing? {
    let defaults = UserDefaults.standard
    guard let raw = defaults.string(forKey: "piece"), let piece = Piece(rawValue: raw) else { return nil }
    return Showing(piece, defaults.string(forKey: "state"))
  }
}

struct PieceView: View {
  let stage: Stage

  var body: some View {
    switch stage.piece {
    case .shop: ShopView(stage: stage)
    case .rides: RidesView(stage: stage)
    case .placed: OrderView(stage: stage)
    case .location: HomeView(stage: stage)
    case .rail: RailView(stage: stage)
    }
  }
}
