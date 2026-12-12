import SwiftUI

/// The bag, and what happens once you order it.
struct BagScreen<Leave: View>: View {
  let order: OrderModel
  let done: () -> Void
  @ViewBuilder let leave: Leave

  @State private var lens = Lens()
  @State private var covered: CGFloat = 400
  @State private var isLoose = false
  @State private var button = FrameBox()
  /// What you ordered, loaded before it's needed so the burst doesn't stutter.
  @State private var pictures: [UIImage] = []
  @Environment(\.colorScheme) private var scheme

  private var shop: ShopModel { order.shop }

  var body: some View {
    GeometryReader { geo in
      let top = geo.safeAreaInsets.top, bottom = geo.safeAreaInsets.bottom
      ZStack(alignment: .top) {
        Brand.page

        // Under everything, so the streets have loaded by the time you see them.
        if order.phase >= .placing {
          DeliveryMap(order: order, lens: lens, covered: covered, isLoose: $isLoose)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Map. Ravi's \(order.ride.distance) from your door, on \(order.ride.street)")
            .accessibilityHidden(!order.isMapUp)
        }

        if !order.isMapUp {
          page(top: top)
            .background(Brand.page)
            // What's in it can't change while the kitchen's being asked.
            .allowsHitTesting(order.phase < .placing)

          VStack(spacing: 0) {
            Spacer()
            if shop.count > 0 {
              PlacePanel(order: order, button: button, bottom: bottom)
                .transition(.move(edge: .bottom))
            }
          }
          .animation(.surface, value: shop.count > 0)
        }

        if order.isPlaced {
          PlacedView(
            order: order, lens: lens, from: button.rect, pictures: pictures, bottom: bottom, covered: $covered, isLoose: $isLoose, done: done
          )
        }

        leave
          .environment(\.colorScheme, order.isWallUp ? .dark : scheme)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.leading, 16)
          .padding(.top, top + 4)
      }
      .coordinateSpace(.named("bag"))
      .ignoresSafeArea()
    }
    .onChange(of: order.phase) {
      if order.phase == .placing { Task { await load() } }
    }
  }

  private func load() async {
    var ready: [UIImage] = []
    for line in shop.lines {
      guard let picture = await UIImage(named: line.dish.id)?.byPreparingThumbnail(ofSize: CGSize(width: 400, height: 400)) else { continue }
      ready += Array(repeating: picture, count: min(line.count, 2))
    }
    pictures = ready
  }

  private func page(top: CGFloat) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        Text("Your bag")
          .anek(34, .heavy, like: .largeTitle)
          .foregroundStyle(Brand.ink)
          .padding(.horizontal, 20)
          .padding(.top, top + 56)
          .padding(.bottom, 6)
          .accessibilityAddTraits(.isHeader)

        if shop.count == 0 {
          emptyBag
        } else {
          ForEach(shop.lines) { line in
            BagRow(shop: shop, dish: line.dish)
              .transition(.opacity.combined(with: .offset(x: -30)))
          }
          if !shop.pairings.isEmpty {
            Pairings(shop: shop).padding(.top, 14)
          }
          if !shop.isCouponOn {
            MoneyOff(shop: shop)
              .padding(.top, 22)
              .transition(.opacity.combined(with: .offset(y: -8)))
          }
          Bill(shop: shop).padding(.top, 22)
        }
      }
      .animation(.surface, value: shop.lines.map(\.id))
      .animation(.surface, value: shop.isCouponOn)
      .padding(.bottom, 210)
    }
    .scrollIndicators(.hidden)
  }

  private var emptyBag: some View {
    VStack(spacing: 2) {
      EmptyBag()
        .padding(.bottom, 16)
      Text(shop.lastOut == nil ? "Nothing in it yet" : "Nothing in it now")
        .anek(24, .bold, like: .title3)
        .foregroundStyle(Brand.ink)
      Text("Go on, there's biryani on the stove")
        .anek(17, .regular)
        .foregroundStyle(Brand.soft)
      if let dish = shop.lastOut {
        Button("Put the \(dish.name.lowercased()) back") {
          withAnimation(.surface) { shop.add(dish) }
        }
        .buttonStyle(ShopButton(isMain: false))
        .padding(.top, 24)
      }
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .padding(.horizontal, 20)
    .padding(.top, 110)
  }
}

