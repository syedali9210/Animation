import SwiftUI

/// Everything under the big picture.
struct Feed: View {
  let model: ShopModel
  let width: CGFloat
  let jump: (Craving) -> Void

  static let menu = "menu"

  var body: some View {
    VStack(alignment: .leading, spacing: 30) {
      VStack(alignment: .leading, spacing: 18) {
        ShopNotice(model: model)
        if model.world == .all { CravingRail(jump: jump).padding(.bottom, -14) }
      }

      ForEach(Array(model.world.shelves.enumerated()), id: \.element.id) { i, shelf in
        ShelfRow(model: model, shelf: shelf)
        if model.world == .all, i == 0 {
          CheapBand(model: model)
          PizzaBanner(model: model)
        }
      }

      WholeMenu(model: model, width: width)
        .id(Feed.menu)

      VStack(spacing: 10) {
        Wordmark()
          .fill(Brand.line)
          .frame(width: 168, height: 56)
          .accessibilityLabel("chaska")
        Text("Cooked in Ulsoor, 3 km from your door")
          .anek(15, .medium, like: .footnote)
          .foregroundStyle(Brand.soft)
      }
      .frame(maxWidth: .infinity)
      .padding(.top, 6)
    }
    .padding(.top, 10)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
}

struct SectionTitle: View {
  let title: String
  let line: String

  var body: some View {
    VStack(alignment: .leading, spacing: -1) {
      Text(title)
        .anek(23, .bold, like: .title3)
        .foregroundStyle(Brand.ink)
        .accessibilityAddTraits(.isHeader)
      Text(line)
        .anek(15.5, .medium, like: .subheadline)
        .foregroundStyle(Brand.hot)
    }
    .padding(.horizontal, 20)
  }
}

private struct CravingRail: View {
  let jump: (Craving) -> Void

  var body: some View {
    ScrollView(.horizontal) {
      LazyHGrid(rows: [GridItem(.fixed(106), spacing: 2), GridItem(.fixed(106))], spacing: 2) {
        ForEach(Array(Craving.allCases.enumerated()), id: \.element) { i, craving in
          Button { jump(craving) } label: {
            VStack(spacing: 5) {
              Image(craving.picture)
                .resizable()
                .scaledToFit()
                .frame(width: 76, height: 66)
                .shadow(color: .black.opacity(0.18), radius: 5, y: 5)
                .accessibilityHidden(true)
              Text(craving.name)
                .anek(15, .medium, like: .footnote)
                .foregroundStyle(Brand.ink)
                .multilineTextAlignment(.center)
                .lineSpacing(-3)
                .lineLimit(2)
                .frame(height: 36, alignment: .top)
            }
            .frame(width: 84, height: 106, alignment: .top)
            .contentShape(.rect)
          }
          .buttonStyle(.pressed(0.92))
          .modifier(Pop(wait: 0.25 + Double(i / 2) * 0.05 + Double(i % 2) * 0.04))
        }
      }
      .padding(.horizontal, 10)
    }
    .scrollIndicators(.hidden)
    .frame(height: 214)
    .dynamicTypeSize(...DynamicTypeSize.large)
  }
}

/// Comes up from nothing.
struct Pop: ViewModifier {
  let wait: Double
  @State private var isUp = false
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content
      .scaleEffect(isUp || still ? 1 : 0.4)
      .opacity(isUp ? 1 : 0)
      .onAppear {
        withAnimation(still ? .easeOut(duration: 0.2) : .spring(response: 0.42, dampingFraction: 0.64).delay(wait)) { isUp = true }
      }
  }
}

private struct ShelfRow: View {
  let model: ShopModel
  let shelf: Shelf

