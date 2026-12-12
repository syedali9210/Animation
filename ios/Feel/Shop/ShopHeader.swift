import SwiftUI

/// What you're looking for, and whether you're looking.
@Observable
final class ShopSearch {
  var isOn = false
  var words = ""

  func found(in dishes: [Dish]) -> [Dish] {
    let asked = words.lowercased().split(separator: " ").map(String.init)
    guard !asked.isEmpty else { return [] }
    return dishes.filter { dish in
      let all = "\(dish.name) \(dish.craving.name) \(dish.words)".lowercased().split(separator: " ")
      return asked.allSatisfy { word in all.contains { $0.hasPrefix(word) } }
    }
  }
}

/// Where everything in the header sits, open and folded up.
struct HeaderSize: Equatable {
  let top: CGFloat
  let width: CGFloat

  var tabsTop: CGFloat { top - 6 }
  var tabsBottom: CGFloat { top + 60 }
  var tall: CGFloat { top + 174 }
  var short: CGFloat { top + 64 }
  var slack: CGFloat { tall - short }

  func fold(_ y: CGFloat) -> CGFloat { (y / slack).clamped(to: 0...1) }
}

/// The top of the shop. Everything but the search field slides away as you go down.
struct ShopHeader: View {
  let stage: Stage
  let model: ShopModel
  let wall: ShopWall
  let scroll: ShopScroll
  let search: ShopSearch
  let size: HeaderSize
  let pick: (World, CGPoint) -> Void

  @FocusState private var isTyping: Bool

  var body: some View {
    let t = search.isOn ? 1 : size.fold(scroll.y)
    let up = size.slack * t
    let look = model.world.look

    ZStack(alignment: .topLeading) {
      tabs
        .offset(y: size.tabsTop - up)
        .opacity(1 - Double(t) * 2)

      address
        .offset(y: size.top + 65 - up)
        .opacity(1 - Double(t) * 1.8)

      HStack(spacing: 4) {
        field
        if search.isOn {
          Button("Cancel") {
            isTyping = false
            withAnimation(.move) {
              search.isOn = false
              search.words = ""
            }
          }
          .anek(17, .semibold)
          .frame(width: 70, height: 48)
          .transition(.opacity.combined(with: .offset(x: 30)))
        }
      }
      .padding(.leading, 16)
      .padding(.trailing, search.isOn ? 8 : 16)
      .frame(width: size.width, height: 48)
      .offset(y: size.top + 116 - up)
    }
    .foregroundStyle(model.isOpen ? look.ink : .white)
    .frame(width: size.width, height: size.tall - up, alignment: .topLeading)
    .background {
      ZStack {
        WallPaint(wall: wall, color: \.deep, isDim: !model.isOpen)
        WallPaint(wall: wall, color: \.body, isDim: !model.isOpen)
          .clipShape(Folder(
            at: CGFloat(World.allCases.firstIndex(of: model.world) ?? 0), count: World.allCases.count,
            top: size.tabsTop - up, bottom: size.tabsBottom - up - 24 * t
          ))
      }
      .compositingGroup()
      .shadow(color: .black.opacity(0.16 * t), radius: 10, y: 3)
    }
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .onChange(of: isTyping) { _, typing in
      if typing { withAnimation(.move) { search.isOn = true } }
    }
  }

  // The tabs

  private var tabs: some View {
    HStack(spacing: 0) {
      ForEach(Array(World.allCases.enumerated()), id: \.element) { i, world in
        let isOn = model.world == world
        Button {
          guard !isOn else { return }
          pick(world, CGPoint(x: size.width * (CGFloat(i) + 0.5) / CGFloat(World.allCases.count), y: size.tabsTop + 32))
        } label: {
          VStack(spacing: 0) {
            TabPicture(name: world.picture, isOn: isOn)
              .frame(height: 42)
            Text(world.name)
              .anek(14.5, isOn ? .bold : .medium, like: .caption)
              .lineLimit(1)
              .minimumScaleFactor(0.8)
              .opacity(isOn ? 1 : 0.82)
              .frame(height: 18)
          }
          .padding(.top, 4)
          .frame(maxWidth: .infinity)
          .frame(height: 66, alignment: .top)
          .contentShape(.rect)
        }
        .buttonStyle(.pressed(0.94))
        .accessibilityAddTraits(isOn ? .isSelected : [])
        .accessibilityShowsLargeContentViewer()
      }
    }
    .frame(width: size.width)
  }

