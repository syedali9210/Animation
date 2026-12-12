import SwiftUI

/// Where to stand, so your coach stops in front of you.
struct RailView: View {
  let stage: Stage
  @State private var model: RailModel
  /// How far along from you it's looking, in metres.
  @State private var pan: Double
  @State private var held: Double?
  @State private var isLoose = false
  @State private var backSoon: Task<Void, Never>?
  @State private var top: CGFloat = 210
  @State private var card: CGFloat = 620
  @Environment(\.accessibilityReduceMotion) private var still

  init(stage: Stage) {
    self.stage = stage
    let model = RailModel(RailScene(rawValue: stage.state) ?? .normal)
    _model = State(initialValue: model)
    // It starts at your coach, then comes to you, so you see how far it is.
    _pan = State(initialValue: model.startsAtCoach ? model.target - model.you(at: .now) : 0)
  }

  var body: some View {
    let roof = top + 26
    ZStack {
      RailPlatform(model: model, pan: pan, roof: roof, edge: roof + (card - roof) * 0.57, flip: model.isFlipped ? 1 : 0)
        // The edge of the phone is for swiping back.
        .contentShape(Rectangle().offset(x: 24))
        .gesture(drag)
        .id(model.standing)
        .transition(still ? .opacity : .push(from: .bottom))
    }
    .ignoresSafeArea()
    .overlay(alignment: .top) {
      VStack(spacing: 14) {
        header
        order
      }
      .padding(.horizontal, 16)
      .background(alignment: .bottom) { Rail.roof.padding(.bottom, -13).ignoresSafeArea() }
      .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).maxY } action: { y in
        withAnimation(.move) { top = y }
      }
    }
    .overlay(alignment: .bottom) {
      RailCard(model: model, look: isLoose || model.isLost ? centre : nil, middle: centre, drag: look, drop: letGo, show: show, stand: stand)
        .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).minY } action: { y in
          withAnimation(.surface) { card = y }
        }
        .padding(.horizontal, 8)
        .padding(.bottom, -26)
    }
    .foregroundStyle(Rail.ink)
    .background(Rail.roof)
    .task { await model.run() }
    .task {
      try? await Task.sleep(for: .seconds(0.8))
      withAnimation(still ? nil : .easeInOut(duration: 1.7)) { pan = 0 }
    }
    .task {
      while !Task.isCancelled {
        model.look()
        try? await Task.sleep(for: .milliseconds(100))
      }
    }
    .onChange(of: model.isWalking) { comeBack() }
    .onChange(of: model.train) { comeBack() }
  }

  // MARK: The words

  private var header: some View {
    HStack {
      BackButton(stage: stage, symbol: "chevron.left")
      Spacer(minLength: 8)
      VStack(spacing: 0) {
        Text(RailModel.name).font(.headline)
        Text(model.isAboard ? "\(RailModel.number) to Chennai" : "\(RailModel.number), platform \(model.platform)")
          .font(.footnote)
          .foregroundStyle(Rail.quiet)
          .contentTransition(.numericText())
      }
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
      .accessibilityElement(children: .combine)
      .accessibilityAddTraits(.isHeader)
      Spacer(minLength: 8)
      ShareLink(item: "I'm on the \(RailModel.name), \(RailModel.number). Coach \(RailModel.mine.code), berth \(RailModel.berth).") {
        Image(systemName: "square.and.arrow.up")
          .font(.system(size: 17, weight: .semibold))
          .offset(y: -1.5)
          .frame(width: 44, height: 44)
          .contentShape(.circle)
      }
      .buttonStyle(.plain)
      .glassEffect(.regular.interactive(), in: .circle)
      .accessibilityLabel("Share your coach")
    }
  }

  /// What to do now.
  private var order: some View {
    HStack(spacing: 14) {
      Badge(model: model)
      VStack(alignment: .leading, spacing: 0) {
        Text(model.title)
          .font(.title.bold())
          .monospacedDigit()
          .contentTransition(.numericText(value: Double(abs(model.gap))))
          .lineLimit(1)
          .minimumScaleFactor(0.6)
        Text(model.detail)
          .font(.subheadline)
          .monospacedDigit()
          .foregroundStyle(Rail.quiet)
          .contentTransition(.opacity)
          .fixedSize(horizontal: false, vertical: true)
      }
      Spacer(minLength: 0)
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility3)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(model.title). \(model.detail)")
    .accessibilityAddTraits(.updatesFrequently)
  }

  // MARK: Looking around

  private var centre: Double { model.you(at: .now) + pan }

  private var drag: some Gesture {
    DragGesture(minimumDistance: 6)
      .onChanged { value in
        let start = held ?? pan
        if held == nil {
          held = start
          hold()
        }
        pan = kept(start - value.translation.width / CoachArt.scale)
      }
      .onEnded { value in
        let start = held ?? pan
        held = nil
        withAnimation(.smooth(duration: 0.7)) { pan = kept(start - value.predictedEndTranslation.width / CoachArt.scale) }
        letGo()
      }
  }

  /// Doesn't run off either end of the platform.
  private func kept(_ pan: Double) -> Double {
    let you = model.you(at: .now)
    return (you + pan).clamped(to: 18...560) - you
  }

  private func look(_ metres: Double) {
    hold()
    withAnimation(.follow) { pan = kept(metres - model.you(at: .now)) }
  }

  private func show(_ metres: Double) {
    hold()
    withAnimation(.smooth(duration: 0.9)) { pan = kept(metres - model.you(at: .now)) }
    letGo()
  }

  private func hold() {
    backSoon?.cancel()
    if !isLoose { withAnimation(.swap) { isLoose = true } }
  }

  /// Comes back to you by itself.
  private func letGo() {
    guard !model.isLost else { return }
    backSoon?.cancel()
    backSoon = Task {
      try? await Task.sleep(for: .seconds(2.6))
      guard !Task.isCancelled else { return }
      comeBack()
    }
  }

  private func comeBack() {
    guard !model.isLost, held == nil else { return }
    backSoon?.cancel()
    withAnimation(.swap) { isLoose = false }
    // A little further the way you're going.
    let ahead = model.isWalking ? (model.target < model.you(at: .now) ? -1.6 : 1.6) : 0
    withAnimation(still ? nil : .smooth(duration: 1.1)) { pan = ahead }
  }

  private func stand() {
    let here = centre
    pan = 0
    isLoose = false
    model.stand(at: here)
  }
}

/// The yellow circle: which way, or how long you've got.
private struct Badge: View {
  let model: RailModel

  private var isTiming: Bool { model.train == .stopped && !model.isAboard }

  var body: some View {
    ZStack {
      Circle().fill(Rail.yellow)
      if isTiming {
        Circle()
          .inset(by: 3)
          .trim(from: 0, to: CGFloat(model.seconds) / CGFloat(model.isRushed ? 30 : RailModel.halt))
          .stroke(Rail.onYellow, style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
          .rotationEffect(.degrees(-90))
          .animation(.linear(duration: 1), value: model.seconds)
        Text(model.seconds.asTimer)
          .font(.system(size: 18, weight: .bold))
          .monospacedDigit()
          .contentTransition(.numericText(value: Double(-model.seconds)))
          .transition(.scale(scale: 0.5).combined(with: .opacity))
      } else {
        Image(systemName: model.symbol)
          .font(.system(size: 26, weight: .bold))
          .contentTransition(.symbolEffect(.replace))
          .transition(.scale(scale: 0.5).combined(with: .opacity))
      }
    }
    .foregroundStyle(Rail.onYellow)
    .frame(width: 60, height: 60)
    .accessibilityHidden(true)
  }
}