private struct BagRow: View {
  let shop: ShopModel
  let dish: Dish
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    let count = shop.inBag(dish), isMost = count == dish.most
    // Two lines of it when the words are very big.
    let isBig = textSize.isAccessibilitySize
    let layout = isBig ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 12))
    layout {
      HStack(spacing: 12) {
        Image(dish.photo)
          .resizable()
          .scaledToFill()
          .frame(width: 60, height: 60)
          .clipShape(.rect(cornerRadius: 14, style: .continuous))
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: -1) {
          Text(dish.name)
            .anek(17.5, .semibold)
            .foregroundStyle(Brand.ink)
            .lineLimit(2)
            .minimumScaleFactor(0.85)
          HStack(spacing: 5) {
            VegMark(isVeg: dish.isVeg, size: 12)
            Text(isMost ? "\(dish.most) is the most" : dish.portion)
              .anek(15, isMost ? .medium : .regular, like: .footnote)
              .foregroundStyle(isMost ? Brand.hot : Brand.soft)
              .lineLimit(1)
              .contentTransition(.opacity)
              .animation(.swap, value: isMost)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
      }
      HStack(spacing: 12) {
        AddButton(model: shop, dish: dish) { shop.add(dish) }
        if isBig { Spacer() }
        Text((shop.price(of: dish) * max(count, 1)).rupees)
          .anek(17.5, .bold)
          .monospacedDigit()
          .foregroundStyle(Brand.ink)
          .contentTransition(.numericText(value: Double(count)))
          .frame(minWidth: 56, alignment: .trailing)
          .animation(.swap, value: count)
      }
      .padding(.leading, isBig ? 72 : 0)
    }
    .padding(.horizontal, 20)
    .padding(.vertical, 8)
  }
}

/// Something to go with it.
private struct Pairings: View {
  let shop: ShopModel

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text("Goes well with it")
        .anek(20, .bold, like: .headline)
        .foregroundStyle(Brand.ink)
        .padding(.horizontal, 20)
        .accessibilityAddTraits(.isHeader)
      ScrollView(.horizontal) {
        HStack(spacing: 12) {
          ForEach(shop.pairings) { dish in
            VStack(alignment: .leading, spacing: -2) {
              Image(dish.photo)
                .resizable()
                .scaledToFill()
                .frame(width: 112, height: 112)
                .clipShape(.rect(cornerRadius: 18, style: .continuous))
                .accessibilityHidden(true)
                .overlay(alignment: .bottomTrailing) {
                  AddButton(model: shop, dish: dish) { shop.add(dish) }.padding(7)
                }
                .padding(.bottom, 8)
              VStack(alignment: .leading, spacing: -2) {
                Text(dish.name).anek(16, .semibold, like: .subheadline).foregroundStyle(Brand.ink).lineLimit(1)
                Text(dish.price.rupees).anek(16, .medium, like: .subheadline).monospacedDigit().foregroundStyle(Brand.soft)
              }
              .speaks(shop, dish)
            }
            .frame(width: 112, alignment: .leading)
            .accessibilityElement(children: .contain)
            .transition(.scale(scale: 0.8).combined(with: .opacity))
          }
        }
        .padding(.horizontal, 20)
      }
      .scrollIndicators(.hidden)
    }
  }
}

/// Money off, if you want it.
private struct MoneyOff: View {
  let shop: ShopModel

