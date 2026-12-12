import SwiftUI

/// What "share" turns into: a button, then a card where you choose how long, then a message.
/// It's one thing the whole way, so you can see where it went.
struct ShareSurface: View, Animatable {
  let model: HomeModel
  let picture: MapPicture
  let isUp: Bool
  /// 0 it's the button, 1 it's the card.
  var open: CGFloat
  /// 0 it's the card, 1 it's a message.
  var sent: CGFloat
  /// Where the button is.
  let button: CGRect
  let screen: CGSize
  /// Where the bottom of the message ends up.
  let floor: CGFloat
  @Binding var cardHeight: CGFloat
  let close: () -> Void
  let send: () -> Void

  @State private var controls: CGFloat = 320
  @State private var footer: CGFloat = 120
  @State private var pulled: CGFloat = 0

  var animatableData: AnimatablePair<CGFloat, CGFloat> {
    get { AnimatablePair(open, sent) }
    set {
      open = newValue.first
      sent = newValue.second
    }
  }

  /// Smaller when the words need the room.
  private var mapHeight: CGFloat { (screen.height - controls - 78).clamped(to: 120...236) }
  @Environment(\.accessibilityReduceMotion) private var still
  static let radius: CGFloat = 46

  var body: some View {
    // It fades in and out where it is, rather than going anywhere.
    let open = still ? (self.open > 0 ? 1 : 0) : self.open
    let sent = still ? (self.sent > 0.5 ? 1 : 0) : self.sent
    let fade = still ? Double(self.open * abs(1 - 2 * self.sent)) : 1
    let tall = mapHeight + controls
    let card = CGRect(x: 8, y: screen.height - 8 - tall + pulled, width: screen.width - 16, height: tall)
    let message = CGRect(x: screen.width - Chat.margin - TripBubble.width, y: floor - TripBubble.map - footer, width: TripBubble.width, height: TripBubble.map + footer)
    let frame = button.mixed(with: card, open).mixed(with: message, sent)
    let map = max(mix(mix(button.height * 0.5, mapHeight, open), TripBubble.map, sent), 0)
    let radius = mix(mix(button.height / 2, Self.radius, open), TripBubble.radius, sent)
    let shown = smooth((open - 0.12) / 0.5)

    ZStack(alignment: .top) {
      if isUp {
        TripMap(model: model, picture: picture, drawn: smooth((open - 0.45) / 0.55))
          .blur(radius: model.isAllowed ? 0 : 9)
          .overlay {
            if !model.isAllowed {
              Image(systemName: "location.slash.fill")
                .font(.system(size: 26, weight: .semibold))
                .foregroundStyle(Chat.ink)
                .frame(width: 68, height: 68)
                .background(Chat.card, in: .circle)
                .shadow(color: .black.opacity(0.16), radius: 12, y: 4)
                .accessibilityHidden(true)
            }
          }
          .overlay(alignment: .topTrailing) {
            RoundButton(symbol: "xmark", label: "Close", action: close)
              .padding(12)
              .opacity(smooth((open - 0.75) / 0.25) * (1 - smooth(sent * 4)))
          }
          .frame(width: max(frame.width, 1), height: map)
          .contentShape(.rect)
          .gesture(pull)
          .opacity(shown)
          .transition(.identity)
      }

      ShareControls(model: model, send: send)
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .frame(width: card.width)
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { controls = $0 }
        .scaleEffect(frame.width / card.width, anchor: .top)
        .offset(y: map)
        .opacity(smooth((open - 0.4) / 0.5) * (1 - smooth(sent * 3.2)))

      TripFooter(model: model, stop: {})
        .frame(width: TripBubble.width)
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { footer = $0 }
        .scaleEffect(frame.width / TripBubble.width, anchor: .top)
        .offset(y: map)
        .opacity(smooth((sent - 0.4) / 0.45))
        .allowsHitTesting(false)
        .accessibilityHidden(true)

      ShareLabel()
        .frame(width: button.width, height: button.height)
        .opacity(1 - smooth(open * 3.5))
        .accessibilityHidden(true)
    }
    .frame(width: max(frame.width, 1), height: max(frame.height, 1), alignment: .top)
    .background {
      ZStack {
        Chat.card
        Chat.mine.opacity(smooth(sent * 1.6))
      }
    }
    .clipShape(.rect(cornerRadius: radius, style: .continuous))
    .background(Speech(radius: radius, tail: smooth((sent - 0.6) / 0.4), isMine: true).fill(sent > 0.5 ? Chat.mine : Chat.card))
    .shadow(color: .black.opacity(0.1 + 0.14 * Double(open * (1 - sent))), radius: mix(5, 30, open * (1 - sent)), y: mix(2, 12, open * (1 - sent)))
    .offset(x: frame.minX, y: frame.minY)
    .opacity(isUp ? fade : 0)
    .allowsHitTesting(isUp && sent == 0)
    .onChange(of: tall, initial: true) { cardHeight = tall }
    .accessibilityHidden(!isUp)
    .accessibilityAddTraits(isUp ? .isModal : [])
  }

