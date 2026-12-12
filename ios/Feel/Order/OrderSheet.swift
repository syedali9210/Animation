import SwiftUI

/// Where your order's got to, and what you can still do about it.
struct OrderSheet: View {
  @Bindable var order: OrderModel
  let bottom: CGFloat
  /// The tallest it can be.
  let limit: CGFloat
  let done: () -> Void
  @State private var tall: CGFloat = 400
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        heading
        ZStack(alignment: .top) {
          switch order.phase {
          case .riding, .gate: Rider(order: order).transition(.blurReplace)
          case .delivered: Rating(order: order, done: done).transition(.blurReplace)
          default: Packing(order: order).transition(.blurReplace)
          }
        }
        .padding(.top, 18)
      }
      .padding(.horizontal, 20)
      .padding(.top, 22)
      .padding(.bottom, max(bottom - 6, 14))
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height in
        withAnimation(.surface) { tall = height }
      }
    }
    .scrollIndicators(.hidden)
    .scrollBounceBehavior(.basedOnSize)
    .frame(height: min(tall, limit))
    .background {
      UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous)
        .fill(Brand.page)
        .shadow(color: .black.opacity(0.16), radius: 22, y: -4)
        .padding(.bottom, -80)
    }
    .clipShape(Sheet())
    .contentShape(.rect)
    .onTapGesture {}
  }

  private var heading: some View {
    VStack(alignment: .leading, spacing: -1) {
      Text(order.headline)
        .anek(31, .heavy, like: .title)
        .monospacedDigit()
        .foregroundStyle(Brand.ink)
        .contentTransition(.numericText(countsDown: true))
      HStack(alignment: .firstTextBaseline, spacing: 7) {
        if let sign = order.sign {
          Image(systemName: sign)
            .font(.system(size: 14, weight: .semibold))
            .foregroundStyle(isWorrying ? Brand.amber : Brand.hot)
            .contentTransition(.symbolEffect(.replace))
            .symbolEffect(.wiggle, options: .repeat(.periodic(delay: 1.4)), isActive: sign == "frying.pan.fill" && !still)
            .transition(.scale(scale: 0.4).combined(with: .opacity))
            .accessibilityHidden(true)
        }
        Text(order.doing)
          .anek(17.5, .medium)
          .monospacedDigit()
          .foregroundStyle(isWorrying ? Brand.amber : Brand.soft)
          .contentTransition(.opacity)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.updatesFrequently)
  }

  private var isWorrying: Bool {
    order.missing != nil || order.ride.silence != nil || (order.isRaining && order.phase <= .riding)
  }
}

/// Round at the top, and going on past the bottom of the screen.
private nonisolated struct Sheet: Shape {
  func path(in rect: CGRect) -> Path {
    let tall = CGRect(x: rect.minX - 40, y: rect.minY - 60, width: rect.width + 80, height: rect.height + 200)
    return Path(tall)
  }
}

// MARK: While it's being made

private struct Packing: View {
  @Bindable var order: OrderModel
  @State private var isAsking = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ZStack(alignment: .top) {
        if let missing = order.missing {
          Missing(order: order, dish: missing).transition(.blurReplace)
        } else {
          extras.transition(.blurReplace)
        }
      }
      .padding(.bottom, 16)
      rule
      Summary(shop: order.shop)
      rule
      Bell(order: order)
      rule
      Button("Cancel order") { isAsking = true }
        .anek(17.5, .semibold)
        .foregroundStyle(Brand.soft)
        .frame(maxWidth: .infinity, minHeight: 52)
        .contentShape(.rect)
        .buttonStyle(.plain)
        .confirmationDialog("Cancel this order?", isPresented: $isAsking, titleVisibility: .visible) {
          Button("Cancel order", role: .destructive) { order.cancel() }
          Button("Keep it", role: .cancel) {}
        } message: {
          Text(order.isForMorning ? "It's free until the kitchen opens." : "It's free until Ravi leaves the kitchen.")
        }
    }
  }

  private var rule: some View { Rectangle().fill(Brand.line).frame(height: 1) }

  private var extras: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: 8) {
        Text("Add to this order")
          .anek(20, .bold, like: .headline)
          .foregroundStyle(Brand.ink)
        Spacer()
        if order.isForMorning {
          Text("Until 6 am").anek(16, .semibold, like: .subheadline).foregroundStyle(Brand.soft)
        } else {
          countdown
        }
      }
      ScrollView(.horizontal) {
        HStack(spacing: 10) {
          ForEach(order.extras) { ExtraCard(order: order, dish: $0) }
        }
        .padding(.horizontal, 20)
      }
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
      .padding(.horizontal, -20)
    }
  }

  private var countdown: some View {
    HStack(spacing: 7) {
      ZStack {
        Circle().stroke(Brand.line, lineWidth: 3)
        Circle()
          .trim(from: 0, to: CGFloat(order.secondsLeft) / CGFloat(OrderModel.window))
          .stroke(Brand.hot, style: StrokeStyle(lineWidth: 3, lineCap: .round))
          .rotationEffect(.degrees(-90))
          .animation(.linear(duration: 1), value: order.secondsLeft)
      }
      .frame(width: 16, height: 16)
      Text("0:\(order.secondsLeft < 10 ? "0" : "")\(order.secondsLeft)")
        .anek(17, .semibold, like: .subheadline)
        .monospacedDigit()
        .foregroundStyle(Brand.ink)
        .contentTransition(.numericText(countsDown: true))
        .animation(.swap, value: order.secondsLeft)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(order.secondsLeft) seconds left")
  }
}