  var body: some View {
    let dishes = model.shown(shelf.dishes)
    if !dishes.isEmpty {
      VStack(alignment: .leading, spacing: 12) {
        SectionTitle(title: shelf.title, line: shelf.line)
        ScrollView(.horizontal) {
          HStack(alignment: .top, spacing: 12) {
            ForEach(dishes) { dish in
              DishCard(model: model, dish: dish)
                .transition(.scale(scale: 0.6).combined(with: .opacity))
            }
          }
          .padding(.horizontal, 20)
          .animation(.surface, value: dishes)
        }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
      }
    }
  }
}

// MARK: Under ₹100

/// Cheap things on strings. The tags swing as you push past them.
private struct CheapBand: View {
  let model: ShopModel
  @State private var lean = 0.0
  @State private var last: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still

  private static let sign = Sign([.init("UNDER ₹100", 47)], lean: -3)
  private let dishes: [Dish] = [.vadapav, .samosa, .panipuri, .gulab, .idli, .chai, .donut, .mango, .kaapi]

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Slab(sign: Self.sign, faces: [0xE3231A], edge: 0xFFFFFF, near: 0x8F0F0B, far: 0x6E0A07, drop: 160, depth: 0.09)
        .frame(width: Self.sign.size.width + 60, height: Self.sign.size.height + 36, alignment: .topLeading)
        .padding(.leading, -8)
        .accessibilityHidden(false)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Under ₹100")
        .accessibilityAddTraits(.isHeader)

      ScrollView(.horizontal) {
        HStack(alignment: .top, spacing: 10) {
          ForEach(model.shown(dishes)) { CheapCard(model: model, dish: $0, lean: lean) }
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 20)
      }
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
      .onScrollGeometryChange(for: CGFloat.self) { $0.contentOffset.x } action: { _, x in
        guard !still else { return }
        let push = (x - last).clamped(to: -14...14)
        last = x
        // Let go of, they swing.
        withAnimation(.spring(response: 0.5, dampingFraction: 0.28)) { lean = Double(push) * 1.7 }
        withAnimation(.spring(response: 0.6, dampingFraction: 0.24).delay(0.04)) { lean = 0 }
      }
    }
    .padding(.top, 18)
    .padding(.bottom, 24)
    .background {
      ZStack {
        Color(light: 0xFFDB57, dark: 0xE09A12)
        Rays(color: Color(light: 0xFFE486, dark: 0xEBAB2E), isTurning: false).position(x: 90, y: 40)
      }
      .clipped()
    }
  }
}

private struct CheapCard: View {
  let model: ShopModel
  let dish: Dish
  let lean: Double
  @State private var box = FrameBox()
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ZStack(alignment: .bottomTrailing) {
        Image(dish.id)
          .resizable()
          .scaledToFit()
          .shadow(color: .black.opacity(0.18), radius: 5, y: 5)
          .frame(width: 120, height: 104)
          .remembers(box)
          .accessibilityHidden(true)
        AddButton(model: model, dish: dish) { model.add(dish, from: box.rect) }
          .offset(x: 2, y: 8)
      }
      .padding(.top, 14)
      .padding(.bottom, 12)
      VStack(alignment: .leading, spacing: 0) {
        Text(dish.name)
          .anek(16.5, .semibold, like: .subheadline)
          .foregroundStyle(Brand.ink)
          .lineLimit(textSize.isAccessibilitySize ? 2 : 1)
        Text(model.inBag(dish) == dish.most ? "\(dish.most) is the most" : dish.note)
          .anek(14, .regular, like: .footnote)
          .foregroundStyle(Brand.soft)
          .lineLimit(textSize.isAccessibilitySize ? 2 : 1)
      }
      .speaks(model, dish)
    }
    .frame(width: 120, alignment: .leading)
    .frame(maxHeight: .infinity, alignment: .top)
    .padding(12)
    .background(Brand.card, in: .rect(cornerRadius: 20, style: .continuous))
    .overlay(alignment: .topLeading) {
      PriceTag(price: model.price(of: dish))
        .rotationEffect(.degrees(-8 + lean), anchor: UnitPoint(x: 0.16, y: 0.5))
        .offset(x: -5, y: 8)
        .accessibilityHidden(true)
    }
    .accessibilityElement(children: .contain)
  }
}

