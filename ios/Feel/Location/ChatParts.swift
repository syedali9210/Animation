import SwiftUI

/// Who you're talking to.
struct ChatHeader: View {
  let stage: Stage
  let model: HomeModel

  var body: some View {
    HStack(alignment: .top) {
      BackButton(stage: stage, symbol: "chevron.left")
      Spacer()
      RoundButton(symbol: "phone.fill", label: "Call Amma") { model.ring() }
    }
    .overlay(alignment: .top) {
      VStack(spacing: -5) {
        Monogram()
        HStack(spacing: 5) {
          if model.step == .sharing, model.ending == nil {
            Image(systemName: "location.fill")
              .font(.caption2.weight(.bold))
              .foregroundStyle(Chat.link)
              .transition(.scale.combined(with: .opacity))
          }
          Text("Amma").font(.subheadline.weight(.semibold)).foregroundStyle(Chat.ink)
        }
        .padding(.horizontal, 12)
        .frame(minHeight: 28)
        .glassEffect(.regular, in: .capsule)
      }
      .fixedSize()
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(model.step == .sharing && model.ending == nil ? "Amma, can see where you are" : "Amma")
      .accessibilityAddTraits(.isHeader)
    }
    .padding(.horizontal, Chat.margin)
    // A call goes over the top of it.
    .opacity(model.call == .none ? 1 : 0)
    .padding(.bottom, 40)
    .background(alignment: .bottom) {
      // What's going under it fades away first.
      LinearGradient(
        stops: [.init(color: Chat.page, location: 0.6), .init(color: Chat.page.opacity(0.94), location: 0.85), .init(color: Chat.page.opacity(0), location: 1)],
        startPoint: .top, endPoint: .bottom
      )
        .padding(.bottom, -28)
        .ignoresSafeArea(edges: .top)
        .allowsHitTesting(false)
    }
    .animation(.flick, value: model.ending)
  }
}

/// Where you type.
struct Composer: View {
  let model: HomeModel
  @Binding var draft: String
  let focus: FocusState<Bool>.Binding
  let share: () -> Void

  private var isEmpty: Bool { draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

  var body: some View {
    HStack(alignment: .bottom, spacing: 8) {
      Menu {
        if model.step == .chatting, !model.isHome {
          Button("Your location", systemImage: "location.fill", action: share)
        }
        Button("Cab number", systemImage: "car.fill") { model.sendCab() }
        if !model.isHome {
          Button("Arrival time", systemImage: "clock.fill") { model.sendArrival() }
        }
      } label: {
        Image(systemName: "plus")
          .font(.system(size: 19, weight: .medium))
          .foregroundStyle(Chat.ink)
          .frame(width: 44, height: 44)
          .contentShape(.circle)
      }
      .buttonStyle(.plain)
      .glassEffect(.regular.interactive(), in: .circle)
      .accessibilityLabel("Add something")

      HStack(alignment: .bottom, spacing: 6) {
        TextField("Message", text: $draft, axis: .vertical)
          .accessibilityLabel("Message")
          .lineLimit(1...5)
          .focused(focus)
          .padding(.vertical, 11)
        if !isEmpty {
          Button {
            model.say(draft.trimmingCharacters(in: .whitespacesAndNewlines))
            draft = ""
          } label: {
            Image(systemName: "arrow.up")
              .font(.system(size: 16, weight: .bold))
              .foregroundStyle(.white)
              .frame(width: 32, height: 32)
              .background(Chat.mine, in: .circle)
              .frame(width: 44, height: 44)
              .contentShape(.circle)
          }
          .buttonStyle(.pressed)
          .accessibilityLabel("Send")
          .transition(.scale(scale: 0.4).combined(with: .opacity))
        }
      }
      .padding(.leading, 16)
      .padding(.trailing, isEmpty ? 16 : 0)
      .frame(minHeight: 44)
      .glassEffect(.regular.interactive(), in: .rect(cornerRadius: 22))
      .animation(.flick, value: isEmpty)
    }
    .padding(.horizontal, Chat.margin)
  }
}

/// Three dots, taking turns.
struct TypingDots: View {
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    TimelineView(.animation(paused: still)) { time in
      let t = time.date.timeIntervalSinceReferenceDate
      HStack(spacing: 5) {
        ForEach(0..<3) { i in
          let wave = still ? 0.5 : (sin(t * 5.4 - Double(i) * 0.9) + 1) / 2
          Circle()
            .fill(Chat.quiet)
            .frame(width: 8, height: 8)
            .opacity(0.4 + 0.5 * wave)
            .offset(y: still ? 0 : -2.5 * wave)
        }
      }
    }
    .padding(.horizontal, 15)
    .padding(.vertical, 14)
    .background(Speech(tail: 1, isMine: false).fill(Chat.theirs))
    .accessibilityElement()
    .accessibilityLabel("Amma is typing")
  }
}

/// Is this the right way? It goes to Amma if you don't say.
struct CheckCard: View {
  let model: HomeModel
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      VStack(alignment: .leading, spacing: 4) {
        Text(title).font(.title3.bold()).foregroundStyle(Chat.ink)
        Text(detail)
          .font(.subheadline)
          .foregroundStyle(Chat.quiet)
          .monospacedDigit()
          .contentTransition(.numericText(value: Double(-model.secondsLeft)))
          .fixedSize(horizontal: false, vertical: true)
      }
      .accessibilityElement(children: .combine)
      .padding(.horizontal, 4)