/// One more thing, while there's time. It flies up to the kitchen.
private struct ExtraCard: View {
  let order: OrderModel
  let dish: Dish
  @State private var box = FrameBox()

  var body: some View {
    let count = order.shop.inBag(dish)
    Button {
      order.addExtra(dish, from: box.rect)
    } label: {
      HStack(spacing: 10) {
        Image(dish.photo)
          .resizable()
          .scaledToFill()
          .frame(width: 60, height: 60)
          .clipShape(.rect(cornerRadius: 13, style: .continuous))
          .remembers(box, in: "bag")
        VStack(alignment: .leading, spacing: -2) {
          Text(dish.name).anek(16, .semibold, like: .subheadline)
          Text(dish.price.rupees).anek(16, .medium, like: .subheadline).monospacedDigit().foregroundStyle(Brand.soft)
        }
        .foregroundStyle(Brand.ink)
        ZStack {
          if count > 0 {
            Text("\(count)").anek(16, .bold).monospacedDigit().contentTransition(.numericText(value: Double(count)))
          } else {
            Image(systemName: "plus").font(.system(size: 13, weight: .heavy))
          }
        }
        .foregroundStyle(count > 0 ? .white : Brand.hot)
        .frame(width: 32, height: 32)
        .background(count > 0 ? Brand.red : Brand.page, in: .circle)
        .padding(.leading, 2)
      }
      .padding(.leading, 7)
      .padding(.trailing, 12)
      .frame(height: 74)
      .background(Brand.tile, in: .rect(cornerRadius: 18, style: .continuous))
    }
    .buttonStyle(.pressed)
    .accessibilityLabel("Add \(dish.name), \(dish.price.rupees)")
    .accessibilityValue(count > 0 ? "\(count) added" : "")
  }
}

/// What you ordered, and what you owe.
private struct Summary: View {
  let shop: ShopModel

  var body: some View {
    HStack(spacing: 12) {
      HStack(spacing: -16) {
        ForEach(shop.lines.prefix(4)) { line in
          Image(line.dish.photo)
            .resizable()
            .scaledToFill()
            .frame(width: 38, height: 38)
            .clipShape(.circle)
            .overlay { Circle().strokeBorder(Brand.page, lineWidth: 2) }
            .transition(.scale(scale: 0.3).combined(with: .opacity))
        }
      }
      .accessibilityHidden(true)
      Text("\(shop.count) \(shop.count == 1 ? "dish" : "dishes")")
        .anek(17.5, .medium)
        .foregroundStyle(Brand.ink)
      Spacer(minLength: 0)
      VStack(alignment: .trailing, spacing: -3) {
        Text(shop.total.rupees).anek(18.5, .bold).foregroundStyle(Brand.ink)
        Text("to pay at the door").anek(14, .regular, like: .footnote).foregroundStyle(Brand.soft)
      }
    }
    .monospacedDigit()
    .contentTransition(.numericText(value: Double(shop.total)))
    .animation(.surface, value: shop.total)
    .frame(minHeight: 62)
    .accessibilityElement(children: .combine)
  }
}

/// Something ran out. Swap it, or leave it out.
private struct Missing: View {
  let order: OrderModel
  let dish: Dish

  var body: some View {
    let off = order.shop.price(of: dish) * order.shop.inBag(dish)
    VStack(alignment: .leading, spacing: 14) {
      HStack(spacing: 12) {
        Image(dish.photo)
          .resizable()
          .scaledToFill()
          .frame(width: 56, height: 56)
          .saturation(0)
          .opacity(0.55)
          .clipShape(.rect(cornerRadius: 13, style: .continuous))
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: -1) {
          Text("\(dish.name) just ran out").anek(19, .bold, like: .headline).foregroundStyle(Brand.ink)
          Text("Want a \(order.swap.name.lowercased()) instead, for \(order.swap.price.rupees)?").anek(16, .regular, like: .subheadline).foregroundStyle(Brand.soft)
        }
        Spacer(minLength: 0)
      }
      .accessibilityElement(children: .combine)
      HStack(spacing: 10) {
        Button("Yes, swap it") { order.takeSwap() }
          .buttonStyle(ShopButton())
        Button("Take \(off.rupees) off") { order.leaveOut() }
          .buttonStyle(ShopButton(isMain: false))
      }
    }
  }
}