private struct PriceTag: View {
  let price: Int

  var body: some View {
    Text(price.rupees)
      .anek(18, .heavy, like: .headline)
      .foregroundStyle(.white)
      .padding(.leading, 22)
      .padding(.trailing, 10)
      .frame(height: 28)
      .background {
        TagShape()
          .fill(Brand.red, style: FillStyle(eoFill: true))
          .shadow(color: Brand.ox.opacity(0.3), radius: 3, y: 2)
      }
  }
}

private nonisolated struct TagShape: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    let nose: CGFloat = 12, r: CGFloat = 6
    path.move(to: CGPoint(x: rect.minX + nose, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.maxX - r, y: rect.minY))
    path.addQuadCurve(to: CGPoint(x: rect.maxX, y: rect.minY + r), control: CGPoint(x: rect.maxX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - r))
    path.addQuadCurve(to: CGPoint(x: rect.maxX - r, y: rect.maxY), control: CGPoint(x: rect.maxX, y: rect.maxY))
    path.addLine(to: CGPoint(x: rect.minX + nose, y: rect.maxY))
    path.addQuadCurve(to: CGPoint(x: rect.minX, y: rect.midY), control: CGPoint(x: rect.minX + 3, y: rect.maxY - 5))
    path.addQuadCurve(to: CGPoint(x: rect.minX + nose, y: rect.minY), control: CGPoint(x: rect.minX + 3, y: rect.minY + 5))
    path.closeSubpath()
    path.addEllipse(in: CGRect(x: rect.minX + 9, y: rect.midY - 3, width: 6, height: 6))
    return path
  }
}

// MARK: The pizza

/// A pizza that turns as you scroll past it, with the fire still under it.
private struct PizzaBanner: View {
  let model: ShopModel
  @State private var box = FrameBox()

  private static let sign = Sign([.init("90 SECOND", 45), .init("PIZZA", 70)], gap: 7, lean: -4)

  var body: some View {
    let dish = Dish.pizza
    Color(hex: 0x17100D)
      .frame(height: 252)
      .overlay {
        Ellipse()
          .fill(Color(hex: 0xFF6A1F).opacity(0.65))
          .frame(width: 300, height: 260)
          .blur(radius: 60)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
          .offset(x: 110, y: 90)
      }
      .overlay { Embers() }
      .overlay(alignment: .trailing) {
        Image("pizza")
          .resizable()
          .scaledToFit()
          .remembers(box)
          .frame(width: 262, height: 262)
          .visualEffect { view, proxy in
            let y = proxy.frame(in: .scrollView(axis: .vertical)).midY
            return view.rotationEffect(.degrees(Double(y) * 0.42))
          }
          .shadow(color: .black.opacity(0.6), radius: 16, y: 8)
          .offset(x: 112, y: 8)
          .accessibilityHidden(true)
      }
      .overlay(alignment: .topLeading) {
        Slab(sign: Self.sign, faces: [0xFFFFFF, 0xFFD42A], edge: 0x17100D, near: 0xC2300C, far: 0x5A1404, drop: 180, depth: 0.1)
          .offset(x: -8, y: 0)
      }
      .overlay(alignment: .bottomLeading) {
        VStack(alignment: .leading, spacing: 12) {
          Text("That's all a wood fire\nneeds for a Margherita")
            .anek(16, .medium, like: .subheadline)
            .foregroundStyle(.white.opacity(0.92))
            .lineSpacing(-2)
            .accessibilityLabel("Margherita, 90 seconds in a wood fire, \(dish.price.rupees)\(dish.was.map { ", was \($0.rupees)" } ?? "")")
          HStack(spacing: 12) {
            AddButton(model: model, dish: dish) { model.add(dish, from: box.rect) }
            HStack(alignment: .firstTextBaseline, spacing: 5) {
              Text(dish.price.rupees).anek(21, .heavy)
              Text(dish.was?.rupees ?? "").anek(16, .regular).strikethrough().opacity(0.7)
            }
            .foregroundStyle(.white)
            .accessibilityHidden(true)
          }
        }
        .padding(.leading, 20)
        .padding(.bottom, 20)
      }
      .clipShape(.rect(cornerRadius: 24, style: .continuous))
      .padding(.horizontal, 16)
      .accessibilityElement(children: .contain)
      .accessibilityLabel("90 second pizza")
  }
}