  private var pull: some Gesture {
    DragGesture(minimumDistance: 8, coordinateSpace: .global)
      .onChanged { drag in
        let y = drag.translation.height
        pulled = y > 0 ? y : -12 * (1 - exp(y / 60))
      }
      .onEnded { drag in
        if drag.predictedEndTranslation.height > 180 {
          close()
          withAnimation(.surface) { pulled = 0 }
        } else {
          withAnimation(.flick) { pulled = 0 }
        }
      }
  }
}

struct ShareLabel: View {
  var body: some View {
    Label {
      Text("Share until you're home")
    } icon: {
      Image(systemName: "location.fill").font(.subheadline.weight(.semibold)).foregroundStyle(Chat.link)
    }
    .labelStyle(.titleAndIcon)
    .font(.subheadline.weight(.medium))
    .foregroundStyle(Chat.ink)
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
}

/// How long to share for.
struct ShareControls: View {
  @Bindable var model: HomeModel
  let send: () -> Void
  @Environment(\.openURL) private var openURL

  var body: some View {
    if model.isAllowed { choosing } else { off }
  }

  private var choosing: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .center, spacing: 12) {
        VStack(alignment: .leading, spacing: 3) {
          Text(title)
            .font(.title2.bold())
            .monospacedDigit()
            .contentTransition(.numericText(value: model.span))
          Label {
            Text(detail).contentTransition(.numericText(value: model.span))
          } icon: {
            if isShort { Image(systemName: "exclamationmark.triangle.fill").imageScale(.small) }
          }
          .labelStyle(Tight())
          .font(.subheadline)
          .monospacedDigit()
          .foregroundStyle(isShort ? Chat.amber : Chat.quiet)
        }
        .animation(.swap, value: model.whole)
        .accessibilityElement(children: .combine)
        Spacer(minLength: 0)
        if model.isExact, !model.isUntilHome {
          Button {
            Haptic.land()
            model.span = model.homeIn
          } label: {
            Image(systemName: "house.fill")
              .font(.system(size: 16, weight: .semibold))
              .foregroundStyle(Chat.link)
              .frame(width: 44, height: 44)
              .background(Chat.soft, in: .circle)
          }
          .buttonStyle(.pressed)
          .accessibilityLabel("Until you're home")
          .transition(.scale(scale: 0.4).combined(with: .opacity))
        }
      }
      .frame(minHeight: 54)
      .padding(.horizontal, 20)
      .animation(.flick, value: model.isUntilHome)

      TimeRuler(minutes: $model.span, home: model.isExact ? model.homeIn : nil)
        .id(model.isExact)
        .padding(.top, 10)

      Divider().overlay(Chat.line).padding(.horizontal, 20).padding(.top, 14)