private struct Bell: View {
  @Bindable var order: OrderModel

  var body: some View {
    Toggle(isOn: $order.isQuiet.animation(.surface)) {
      HStack(spacing: 12) {
        Image(systemName: order.isQuiet ? "bell.slash.fill" : "bell.fill")
          .font(.system(size: 16, weight: .medium))
          .foregroundStyle(order.isQuiet ? Brand.ink : Brand.soft)
          .contentTransition(.symbolEffect(.replace))
          .symbolEffect(.wiggle, value: order.isQuiet)
          .frame(width: 26)
        VStack(alignment: .leading, spacing: -1) {
          Text("Don't ring the bell").anek(17.5, .medium).foregroundStyle(Brand.ink)
          if order.isQuiet {
            Text("Ravi will message you instead")
              .anek(15, .regular, like: .footnote)
              .foregroundStyle(Brand.soft)
              .transition(.opacity)
          }
        }
      }
    }
    .tint(Brand.deepGreen)
    .frame(minHeight: 58)
    .sensoryFeedback(.selection, trigger: order.isQuiet)
  }
}

// MARK: While it's on its way

private struct Rider: View {
  @Bindable var order: OrderModel
  @State private var isCalling = false
  /// The last thing you told Ravi.
  @State private var said: String?
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: 12) {
        Image("rider8")
          .resizable()
          .scaledToFit()
          .frame(width: 96, height: 96)
          .offset(x: 3, y: 18)
          .frame(width: 52, height: 52)
          .background(Brand.butter)
          .clipShape(.circle)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: -1) {
          Text(isCalling ? "Calling Ravi" : "Ravi Kumar")
            .anek(18, .bold, like: .headline)
            .foregroundStyle(Brand.ink)
          Text(isCalling ? "Your number stays hidden" : said.map { "You said: \($0)" } ?? (textSize.isAccessibilitySize ? "KA 03 HK 4471" : "White Activa, KA 03 HK 4471"))
            .anek(16, .regular, like: .subheadline)
            .foregroundStyle(Brand.soft)
            .lineLimit(textSize.isAccessibilitySize ? 3 : 1)
            .minimumScaleFactor(0.8)
        }
        .contentTransition(.opacity)
        .accessibilityElement(children: .combine)
        Spacer(minLength: 0)
        if !isCalling {
          Menu {
            ForEach(["Call me when you're here", "Leave it with security", "The gate's on the left"], id: \.self) { line in
              Button(line) {
                Haptic.land()
                withAnimation(.swap) { said = line }
              }
            }
          } label: {
            round("message.fill", Brand.ink, Brand.tile)
          }
          .accessibilityLabel("Message Ravi")
          .transition(.scale(scale: 0.5).combined(with: .opacity))
        }
        Button {
          Haptic.land()
          withAnimation(.flick) { isCalling.toggle() }
        } label: {
          round(isCalling ? "phone.down.fill" : "phone.fill", isCalling ? .white : Brand.ink, isCalling ? Brand.red : Brand.tile)
        }
        .buttonStyle(.pressed)
        .accessibilityLabel(isCalling ? "Hang up" : "Call Ravi")
      }
      .padding(.bottom, 14)
      Rectangle().fill(Brand.line).frame(height: 1)
      ZStack(alignment: .top) {
        if order.phase == .gate {
          Button {
            order.comeDown()
          } label: {
            Label(order.isComing ? "Ravi knows you're coming" : "I'm coming down", systemImage: order.isComing ? "checkmark" : "figure.walk")
              .contentTransition(.symbolEffect(.replace))
          }
          .buttonStyle(ShopButton(isMain: !order.isComing))
          .disabled(order.isComing)
          .padding(.top, 14)
          .transition(.blurReplace)
        } else {
          Bell(order: order).transition(.blurReplace)
        }
      }
    }
  }

  private func round(_ symbol: String, _ ink: Color, _ fill: Color) -> some View {
    Image(systemName: symbol)
      .font(.system(size: 17, weight: .semibold))
      .contentTransition(.symbolEffect(.replace))
      .foregroundStyle(ink)
      .frame(width: 46, height: 46)
      .background(fill, in: .circle)
      .contentShape(.circle)
  }
}

// MARK: Once it's here

