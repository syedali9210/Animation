import SwiftUI

/// The site's paper and ink.
enum Paper {
  static let page = Color("Paper")
  static let ink = Color(light: 0x1A1816, dark: 0xF3F0EA)
  static let soft = Color(light: 0x6F6A63, dark: 0x9A9389)
  static let live = Color(hex: 0xFF7A3D)
}

/// The first screen: every piece, the way it looks on the phone. Swipe along, tap one and it opens.
struct Deck: View {
  @State private var front: Piece? = Piece.allCases[0]
  @State private var reel = Reel()
  @State private var pictures = Pictures()
  @State private var isOut = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static let gap: CGFloat = 14

  var body: some View {
    VStack(spacing: 0) {
      masthead
        .padding(.horizontal, 20)
        .padding(.bottom, 16)
      cards
        .frame(minHeight: 240)
      Captions(reel: reel)
        .padding(.top, 22)
        .padding(.horizontal, 20)
      whatIf
        .padding(.top, 18)
        .padding(.bottom, 8)
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    .background(Paper.page.ignoresSafeArea())
    .foregroundStyle(Paper.ink)
    .sensoryFeedback(.selection, trigger: front)
    .onAppear { isOut = true }
  }

  private var masthead: some View {
    HStack {
      Text("Feel")
        .font(.largeTitle.weight(.bold))
        .tracking(-0.8)
        .accessibilityAddTraits(.isHeader)
      Spacer()
      Trace(reel: reel)
    }
  }

  private var cards: some View {
    GeometryReader { space in
      let size = Cover.size(in: space.size)
      ScrollView(.horizontal) {
        HStack(spacing: Self.gap) {
          ForEach(Array(Piece.allCases.enumerated()), id: \.element) { i, piece in
            card(piece, size)
              .opacity(isOut ? 1 : 0)
              .offset(y: isOut || still ? 0 : 56)
              .animation(.spring(response: 0.6, dampingFraction: 0.82).delay(0.05 + Double(i) * 0.07), value: isOut)
          }
        }
        .scrollTargetLayout()
      }
      .contentMargins(.horizontal, (space.size.width - size.width) / 2, for: .scrollContent)
      .scrollTargetBehavior(.viewAligned(limitBehavior: .always))
      .scrollPosition(id: $front, anchor: .center)
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
      .onScrollGeometryChange(for: CGFloat.self) { [step = size.width + Self.gap] scroll in
        (scroll.contentOffset.x + scroll.contentInsets.leading) / step
      } action: { _, at in
        reel.at = at
      }
    }
  }

  private func card(_ piece: Piece, _ size: CGSize) -> some View {
    let shape = RoundedRectangle(cornerRadius: Cover.radius(size), style: .continuous)
    return Button {
      open(Showing(piece))
    } label: {
      Cover(piece: piece, radius: Cover.radius(size), pictures: pictures)
        .frame(width: size.width, height: size.height)
        .background { shape.fill(Paper.page).shadow(color: .black.opacity(0.16), radius: 24, y: 16) }
        .overlay { shape.strokeBorder(Paper.ink.opacity(0.1)) }
        .contentShape(shape)
    }
    .buttonStyle(.pressed(0.98))
    .visualEffect { view, proxy in
      let middle = proxy.bounds(of: .scrollView(axis: .horizontal))?.midX ?? proxy.size.width / 2
      let away = min(abs(middle - proxy.size.width / 2) / max(proxy.size.width, 1), 1)
      return view.scaleEffect(1 - 0.08 * away)
    }
    .accessibilityLabel("\(piece.name). \(piece.line)")
  }

  /// Everything that can go differently.
  private var whatIf: some View {
    let piece = front ?? Piece.allCases[0]
    return Menu {
      ForEach(piece.states.dropFirst()) { state in
        Button(state.name) { open(Showing(piece, state.id)) }
      }
    } label: {
      HStack(spacing: 6) {
        Text("What if…").font(.body.weight(.semibold))
        Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Paper.soft)
      }
      .padding(.horizontal, 8)
    }
    .menuOrder(.fixed)
    .buttonStyle(.glass)
    .controlSize(.large)
    .accessibilityLabel("What if, for \(piece.name)")
  }

