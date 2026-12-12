import SwiftUI

/// Every time you could leave, as tall as it costs. Run a finger along it.
struct FareBars: View {
  let model: RideModel
  let space: Namespace.ID
  @State private var finger: CGFloat?

  private let tall: CGFloat = 116
  private let top: CGFloat = 22
  private let foot: CGFloat = 30

  var body: some View {
    GeometryReader { geometry in
      let step = geometry.size.width / CGFloat(model.slots.count)

      ZStack(alignment: .topLeading) {
        RoundedRectangle(cornerRadius: 11, style: .continuous)
          .fill(RideColor.column)
          .frame(width: step, height: top + tall + foot)
          .offset(x: columnX(step))
          .animation(.follow, value: columnX(step))

        HStack(alignment: .bottom, spacing: 0) {
          ForEach(model.slots) { slot in
            bar(slot).frame(width: step)
          }
        }
        .frame(height: tall, alignment: .bottom)
        .offset(y: top)

        deadline(step)

        ForEach(model.slots) { slot in
          label(slot)
            .position(x: step * (CGFloat(slot.id) + 0.5), y: top + tall + foot / 2 + 1)
        }
      }
      .contentShape(.rect)
      .gesture(scrub(step))
      .onAppear { Haptic.prepare() }
    }
    .frame(height: top + tall + foot)
    .opacity(model.online ? 1 : 0.5)
    .accessibilityElement()
    .accessibilityLabel("Pickup time")
    .accessibilityValue(spoken)
    .accessibilityAdjustableAction { direction in
      let next = model.chosen + (direction == .increment ? 1 : -1)
      if model.slots.indices.contains(next) { model.choose(next) }
    }
  }

  // MARK: One bar

  private func bar(_ slot: Slot) -> some View {
    let picked = slot.id == model.chosen
    let late = slot.id >= model.firstLate
    let height = model.height(of: model.fare(slot)) * tall
    let saved = picked && !slot.full ? max(0, model.height(of: model.saving) * tall) : 0

    return VStack(spacing: 2) {
      // What you don't pay, stacked on what you do.
      RoundedRectangle(cornerRadius: 5, style: .continuous)
        .fill(RideColor.saved)
        .frame(height: max(0, saved - 2))
        .opacity(saved > 2 ? 1 : 0)

      ZStack {
        if slot.full {
          RoundedRectangle(cornerRadius: 6, style: .continuous)
            .strokeBorder(picked ? RideColor.ink : RideColor.bar, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
        } else {
          RoundedRectangle(cornerRadius: 6, style: .continuous)
            .fill(fill(picked: picked, late: late))
            .overlay {
              Hatch()
                .stroke(RideColor.bar, lineWidth: 1.75)
                .clipShape(.rect(cornerRadius: 6, style: .continuous))
                .opacity(late && !picked ? 1 : 0)
            }
        }
      }
      .matchedGeometryEffect(id: picked ? "ride" : "time \(slot.id)", in: space)
      .frame(height: height)
    }
    .frame(width: 22)
    .animation(.follow, value: model.chosen)
  }

  private func fill(picked: Bool, late: Bool) -> Color {
    if picked { return late ? RideColor.bad : RideColor.ink }
    return late ? RideColor.soft : RideColor.bar
  }

  // MARK: Under and over

  private func label(_ slot: Slot) -> some View {
    let picked = slot.id == model.chosen
    let crowded = abs(slot.id - model.chosen) == 1
    return Text(slot.id == 0 ? "Now" : slot.pickup.digits)
      .font(.caption.weight(picked ? .semibold : .regular))
      .monospacedDigit()
      .foregroundStyle(picked ? RideColor.ink : RideColor.quiet)
      .fixedSize()
      .opacity(picked || (slot.id.isMultiple(of: 2) && !crowded) ? 1 : 0)
      .animation(.swap, value: model.chosen)
      .dynamicTypeSize(...DynamicTypeSize.large)
  }

  /// Leave after this line and you miss bag drop.
  private func deadline(_ step: CGFloat) -> some View {
    let shown = model.firstLate < model.slots.count
    return VStack(spacing: 3) {
      Image(systemName: "suitcase.rolling.fill")
        .font(.system(size: 12))
        .frame(height: 15)
      UnevenRoundedRectangle(topLeadingRadius: 1, bottomLeadingRadius: 1, bottomTrailingRadius: 1, topTrailingRadius: 1)
        .frame(width: 1.5)
    }
    .foregroundStyle(RideColor.ink)
    .frame(width: 20, height: top + tall)
    .offset(x: step * CGFloat(model.firstLate) - 10)
    .opacity(shown && model.firstLate > 0 ? 1 : 0)
  }

  // MARK: Running a finger along it

  private func scrub(_ step: CGFloat) -> some Gesture {
    DragGesture(minimumDistance: 0)
      .onChanged { drag in
        guard model.online else { return }
        finger = drag.location.x
        model.choose(Int((drag.location.x / step).rounded(.down)).clamped(to: 0...(model.slots.count - 1)))
      }
      .onEnded { _ in finger = nil }
  }

  /// The column sits on the chosen time and leans a little towards the finger.
  private func columnX(_ step: CGFloat) -> CGFloat {
    let home = step * CGFloat(model.chosen)
    guard let finger else { return home }
    let lean = (finger - home - step / 2) * 0.22
    return home + lean.clamped(to: -step * 0.3...step * 0.3)
  }

  private var spoken: String {
    let slot = model.slot
    if slot.full { return "\(slot.pickup.clock), full" }
    let late = slot.id >= model.firstLate ? ", too late for bag drop" : ""
    return "\(slot.pickup.clock), \(model.fare(slot).rupees), there by \(slot.arrival.clock)\(late)"
  }
}