/// Sparks off the fire.
private struct Embers: View {
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    TimelineView(.animation(minimumInterval: 1 / 60, paused: still)) { time in
      let t = time.date.timeIntervalSinceReferenceDate
      Canvas { context, size in
        for i in 0..<34 {
          let life = 2.6 + 2.4 * hash(i, 51)
          let u = ((t + hash(i, 52) * 9) / life).truncatingRemainder(dividingBy: 1)
          let x = size.width * (0.42 + 0.6 * hash(i, 53)) + sin(u * 7 + hash(i, 54) * 6) * 10 - u * 26
          let y = size.height * (1.05 - u * 1.15)
          let r = 0.8 + 1.5 * hash(i, 55)
          let a = min(u * 6, 1) * (1 - u) * (0.6 + 0.4 * sin(t * 9 + Double(i)))
          context.fill(Path(ellipseIn: CGRect(x: x, y: y, width: r * 2, height: r * 2)), with: .color(Color(hex: hash(i, 56) > 0.4 ? 0xFFA23A : 0xFFD98A).opacity(a)))
        }
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

// MARK: The whole menu

private struct WholeMenu: View {
  let model: ShopModel
  let width: CGFloat

  var body: some View {
    let side = (width - 40 - 14) / 2
    let dishes = model.shown(Dish.all).filter { model.craving == nil || $0.craving == model.craving }
    VStack(alignment: .leading, spacing: 14) {
      SectionTitle(title: model.craving?.name ?? "The whole menu", line: model.craving == nil ? "All \(dishes.count) things we cook" : "\(dishes.count) \(dishes.count == 1 ? "dish" : "dishes")")
        .contentTransition(.opacity)

      ScrollView(.horizontal) {
        HStack(spacing: 8) {
          chip("Everything", nil)
          ForEach(Craving.allCases) { chip($0.name, $0) }
        }
        .padding(.horizontal, 20)
      }
      .scrollIndicators(.hidden)

      LazyVGrid(columns: [GridItem(.fixed(side), spacing: 14), GridItem(.fixed(side))], alignment: .leading, spacing: 22) {
        ForEach(dishes) { dish in
          MenuCard(model: model, dish: dish, width: side)
            .transition(.scale(scale: 0.8).combined(with: .opacity))
        }
      }
      .padding(.horizontal, 20)
      .animation(.surface, value: dishes)

      if dishes.isEmpty {
        Text("Nothing here is vegetarian")
          .anek(17, .medium)
          .foregroundStyle(Brand.soft)
          .frame(maxWidth: .infinity)
          .padding(.vertical, 40)
      }
    }
  }

  private func chip(_ name: String, _ craving: Craving?) -> some View {
    let isOn = model.craving == craving
    return Button {
      Haptic.tick()
      withAnimation(.surface) { model.craving = craving }
    } label: {
      Text(name)
        .anek(16, isOn ? .bold : .medium, like: .subheadline)
        .foregroundStyle(isOn ? Brand.page : Brand.ink)
        .padding(.horizontal, 14)
        .frame(minHeight: 36)
        .background(isOn ? Brand.ink : .clear, in: .capsule)
        .overlay { Capsule().strokeBorder(isOn ? .clear : Brand.line, lineWidth: 1) }
        .frame(minHeight: 44)
        .contentShape(.rect)
    }
    .buttonStyle(.pressed(0.96))
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
