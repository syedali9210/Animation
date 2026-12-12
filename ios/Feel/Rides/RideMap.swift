import MapKit
import SwiftUI

struct RideMap: View {
  let model: RideModel
  /// How much of the bottom the sheet hides.
  let covered: CGFloat
  @State private var camera = MapCameraPosition.rect(RideRoute.frame)
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    Map(position: $camera, interactionModes: [.pan, .zoom]) {
      MapPolyline(coordinates: RideRoute.points)
        .stroke(RideColor.paper, style: line(9))
        .mapOverlayLevel(level: .aboveLabels)
      MapPolyline(coordinates: RideRoute.points)
        .stroke(near ? RideColor.bar : RideColor.ink, style: line(5))
        .mapOverlayLevel(level: .aboveLabels)
      if coming != nil {
        ForEach(Int(model.approach * Double(RideRoute.pieces.count))..<RideRoute.pieces.count, id: \.self) { i in
          MapPolyline(coordinates: RideRoute.pieces[i])
            .stroke(RideColor.ink, style: line(5))
            .mapOverlayLevel(level: .aboveLabels)
        }
      }
      if jammed >= 1, !near {
        MapPolyline(coordinates: RideRoute.hebbal)
          .stroke(RideColor.jam, style: line(5.5))
          .mapOverlayLevel(level: .aboveLabels)
      }
      if jammed >= 2, !near {
        MapPolyline(coordinates: RideRoute.richmond)
          .stroke(RideColor.jam, style: line(5.5))
          .mapOverlayLevel(level: .aboveLabels)
      }

      Annotation("Pickup", coordinate: RideRoute.start, anchor: .center) {
        Pin(shape: .circle)
          .opacity(model.isHere && coming != nil ? 0 : 1)
          .background { if model.phase == .booked, model.driving == .finding { Calling() } }
          .overlay(alignment: .leading) {
            MapTag(title: "5th Block", detail: pickup).fixedSize().offset(x: 24)
          }
      }
      .annotationTitles(.hidden)

      Annotation("Airport", coordinate: RideRoute.end, anchor: .center) {
        Pin(shape: .square)
          .overlay(alignment: .leading) {
            MapTag(title: "Terminal 2", detail: model.slot.full ? nil : model.slot.arrival.clock).fixedSize().offset(x: 24)
          }
      }
      .annotationTitles(.hidden)

      if let driver = coming {
        let car = RideRoute.car(at: model.approach)
        Annotation(driver.name, coordinate: car.place, anchor: .center) {
          TopCar(paint: driver == .suresh ? .white : Color(hex: 0xC9CDD2))
            .rotationEffect(.radians(car.heading))
        }
        .annotationTitles(.hidden)
      }
    }
    .mapStyle(.standard(elevation: .flat, emphasis: .muted, pointsOfInterest: .excludingAll, showsTraffic: false))
    .mapControlVisibility(.hidden)
    .safeAreaPadding(.bottom, covered)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken)
    .onChange(of: covered) { frame() }
    .onChange(of: near) { frame() }
    .onAppear { frame() }
  }

  private var spoken: String {
    guard let coming else { return "Map of the way from 5th Block to Terminal 2" }
    return model.isHere ? "Map. \(coming.name) is at the pickup point" : "Map. \(coming.name) is \(model.eta) minutes away"
  }

  /// How many stretches are slow at the chosen time.
  private var jammed: Int {
    guard !model.slot.full else { return 0 }
    return model.slot.minutes >= 80 ? 2 : model.slot.minutes >= 74 ? 1 : 0
  }

  /// Whoever's on their way.
  private var coming: Driver? {
    if case .coming(let driver) = model.driving, model.phase == .booked { driver } else { nil }
  }

  private var pickup: String? {
    guard coming != nil else { return nil }
    return model.isHere ? "Here now" : "\(model.eta) min"
  }

  /// Close in once there's a driver on the way.
  private var near: Bool {
    guard model.phase == .booked else { return false }
    return model.driving != .later
  }

  private func frame() {
    withAnimation(.surface) {
      camera = near ? .region(RideRoute.nearby) : .rect(RideRoute.frame)
    }
  }

  private func line(_ width: CGFloat) -> StrokeStyle {
    StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round)
  }
}

/// Asking every driver around here.
private struct Calling: View {
  @State private var isOut = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      ForEach(0..<2, id: \.self) { i in
        Circle()
          .fill(RideColor.ink.opacity(0.22))
          .frame(width: 110, height: 110)
          .scaleEffect(still ? 0.6 : isOut ? 1 : 0.1)
          .opacity(still ? (i == 0 ? 0.6 : 0) : isOut ? 0 : 1)
          .animation(still ? nil : .easeOut(duration: 1.8).repeatForever(autoreverses: false).delay(Double(i) * 0.9), value: isOut)
      }
    }
    .allowsHitTesting(false)
    .onAppear { isOut = true }
  }
}

/// Where you start is round. Where you're going is square.
private struct Pin: View {
  enum Kind { case circle, square }
  let shape: Kind

  var body: some View {
    let radius: CGFloat = shape == .circle ? 8 : 4
    RoundedRectangle(cornerRadius: radius)
      .fill(RideColor.ink)
      .frame(width: 16, height: 16)
      .overlay {
        RoundedRectangle(cornerRadius: shape == .circle ? 3 : 1).fill(RideColor.paper).frame(width: 6, height: 6)
      }
      .padding(2)
      .background(RideColor.paper, in: .rect(cornerRadius: radius + 2))
      .shadow(color: .black.opacity(0.2), radius: 3, y: 1)
  }
}

private struct MapTag: View {
  let title: String
  var detail: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(title).fontWeight(.semibold)
      if let detail {
        Text(detail)
          .monospacedDigit()
          .foregroundStyle(RideColor.quiet)
          .contentTransition(.numericText())
      }
    }
    .font(.footnote)
    .foregroundStyle(RideColor.ink)
    .padding(.horizontal, 9)
    .padding(.vertical, 5)
    .background(RideColor.paper, in: .rect(cornerRadius: 9, style: .continuous))
    .shadow(color: .black.opacity(0.16), radius: 5, y: 2)
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }
}