      if model.scene == .battery {
        note("battery.25percent", Chat.red, "6% left. It may not last till home", "We'll update Amma every 3 min to save it. If it dies, we'll tell Amma that's why.")
      } else if !model.isExact {
        note("circle.dashed", Chat.ink, "Amma can't see your street", "Only roughly where you are, so we can't tell when you're home.")
      } else {
        Toggle(isOn: $model.checksIn) {
          VStack(alignment: .leading, spacing: 2) {
            Text("Check on me if I'm late").font(.body)
            Text("Not home by \(model.now.adding(minutes: Int(model.homeIn) + 15).clock)? We'll ask you, then tell Amma.")
              .font(.subheadline)
              .foregroundStyle(Chat.quiet)
              .fixedSize(horizontal: false, vertical: true)
          }
        }
        .tint(Chat.mine)
        .padding(.horizontal, 20)
        .padding(.top, 14)
      }

      VStack(spacing: 8) {
        if model.isExact {
          Button("Share with Amma", action: send).buttonStyle(WideButton())
        } else {
          Button("Use my exact location") { model.beExact() }.buttonStyle(WideButton())
          Button("Share this with Amma", action: send).buttonStyle(WideButton(kind: .plain))
        }
      }
      .padding(16)
      .padding(.top, 4)
    }
    .padding(.top, 14)
    .foregroundStyle(Chat.ink)
  }

  private func note(_ symbol: String, _ color: Color, _ title: String, _ detail: String) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: symbol)
        .font(.body.weight(.semibold))
        .foregroundStyle(color)
        .frame(width: 28)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(title).font(.body)
        Text(detail).font(.subheadline).foregroundStyle(Chat.quiet).fixedSize(horizontal: false, vertical: true)
      }
    }
    .padding(.horizontal, 20)
    .padding(.top, 14)
    .accessibilityElement(children: .combine)
  }

  private var off: some View {
    VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: 4) {
        Text("Your location is off").font(.title2.bold())
        Text("Turn it on and Amma can watch you get home. Or send the cab's number for now.")
          .font(.subheadline)
          .foregroundStyle(Chat.quiet)
          .fixedSize(horizontal: false, vertical: true)
      }
      .padding(.horizontal, 20)
      .accessibilityElement(children: .combine)
      VStack(spacing: 8) {
        Button("Open Settings") {
          if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
        }
        .buttonStyle(WideButton())
        Button("Send the cab's number", action: send).buttonStyle(WideButton(kind: .plain))
      }
      .padding(16)
      .padding(.top, 8)
    }
    .padding(.top, 20)
    .foregroundStyle(Chat.ink)
  }

  private var isShort: Bool { model.isExact && !model.isUntilHome && model.span < model.homeIn }

  private var title: String { model.isUntilHome ? "Until you're home" : "For \(model.whole.asMinutes)" }

  private var detail: String {
    let until = model.now.adding(minutes: model.whole).clock
    if model.isUntilHome { return "About \(until), in \(model.whole) min" }
    guard model.isExact else { return "Until \(until)" }
    let gap = Int(abs(model.span - model.homeIn).rounded())
    return isShort ? "Stops \(gap.asMinutes) before you're home" : "Until \(until), \(gap.asMinutes) after you're home"
  }
}

/// An icon close to its words, or just the words.
private struct Tight: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 5) {
      configuration.icon
      configuration.title
    }
  }
}

// MARK: In the chat

/// Where you are, for as long as you share it. Folds up once you're home.
struct TripBubble: View {
  let model: HomeModel
  let picture: MapPicture
  let space: Namespace.ID
  let look: () -> Void
  let stop: () -> Void

  static let width: CGFloat = 288
  static let map: CGFloat = 172
  static let radius: CGFloat = 20

