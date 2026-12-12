import MapKit
import SwiftUI

/// A picture of the map between here and home, turned so that home is on the right.
@Observable
final class MapPicture {
  private(set) var light: UIImage?
  private(set) var dark: UIImage?

  /// The whole picture, at the size it's taken.
  nonisolated static let size = CGSize(width: 402, height: 280)
  nonisolated private static let up = 87.0
  /// Metres to a point.
  nonisolated static let scale = 23.6
  nonisolated private static let middle = CLLocationCoordinate2D(latitude: 12.9434, longitude: 77.6408)

  func load() async {
    guard light == nil || dark == nil else { return }
    async let day = Self.take(.light)
    async let night = Self.take(.dark)
    let (a, b) = await (day, night)
    withAnimation(.easeOut(duration: 0.3)) {
      light = a ?? light
      dark = b ?? dark
    }
  }

  /// Where a place is in the picture.
  nonisolated static func point(_ place: CLLocationCoordinate2D) -> CGPoint {
    let o = Road.offset(middle, place), r = up * .pi / 180
    let ahead = o.north * cos(r) + o.east * sin(r), side = o.east * cos(r) - o.north * sin(r)
    return CGPoint(x: size.width / 2 + side / scale, y: size.height / 2 - ahead / scale)
  }

  private static func take(_ style: UIUserInterfaceStyle) async -> UIImage? {
    let look = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
    look.pointOfInterestFilter = .excludingAll
    let options = MKMapSnapshotter.Options()
    options.preferredConfiguration = look
    options.size = size
    options.traitCollection = UITraitCollection { traits in
      traits.userInterfaceStyle = style
      traits.displayScale = 3
    }
    // What the camera sees is thirty degrees tall.
    options.camera = MKMapCamera(lookingAtCenter: middle, fromDistance: scale * size.height / 2 / tan(15 * .pi / 180), pitch: 0, heading: up)
    return try? await MKMapSnapshotter(options: options).start().image
  }
}

/// The road home: where you are on it, and how far you'll be seen.
struct TripMap: View {
  let model: HomeModel
  let picture: MapPicture
  /// How much of the road's been drawn in, up to 1.
  var drawn: CGFloat = 1
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { geo in
      let view = Window(geo.size)
      ZStack(alignment: .topLeading) {
        Color(light: 0xF2F1EA, dark: 0x1D2635)
        if let image = scheme == .dark ? picture.dark : picture.light {
          Image(uiImage: image)
            .resizable()
            .frame(width: MapPicture.size.width * view.scale, height: MapPicture.size.height * view.scale)
            .offset(x: view.shift.x, y: view.shift.y)
            .transition(.opacity)
        }
        if model.isExact {
          TimelineView(.animation(paused: !isMoving)) { time in
            Canvas { context, _ in draw(context, view, time.date) }
          }
          House(isLit: isLit)
            .position(view.point(model.drive.way.end))
            .animation(.flick, value: isLit)
        } else {
          rough(view)
        }
      }
    }
    .clipped()
    .accessibilityElement()
    .accessibilityLabel(model.isExact ? "Map from here to home" : "Map of roughly where you are")
  }

  private var isLive: Bool { model.step == .sharing && model.ending == nil }
  private var isMoving: Bool { isLive && !still }
  private var isLit: Bool { isLive || model.step == .sending ? model.isHome : drawn > 0.97 && model.span >= model.homeIn - 0.5 }

  // MARK: The road

  private func draw(_ context: GraphicsContext, _ view: Window, _ time: Date) {
    let way = model.drive.way, you = isLive ? model.metres : model.here
    func path(_ from: Double, _ to: Double) -> Path {
      Path { $0.addLines(way.stretch(from, to).map(view.point)) }
    }
    func stroke(_ path: Path, _ color: Color, _ width: CGFloat) {
      context.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round))
    }
    let pale = scheme == .dark ? Color(hex: 0x5C7FB5) : Color(hex: 0x9CC2F5)
    let edge = scheme == .dark ? Color(hex: 0x0E1726) : .white
    let end = you + (way.length - you) * drawn

    // What's left of the way home, and how much of it you'll be seen on.
    let isSent = isLive || model.step == .sending
    let ahead = model.isGuessing ? Path { $0.addLines(WayHome.usual.stretch(min(you, WayHome.astray.lowerBound), WayHome.usual.length).map(view.point)) } : path(you, end)
    stroke(ahead, edge, 9)
    if isSent {
      let done = path(isLive ? 0 : you, you)
      stroke(done, edge, 9)
      stroke(done, pale, 5)
    }
    let seen = isSent ? end : min(model.reach, end)
    if seen < end { stroke(ahead, pale, 5) }
    stroke(seen < end ? path(you, seen) : ahead, Chat.mine, 5)
    if model.delay > 0, you < HomeModel.jam.upperBound { stroke(path(max(you, HomeModel.jam.lowerBound), HomeModel.jam.upperBound), Chat.road, 5) }
    if model.isAstray { stroke(path(WayHome.astray.lowerBound, you), Chat.road, 5) }

    // Where it would stop.
    if !isLive, model.step != .sending, model.reach < way.length - 60, drawn > 0.98 {
      let p = view.point(way.place(model.reach))
      context.fill(Path(ellipseIn: CGRect(x: p.x - 8, y: p.y - 8, width: 16, height: 16)), with: .color(.white))
      context.fill(Path(ellipseIn: CGRect(x: p.x - 5, y: p.y - 5, width: 10, height: 10)), with: .color(Chat.mine))
      context.fill(Path(ellipseIn: CGRect(x: p.x - 2, y: p.y - 2, width: 4, height: 4)), with: .color(.white))
    }

    // You.
    guard !model.isHome else { return }
    let p = view.point(way.place(you)), lost = model.silence != nil
    if isMoving, !lost {
      let t = time.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 2.2) / 2.2, r = 9 + 17 * t
      context.fill(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2)), with: .color(Chat.mine.opacity(0.32 * (1 - t))))
    }
    var dot = context
    dot.addFilter(.shadow(color: .black.opacity(0.3), radius: 3, y: 1))
    dot.fill(Path(ellipseIn: CGRect(x: p.x - 9.5, y: p.y - 9.5, width: 19, height: 19)), with: .color(.white))
    context.fill(Path(ellipseIn: CGRect(x: p.x - 6.5, y: p.y - 6.5, width: 13, height: 13)), with: .color(lost ? Color(hex: 0x8B909A) : Chat.mine))
  }

  /// Somewhere round here.
  private func rough(_ view: Window) -> some View {
    let side = HomeModel.blur * 2 / MapPicture.scale * view.scale
    return Circle()
      .fill(Chat.mine.opacity(0.2))
      .stroke(Chat.mine.opacity(0.7), lineWidth: 1.5)
      .frame(width: side, height: side)
      .position(view.point(model.area))
      .animation(.move, value: model.around)
      .transition(.scale(scale: 0.2).combined(with: .opacity))
  }
}

/// How much of the picture fits. It fills the space, and keeps hold of the bottom, where Apple's name is.
private struct Window {
  let scale: CGFloat
  let shift: CGPoint

  init(_ size: CGSize) {
    let picture = MapPicture.size
    scale = max(size.width / picture.width, size.height / picture.height)
    shift = CGPoint(x: (size.width - picture.width * scale) / 2, y: size.height - picture.height * scale)
  }

  func point(_ place: CLLocationCoordinate2D) -> CGPoint {
    let p = MapPicture.point(place)
    return CGPoint(x: p.x * scale + shift.x, y: p.y * scale + shift.y)
  }
}
