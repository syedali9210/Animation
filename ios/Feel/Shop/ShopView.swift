import SwiftUI

/// A food app's home. The top of it changes with what you're after.
struct ShopView: View {
  let stage: Stage
  @State private var model: ShopModel
  @State private var wall: ShopWall
  @State private var scroll = ShopScroll()
  @State private var search = ShopSearch()
  /// The bag, while it's open.
  @State private var order: OrderModel?
  /// An order on its way.
  @State private var coming: OrderModel?
  /// Past the splash.
  @State private var isOpen = Splash.hasPlayed

  init(stage: Stage) {
    self.stage = stage
    let model = ShopModel(ShopScene(rawValue: stage.state) ?? .normal)
    if let asked = UserDefaults.standard.string(forKey: "world"), let world = World(rawValue: asked) { model.world = world }
    _model = State(initialValue: model)
    _wall = State(initialValue: ShopWall(model.world))
  }

  var body: some View {
    GeometryReader { geo in
      let top = geo.safeAreaInsets.top, bottom = geo.safeAreaInsets.bottom, width = geo.size.width
      let size = HeaderSize(top: top, width: width)
      let full = CGSize(width: width, height: geo.size.height + top + bottom)
      let gap = max(bottom - 8, 12)

      ZStack(alignment: .top) {
        Brand.page

        page(size)

        if search.isOn {
          SearchResults(model: model, search: search, width: width)
            .padding(.top, size.short)
            .background(Brand.page)
            .transition(.opacity.animation(.easeOut(duration: 0.18)))
        }

        if !model.reaches {
          TooFar(model: model, width: width)
            .padding(.top, size.tall)
            .transition(.opacity.animation(.easeOut(duration: 0.2)))
        }

        ShopHeader(stage: stage, model: model, wall: wall, scroll: scroll, search: search, size: size, pick: pick)

        ZStack(alignment: .bottom) {
          Color.clear.allowsHitTesting(false)
          if model.reaches, isOpen {
            if model.count == 0, coming == nil, !search.isOn {
              OfferStrip(model: model, bottom: bottom)
                .transition(.move(edge: .bottom).combined(with: .offset(y: 30)))
            }
            if let coming, coming.isPlaced {
              OrderBar(order: coming) { open(coming) }
                .padding(.horizontal, 12)
                .padding(.bottom, gap + (model.count > 0 ? BagMotion.bar + 8 : 0))
                .transition(.move(edge: .bottom).combined(with: .offset(y: 120)))
            }
            BagBack(model: model, width: width).padding(.bottom, gap)
            ForEach(model.tosses) { toss in
              TossView(toss: toss) { model.land(toss) }
            }
            BagFront(model: model, width: width) { open(OrderModel(shop: model, scene: .normal)) }
              .padding(.bottom, gap)
          }
        }
        .animation(.surface, value: model.count > 0)
        .animation(.surface, value: isOpen)

        if !isOpen {
          Splash(full: full.height, header: size.tall) { isOpen = true }
        }
      }
      .coordinateSpace(.named("shop"))
      .ignoresSafeArea()
      .onChange(of: full, initial: true) {
        model.bag.screen = full
        model.bag.gap = gap
      }
    }
    .ignoresSafeArea(.keyboard)
    .accessibilityHidden(order != nil)
    .overlay {
      if let order {
        BagScreen(order: order, done: finish) {
          RoundButton(symbol: "chevron.down", label: "Back to the menu", action: closeBag)
        }
        .transition(.offset(y: 1000))
      }
    }
    .statusBar(clock)
    .onDisappear {
      order?.stop()
      coming?.stop()
    }
  }

  private var clock: UIStatusBarStyle {
    if let order { return order.isWallUp ? .lightContent : .default }
    if !isOpen || !model.isOpen { return .lightContent }
    return model.world.look.isDark ? .lightContent : .darkContent
  }

  private func open(_ order: OrderModel) {
    Haptic.land()
    withAnimation(.surface) { self.order = order }
  }

  private func closeBag() {
    Haptic.land()
    withAnimation(.surface) {
      if let order, order.isPlaced { coming = order }
      order = nil
    }
  }

  /// It's been eaten.
  private func finish() {
    order?.stop()
    withAnimation(.surface) {
      coming = nil
      order = nil
    }
  }

  private func page(_ size: HeaderSize) -> some View {
    ScrollViewReader { reader in
      ScrollView {
        VStack(spacing: 0) {
          ZStack {
            if isOpen { Hero(model: model, wall: wall, size: size) }
          }
          .frame(height: Hero.height)
          .padding(.top, size.tall)
          .id("top")

          if isOpen {
            ZStack(alignment: .top) {
              Feed(model: model, width: size.width) { craving in
                Haptic.tick()
                model.craving = craving
                withAnimation(.smooth(duration: 0.7)) {
                  reader.scrollTo(Feed.menu, anchor: UnitPoint(x: 0, y: (size.short + 20) / 874))
                }
              }
              .id(model.world)
              .transition(.asymmetric(
                insertion: .opacity.animation(.easeOut(duration: 0.24).delay(0.2)),
                removal: .opacity.animation(.easeOut(duration: 0.14))
              ))
            }
            .padding(.bottom, 150)
          }
        }
      }
      .scrollIndicators(.hidden)
      .onScrollGeometryChange(for: CGFloat.self) { $0.contentOffset.y + $0.contentInsets.top } action: { _, y in scroll.y = y }
      .ignoresSafeArea()
      .onChange(of: model.world) { withAnimation(.surface) { reader.scrollTo("top", anchor: .top) } }
    }
  }