  // When, and where to

  private var address: some View {
    HStack(spacing: 0) {
      BackButton(stage: stage, isPlain: true)
      Menu {
        Picker("Deliver to", selection: Binding(get: { model.place }, set: { place in withAnimation(.surface) { model.place = place } })) {
          ForEach(Place.allCases) { Label($0.name, systemImage: $0.symbol).tag($0) }
        }
      } label: {
        VStack(alignment: .leading, spacing: -3) {
          Text(promise)
            .anek(25, .heavy, like: .title2)
            .monospacedDigit()
            .contentTransition(.numericText())
          HStack(spacing: 5) {
            Text(model.place.name).anek(15.5, .bold, like: .subheadline)
            Text(model.place.line).anek(15.5, .regular, like: .subheadline)
            Image(systemName: "chevron.down").font(.system(size: 10, weight: .heavy)).padding(.top, 1)
          }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .frame(height: 48)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel("\(promise). \(model.place.name), \(model.place.line)")
      .accessibilityHint("Changes the address")

      Situations(stage: stage) {
        Image(systemName: "person.fill")
          .font(.system(size: 16, weight: .semibold))
          .frame(width: 38, height: 38)
          .background(.white.opacity(model.world.look.isDark ? 0.18 : 0.4), in: .circle)
          .frame(width: 44, height: 44)
          .contentShape(.rect)
      }
      .accessibilityLabel("You")
    }
    .padding(.leading, 6)
    .padding(.trailing, 13)
    .frame(width: size.width)
  }

  private var promise: String {
    guard let minutes = model.minutes else { return "Not here yet" }
    return model.isOpen ? "\(minutes) minutes" : "Opens at 6 am"
  }

  // Search

  private var field: some View {
    HStack(spacing: 10) {
      Image(systemName: "magnifyingglass")
        .font(.system(size: 17, weight: .bold))
        .foregroundStyle(Brand.red)
        .accessibilityHidden(true)
      ZStack(alignment: .leading) {
        if search.words.isEmpty {
          if search.isOn {
            Text("What are you craving?").foregroundStyle(Brand.soft).accessibilityHidden(true)
          } else {
            RollingHint()
          }
        }
        TextField("", text: Binding(get: { search.words }, set: { search.words = $0 }))
          .focused($isTyping)
          .submitLabel(.search)
          .autocorrectionDisabled()
          .foregroundStyle(Brand.ink)
          .tint(Brand.red)
          .accessibilityLabel("Search the menu")
      }
      .anek(17, .regular)
      if search.words.isEmpty {
        if !search.isOn {
          Rectangle().fill(Brand.line).frame(width: 1, height: 24)
        }
        VegSwitch(model: model)
      } else {
        Button {
          search.words = ""
        } label: {
          Image(systemName: "xmark.circle.fill").foregroundStyle(Brand.soft).frame(width: 32, height: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Clear")
      }
    }
    .padding(.leading, 14)
    .padding(.trailing, 12)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(.white, in: .rect(cornerRadius: 14, style: .continuous))
    .contentShape(.rect)
    .onTapGesture { isTyping = true }
    .environment(\.colorScheme, .light)
  }
}

/// The tab you're on is a folder that runs into the page under it.
private nonisolated struct Folder: Shape {
  var at: CGFloat
  let count: Int
  let top: CGFloat
  let bottom: CGFloat

  var animatableData: CGFloat {
    get { at }
    set { at = newValue }
  }

  func path(in rect: CGRect) -> Path {
    let w = rect.width / CGFloat(count)
    // The ones at the ends run off the side of the screen.
    let l = at * w - 44 * max(0, 1 - at), r = (at + 1) * w + 44 * max(0, at - CGFloat(count) + 2)
    let out: CGFloat = 15, into: CGFloat = 19, k = (out + into) * 0.6
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: bottom))
    path.addLine(to: CGPoint(x: l - out, y: bottom))
    path.addCurve(to: CGPoint(x: l + into, y: top), control1: CGPoint(x: l - out + k, y: bottom), control2: CGPoint(x: l + into - k, y: top))
    path.addLine(to: CGPoint(x: r - into, y: top))
    path.addCurve(to: CGPoint(x: r + out, y: bottom), control1: CGPoint(x: r - into + k, y: top), control2: CGPoint(x: r + out - k, y: bottom))
    path.addLine(to: CGPoint(x: rect.maxX, y: bottom))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
    path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
    path.closeSubpath()
    return path
  }
}

/// A tab's picture. Hops when it's picked.
private struct TabPicture: View {
  let name: String
  let isOn: Bool
  @State private var hops = 0

  var body: some View {
    Image(name)
      .resizable()
      .scaledToFit()
      .frame(width: 46, height: 40)
      .shadow(color: .black.opacity(0.3), radius: 4, y: 3)
      .scaleEffect(isOn ? 1.06 : 0.86, anchor: .bottom)
      .opacity(isOn ? 1 : 0.9)
      .keyframeAnimator(initialValue: 0.0, trigger: hops) { view, u in
        view.offset(y: -9 * u).scaleEffect(x: 1 - 0.1 * u, y: 1 + 0.12 * u, anchor: .bottom)
      } keyframes: { _ in
        KeyframeTrack {
          CubicKeyframe(-0.6, duration: 0.09)
          CubicKeyframe(1, duration: 0.16)
          SpringKeyframe(0, duration: 0.5, spring: .bouncy(duration: 0.4, extraBounce: 0.15))
        }
      }
      .onChange(of: isOn) { if isOn { hops += 1 } }
  }
}

/// Only the green dots.
private struct VegSwitch: View {
  let model: ShopModel

  var body: some View {
    let isOn = model.isVegOnly
    Button {
      Haptic.bump(0.6)
      withAnimation(.flick) { model.isVegOnly.toggle() }
    } label: {
      HStack(spacing: 6) {
        Text("VEG")
          .anek(14, .heavy, like: .caption)
          .foregroundStyle(isOn ? Color(hex: 0x0B8040) : Brand.soft)
        Capsule()
          .fill(isOn ? Color(hex: 0xBFE5CC) : Color(hex: 0xE5DFDB))
          .frame(width: 34, height: 12)
          .overlay(alignment: isOn ? .trailing : .leading) {
            VegMark(isVeg: true, size: 18)
              .shadow(color: .black.opacity(0.2), radius: 1.5, y: 1)
          }
      }
      .frame(height: 44)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Veg only")
    .accessibilityValue(isOn ? "On" : "Off")
    .accessibilityAddTraits(.isButton)
  }
}

/// Things people look for, one after another.
private struct RollingHint: View {
  private let words = ["biryani", "momos", "filter kaapi", "pav bhaji", "gulab jamun", "cold coffee"]
  @State private var i = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(spacing: 4) {
      Text("Search").accessibilityHidden(true)
      ZStack(alignment: .leading) {
        Text("“\(words[i])”")
          .accessibilityHidden(true)
          .id(i)
          .transition(still ? .opacity : .push(from: .bottom).combined(with: .opacity))
      }
      .frame(height: 24)
      .clipped()
    }
    .foregroundStyle(Brand.soft)
    .lineLimit(1)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
    .task {
      while !Task.isCancelled {
        try? await Task.sleep(for: .seconds(2.4))
        withAnimation(.move) { i = (i + 1) % words.count }
      }
    }
  }
}
