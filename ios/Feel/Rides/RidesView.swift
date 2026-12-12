import SwiftUI

/// Pick when to leave, by what it costs and whether you'd make the flight.
struct RidesView: View {
  let stage: Stage
  @State private var model: RideModel
  @State private var covered: CGFloat = 500
  @Namespace private var space

  init(stage: Stage) {
    self.stage = stage
    _model = State(initialValue: RideModel(scene: RideScene(rawValue: stage.state) ?? .normal))
  }

  var body: some View {
    ZStack(alignment: .bottom) {
      RideMap(model: model, covered: covered)

      VStack(spacing: 0) {
        if model.phase == .booked {
          // Nothing fades the whole sheet in, so the bar can be seen turning into the trip.
          BookedRide(model: model, space: space)
            .transition(.asymmetric(insertion: .identity, removal: .opacity.animation(.easeOut(duration: 0.12))))
        } else {
          ChooseRide(model: model, space: space)
            .transition(.asymmetric(
              insertion: .opacity.animation(.easeOut(duration: 0.26).delay(0.12)),
              removal: .opacity.animation(.easeOut(duration: 0.12))
            ))
        }
      }
      .frame(maxWidth: .infinity)
      // Any bigger and there'd be no map left.
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
      .clipped()
      .background {
        UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous)
          .fill(RideColor.paper)
          .shadow(color: .black.opacity(0.12), radius: 24, y: -2)
          .ignoresSafeArea(edges: .bottom)
      }
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height in
        withAnimation(.surface) { covered = height }
      }
    }
    .overlay(alignment: .topLeading) {
      BackButton(stage: stage).padding(.leading, 16).padding(.top, 4)
    }
    .task { await model.run() }
  }
}

// MARK: Choosing a time

private struct ChooseRide: View {
  let model: RideModel
  let space: Namespace.ID

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      flight
        .padding(.top, 20)
        .padding(.bottom, 16)
      Rule()
      numbers
        .padding(.top, 16)
      FareBars(model: model, space: space)
        // The outer bars line up with everything else, so the gaps beside them hang over.
        .padding(.horizontal, -6)
        .padding(.top, 12)
        .padding(.bottom, 14)
      Rule()
      carRow
      notice
      action
    }
    .padding(.horizontal, 20)
    .padding(.bottom, 4)
  }

  /// The reason there's a deadline at all.
  private var flight: some View {
    Row(symbol: "suitcase.rolling.fill") {
      Text("Bag drop closes \(model.flight.bagDrop.clock)")
        .font(.callout.weight(.semibold))
        .monospacedDigit()
        .contentTransition(.numericText())
      Text(model.flight.late > 0
        ? "\(model.flight.name), now \(model.flight.departure.clock)"
        : "\(model.flight.name) leaves at \(model.flight.departure.clock)")
        .font(.subheadline)
        .foregroundStyle(RideColor.quiet)
        .contentTransition(.numericText())
    }
    .accessibilityElement(children: .combine)
  }

  private var numbers: some View {
    HStack(alignment: .top, spacing: 12) {
      VStack(alignment: .leading, spacing: 1) {
        Text("Pick up").font(.footnote).foregroundStyle(RideColor.quiet)
        Text("\(Text(model.slot.pickup.digits)) \(Text(model.slot.pickup.half).font(.title3.weight(.semibold)))")
          .font(.largeTitle.weight(.semibold))
          .tracking(-0.8)
          .monospacedDigit()
          .contentTransition(.numericText(value: model.slot.pickup.timeIntervalSince1970))
        Text(arrival.text)
          .font(.subheadline)
          .monospacedDigit()
          .foregroundStyle(arrival.color)
          .contentTransition(.numericText())
      }
      Spacer(minLength: 0)
      VStack(alignment: .trailing, spacing: 1) {
        Text("Fare").font(.footnote).foregroundStyle(RideColor.quiet)
        Text(model.slot.full ? "Full" : model.fare(model.slot).rupees)
          .font(.largeTitle.weight(.semibold))
          .tracking(-0.8)
          .monospacedDigit()
          .foregroundStyle(model.online ? RideColor.ink : RideColor.quiet)
          .contentTransition(.numericText(value: Double(model.fare(model.slot))))
        Text(saving.text)
          .font(.subheadline)
          .monospacedDigit()
          .foregroundStyle(saving.color)
          .contentTransition(.numericText())
      }
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .accessibilityElement(children: .combine)
  }

  private var arrival: (text: String, color: Color) {
    let slot = model.slot
    if slot.full { return ("Every car is taken", RideColor.quiet) }
    let spare = model.spare(slot)
    if spare < 0 { return ("There by \(slot.arrival.clock), too late", RideColor.bad) }
    if spare < 10 { return ("There by \(slot.arrival.clock), just in time", RideColor.warn) }
    return ("There by \(slot.arrival.clock)", RideColor.quiet)
  }

  private var saving: (text: String, color: Color) {
    if model.slot.full { return (model.nextFree.map { "Next is \($0.pickup.clock)" } ?? "", RideColor.quiet) }
    if model.chosen == 0 { return ("Soonest", RideColor.quiet) }
    if model.saving > 0 { return ("\(model.saving.rupees) less than now", RideColor.saving) }
    if model.saving < 0 { return ("\((-model.saving).rupees) more than now", RideColor.warn) }
    return ("Same as now", RideColor.quiet)
  }

  private var carRow: some View {
    Menu {
      Picker("Car", selection: Binding(get: { model.car }, set: { model.take($0) })) {
        ForEach(Car.allCases) { car in
          Text("\(car.name), \(model.fare(model.slot, in: car).rupees)").tag(car)
        }
      }
    } label: {
      Row(symbol: model.car.symbol) {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Text(model.car.name).font(.callout.weight(.semibold)).foregroundStyle(RideColor.ink)
          Text(model.car.room).font(.subheadline).foregroundStyle(RideColor.quiet)
          Spacer(minLength: 0)
          Image(systemName: "chevron.up.chevron.down")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(RideColor.quiet)
        }
      }
      .frame(minHeight: 54)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Car")
    .accessibilityValue("\(model.car.name), \(model.car.room)")
  }

  @ViewBuilder private var notice: some View {
    if let notice = model.notice {
      Row(symbol: notice.symbol, tint: notice.tone.color) {
        Text(notice.text)
          .font(.subheadline)
          .foregroundStyle(notice.tone.color)
          .fixedSize(horizontal: false, vertical: true)
      }
      .padding(.bottom, 14)
      .id(notice)
      .transition(.blurReplace)
      .accessibilityElement(children: .combine)
    }
  }

  @ViewBuilder private var action: some View {
    if model.slot.full {
      let on = model.watching.contains(model.chosen)
      Button { model.watch() } label: {
        Label(on ? "We'll tell you if one frees up" : "Tell me if one frees up", systemImage: on ? "bell.badge.fill" : "bell.fill")
          .contentTransition(.symbolEffect(.replace))
      }
      .buttonStyle(RideButton(weight: on ? .second : .main))
    } else {
      Button { Task { await model.book() } } label: {
        ZStack {
          Text(title)
            .opacity(model.phase == .booking ? 0 : 1)
            // Runs alongside the bars, so it keeps up instead of fading.
            .transaction(value: model.chosen) { $0.animation = nil }
          if model.phase == .booking {
            HStack(spacing: 10) {
              ProgressView().tint(RideColor.paper)
              Text("Booking")
            }
            .transition(.opacity)
          }
        }
      }
      .buttonStyle(RideButton())
      .disabled(!model.online)
      .allowsHitTesting(model.phase == .choosing)
    }
  }

  private var title: String {
    if !model.online { return "Waiting for a signal" }
    if model.notice?.tone == .bad, model.notice?.symbol == "exclamationmark.circle.fill" { return "Try again" }
    if model.chosen >= model.firstLate { return model.chosen == 0 ? "Book now anyway" : "Book \(model.slot.pickup.clock) anyway" }
    return model.chosen == 0 ? "Book now" : "Book for \(model.slot.pickup.clock)"
  }
}