private struct Rating: View {
  @Bindable var order: OrderModel
  let done: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(ask)
        .anek(18, .semibold, like: .headline)
        .foregroundStyle(Brand.ink)
        .contentTransition(.opacity)
      HStack(spacing: 4) {
        ForEach(1...5, id: \.self) { star in
          Button {
            Haptic.tick()
            withAnimation(.flick) { order.stars = star }
          } label: {
            Image(systemName: star <= order.stars ? "star.fill" : "star")
              .contentTransition(.symbolEffect(.replace))
              .font(.system(size: 33, weight: .medium))
              .foregroundStyle(star <= order.stars ? Color(hex: 0xFFB81C) : Brand.soft.opacity(0.75))
              .symbolEffect(.bounce, value: star <= order.stars)
              .frame(maxWidth: .infinity, minHeight: 56)
              .contentShape(.rect)
          }
          .buttonStyle(.pressed(0.86))
          .accessibilityLabel("\(star) \(star == 1 ? "star" : "stars")")
          .accessibilityAddTraits(star == order.stars ? .isSelected : [])
        }
      }
      .padding(.horizontal, -6)

      if (1...3).contains(order.stars) {
        FlowRow(spacing: 8) {
          ForEach(["Cold", "Late", "Spilled", "Something's missing", "Not tasty"], id: \.self) { word in
            let isOn = order.wrong.contains(word)
            Button {
              Haptic.tick()
              withAnimation(.swap) { order.wrong.formSymmetricDifference([word]) }
            } label: {
              Text(word)
                .anek(16.5, .semibold, like: .subheadline)
                .foregroundStyle(isOn ? .white : Brand.ink)
                .padding(.horizontal, 14)
                .frame(minHeight: 42)
                .background(isOn ? Brand.red : Brand.tile, in: .capsule)
            }
            .buttonStyle(.pressed)
            .accessibilityAddTraits(isOn ? .isSelected : [])
          }
        }
        .padding(.top, 6)
        .transition(.blurReplace)
      }

      Button(order.stars == 0 ? "Not now" : "Done") {
        Haptic.land()
        done()
      }
      .buttonStyle(ShopButton(isMain: order.stars > 0))
      .padding(.top, 16)
    }
  }

  private var ask: String {
    switch order.stars {
    case 0: "How was it?"
    case 1...2: order.wrong.isEmpty ? "Sorry. What went wrong?" : "We'll write to you about a refund"
    case 3: "What would make it a five?"
    default: "The kitchen will be glad to hear it"
    }
  }
}

/// A row that carries on underneath when it runs out of room.
private struct FlowRow: Layout {
  var spacing: CGFloat = 8

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let places = lay(subviews, proposal.width ?? 340)
    return CGSize(width: proposal.width ?? 340, height: places.map(\.maxY).max() ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (view, place) in zip(subviews, lay(subviews, bounds.width)) {
      view.place(at: CGPoint(x: bounds.minX + place.minX, y: bounds.minY + place.minY), proposal: ProposedViewSize(place.size))
    }
  }

  private func lay(_ subviews: Subviews, _ width: CGFloat) -> [CGRect] {
    var x: CGFloat = 0, y: CGFloat = 0, tall: CGFloat = 0
    return subviews.map { view in
      let size = view.sizeThatFits(ProposedViewSize(width: width, height: nil))
      if x > 0, x + size.width > width {
        x = 0
        y += tall + spacing
        tall = 0
      }
      defer {
        x += size.width + spacing
        tall = max(tall, size.height)
      }
      return CGRect(origin: CGPoint(x: x, y: y), size: size)
    }
  }
}

/// An order on its way, kept in reach while you go on shopping.
struct OrderBar: View {
  let order: OrderModel
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      HStack(spacing: 8) {
        Image("rider7")
          .resizable()
          .scaledToFit()
          .frame(width: 70, height: 70)
          .offset(y: -8)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: -2) {
          Text(order.headline)
            .anek(19, .bold, like: .headline)
            .monospacedDigit()
            .contentTransition(.numericText(countsDown: true))
          Text(order.doing)
            .anek(15, .medium, like: .footnote)
            .monospacedDigit()
            .opacity(0.88)
            .lineLimit(1)
            .contentTransition(.opacity)
        }
        Spacer(minLength: 0)
        Image(systemName: "chevron.right")
          .font(.system(size: 13, weight: .bold))
          .accessibilityHidden(true)
      }
      .foregroundStyle(.white)
      .padding(.leading, 8)
      .padding(.trailing, 18)
      .frame(height: 64)
      .background {
        RoundedRectangle(cornerRadius: 20, style: .continuous)
          .fill(Brand.deepGreen)
          .shadow(color: .black.opacity(0.22), radius: 18, y: 8)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.pressed(0.98))
    .accessibilityElement(children: .combine)
    .accessibilityHint("Opens your order")
  }
}
