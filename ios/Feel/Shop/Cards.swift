import SwiftUI

/// Add, which opens into a stepper once there's one in the bag.
struct AddButton: View {
  let model: ShopModel
  let dish: Dish
  let add: () -> Void

  var body: some View {
    let count = model.inBag(dish), isIn = count > 0, has = model.has(dish)
    ZStack {
      if !has {
        let isWaiting = model.waitingFor.contains(dish.id)
        Button {
          Haptic.tick()
          model.waitingFor.formSymmetricDifference([dish.id])
        } label: {
          Image(systemName: isWaiting ? "bell.fill" : "bell")
            .contentTransition(.symbolEffect(.replace))
            .font(.system(size: 14, weight: .bold))
            .foregroundStyle(Brand.ink)
            .frame(width: 44, height: 44)
            .contentShape(.rect)
        }
        .accessibilityLabel(isWaiting ? "Stop waiting for \(dish.name)" : "Tell me when \(dish.name) is back")
      } else if isIn {
        HStack(spacing: 0) {
          step("minus", "One less \(dish.name)") { model.remove(dish) }
          Text("\(count)")
            .anek(17, .bold, like: .subheadline)
            .monospacedDigit()
            .foregroundStyle(.white)
            .contentTransition(.numericText(value: Double(count)))
            .frame(minWidth: 18)
            .accessibilityLabel("\(count) in your bag")
          step("plus", "One more \(dish.name)", action: add)
            .opacity(count == dish.most ? 0.5 : 1)
        }
        .transition(.opacity.animation(.easeOut(duration: 0.14)))
      } else {
        Button(action: add) {
          Text("Add")
            .anek(17, .heavy, like: .subheadline)
            .foregroundStyle(Brand.hot)
            .frame(width: 62, height: 44)
            .contentShape(.rect)
        }
        .accessibilityLabel("Add \(dish.name), \(model.price(of: dish).rupees)")
        .transition(.opacity.animation(.easeOut(duration: 0.14)))
      }
    }
    .buttonStyle(.plain)
    .frame(width: !has ? 36 : isIn ? 92 : 62, height: 34)
    .background {
      RoundedRectangle(cornerRadius: 11, style: .continuous)
        .fill(isIn && has ? Brand.red : Color(light: 0xFFF7F5, dark: 0x2A1E1D))
        .strokeBorder(isIn && has ? .clear : has ? Brand.hot.opacity(0.75) : Brand.line, lineWidth: 1)
    }
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .animation(.flick, value: isIn)
    .animation(.swap, value: count)
    .modifier(Refuse(trigger: model.refused == dish.id ? model.refusals : 0))
  }

  private func step(_ symbol: String, _ label: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Image(systemName: symbol)
        .font(.system(size: 13, weight: .heavy))
        .foregroundStyle(.white)
        .frame(width: 37, height: 44)
        .contentShape(.rect)
    }
    .accessibilityLabel(label)
  }
}

/// A photo of a dish, with everything you need on top of it.
struct DishPhoto: View {
  let model: ShopModel
  let dish: Dish
  let width: CGFloat
  let height: CGFloat
  @State private var box = FrameBox()

  var body: some View {
    let has = model.has(dish)
    Image(dish.photo)
      .resizable()
      .scaledToFill()
      .frame(width: width, height: height)
      .saturation(has ? 1 : 0)
      .overlay { if !has { Color.white.opacity(0.35) } }
      .clipShape(.rect(cornerRadius: 16, style: .continuous))
      .remembers(box)
      .accessibilityHidden(true)
      .overlay(alignment: .topLeading) {
        if !has {
          tag("Back at \(model.restocks.clock.lowercased())", ink: Brand.ink)
        } else if dish.isLoved {
          tag("Bestseller", ink: Brand.hot, symbol: "star.fill")
        }
      }
      .overlay(alignment: .bottomLeading) { VegMark(isVeg: dish.isVeg, size: 16).padding(9).accessibilityHidden(true) }
      .overlay(alignment: .bottomTrailing) {
        AddButton(model: model, dish: dish) { model.add(dish, from: box.rect) }.padding(7)
      }
  }