  var body: some View {
    Button { shop.useCoupon() } label: {
      HStack(spacing: 12) {
        Image(systemName: "percent")
          .font(.system(size: 13, weight: .heavy))
          .foregroundStyle(.white)
          .frame(width: 30, height: 30)
          .background { Image(systemName: "seal.fill").resizable().foregroundStyle(Brand.red) }
        VStack(alignment: .leading, spacing: -2) {
          Text("\(min(shop.items / 2, 100).rupees) off with \(ShopModel.coupon)")
            .anek(17.5, .bold)
            .monospacedDigit()
            .foregroundStyle(Brand.ink)
          Text("50% off, up to ₹100").anek(15, .medium, like: .footnote).foregroundStyle(Brand.soft)
        }
        Spacer(minLength: 0)
        Text("Use").anek(17, .heavy, like: .subheadline).foregroundStyle(Brand.hot)
      }
      .padding(.horizontal, 14)
      .frame(minHeight: 66)
      .background(Brand.hotWash, in: .rect(cornerRadius: 18, style: .continuous))
      .contentShape(.rect)
    }
    .buttonStyle(.pressed)
    .padding(.horizontal, 20)
    .accessibilityHint("Takes the money off your order")
  }
}

private struct Bill: View {
  let shop: ShopModel

  var body: some View {
    VStack(spacing: 7) {
      row("\(shop.count) \(shop.count == 1 ? "dish" : "dishes")", shop.items.rupees)
      if shop.off > 0 { row("CHASKA50", "−\(shop.off.rupees)", isGood: true) }
      row("Delivery", shop.delivery == 0 ? "Free" : shop.delivery.rupees, struck: shop.delivery == 0 ? "₹25" : nil, isGood: shop.delivery == 0)
      if shop.rainFee > 0 { row("Rain fee, for your rider", shop.rainFee.rupees) }
      row("To pay at the door", shop.total.rupees, isTotal: true)
        .padding(.top, 3)
      if shop.saved > 0 {
        HStack(spacing: 10) {
          Image(systemName: "tag.fill").font(.system(size: 15, weight: .semibold)).frame(width: 20).accessibilityHidden(true)
          Text("You're saving \(shop.saved.rupees) on this")
            .anek(17, .semibold, like: .subheadline)
            .monospacedDigit()
            .contentTransition(.numericText(value: Double(shop.saved)))
          Spacer(minLength: 0)
        }
        .foregroundStyle(Brand.green)
        .padding(.horizontal, 14)
        .frame(minHeight: 46)
        .background(Brand.greenWash, in: .rect(cornerRadius: 14, style: .continuous))
        .padding(.top, 8)
      }
    }
    .padding(.horizontal, 20)
    .animation(.swap, value: shop.total)
  }

  private func row(_ name: String, _ amount: String, struck: String? = nil, isGood: Bool = false, isTotal: Bool = false) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      Text(name).foregroundStyle(isTotal ? Brand.ink : Brand.soft)
      Spacer()
      if let struck {
        Text(struck).strikethrough().foregroundStyle(Brand.soft).accessibilityHidden(true)
      }
      Text(amount)
        .foregroundStyle(isGood ? Brand.green : Brand.ink)
        .contentTransition(.numericText())
    }
    .anek(isTotal ? 20 : 17.5, isTotal ? .bold : .medium, like: isTotal ? .headline : .body)
    .monospacedDigit()
    .accessibilityElement(children: .combine)
  }
}

/// Where it's going, and the button. The button is what the whole celebration comes out of.
private struct PlacePanel: View {
  let order: OrderModel
  let button: FrameBox
  let bottom: CGFloat

  private var shop: ShopModel { order.shop }
  private var isRound: Bool { order.phase >= .placing }

