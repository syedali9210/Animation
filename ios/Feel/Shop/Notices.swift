import SwiftUI

/// Something worth knowing before you order.
struct ShopNotice: View {
  let model: ShopModel
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    if let (symbol, title, line) = message {
      let layout = textSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(spacing: 12))
      layout {
        HStack(spacing: 12) {
          Image(systemName: symbol)
            .font(.system(size: 18, weight: .semibold))
            .foregroundStyle(Brand.amber)
            .frame(width: 26)
            .accessibilityHidden(true)
          VStack(alignment: .leading, spacing: -1) {
            Text(title).anek(16.5, .bold, like: .subheadline).foregroundStyle(Brand.ink)
            Text(line).anek(15, .regular, like: .footnote).foregroundStyle(Brand.soft).fixedSize(horizontal: false, vertical: true)
          }
          Spacer(minLength: 0)
        }
        if !model.isOnline {
          Button {
            Task { await model.reconnect() }
          } label: {
            ZStack {
              Text("Try again").opacity(model.isConnecting ? 0 : 1)
              if model.isConnecting { ProgressView() }
            }
            .anek(16, .bold, like: .subheadline)
            .foregroundStyle(Brand.hot)
            .frame(minWidth: 72, minHeight: 44)
            .contentShape(.rect)
          }
          .buttonStyle(.pressed)
          .disabled(model.isConnecting)
          .padding(.leading, textSize.isAccessibilitySize ? 38 : 0)
        }
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      .background(Color(light: 0xFFF6E3, dark: 0x2E2413), in: .rect(cornerRadius: 16, style: .continuous))
      .padding(.horizontal, 16)
      .transition(.blurReplace)
      .accessibilityElement(children: .contain)
    }
  }

  private var message: (String, String, String)? {
    if !model.isOnline { return ("wifi.slash", "No internet", "This menu is from \(model.savedAt.clock.lowercased()), so prices may be off") }
    if model.isRaining { return ("cloud.rain.fill", "Riding slowly in the rain", "The ₹15 rain fee goes to your rider") }
    if !model.isOpen { return ("moon.fill", "Order now for the morning", "Yours goes out first, at \(model.arrival?.clock.lowercased() ?? "6 am")") }
    return nil
  }
}

/// A coupon you haven't used yet, along the bottom.
struct OfferStrip: View {
  let model: ShopModel
  let bottom: CGFloat

  var body: some View {
    let isOn = model.isCouponOn
    Button {
      model.useCoupon()
    } label: {
      HStack(spacing: 12) {
        Image(systemName: isOn ? "checkmark.seal.fill" : "percent")
          .contentTransition(.symbolEffect(.replace))
          .font(.system(size: isOn ? 26 : 13, weight: .heavy))
          .foregroundStyle(isOn ? Brand.green : .white)
          .frame(width: 30, height: 30)
          .background { if !isOn { Image(systemName: "seal.fill").resizable().foregroundStyle(Brand.red) } }
        VStack(alignment: .leading, spacing: -2) {
          Text(isOn ? "50% off is on" : "50% off, up to ₹100")
            .anek(17.5, .bold)
            .foregroundStyle(isOn ? Brand.green : Brand.hot)
            .contentTransition(.opacity)
          Text(isOn ? "Add something to see it come off" : "Tap to use CHASKA50")
            .anek(15, .medium, like: .footnote)
            .foregroundStyle(Brand.soft)
            .contentTransition(.opacity)
        }
        Spacer(minLength: 0)
      }
      .padding(.horizontal, 20)
      .padding(.top, 12)
      .padding(.bottom, max(bottom - 6, 14))
      .background {
        UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22, style: .continuous)
          .fill(isOn ? Brand.greenWash : Brand.hotWash)
          .shadow(color: .black.opacity(0.08), radius: 14, y: -3)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .allowsHitTesting(!isOn)
    .accessibilityRemoveTraits(isOn ? .isButton : [])
  }
}

/// A big button.
struct ShopButton: ButtonStyle {
  var isMain = true

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .anek(19, .bold, like: .headline)
      .multilineTextAlignment(.center)
      .foregroundStyle(isMain ? .white : Brand.ink)
      .padding(.horizontal, 16)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity)
      .frame(minHeight: 54)
      .background(isMain ? Brand.red : Brand.tile, in: .rect(cornerRadius: 17, style: .continuous))
      .scaleEffect(configuration.isPressed ? 0.97 : 1)
      .opacity(configuration.isPressed ? 0.9 : 1)
      .animation(.press, value: configuration.isPressed)
  }
}

/// When the address is too far for a scooter.
struct TooFar: View {
  let model: ShopModel
  let width: CGFloat
  @State private var isIn = false
  @State private var asked = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: -26) {
        ForEach(Array(["dosa", "biryani", "gulab"].enumerated()), id: \.offset) { i, name in
          Image(name)
            .resizable()
            .scaledToFit()
            .frame(width: i == 1 ? 168 : 124)
            .saturation(0.15)
            .opacity(0.8)
            .shadow(color: .black.opacity(0.2), radius: 8, y: 8)
            .modifier(Pop(wait: 0.15 + 0.08 * Double(i)))
            .zIndex(i == 1 ? 1 : 0)
        }
      }
      .padding(.top, 48)
      .accessibilityHidden(true)

      VStack(spacing: 4) {
        Text("Mysuru's 145 km away")
          .anek(28, .heavy, like: .title)
          .foregroundStyle(Brand.ink)
          .fixedSize(horizontal: false, vertical: true)
        Text("The food would be cold by Mandya. For now we only ride around Bengaluru.")
          .anek(17, .regular)
          .foregroundStyle(Brand.soft)
          .lineSpacing(-2)
          .fixedSize(horizontal: false, vertical: true)
      }
      .multilineTextAlignment(.center)
      .padding(.horizontal, 36)
      .padding(.top, 26)
      .padding(.bottom, 30)
      .arrives(after: 0.3)

      VStack(spacing: 10) {
        Button("Send it home instead") {
          Haptic.land()
          withAnimation(.surface) { model.place = .home }
        }
        .buttonStyle(ShopButton())
        Button {
          Haptic.tick()
          withAnimation(.swap) { asked.toggle() }
        } label: {
          Label(asked ? "We'll tell you" : "Tell me when you're in Mysuru", systemImage: asked ? "bell.fill" : "bell")
            .contentTransition(.symbolEffect(.replace))
        }
        .buttonStyle(ShopButton(isMain: false))
      }
      .padding(.horizontal, 20)
      .arrives(after: 0.4)
      Spacer(minLength: 0)
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Brand.page)
  }
}