  private func tag(_ words: String, ink: Color, symbol: String? = nil) -> some View {
    HStack(spacing: 3) {
      if let symbol { Image(systemName: symbol).font(.system(size: 8, weight: .bold)) }
      Text(words).anek(12.5, .bold, like: .caption2)
    }
    .foregroundStyle(ink)
    .padding(.horizontal, 8)
    .frame(minHeight: 20)
    .background(Brand.page.opacity(0.95), in: .capsule)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .padding(8)
    .accessibilityHidden(true)
  }
}

extension View {
  /// One thing to land on for the whole dish, before its button.
  func speaks(_ model: ShopModel, _ dish: Dish) -> some View {
    accessibilityElement(children: .ignore)
      .accessibilityLabel(model.spoken(dish))
      .accessibilitySortPriority(1)
  }
}

struct PriceRow: View {
  let price: Int
  let was: Int?
  var size: CGFloat = 18

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 5) {
      Text(price.rupees)
        .anek(size, .bold)
        .foregroundStyle(Brand.ink)
        .contentTransition(.numericText(value: Double(price)))
      if let was {
        Text(was.rupees)
          .anek(size - 3, .regular)
          .strikethrough()
          .foregroundStyle(Brand.soft)
      }
    }
    .monospacedDigit()
    .animation(.swap, value: price)
  }
}

/// A dish on a shelf that goes sideways.
struct DishCard: View {
  let model: ShopModel
  let dish: Dish
  var width: CGFloat = 136
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      DishPhoto(model: model, dish: dish, width: width, height: 140)
        .padding(.bottom, 8)
      VStack(alignment: .leading, spacing: 0) {
        Text(dish.name)
          .anek(16.5, .semibold, like: .subheadline)
          .foregroundStyle(Brand.ink)
          .lineLimit(textSize.isAccessibilitySize ? 2 : 1)
          .minimumScaleFactor(0.85)
        Text(model.inBag(dish) == dish.most ? "\(dish.most) is the most" : dish.note)
          .anek(14, .regular, like: .footnote)
          .foregroundStyle(Brand.soft)
          .lineLimit(textSize.isAccessibilitySize ? 2 : 1)
          .padding(.bottom, 1)
        PriceRow(price: model.price(of: dish), was: model.was(dish))
      }
      .speaks(model, dish)
    }
    .frame(width: width, alignment: .leading)
    .accessibilityElement(children: .contain)
  }
}

/// A dish on the menu, two across.
struct MenuCard: View {
  let model: ShopModel
  let dish: Dish
  let width: CGFloat
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      DishPhoto(model: model, dish: dish, width: width, height: 152)
        .padding(.bottom, 9)
      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(dish.name)
            .anek(17, .semibold)
            .foregroundStyle(Brand.ink)
            .lineLimit(textSize.isAccessibilitySize ? 2 : 1)
            .minimumScaleFactor(0.85)
          Spacer(minLength: 0)
          HStack(spacing: 2) {
            Image(systemName: "star.fill").font(.system(size: 9, weight: .bold))
            Text(dish.rating.formatted(.number.precision(.fractionLength(1)))).anek(14.5, .bold, like: .footnote)
          }
          .foregroundStyle(Brand.green)
        }
        Text(model.inBag(dish) == dish.most ? "\(dish.most) is the most" : dish.note)
          .anek(14.5, .regular, like: .footnote)
          .foregroundStyle(Brand.soft)
          .lineLimit(textSize.isAccessibilitySize ? 2 : 1)
          .padding(.bottom, 1)
        PriceRow(price: model.price(of: dish), was: model.was(dish))
      }
      .speaks(model, dish)
    }
    .frame(width: width, alignment: .leading)
    .accessibilityElement(children: .contain)
  }
}