// MARK: Once it's booked

private struct BookedRide: View {
  let model: RideModel
  let space: Namespace.ID
  @State private var asking = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: 4) {
        Text(heading)
          .font(.title2.weight(.semibold))
          .tracking(-0.3)
          .contentTransition(.numericText())
        Text(subheading)
          .font(.subheadline)
          .foregroundStyle(tone)
          .contentTransition(.opacity)
      }
      .padding(.top, 24)
      .padding(.bottom, 20)
      .arrives(after: 0.1)

      trip
        .padding(.bottom, 20)
      Group {
        Rule()
        driver
          .frame(minHeight: 72)
        buttons
      }
      .arrives(after: 0.2)
    }
    .padding(.horizontal, 20)
    .padding(.bottom, 4)
  }

  private var fee: String {
    switch model.driving {
    case .later: "It's free until \(freeUntil)."
    case .finding, .dropped: "Nobody's on the way yet, so it's free."
    case .coming(let driver): "\(driver.name) is \(model.isHere ? "outside" : "on the way"), so there's a ₹50 fee."
    }
  }

  private var isLater: Bool { model.driving == .later }
  private var freeUntil: String { model.slot.pickup.adding(minutes: -30).clock }

  private var heading: String {
    switch model.driving {
    case .later: "Booked for \(model.slot.pickup.clock)"
    case .finding: "Finding you a driver"
    case .coming(let driver): model.isHere ? "\(driver.name) is here" : "\(driver.name) is \(model.eta) min away"
    case .dropped(let driver): "\(driver.name) had to cancel"
    }
  }

  private var subheading: String {
    switch model.driving {
    case .later: "Free to cancel until \(freeUntil)"
    case .finding: "This usually takes under a minute"
    case .coming(let driver):
      if model.isHere {
        "Look for the \(driver.paint) \(driver.make(model.car))"
      } else {
        driver == .ramesh ? "Same fare, and you'll still make bag drop" : "Wait outside Jyoti Nivas College"
      }
    case .dropped: "We're finding you someone else, at the same fare"
    }
  }

  private var tone: Color {
    if case .coming(let driver) = model.driving, driver == .ramesh { return RideColor.saving }
    return RideColor.quiet
  }

  /// The bar you picked, turned into the trip.
  private var trip: some View {
    HStack(alignment: .top, spacing: 12) {
      VStack(spacing: 5) {
        Circle().fill(RideColor.ink).frame(width: 10, height: 10).arrives(after: 0.22)
        RoundedRectangle(cornerRadius: 1.5, style: .continuous)
          .fill(RideColor.ink)
          .matchedGeometryEffect(id: "ride", in: space)
          .frame(width: 3)
        RoundedRectangle(cornerRadius: 2).fill(RideColor.ink).frame(width: 10, height: 10).arrives(after: 0.22)
      }
      .frame(width: RideColumn.icons)
      .padding(.vertical, 6)

      VStack(alignment: .leading, spacing: 18) {
        stop(model.slot.pickup.clock, "5th Block, Koramangala", "Outside Jyoti Nivas College")
        stop(model.slot.arrival.clock, "Terminal 2, Departures", beforeBags)
      }
      .arrives(after: 0.16)
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private var beforeBags: String {
    let spare = model.spare(model.slot)
    return spare >= 0 ? "\(spare.asMinutes) before bag drop closes" : "\((-spare).asMinutes) after bag drop closes"
  }

  private func stop(_ time: String, _ place: String, _ note: String) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline) {
        Text(place).font(.callout.weight(.semibold))
        Spacer(minLength: 8)
        Text(time).font(.callout.weight(.medium)).monospacedDigit()
      }
      Text(note).font(.subheadline).foregroundStyle(RideColor.quiet)
    }
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private var driver: some View {
    Group {
      switch model.driving {
      case .later:
        Row(symbol: model.car.symbol) {
          Text("\(model.car.name), \(model.fare(model.slot).rupees)").font(.callout.weight(.semibold)).monospacedDigit()
          Text("We'll tell you who's driving at \(model.slot.pickup.adding(minutes: -15).clock)")
            .font(.subheadline)
            .foregroundStyle(RideColor.quiet)
        }
      case .finding:
        HStack(spacing: 12) {
          ProgressView().frame(width: RideColumn.icons).accessibilityHidden(true)
          Text("Asking drivers near you").font(.callout)
          Spacer(minLength: 0)
        }
      case .coming(let driver):
        who(driver)
      case .dropped(let driver):
        HStack(spacing: 12) {
          ProgressView().frame(width: RideColumn.icons).accessibilityHidden(true)
          Text("Asking drivers near you").font(.callout)
          Spacer(minLength: 0)
          Plate(number: driver.plate).grayscale(1).opacity(0.45)
        }
      }
    }
    .transition(.opacity)
  }

  private func who(_ driver: Driver) -> some View {
    HStack(spacing: 12) {
      Text(driver.name.prefix(1))
        .font(.headline)
        .foregroundStyle(RideColor.ink)
        .frame(width: 44, height: 44)
        .background(RideColor.soft, in: .circle)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: 6) {
          Text(driver.name).font(.callout.weight(.semibold))
          Label(driver.rating, systemImage: "star.fill")
            .labelStyle(Rating())
            .accessibilityLabel("Rated \(driver.rating)")
        }
        Text("\(driver.paint.capitalized) \(driver.make(model.car))").font(.subheadline).foregroundStyle(RideColor.quiet)
      }
      Spacer(minLength: 0)
      Plate(number: driver.plate)
    }
    .accessibilityElement(children: .combine)
  }

  private var buttons: some View {
    HStack(spacing: 10) {
      if isLater {
        Button("Change time") { model.change() }.buttonStyle(RideButton(weight: .second))
      } else if case .coming = model.driving {
        Button { Haptic.land() } label: { Label("Call", systemImage: "phone.fill") }.buttonStyle(RideButton(weight: .second))
      }
      Button("Cancel ride") { asking = true }
        .buttonStyle(RideButton(weight: .second))
        .confirmationDialog("Cancel this ride?", isPresented: $asking, titleVisibility: .visible) {
          Button("Cancel ride", role: .destructive) { model.cancel() }
          Button("Keep it", role: .cancel) {}
        } message: {
          Text(fee)
        }
    }
  }
}

private struct Rating: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing: 3) {
      configuration.icon.imageScale(.small)
      configuration.title.monospacedDigit()
    }
    .font(.footnote.weight(.medium))
    .foregroundStyle(RideColor.quiet)
  }
}

// MARK: Parts

private struct Rule: View {
  var body: some View {
    Rectangle().fill(RideColor.line).frame(height: 1)
  }
}

/// Icons, dots and spinners share a column, so the text beside them starts at the same edge.
private enum RideColumn {
  static let icons: CGFloat = 30
}

/// An icon in its own column, and what it's about.
private struct Row<Content: View>: View {
  let symbol: String
  var tint = RideColor.ink
  @ViewBuilder let content: Content

  var body: some View {
    HStack(spacing: 12) {
      Image(systemName: symbol)
        .font(.system(size: 17, weight: .medium))
        .foregroundStyle(tint)
        .frame(width: RideColumn.icons)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) { content }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