  private func pick(_ world: World, _ from: CGPoint) {
    Haptic.bump(0.6)
    wall.paint(world, from: from)
    withAnimation(.surface) {
      model.world = world
      model.craving = nil
    }
  }
}

/// The name, one bite, and it's up out of the way.
private struct Splash: View {
  static var hasPlayed = false

  let full: CGFloat
  let header: CGFloat
  let done: () -> Void
  @State private var isIn = false
  @State private var bite: CGFloat = 0
  @State private var isUp = false
  @State private var bites = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      Brand.red
      Wordmark(bite: bite)
        .fill(.white)
        .frame(width: 214, height: 72)
        .scaleEffect(isIn ? 1 : 0.7)
        .opacity(isIn && !isUp ? 1 : 0)
        .keyframeAnimator(initialValue: 0.0, trigger: bites) { view, x in
          view.rotationEffect(.degrees(x))
        } keyframes: { _ in
          KeyframeTrack {
            CubicKeyframe(-3, duration: 0.06)
            CubicKeyframe(2, duration: 0.08)
            SpringKeyframe(0, duration: 0.3, spring: .bouncy)
          }
        }
    }
    .frame(height: isUp ? header : full)
    .frame(maxHeight: .infinity, alignment: .top)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("chaska")
    .task {
      Splash.hasPlayed = true
      withAnimation(.spring(response: 0.45, dampingFraction: 0.66)) { isIn = true }
      try? await Task.sleep(for: .seconds(0.55))
      withAnimation(.spring(response: 0.16, dampingFraction: 0.7)) { bite = 1 }
      bites += 1
      Haptic.bump()
      try? await Task.sleep(for: .seconds(0.5))
      withAnimation(still ? .easeOut(duration: 0.25) : .spring(response: 0.5, dampingFraction: 0.92)) { isUp = true }
      try? await Task.sleep(for: .seconds(0.16))
      done()
    }
  }
}

private struct SearchResults: View {
  let model: ShopModel
  let search: ShopSearch
  let width: CGFloat

  var body: some View {
    let side = (width - 40 - 14) / 2
    ScrollView {
      let found = search.found(in: model.shown(Dish.all))
      if search.words.trimmingCharacters(in: .whitespaces).isEmpty {
        VStack(alignment: .leading, spacing: 0) {
          Text("People near you want")
            .anek(21, .bold, like: .title3)
            .padding(.bottom, 8)
          ForEach([("Biryani", "kadhai"), ("Chai", "chai"), ("Momos", "dimsum"), ("Dessert", "sundae"), ("Breakfast", "dosa")], id: \.0) { word, picture in
            Button { search.words = word } label: {
              HStack(spacing: 14) {
                Image(picture).resizable().scaledToFit().frame(width: 40, height: 40)
                Text(word).anek(18, .medium)
                Spacer()
                Image(systemName: "arrow.up.left").font(.system(size: 13, weight: .semibold)).foregroundStyle(Brand.soft)
              }
              .frame(minHeight: 56)
              .contentShape(.rect)
            }
            .buttonStyle(.plain)
          }
        }
        .foregroundStyle(Brand.ink)
        .padding(20)
      } else if found.isEmpty {
        VStack(spacing: 4) {
          Text("No “\(search.words)” on the menu")
            .anek(22, .bold, like: .title3)
            .foregroundStyle(Brand.ink)
          Text(model.isVegOnly ? "You're only seeing veg dishes" : "Try a shorter word, or the Hindi one")
            .anek(16.5, .regular, like: .subheadline)
            .foregroundStyle(Brand.soft)
          Button(model.isVegOnly ? "Show everything" : "Clear search") {
            withAnimation(.move) {
              if model.isVegOnly { model.isVegOnly = false } else { search.words = "" }
            }
          }
          .anek(17, .bold)
          .tint(Brand.hot)
          .frame(minHeight: 44)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 20)
        .padding(.top, 90)
      } else {
        LazyVGrid(columns: [GridItem(.fixed(side), spacing: 14), GridItem(.fixed(side))], alignment: .leading, spacing: 22) {
          ForEach(found) { MenuCard(model: model, dish: $0, width: side) }
        }
        .padding(20)
        .padding(.bottom, 340)
      }
    }
    .scrollDismissesKeyboard(.immediately)
    .animation(.move, value: search.words)
  }
}