  private func open(_ showing: Showing) {
    guard let picture = pictures.of[showing.piece] else { return }
    Screen.show(showing, from: picture)
    front = showing.piece
  }
}

/// How far along the deck you are, in cards.
@Observable
private final class Reel {
  var at: CGFloat = 0
}

/// The picture of each piece, so the piece can grow out of it.
private final class Pictures {
  var of: [Piece: UIView] = [:]
}

/// A piece's picture: the phone's own screen, smaller.
private struct Cover: UIViewRepresentable {
  let piece: Piece
  let radius: CGFloat
  let pictures: Pictures

  static let phone = CGSize(width: 402, height: 874)

  static func size(in space: CGSize) -> CGSize {
    let height = min(space.height, space.width * 0.74 / phone.width * phone.height)
    return CGSize(width: height / phone.height * phone.width, height: height)
  }

  static func radius(_ size: CGSize) -> CGFloat { size.width * 62 / phone.width }

  func makeUIView(context: Context) -> UIImageView {
    let view = UIImageView(image: UIImage(named: "Covers/\(piece.rawValue)"))
    view.contentMode = .scaleAspectFill
    view.clipsToBounds = true
    view.layer.cornerCurve = .continuous
    pictures.of[piece] = view
    return view
  }

  func updateUIView(_ view: UIImageView, context: Context) {
    view.layer.cornerRadius = radius
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: UIImageView, context: Context) -> CGSize? {
    proposal.replacingUnspecifiedDimensions()
  }
}

/// What the piece in the middle is. One fades out as the next comes in.
private struct Captions: View {
  let reel: Reel

  var body: some View {
    ZStack(alignment: .top) {
      ForEach(Array(Piece.allCases.enumerated()), id: \.element) { i, piece in
        let away = CGFloat(i) - reel.at
        VStack(spacing: 4) {
          Text(piece.name)
            .font(.title2.weight(.bold))
            .tracking(-0.3)
          Text(piece.line)
            .font(.body)
            .foregroundStyle(Paper.soft)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .opacity(1 - min(abs(away) * 2, 1))
        .offset(x: away.clamped(to: -1...1) * 72)
      }
    }
    // Each card says the same.
    .accessibilityHidden(true)
  }
}

/// The curve from the icon. It fills in as you go along the deck.
private struct Trace: View {
  let reel: Reel
  @State private var drawn: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still

  private static let size = CGSize(width: 48, height: 34)
  private static let line = StrokeStyle(lineWidth: 4.5, lineCap: .round, lineJoin: .round)

  var body: some View {
    let t = (reel.at / CGFloat(Piece.allCases.count - 1)).clamped(to: 0.001...1)
    let bead = Wave().path(in: CGRect(origin: .zero, size: Self.size)).trimmedPath(from: 0, to: t).currentPoint
    ZStack {
      Wave().trim(from: 0, to: drawn).stroke(Paper.ink.opacity(0.16), style: Self.line)
      Wave().trim(from: 0, to: min(t, drawn)).stroke(Paper.live, style: Self.line)
      Circle()
        .fill(Paper.live)
        .frame(width: 13, height: 13)
        .position(bead ?? .zero)
        .opacity(drawn)
    }
    .frame(width: Self.size.width, height: Self.size.height)
    .onAppear {
      withAnimation(still ? .easeOut(duration: 0.2) : .easeInOut(duration: 0.9).delay(0.15)) { drawn = 1 }
    }
    .accessibilityHidden(true)
  }
}

/// Feel's mark: a spring going past where it's headed, and settling.
private nonisolated struct Wave: Shape {
  func path(in rect: CGRect) -> Path {
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
      CGPoint(x: rect.minX + (x - 5) / 22 * rect.width, y: rect.minY + (y - 7) / 16 * rect.height)
    }
    var path = Path()
    path.move(to: p(5, 23))
    path.addLine(to: p(9, 23))
    path.addCurve(to: p(17, 7), control1: p(13, 23), control2: p(13, 7))
    path.addCurve(to: p(22.5, 16), control1: p(20, 7), control2: p(20, 16))
    path.addCurve(to: p(27, 14), control1: p(24, 16), control2: p(24, 14))
    return path
  }
}
