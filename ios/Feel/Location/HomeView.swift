import SwiftUI

/// "Send me your location." You do, until you're home, and it turns itself off at the door.
struct HomeView: View {
  let stage: Stage
  @State private var model: HomeModel
  @State private var picture = MapPicture()
  @State private var draft = ""
  @State private var button = CGRect.zero
  @State private var dock = CGRect.zero
  @State private var cardHeight: CGFloat = 560
  @State private var open: CGFloat = 0
  @State private var sent: CGFloat = 0
  /// The chat's moved up, out of the card's way.
  @State private var isRaised = false
  @State private var isBig = false
  @FocusState private var isWriting: Bool
  @Namespace private var space
  @Environment(\.accessibilityReduceMotion) private var still

  init(stage: Stage) {
    self.stage = stage
    _model = State(initialValue: HomeModel(HomeScene(rawValue: stage.state) ?? .normal))
  }

  private var isUp: Bool { model.step == .choosing || model.step == .sending }
  /// Nothing's being shared, and you're not home yet.
  private var canShare: Bool { model.step == .chatting && !model.isHome }

  var body: some View {
    ZStack {
      thread
      GeometryReader { geo in
        Color.black
          .opacity(0.22 * open * (1 - sent))
          .contentShape(.rect)
          .onTapGesture(perform: close)
          .allowsHitTesting(isUp)
          .accessibilityHidden(true)
        ShareSurface(
          model: model, picture: picture, isUp: isUp, open: open, sent: sent, button: button, screen: geo.size, floor: dock.minY - 12,
          cardHeight: $cardHeight, close: close, send: send
        )
      }
      .ignoresSafeArea()
    }
    .overlay(alignment: .top) {
      if model.call != .none {
        CallBanner(model: model)
          .transition(.move(edge: .top).combined(with: .opacity))
      }
    }
    .background(Chat.page)
    .task { await picture.load() }
    .task {
      if model.scene.isUnderway {
        try? await Task.sleep(for: .seconds(0.8))
        model.begin()
      }
      while !Task.isCancelled {
        model.look()
        try? await Task.sleep(for: .milliseconds(100))
      }
    }
    .fullScreenCover(isPresented: $isBig) {
      TripBig(model: model) { isBig = false }
        .navigationTransition(.zoom(sourceID: "trip", in: space))
    }
  }

  // MARK: The chat