  var body: some View {
    VStack(spacing: 12) {
      ZStack { status }
        .frame(maxWidth: .infinity, minHeight: 46, alignment: .leading)

      Button { order.place() } label: {
        let shape = RoundedRectangle(cornerRadius: isRound ? 29 : 18, style: .continuous)
        ZStack {
          Text(title)
            .anek(20, .bold, like: .headline)
            .monospacedDigit()
            .fixedSize()
            .opacity(isRound ? 0 : 1)
            .animation(.easeOut(duration: isRound ? 0.1 : 0.25), value: isRound)
          if isRound {
            Spinner().transition(.asymmetric(insertion: .opacity.animation(.easeIn(duration: 0.15).delay(0.14)), removal: .identity))
          }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: isRound ? 58 : .infinity)
        .frame(height: 58)
        .background(shop.isOnline ? Brand.deepGreen : Brand.soft, in: shape)
        .clipShape(shape)
        .remembers(button, in: "bag")
        .contentShape(.rect)
      }
      .buttonStyle(.pressed)
      .disabled(isRound || !shop.isOnline)
      .modifier(Refuse(trigger: order.failures))
      .frame(maxWidth: .infinity)
    }
    .padding(.horizontal, 20)
    .padding(.top, 14)
    .padding(.bottom, max(bottom, 16))
    .background {
      UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous)
        .fill(Brand.page)
        .strokeBorder(Brand.line.opacity(0.7))
        .shadow(color: .black.opacity(0.12), radius: 20, y: -4)
        .padding(.horizontal, -1)
        .padding(.bottom, -1)
    }
  }

  private var title: String {
    if !shop.isOnline { return "Waiting for a signal" }
    if order.phase == .stuck { return "Try again" }
    return shop.isOpen ? "Place order, \(shop.total.rupees)" : "Order for the morning, \(shop.total.rupees)"
  }

  @ViewBuilder private var status: some View {
    switch order.phase {
    case .stuck:
      line("exclamationmark.circle.fill", "It didn't go through", "Nothing was ordered, so nothing to pay", tint: Brand.hot)
    case .checking:
      line("wifi.exclamationmark", "Checking if it went through", "Your signal dropped, so don't order it again", tint: Brand.amber)
    default:
      if order.wasCancelled {
        line("arrow.uturn.backward", "Cancelled, and nothing to pay", "Everything's still in your bag", tint: Brand.soft)
      } else {
        line(shop.place.symbol, "\(shop.place.name) by \((shop.arrival ?? .now).clock.lowercased())", shop.place.line, tint: Brand.ink)
      }
    }
  }

  private func line(_ symbol: String, _ title: String, _ detail: String, tint: Color) -> some View {
    HStack(spacing: 12) {
      Image(systemName: symbol).font(.system(size: 18, weight: .semibold)).foregroundStyle(tint).frame(width: 26)
      VStack(alignment: .leading, spacing: -2) {
        Text(title).anek(18.5, .bold, like: .headline).foregroundStyle(Brand.ink).monospacedDigit()
        Text(detail).anek(16, .regular, like: .subheadline).foregroundStyle(Brand.soft)
      }
      Spacer(minLength: 0)
    }
    .id(title)
    .transition(.blurReplace)
    .accessibilityElement(children: .combine)
  }
}

/// Going round while we ask.
private struct Spinner: View {
  @State private var isTurning = false

  var body: some View {
    Circle()
      .trim(from: 0, to: 0.7)
      .stroke(.white, style: StrokeStyle(lineWidth: 3, lineCap: .round))
      .frame(width: 24, height: 24)
      .rotationEffect(.degrees(isTurning ? 360 : 0))
      .onAppear { withAnimation(.linear(duration: 0.8).repeatForever(autoreverses: false)) { isTurning = true } }
      .accessibilityLabel("Placing your order")
  }
}

/// The order piece on its own: a bag that's ready to go.
struct OrderView: View {
  let stage: Stage
  @State private var order: OrderModel

  init(stage: Stage) {
    self.stage = stage
    let shop = ShopModel(.normal)
    shop.lines = [
      BagLine(dish: .biryani, count: 1), BagLine(dish: .momos, count: 1), BagLine(dish: .coldcoffee, count: 2),
      BagLine(dish: .gulab, count: 1),
    ]
    let scene = OrderScene(rawValue: stage.state) ?? .normal
    _order = State(initialValue: OrderModel(shop: shop, scene: scene))
  }

  var body: some View {
    BagScreen(order: order) {
      stage.open(stage.state)
    } leave: {
      BackButton(stage: stage)
    }
    .statusBar(order.isWallUp ? .lightContent : .default)
    .onAppear { if order.scene == .riding || order.scene == .lost { order.jump() } }
    .onDisappear { order.stop() }
  }
}