      if model.check == .help { help } 
      HStack(spacing: 8) {
        if model.check != .help {
          Button("Get help") { model.getHelp() }.buttonStyle(WideButton(kind: .danger))
        }
        Button(model.check == .asking ? "I'm fine" : "I'm fine now") { model.imFine() }.buttonStyle(WideButton(kind: model.check == .help ? .plain : .ink))
      }
    }
    .padding(16)
    .padding(.top, 6)
    .background {
      RoundedRectangle(cornerRadius: 43, style: .continuous).fill(Chat.card).shadow(color: .black.opacity(0.2), radius: 24, y: 8)
    }
    .overlay {
      if model.check == .asking {
        Drain(left: Double(model.secondsLeft), of: Double(HomeModel.patience))
      }
    }
    .padding(.horizontal, 8)
  }

  private var title: String {
    switch model.check {
    case .help: "Get help"
    case .told: "Amma's been told"
    default: "Is this the right way?"
    }
  }

  private var detail: String {
    switch model.check {
    case .help: "Amma can see exactly where the cab is."
    case .told: "You didn't answer, so Amma has the cab's number and can see where it is."
    default: "Your cab turned onto Old Airport Road. If you don't answer, we'll tell Amma in \(model.secondsLeft) sec."
    }
  }

  private var help: some View {
    VStack(spacing: 0) {
      row("phone.fill", "Call Amma") { model.ring() }
      Divider().overlay(Chat.line).padding(.leading, 56)
      row("car.fill", "Send Amma the cab's number", HomeModel.cab) {
        model.sendCab()
      }
      Divider().overlay(Chat.line).padding(.leading, 56)
      HoldToCall()
    }
    .background(Chat.soft, in: .rect(cornerRadius: 24, style: .continuous))
    .clipShape(.rect(cornerRadius: 24, style: .continuous))
  }

  private func row(_ symbol: String, _ title: String, _ detail: String? = nil, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      HelpRow(symbol: symbol, title: title, detail: detail)
    }
    .buttonStyle(.pressed)
  }
}

private struct HelpRow: View {
  let symbol: String
  let title: String
  var detail: String?
  var color = Chat.ink

  var body: some View {
    HStack(spacing: 14) {
      Image(systemName: symbol)
        .font(.body.weight(.semibold))
        .frame(width: 26)
      VStack(alignment: .leading, spacing: 1) {
        Text(title).font(.body)
        if let detail { Text(detail).font(.subheadline).foregroundStyle(Chat.quiet).contentTransition(.opacity) }
      }
      Spacer(minLength: 0)
    }
    .foregroundStyle(color)
    .padding(.horizontal, 16)
    .frame(minHeight: 56)
    .contentShape(.rect)
  }
}

/// 112, but never by accident.
private struct HoldToCall: View {
  @State private var isHeld = false
  @State private var isCalling = false
  @State private var held: CGFloat = 0

  var body: some View {
    HelpRow(
      symbol: "sos", title: isCalling ? "Calling 112" : "Call 112", detail: isCalling ? "This demo stops here" : isHeld ? "Keep holding" : "Hold for 2 seconds",
      color: Chat.red
    )
    .background(alignment: .leading) {
      GeometryReader { geo in
        Chat.red.opacity(0.16).frame(width: geo.size.width * held)
      }
    }
    .onLongPressGesture(minimumDuration: 2, maximumDistance: 60) {
      Haptic.failure()
      withAnimation(.swap) { isCalling = true }
    } onPressingChanged: { isDown in
      if isDown { Haptic.bump() }
      withAnimation(.swap) { isHeld = isDown }
      withAnimation(isDown ? .linear(duration: 2) : .easeOut(duration: 0.25)) { held = isDown || isCalling ? 1 : 0 }
    }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { isCalling = true }
  }
}

/// The edge of a card, running out.
private struct Drain: View {
  let left: Double
  let of: Double
  @State private var rest: CGFloat = 1

  var body: some View {
    RoundedRectangle(cornerRadius: 41.5, style: .continuous)
      .inset(by: 1.5)
      .trim(from: 0, to: rest)
      .stroke(Chat.road, style: StrokeStyle(lineWidth: 3, lineCap: .round))
      .onAppear {
        rest = left / of
        withAnimation(.linear(duration: left)) { rest = 0 }
      }
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// A call, along the top.
struct CallBanner: View {
  let model: HomeModel

  var body: some View {
    HStack(spacing: 12) {
      Monogram(side: 44)
      VStack(alignment: .leading, spacing: 0) {
        Text("Amma").font(.headline)
        status.font(.subheadline).foregroundStyle(Chat.quiet).monospacedDigit()
      }
      .accessibilityElement(children: .combine)
      Spacer(minLength: 8)
      button("phone.down.fill", Chat.alarm, model.call == .ringing ? "Decline" : "Hang up") { model.hangUp() }
      if model.call == .ringing {
        button("phone.fill", Color(hex: 0x1E9E4A), "Answer") { model.pickUp() }
      }
    }
    .foregroundStyle(Chat.ink)
    .padding(10)
    .background { Capsule().fill(Chat.card).shadow(color: .black.opacity(0.22), radius: 24, y: 8) }
    .padding(.horizontal, 12)
  }

  @ViewBuilder private var status: some View {
    switch model.call {
    case .calling: Text("Calling")
    case .ringing: Text("Is calling you")
    case .talking(let since): Text(since, style: .timer)
    case .none: EmptyView()
    }
  }

  private func button(_ symbol: String, _ color: Color, _ name: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Image(systemName: symbol)
        .font(.system(size: 18, weight: .semibold))
        .foregroundStyle(.white)
        .frame(width: 46, height: 46)
        .background(color, in: .circle)
    }
    .buttonStyle(.pressed)
    .accessibilityLabel(name)
  }
}