  private var thread: some View {
    ScrollView {
      VStack(spacing: 0) {
        ForEach(Array(model.lines.enumerated()), id: \.element.id) { i, line in
          row(line, i)
        }
        if model.isAmmaTyping {
          TypingDots()
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 10)
            .transition(.scale(scale: 0.5, anchor: .bottomLeading).combined(with: .opacity))
        }
      }
      .padding(.horizontal, Chat.margin)
      .padding(.vertical, 12)
    }
    .defaultScrollAnchor(.bottom)
    .scrollDismissesKeyboard(.interactively)
    .scrollEdgeEffectStyle(.soft, for: .all)
    .safeAreaBar(edge: .top, spacing: 0) { ChatHeader(stage: stage, model: model) }
    .safeAreaBar(edge: .bottom, spacing: 0) { bottom }
  }

  @ViewBuilder private func row(_ line: ChatLine, _ i: Int) -> some View {
    let before = i > 0 ? model.lines[i - 1] : nil, after = i + 1 < model.lines.count ? model.lines[i + 1] : nil
    let isLast = after.map { !$0.isBubble || $0.isMine != line.isMine } ?? !(model.isAmmaTyping && !line.isMine)
    let isNew = before.map { !$0.isBubble || $0.isMine != line.isMine } ?? true
    switch line.what {
    case .time(let words):
      Text(words)
        .font(.caption)
        .foregroundStyle(Chat.quiet)
        .padding(.top, i == 0 ? 0 : 22)
        .padding(.bottom, 6)
    case .note(let words, let symbol):
      Label(words, systemImage: symbol)
        .font(.footnote)
        .foregroundStyle(Chat.quiet)
        .multilineTextAlignment(.center)
        .padding(.top, 14)
        .transition(.opacity)
    case .words, .trip, .over:
      VStack(alignment: line.isMine ? .trailing : .leading, spacing: 4) {
        bubble(line, isLast)
        if line.id == lastMine, !model.receipt.isEmpty {
          Text(model.receipt)
            .font(.caption)
            .foregroundStyle(Chat.quiet)
            .contentTransition(.opacity)
            .padding(.trailing, 4)
        }
      }
      .frame(maxWidth: .infinity, alignment: line.isMine ? .trailing : .leading)
      .padding(.top, isNew ? 10 : 3)
    }
  }

  private var lastMine: UUID? { model.lines.last(where: \.isMine)?.id }

  @ViewBuilder private func bubble(_ line: ChatLine, _ isLast: Bool) -> some View {
    switch line.what {
    case .words(let words):
      Text(words)
        .font(.body)
        .foregroundStyle(line.isMine ? .white : Chat.ink)
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .background(Speech(tail: isLast ? 1 : 0, isMine: line.isMine).fill(line.isMine ? Chat.mine : Chat.theirs))
        .accessibilityLabel(line.isMine ? "You said, \(words)" : "Amma said, \(words)")
        .padding(line.isMine ? .leading : .trailing, 72)
        .transition(.scale(scale: 0.6, anchor: line.isMine ? .bottomTrailing : .bottomLeading).combined(with: .opacity))
    case .over(let title, let detail):
      TripOver(title: title, detail: detail).transition(.identity)
    default:
      TripBubble(model: model, picture: picture, space: space) {
        if model.ending == nil { isBig = true }
      } stop: {
        model.stop()
      }
      // The card becomes this one.
      .opacity(model.step == .sending ? 0 : 1)
      .transition(.identity)
    }
  }

  // MARK: The bottom

  private var bottom: some View {
    ZStack(alignment: .bottom) {
      // Room for the card, so the chat moves up out of its way. Any more would push the header off the top.
      Color.clear.frame(height: isRaised ? (cardHeight - 18).clamped(to: 0...600) : 0)
      if let check = model.check {
        CheckCard(model: model)
          .padding(.bottom, -26)
          .transition(.move(edge: .bottom).combined(with: .opacity))
          .animation(.surface, value: check)
      } else {
        VStack(alignment: .leading, spacing: 10) {
          if canShare || model.step == .choosing { shareButton }
          Composer(model: model, draft: $draft, focus: $isWriting, share: choose)
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { dock = $0 }
        }
        .padding(.bottom, isWriting ? 8 : 4)
        .opacity(isRaised ? 0 : 1)
        .transition(.opacity)
      }
    }
  }

  private var shareButton: some View {
    Button(action: choose) {
      ShareLabel()
        .padding(.horizontal, 14)
        .frame(minHeight: 40)
        .background(Chat.card, in: .capsule)
        .overlay { Capsule().strokeBorder(Chat.line, lineWidth: 1) }
        .contentShape(.capsule)
    }
    .buttonStyle(.pressed)
    .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { button = $0 }
    // The card's on top of it, and starts out just like it.
    .opacity(isUp ? 0 : 1)
    .padding(.horizontal, Chat.margin)
    .transition(.scale(scale: 0.8, anchor: .bottomLeading).combined(with: .opacity))
  }

  // MARK: Sharing

  private var spring: Animation { still ? .easeOut(duration: 0.25) : .spring(response: 0.5, dampingFraction: 0.84) }

  private func choose() {
    guard canShare else { return }
    isWriting = false
    Haptic.land()
    Haptic.prepare()
    open = 0
    sent = 0
    model.choose()
    withAnimation(spring) {
      open = 1
      isRaised = true
    }
  }

  private func close() {
    guard model.step == .choosing else { return }
    withAnimation(spring) {
      open = 0
      isRaised = false
    } completion: {
      if open == 0 { model.dismiss() }
    }
  }

  private func send() {
    guard model.isAllowed else {
      close()
      model.sendCab()
      return
    }
    Haptic.bump()
    withAnimation(still ? .easeOut(duration: 0.25) : .spring(response: 0.55, dampingFraction: 0.82)) {
      model.send()
      sent = 1
      isRaised = false
    } completion: {
      model.sent()
      open = 0
      sent = 0
    }
  }
}