  var body: some View {
    VStack(spacing: 0) {
      Button(action: look) {
        TripMap(model: model, picture: picture)
          .frame(width: Self.width, height: Self.map)
      }
      .buttonStyle(.plain)
      .matchedTransitionSource(id: "trip", in: space)
      .overlay {
        UnevenRoundedRectangle(topLeadingRadius: Self.radius, topTrailingRadius: Self.radius, style: .continuous)
          .strokeBorder(.black.opacity(0.08), lineWidth: 1)
          .allowsHitTesting(false)
      }
      .accessibilityLabel("Map. \(model.title)")
      .accessibilityHint("Opens it bigger")
      .frame(height: model.isFolded ? 0 : Self.map, alignment: .bottom)
      .clipped()
      .opacity(model.isFolded ? 0 : 1)
      .accessibilityHidden(model.isFolded)

      TripFooter(model: model, stop: stop)
    }
    .frame(width: Self.width)
    .background(Chat.mine)
    .clipShape(.rect(cornerRadius: Self.radius, style: .continuous))
    .background(Speech(radius: Self.radius, isMine: true).fill(Chat.mine))
  }
}

/// What's left in the chat of one that you stopped.
struct TripOver: View {
  let title: String
  let detail: String

  var body: some View {
    HStack(spacing: 12) {
      TripEmblem(isHome: false)
      VStack(alignment: .leading, spacing: 1) {
        Text(title).font(.headline)
        Text(detail).font(.subheadline)
      }
      .monospacedDigit()
      .fixedSize(horizontal: false, vertical: true)
    }
    .foregroundStyle(.white)
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .frame(width: TripBubble.width, alignment: .leading)
    .background(Speech(radius: TripBubble.radius, isMine: true).fill(Chat.mine))
    .accessibilityElement(children: .combine)
  }
}

private struct TripEmblem: View {
  let isHome: Bool

  var body: some View {
    if isHome {
      House(isLit: true, side: 36, glows: false)
    } else {
      Image(systemName: "location.slash.fill")
        .font(.system(size: 15, weight: .semibold))
        .frame(width: 36, height: 36)
        .background(.white.opacity(0.2), in: .circle)
    }
  }
}

/// Checks you meant to.
struct StopSharing: ViewModifier {
  @Binding var isAsking: Bool
  let stop: () -> Void

  func body(content: Content) -> some View {
    content.alert("Stop sharing with Amma?", isPresented: $isAsking) {
      Button("Stop sharing", role: .destructive, action: stop)
      Button("Keep sharing", role: .cancel) {}
    } message: {
      Text("You're not home yet, so Amma won't see you get there.")
    }
  }
}

struct TripFooter: View {
  let model: HomeModel
  let stop: () -> Void
  @State private var isStopping = false

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(spacing: 12) {
        if model.isFolded { TripEmblem(isHome: model.isHome).transition(.scale(scale: 0.5).combined(with: .opacity)) }
        VStack(alignment: .leading, spacing: 1) {
          Text(model.title)
            .font(.headline)
            .contentTransition(.numericText(value: Double(-model.left)))
          HStack(alignment: .firstTextBaseline, spacing: 5) {
            if let symbol { Image(systemName: symbol).font(.footnote.weight(.semibold)).transition(.opacity) }
            Text(model.detail).font(.subheadline).contentTransition(.opacity)
          }
        }
        .monospacedDigit()
        .fixedSize(horizontal: false, vertical: true)
      }
      .accessibilityElement(children: .combine)

      if !model.isFolded {
        Button { isStopping = true } label: {
          Text("Stop sharing")
            .font(.subheadline.weight(.semibold))
            .frame(maxWidth: .infinity, minHeight: 40)
            .background(.white.opacity(0.2), in: .capsule)
            .contentShape(.capsule)
        }
        .buttonStyle(.pressed)
        .modifier(StopSharing(isAsking: $isStopping, stop: stop))
        .transition(.opacity)
      }
    }
    .foregroundStyle(.white)
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var symbol: String? {
    guard model.ending == nil else { return nil }
    if model.silence != nil { return "wifi.slash" }
    if model.isAstray { return "arrow.triangle.branch" }
    if model.delay > 0, !model.isHome { return "car.2.fill" }
    if model.scene == .battery, !model.isHome { return "battery.25percent" }
    return nil
  }
}
