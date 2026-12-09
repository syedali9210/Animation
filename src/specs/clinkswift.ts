import type { CodeCtx } from "./types";

/*
 * The payments app, again, in SwiftUI. Each one's a whole file: paste it into Xcode, and the preview's at the bottom of the view.
 * String.raw, because Swift's as fond of a backslash as JavaScript is.
 */

const ANSWER = { yes: "true", second: "attempt > 1", no: "false" };

const KIT = String.raw`
// MARK: - Clink. This part’s the same on every screen.

/// Orange: ready. Lime: paid. Cherry: not paid. Nothing else gets to be a color.
enum Flavor {
    case orange, lime, cherry

    var color: Color {
        switch self {
        case .orange: Color(red: 1, green: 0.31, blue: 0)
        case .lime: Color(red: 0.06, green: 0.76, blue: 0.3)
        case .cherry: Color(red: 0.78, green: 0.07, blue: 0.2)
        }
    }
}

/// Soda, lit from the top. By the time it’s down to your thumb, it’s black.
struct Soda: View {
    var flavor = Flavor.orange

    var body: some View {
        LinearGradient(
            stops: zip([0, 0.3, 0.62, 0.86], [0, 0.22, 0.8, 1]).map { .init(color: flavor.color.mix(with: .black, by: $1), location: $0) },
            startPoint: .top, endPoint: .bottom
        )
        .overlay {
            // The ribs on the bottle.
            LinearGradient(colors: (0...36).map { .black.opacity($0.isMultiple(of: 2) ? 0 : 0.1) }, startPoint: .leading, endPoint: .trailing)
        }
        .ignoresSafeArea()
    }
}

/// Twenty-one teeth, like a real one.
nonisolated struct Crown: Shape {
    func path(in rect: CGRect) -> Path {
        Path { path in
            for i in 0..<252 {
                let angle = Double(i) / 126 * .pi
                let r = rect.width / 2 * (0.955 + 0.045 * cos(angle * 21))
                let point = CGPoint(x: rect.midX + r * cos(angle), y: rect.midY + r * sin(angle))
                if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
            }
            path.closeSubpath()
        }
    }
}

/// The cap. Whatever you have to do next, it’s printed on it.
struct Cap<Print: View>: View {
    var isInside = false
    @ViewBuilder var print: Print

    private let gold: [Color] = [.init(red: 0.36, green: 0.2, blue: 0.05), .init(red: 1, green: 0.86, blue: 0.6), .init(red: 0.62, green: 0.36, blue: 0.1)]

    var body: some View {
        ZStack {
            Crown().fill(AngularGradient(colors: gold + gold.reversed(), center: .center, angle: .degrees(200)))
            // The pleats: light on a tooth, dark between them.
            Crown().fill(AngularGradient(colors: (0...42).map { $0.isMultiple(of: 2) ? .white.opacity(0.5) : .black.opacity(0.55) }, center: .center))
                .blendMode(.overlay)
            Circle()
                .fill(EllipticalGradient(colors: isInside ? [.white, Color(white: 0.8)] : [Color(white: 0.27), Color(white: 0.06)], center: .init(x: 0.32, y: 0.08), endRadiusFraction: 0.85))
                .scaleEffect(isInside ? 0.74 : 0.8)
                .shadow(color: .black.opacity(0.6), radius: 4, y: isInside ? -2 : 2)
            Circle().stroke(gold[1].opacity(0.55)).scaleEffect(0.68)
            print
        }
        .aspectRatio(1, contentMode: .fit)
        .compositingGroup()
        .shadow(color: .black.opacity(0.45), radius: 14, y: 12)
    }
}

struct Pill: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(.black)
            .frame(maxWidth: .infinity, minHeight: 58)
            .background(.white, in: .capsule)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.snappy(duration: 0.18), value: configuration.isPressed)
    }
}

extension Int {
    var rupees: String { formatted(.currency(code: "INR").precision(.fractionLength(0))) }
}

extension Font {
    /// The other voice. It never says anything you need to know.
    static func fun(_ size: Double) -> Font { .custom("BodoniSvtyTwoITCTT-BookIta", size: size) }
}`;

const spin = (c: CodeCtx) => String.raw`/// It spins for as long as it has to. Then it lands the right way up, starting from however fast it was going.
struct Spin {
    var from = Date.now
    var until: Date?
    private let speed: Double = ${c.n("spin", { mul: 360, d: 0 })}

    init(from: Date = .now) { self.from = from }

    private var spun: Double { (until ?? from).timeIntervalSince(from) * speed }
    var home: Double { (spun / 360).rounded(.up) * 360 + 360 }

    func angle(at now: Date) -> Double {
        guard let until else { return now.timeIntervalSince(from) * speed }
        return Spring(response: 0.6, dampingRatio: 0.8).value(fromValue: spun, toValue: home, initialVelocity: speed, time: now.timeIntervalSince(until))
    }
}`;

export const pay = (c: CodeCtx) => String.raw`import LocalAuthentication
import SwiftUI

struct PayView: View {
    var payee = "Café Madras"
    var balance = ${c.n("balance")}
    /// Your bank goes here.
    var bank: (Int) async -> Bool = { _ in
        try? await Task.sleep(for: .seconds(${c.n("wait")}))
        return ${c.L(String(c.v.bank !== "no"))}
    }

    enum Step { case typing, checking, waiting, landing, paid }
    @State private var step = Step.typing
    @State private var amount = 0
    /// How far along the groove it is, from 0 to 1, and how long that is in points.
    @State private var slid = 0.0
    @State private var travel = 1.0
    @State private var spin = Spin()
    @Namespace private var places
    @Environment(\.accessibilityReduceMotion) private var isCalm

    private let commit: Double = ${c.n("commit")}
    private var leap: Animation { isCalm ? .easeOut(duration: 0.2) : .spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}) }
    private var isInAir: Bool { step != .typing && step != .checking }
    private var isReady: Bool { step == .typing && amount > 0 && amount <= balance }

    var body: some View {
        ZStack {
            Soda()
            // Paid. It goes through the whole screen, in the shape of the cap.
            Soda(flavor: .lime)
                .mask {
                    Crown().matchedGeometryEffect(id: "air", in: places, isSource: false)
                        .scaleEffect(step == .paid || isCalm ? 10 : 0.01)
                }
                .opacity(step == .paid || !isCalm ? 1 : 0)
                .animation(.timingCurve(0.2, 0.6, 0.35, 1, duration: 1.05), value: step)

            VStack(spacing: 0) {
                top
                Text(amount.rupees)
                    .font(.system(size: 72, weight: .semibold))
                    .contentTransition(.numericText(value: Double(amount)))
                    .opacity(amount == 0 ? 0.45 : 1)
                    .scaleEffect(isInAir ? 0.8 : 1)
                Text(status).contentTransition(.opacity).opacity(0.8).padding(.top, 8)
                Spacer(minLength: 20)
                if isInAir {
                    paid.opacity(step == .paid ? 1 : 0)
                } else {
                    groove
                    Keypad(amount: $amount).padding(.top, 20).disabled(step != .typing).opacity(1 - slid * 0.75)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .padding([.horizontal, .bottom], 20)

            cap
        }
        .foregroundStyle(.white)
        .preferredColorScheme(.dark)
        .sensoryFeedback(.selection, trigger: slid >= commit)
        .sensoryFeedback(trigger: step) { _, now in
            switch now {
            case .waiting: .impact(weight: .heavy)
            case .paid: .success
            default: nil
            }
        }
    }

    private var status: String {
        if step == .paid { "Paid to \(payee)" }
        else if isInAir { "Paying \(payee)" }
        else if amount > balance { "\((amount - balance).rupees) more than you have" }
        else { amount > 0 ? "\((balance - amount).rupees) left after this" : "\(balance.rupees) in Savings" }
    }

    /// Who it’s for. After that, it’s where the cap goes.
    private var top: some View {
        ZStack {
            Color.clear.frame(width: 152, height: 152).matchedGeometryEffect(id: "air", in: places)
            VStack(spacing: 10) {
                Cap { Image(systemName: "cup.and.saucer").font(.title3) }.frame(width: 64)
                Text("\(payee) \(Image(systemName: "checkmark.seal.fill"))").font(.headline)
            }
            .opacity(isInAir ? 0 : 1)
        }
        .frame(height: 196)
    }

    private var paid: some View {
        VStack {
            Text("Is there cake?").font(.fun(56))
            Spacer()
            Button("Done") { withAnimation(leap) { (step, slid, amount) = (.typing, 0, 0) } }.buttonStyle(Pill())
        }
    }

    private var groove: some View {
        Text(amount > balance ? "That’s too much" : amount > 0 ? "Slide to pay" : "How much?")
            .font(.headline)
            .opacity(1 - slid * 2.4)
            .frame(maxWidth: .infinity, minHeight: 64)
            .background(alignment: .leading) { Capsule().fill(Flavor.orange.color.gradient).frame(width: 64 + slid * travel).opacity(slid * 5) }
            .background(Color(white: 0.05), in: .capsule)
            .overlay(alignment: .leading) {
                Color.clear.frame(width: 54, height: 54).matchedGeometryEffect(id: "groove", in: places)
                    .padding(5).offset(x: slid * travel)
            }
            .onGeometryChange(for: Double.self) { $0.size.width - 64 } action: { travel = $0 }
    }

    /// There’s only one of it. It goes wherever there’s a place for it.
    private var cap: some View {
        TimelineView(.animation(paused: !isInAir || isCalm)) { clock in
            let angle = isInAir && !isCalm ? spin.angle(at: clock.date) : 0
            let isAway = cos(angle / 180 * .pi) < 0, isTick = step == .paid || (step == .landing && angle > spin.home - 180)
            Cap(isInside: isAway) {
                Image(systemName: isTick ? "checkmark" : "indianrupeesign")
                    .resizable().scaledToFit().fontWeight(.bold).scaleEffect(0.32).opacity(isAway ? 0 : 1)
            }
            .rotation3DEffect(.degrees(angle), axis: (0, 1, 0), perspective: 0.4)
        }
        .rotationEffect(.degrees(isInAir ? 720 : slid * 720))   // It rolls, like anything round would.
        .matchedGeometryEffect(id: isInAir ? "air" : "groove", in: places, isSource: false)
        .gesture(slide)
        .accessibilityRepresentation { Button("Pay \(payee) \(amount.rupees)", action: pay).disabled(!isReady) }
    }

    private var slide: some Gesture {
        DragGesture(minimumDistance: 0, coordinateSpace: .global)
            .onChanged { drag in
                if isReady { slid = min(max(drag.translation.width / travel, 0), 1) }
            }
            .onEnded { drag in
                // Not where you let go of it. Where it would have got to, a tenth of a second later.
                let reached = (drag.translation.width + drag.velocity.width * 0.1) / travel
                if isReady, reached >= commit { pay() } else if step == .typing { withAnimation(.spring(response: 0.52, dampingFraction: 0.86)) { slid = 0 } }
            }
    }

    private func pay() {
        Task {
            withAnimation(.snappy) { (step, slid) = (.checking, 1) }
            guard await isYou() else { return withAnimation(.snappy) { (step, slid) = (.typing, 0) } }

            spin = Spin(from: .now)
            withAnimation(leap) { step = .waiting }
            // No’s a screen of its own. It’s the one called Payment failed.
            guard await bank(amount) else { return withAnimation(leap) { (step, slid) = (.typing, 0) } }

            spin.until = .now
            step = .landing
            try? await Task.sleep(for: .seconds(0.3))
            // The green, the words and the buzz, all at once, as it lands.
            withAnimation(leap) { step = .paid }
            AccessibilityNotification.Announcement("Paid to \(payee)").post()
        }
    }

    /// On a real phone, this needs NSFaceIDUsageDescription in your Info.plist.
    private func isYou() async -> Bool {
        #if targetEnvironment(simulator)
        try? await Task.sleep(for: .seconds(0.9))
        return true
        #else
        return (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Pay \(payee)")) ?? false
        #endif
    }
}

${spin(c)}

struct Keypad: View {
    @Binding var amount: Int
    @FocusState private var isFocused: Bool

    var body: some View {
        Grid(horizontalSpacing: 8, verticalSpacing: 8) {
            ForEach([["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["00", "0", "⌫"]], id: \.self) { row in
                GridRow {
                    ForEach(row, id: \.self) { key in
                        Button { press(key) } label: {
                            if key == "⌫" { Image(systemName: "delete.backward").accessibilityLabel("Delete") } else { Text(key) }
                        }
                    }
                }
            }
        }
        .buttonStyle(Key())
        // And a real keyboard, if there is one.
        .focusable().focused($isFocused).focusEffectDisabled()
        .onAppear { isFocused = true }
        .onKeyPress { key in
            if key.key == .delete { press("⌫") } else if Int(key.characters) != nil { press(key.characters) } else { return .ignored }
            return .handled
        }
    }

    private func press(_ key: String) {
        withAnimation(.spring(response: 0.32, dampingFraction: 0.66)) {
            if key == "⌫" { amount /= 10 } else if let next = Int("\(amount)\(key)"), next < 100_000 { amount = next }
        }
    }
}

/// Lights up the moment you touch it, and takes its time going out.
struct Key: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 28, weight: .medium))
            .frame(maxWidth: .infinity, minHeight: 58)
            .background(Color(white: configuration.isPressed ? 0.3 : 0.11), in: .rect(cornerRadius: 22))
            .animation(configuration.isPressed ? nil : .easeOut(duration: 0.35), value: configuration.isPressed)
    }
}

#Preview {
    PayView()
}
${KIT}`;

export const cash = (c: CodeCtx) => String.raw`import SwiftUI

struct CashbackView: View {
    var prize = ${c.n("back")}
    @State private var savings = 128

    enum Step { case sealed, flying, won, kept }
    @State private var step = Step.sealed
    @State private var flight = Flight()
    @State private var pull = CGSize.zero
    @State private var isTurning = false
    @Namespace private var places
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var isCalm

    private let spring = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})

    var body: some View {
        ZStack {
            Soda()
            VStack(spacing: 0) {
                chip
                Text("What did you win?").font(.fun(42)).opacity(step == .sealed ? 1 : 0).padding(.top, 16)
                Color.clear.frame(width: 236, height: 236)
                    .background { rays }
                    .matchedGeometryEffect(id: "middle", in: places)
                    .padding(.vertical, 36)
                    .zIndex(-1)
                news
                Spacer()
                Button("Cheers", action: keep).buttonStyle(Pill()).opacity(step == .won ? 1 : 0).disabled(step != .won)
            }
            .padding([.horizontal, .bottom], 20)
            cap
            if step == .won, !isCalm { Splash() }
        }
        .foregroundStyle(.white)
        .preferredColorScheme(.dark)
        .sensoryFeedback(trigger: step) { _, now in
            switch now {
            case .sealed: nil
            case .won: .success
            case .flying, .kept: .impact(flexibility: .rigid)
            }
        }
    }

    private var rays: some View {
        Rays()
            .fill(Flavor.orange.color.mix(with: .yellow, by: 0.25))
            .rotationEffect(.degrees(isTurning ? 360 : 0))
            .mask { RadialGradient(colors: [.white, .clear], center: .center, startRadius: 60, endRadius: 500) }
            .frame(width: 1000, height: 1000)
            .scaleEffect(step == .won ? 1 : 0.2)
            .opacity(step == .won ? 1 : 0)
    }

    private var news: some View {
        ZStack {
            Text("Flick it up, or just tap").opacity(step == .sealed ? 0.8 : 0)
            VStack(spacing: 6) {
                Text("You won \(prize.rupees)").font(.fun(58))
                Text("It’s in your savings already").opacity(0.85)
            }
            .scaleEffect(step == .won ? 1 : 0.8)
            .opacity(step == .won ? 1 : 0)
        }
    }

    /// What you’ve won so far. It’s also where the cap ends up.
    private var chip: some View {
        HStack(spacing: 8) {
            Cap {}.frame(width: 24)
                .matchedGeometryEffect(id: "savings", in: places)
            Text(savings.rupees).contentTransition(.numericText(value: Double(savings)))
        }
        .font(.headline)
        .padding(.leading, 9).padding(.trailing, 15)
        .frame(height: 40)
        .background(.black.opacity(0.5), in: .capsule)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }

    private var cap: some View {
        Tossed(p: flight.p, flight: flight) { isBack in
            Cap(isInside: isBack) {
                if isBack {
                    Text(prize.rupees).font(.fun(84)).foregroundStyle(Flavor.orange.color)
                } else {
                    VStack(spacing: -12) { Text("Go on,"); Text("flick it") }.font(.fun(52))
                }
            }
        }
        .frame(width: 236)
        .offset(pull)
        .rotation3DEffect(.degrees(pull.height / 6), axis: (-1, 0, 0))
        .scaleEffect(step == .kept ? 0.1 : 1)
        .matchedGeometryEffect(id: step == .kept ? "savings" : "middle", in: places, properties: .position, isSource: false)
        .gesture(flick)
        .accessibilityRepresentation { Button("Flick the cap") { toss(900) }.disabled(step != .sealed) }
    }

    private var flick: some Gesture {
        DragGesture(minimumDistance: 0, coordinateSpace: .global)
            .onChanged { drag in
                guard step == .sealed else { return }
                // It gives a bit, the way a thing would, if it were stuck on.
                let far = hypot(drag.translation.width, drag.translation.height), give = 0.55 / (1 + far / 270)
                pull = CGSize(width: drag.translation.width * give, height: drag.translation.height * give)
            }
            .onEnded { drag in
                guard step == .sealed else { return }
                let isTap = hypot(drag.translation.width, drag.translation.height) < 6
                if isTap { toss(900) } else if drag.velocity.height < -260 { toss(-drag.velocity.height) }
                else { withAnimation(spring) { pull = .zero } }
            }
    }

    /// The harder you flick it, the higher it goes, and the more times it goes round.
    private func toss(_ speed: Double) {
        let hard = min(speed / 2400, 1)
        flight = Flight(turns: (1 + hard * ${c.L(c.v.turns - 1)}).rounded(), height: 96 + hard * 72)
        step = .flying
        withAnimation(spring) { pull = .zero }
        withAnimation(isCalm ? nil : .linear(duration: 0.5 + 0.16 * flight.turns)) { flight.p = 1 } completion: {
            withAnimation(spring) { step = .won }
            withAnimation(.linear(duration: 50).repeatForever(autoreverses: false)) { isTurning = !isCalm }
            AccessibilityNotification.Announcement("You won \(prize.rupees)").post()
        }
    }

    private func keep() {
        withAnimation(.spring(response: 0.5, dampingFraction: 0.9)) { step = .kept } completion: {
            withAnimation(.snappy) { savings += prize } completion: { dismiss() }
        }
    }
}

struct Flight {
    var turns = 1.0
    var height = 96.0
    /// How far through it is. It goes from 0 to 1 at a steady speed, and gravity does the rest.
    var p = 0.0
}

@Animatable
struct Tossed<Content: View>: View {
    var p: Double
    @AnimatableIgnored var flight: Flight
    @AnimatableIgnored @ViewBuilder var content: (_ isBack: Bool) -> Content

    var body: some View {
        let angle = p * (flight.turns * 360 + 180)
        let isBack = cos(angle / 180 * .pi) < 0
        content(isBack)
            .scaleEffect(y: isBack ? -1 : 1)
            .rotation3DEffect(.degrees(angle), axis: (1, 0, 0), perspective: 0.4)
            .offset(y: -4 * flight.height * p * (1 - p))
    }
}

/// Twenty-one of them. One for each tooth.
nonisolated struct Rays: Shape {
    func path(in rect: CGRect) -> Path {
        Path { path in
            let middle = CGPoint(x: rect.midX, y: rect.midY), wide = Angle.degrees(360.0 / 42)
            for i in 0..<21 {
                path.move(to: middle)
                path.addArc(center: middle, radius: rect.width / 2, startAngle: wide * Double(i * 2), endAngle: wide * Double(i * 2 + 1), clockwise: false)
            }
        }
    }
}

/// What gets out. It goes up, and then it comes down.
struct Splash: View {
    @State private var start = Date.now

    var body: some View {
        TimelineView(.animation) { clock in
            Canvas { canvas, size in
                let t = clock.date.timeIntervalSince(start)
                for i in 0..<64 {
                    let luck = Double(i * 37 % 64) / 64, angle = Double(i) * 2.4
                    let far = 90 + (200 + 620 * luck) * (1 - exp(-2.4 * t)) / 2.4
                    let r = (1 + 4 * luck * luck) * max(0, 1 - t / 1.6)
                    let x = size.width / 2 + cos(angle) * far, y = size.height * 0.4 + sin(angle) * far + 560 * t * t
                    canvas.fill(Circle().path(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(i % 3 == 0 ? .white : Flavor.orange.color))
                }
            }
        }
        .allowsHitTesting(false)
        .ignoresSafeArea()
    }
}

#Preview {
    CashbackView()
}
${KIT}`;

export const failed = (c: CodeCtx) => String.raw`import SwiftUI

struct NotPaidView: View {
    var payee = "Café Madras"
    var amount = 240
    var balance = ${c.n("balance")}
    /// Your bank goes here.${c.v.bank === "second" ? " This one changes its mind." : ""}
    var bank: (_ attempt: Int) async -> Bool = { attempt in
        try? await Task.sleep(for: .seconds(${c.n("wait")}))
        return ${c.L(ANSWER[c.v.bank as keyof typeof ANSWER])}
    }

    enum Step { case waiting, landing, paid, failed }
    @State private var step = Step.waiting
    @State private var attempts = 0
    @State private var bounces = 0
    @State private var spin = Spin()
    /// How far it is from where it waits.
    @State private var y = 0.0
    @Namespace private var places
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var isCalm

    private let spring = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})
    private var isFlat: Bool { step == .failed }

    var body: some View {
        ZStack {
            Soda()
            flood(.lime, when: step == .paid)
            flood(.cherry, when: isFlat)
            VStack(spacing: 0) {
                cap.frame(width: 150).offset(y: y).matchedGeometryEffect(id: "cap", in: places).padding(.top, 40).padding(.bottom, 80)
                if isFlat { sorry } else { status }
                Spacer()
                if isFlat { buttons }
            }
            .padding([.horizontal, .bottom], 20)
        }
        .foregroundStyle(.white)
        .preferredColorScheme(.dark)
        .sensoryFeedback(.impact(weight: .medium), trigger: bounces)
        .sensoryFeedback(trigger: step) { _, now in
            switch now {
            case .paid: .success
            case .failed: .error
            default: nil
            }
        }
        .task(pay)
    }

    private func flood(_ flavor: Flavor, when isOn: Bool) -> some View {
        Soda(flavor: flavor)
            .mask { Crown().matchedGeometryEffect(id: "cap", in: places, isSource: false).scaleEffect(isOn || isCalm ? 10 : 0.01) }
            .opacity(isOn || !isCalm ? 1 : 0)
            .animation(isOn ? .timingCurve(0.2, 0.6, 0.35, 1, duration: 1.05) : .easeIn(duration: 0.3), value: isOn)
    }

    private var cap: some View {
        TimelineView(.animation(paused: isCalm)) { clock in
            let angle = isCalm ? 0 : spin.angle(at: clock.date)
            let isAway = cos(angle / 180 * .pi) < 0, isTick = step == .paid || (step == .landing && angle > spin.home - 180)
            Cap(isInside: isAway) {
                Image(systemName: isTick ? "checkmark" : "indianrupeesign")
                    .resizable().scaledToFit().fontWeight(.bold).scaleEffect(0.32).opacity(isAway ? 0 : 1)
            }
            .rotation3DEffect(.degrees(angle), axis: (0, 1, 0), perspective: 0.4)
        }
        // It’s lost its fizz.
        .saturation(isFlat ? 0 : 1)
        .rotation3DEffect(.degrees(isFlat ? 56 : 0), axis: (1, 0, 0), perspective: 0.4)
    }

    private var status: some View {
        VStack(spacing: 8) {
            Text(amount.rupees).font(.system(size: 56, weight: .semibold))
            Text(step == .paid ? "Paid to \(payee)" : "Paying \(payee)").opacity(0.8)
        }
    }

    /// What happened, and where your money is. In that order.
    private var sorry: some View {
        VStack(spacing: 8) {
            Text("Not paid").font(.largeTitle.weight(.semibold)).accessibilityAddTraits(.isHeader)
            Text("Your bank said no, so your \(amount.rupees) never left.").multilineTextAlignment(.center).opacity(0.8)
            HStack {
                Image(systemName: "checkmark").font(.headline)
                Text("Still in Savings")
                Spacer()
                Text(balance.rupees).fontWeight(.semibold)
            }
            .padding(20)
            .background(Color(white: 0.07), in: .rect(cornerRadius: 26))
            .padding(.top, 20)
        }
        .transition(.offset(y: 20).combined(with: .opacity))
    }

    private var buttons: some View {
        VStack(spacing: 4) {
            Button("Try again") { Task(operation: pay) }.buttonStyle(Pill())
            Button("Not now") { dismiss() }.buttonStyle(.plain).frame(minHeight: 50)
        }
        .transition(.offset(y: 30).combined(with: .opacity))
    }

    @Sendable private func pay() async {
        attempts += 1
        spin = Spin(from: .now)
        withAnimation(spring) { (step, y) = (.waiting, 0) }
        let yes = await bank(attempts)
        spin.until = .now
        if yes {
            step = .landing
            try? await Task.sleep(for: .seconds(0.3))
            withAnimation(spring) { step = .paid }
        } else {
            // It jumps, because it was hopeful. After that, there’s gravity.
            await animate(rise(46)) { y = -46 }
            await animate(fall(100)) { y = 54 }
            bounces += 1
            withAnimation(spring) { step = .failed }
            AccessibilityNotification.Announcement("Not paid. Your \(amount.rupees) never left.").post()
            await animate(rise(12)) { y = 42 }
            await animate(fall(12)) { y = 54 }
            bounces += 1
        }
    }

    /// As long as it really takes to fall that far, and speeding up the way things really do. Going up’s the same, backwards.
    private func fall(_ points: Double) -> Animation { .timingCurve(1 / 3, 0, 2 / 3, 1 / 3, duration: sqrt(2 * points / 2900)) }
    private func rise(_ points: Double) -> Animation { .timingCurve(1 / 3, 2 / 3, 2 / 3, 1, duration: sqrt(2 * points / 2900)) }

    private func animate(_ animation: Animation, _ change: () -> Void) async {
        await withCheckedContinuation { done in
            withAnimation(isCalm ? nil : animation, completionCriteria: .logicallyComplete, change) { done.resume() }
        }
    }
}

${spin(c)}

#Preview {
    NotPaidView()
}
${KIT}`;

export const glasses = (c: CodeCtx) => String.raw`import SwiftUI

struct SplitBillView: View {
    struct Guest: Identifiable {
        let name: String
        var share = 0
        /// You’ve said what they’re paying. Anybody else splits what’s left.
        var isFixed = false
        var hasPaid = false
        var id: String { name }
    }

    @State private var bill = ${c.n("bill")}
    @State private var guests = ["You", "Rhea", "Dev", "Zoya"].map { Guest(name: $0) }
    /// The glass you’ve got hold of, how full it is, and how full it was.
    @State private var held: (guest: Int, level: Double, from: Double)?
    @State private var isAsking = false
    @State private var isUp = false
    @State private var isSquare = false
    /// The two that are touching. This is the one on the left.
    @State private var clink: Int?
    @FocusState private var isTyping: Bool

    private let spring = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})

    var body: some View {
        ZStack {
            Soda()
            Soda(flavor: .lime)
                .mask { Crown().frame(width: 100, height: 100).scaleEffect(isSquare ? 16 : 0.01) }
                .animation(.timingCurve(0.2, 0.6, 0.35, 1, duration: 1.05), value: isSquare)
            VStack(spacing: 0) {
                TextField("₹0", value: $bill, format: .currency(code: "INR").precision(.fractionLength(0)))
                    .font(.system(size: 60, weight: .semibold))
                    .multilineTextAlignment(.center)
                    .keyboardType(.numberPad)
                    .focused($isTyping)
                    .disabled(isAsking)
                    .padding(.top, 40)
                Text(quip).font(.fun(38)).contentTransition(.opacity).animation(.default, value: quip)
                Spacer()
                bar
                Spacer()
                button
            }
            .padding([.horizontal, .bottom], 20)
        }
        .foregroundStyle(.white)
        .preferredColorScheme(.dark)
        .toolbar { ToolbarItem(placement: .keyboard) { Button("Done") { isTyping = false } } }
        .onChange(of: bill, initial: true) { withAnimation(spring) { even() } }
        .sensoryFeedback(.selection, trigger: guests.map(\.share))
        .sensoryFeedback(.impact(weight: .light), trigger: clink)
        .sensoryFeedback(.success, trigger: isSquare) { _, now in now }
    }

    /// It’s allowed an opinion.
    private var quip: String {
        if isSquare { return "All square" }
        if isAsking { return guests.first { !$0.hasPaid }.map { "Come on, \($0.name)" } ?? "That’s everybody" }
        guard let odd = guests.last(where: \.isFixed) else { return "Fair and square?" }
        return odd.share == 0 ? "\(odd.name)’s off the hook" : Double(odd.share) < fair * 0.6 ? "\(odd.name) only had water" : "Close enough"
    }

    private var button: some View {
        Button(isSquare ? "Cheers" : "Ask \(guests.count - 1) people for \((bill - guests[0].share).rupees)") {
            if isSquare { again() } else { ask() }
        }
        .buttonStyle(Pill())
        .opacity(isAsking && !isSquare ? 0 : 1)
    }

    private var bar: some View {
        HStack(spacing: 0) {
            ForEach(Array(guests.enumerated()), id: \.element.id) { i, guest in
                VStack(spacing: 12) {
                    Pour(level: held?.guest == i ? held!.level : level(guest.share), lime: guest.hasPaid ? 1 : 0)
                        .frame(width: 72, height: 168)
                        // It leans over to meet the one next to it, and it’s the rims that touch.
                        .rotationEffect(.degrees(clink == i ? 6 : clink == i - 1 ? -6 : 0), anchor: .bottom)
                        .offset(y: isUp ? -22 : 0)
                        .gesture(pour(i), isEnabled: !isAsking)
                    VStack(spacing: 2) {
                        Text(guest.hasPaid ? "Paid" : guest.share.rupees).fontWeight(.semibold).monospacedDigit()
                        Text(guest.name).font(.footnote).opacity(0.75)
                    }
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(guest.name)’s share")
                .accessibilityValue(guest.hasPaid ? "Paid" : guest.share.rupees)
                .accessibilityAdjustableAction { put(i, guest.share + ($0 == .increment ? 50 : -50)) }
            }
        }
    }

    // MARK: Who owes what

    private var fair: Double { Double(bill) / Double(guests.count) }
    /// The more there is in it, the harder it is to get any more in. So it never quite fills up.
    private func level(_ share: Int) -> Double { bill > 0 ? 1 - exp(-0.97 * Double(share) / fair) : 0 }
    private func worth(_ level: Double) -> Int { Int(-log(1 - level) / 0.97 * fair) }

    private func pour(_ i: Int) -> some Gesture {
        DragGesture(minimumDistance: 2)
            .onChanged { drag in
                let from = held?.from ?? level(guests[i].share)
                let to = min(max(from - drag.translation.height / 126, 0), 0.95)
                held = (i, to, from)
                put(i, (worth(to) + 25) / 50 * 50)
            }
            .onEnded { _ in withAnimation(spring) { held = nil } }
    }

    /// Whoever you’ve had a word with pays what you said. Everyone else splits what’s left, and any odd rupees are yours.
    private func put(_ i: Int, _ share: Int) {
        withAnimation(spring) {
            guests[i].isFixed = true
            if guests.allSatisfy(\.isFixed), let other = guests.indices.first(where: { $0 != i }) { guests[other].isFixed = false }
            let spoken = guests.indices.filter { $0 != i && guests[$0].isFixed }.reduce(0) { $0 + guests[$1].share }
            guests[i].share = min(max(share, 0), bill - spoken)
            divide(bill - spoken - guests[i].share)
        }
    }

    private func even() {
        for i in guests.indices { guests[i].isFixed = false }
        divide(bill)
    }

    private func divide(_ left: Int) {
        let loose = guests.indices.filter { !guests[$0].isFixed }
        for (n, i) in loose.enumerated() { guests[i].share = left / loose.count + (n < left % loose.count ? 1 : 0) }
    }

    // MARK: Asking

    private func ask() {
        isTyping = false
        Task {
            withAnimation(.easeInOut(duration: 1)) { (isAsking, guests[0].hasPaid) = (true, true) }
            for i in guests.indices.dropFirst() {
                try? await Task.sleep(for: .seconds(${c.n("wait")}))   // Your server knows when they really have.
                withAnimation(.easeInOut(duration: 1)) { guests[i].hasPaid = true }
            }
            try? await Task.sleep(for: .seconds(1))

            // That’s everybody. Up, along the line, and down.
            withAnimation(.spring(response: 0.4, dampingFraction: 0.7)) { isUp = true }
            try? await Task.sleep(for: .seconds(0.46))
            for i in 0..<guests.count - 1 {
                withAnimation(.spring(response: ${c.n("gap")}, dampingFraction: 1)) { clink = i }
                try? await Task.sleep(for: .seconds(${c.n("gap")}))
            }
            isSquare = true
            withAnimation(.spring(response: 0.5, dampingFraction: 0.4)) { clink = nil }
            withAnimation(.spring(response: 0.3, dampingFraction: 0.7).delay(0.5)) { isUp = false }
        }
    }

    private func again() {
        withAnimation(spring) {
            (isAsking, isSquare) = (false, false)
            for i in guests.indices { guests[i].hasPaid = false }
            even()
        }
    }
}

/// It doesn’t stop when you do.
struct Pour: View {
    var level: Double
    var lime: Double
    @State private var slope = 0.0
    @Environment(\.accessibilityReduceMotion) private var isCalm

    var body: some View {
        Glass(level: level, slope: slope, lime: lime)
            .onChange(of: level) { old, new in
                guard !isCalm else { return }
                withAnimation(.spring(response: 0.15, dampingFraction: 1)) { slope = min(max((new - old) * 2, -0.35), 0.35) } completion: {
                    withAnimation(.spring(response: 0.44, dampingFraction: ${c.n("slosh")})) { slope = 0 }
                }
            }
    }
}

@Animatable
struct Glass: View {
    var level: Double
    var slope: Double
    var lime: Double

    var body: some View {
        TimelineView(.animation) { clock in
            Canvas { canvas, size in
                let soda = Flavor.orange.color.mix(with: Flavor.lime.color, by: lime)
                let top = size.height - 12 - (size.height - 42) * level, tip = slope * size.width / 2
                let glass = sides(size, inset: 0.75), inside = sides(size, inset: 5)
                canvas.fill(glass, with: .color(.white.opacity(0.1)))

                var drink = Path()
                drink.move(to: CGPoint(x: 0, y: top - tip))
                drink.addLine(to: CGPoint(x: size.width, y: top + tip))
                drink.addLine(to: CGPoint(x: size.width, y: size.height))
                drink.addLine(to: CGPoint(x: 0, y: size.height))
                canvas.drawLayer { layer in
                    layer.clip(to: inside)
                    layer.clip(to: drink)
                    let colors = [soda.mix(with: .yellow, by: 0.35), soda, soda.mix(with: .black, by: 0.3)]
                    layer.fill(inside, with: .linearGradient(Gradient(colors: colors), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: size.height)))
                    for i in 0..<14 {
                        // Scattered, but the same way every time.
                        let luck = (Double(i) * 0.618).truncatingRemainder(dividingBy: 1), across = (Double(i) * 0.755).truncatingRemainder(dividingBy: 1)
                        let up = (clock.date.timeIntervalSinceReferenceDate * (0.14 + 0.1 * luck) + Double(i) * 0.57).truncatingRemainder(dividingBy: 1)
                        let r = 0.8 + 1.4 * luck, x = size.width * (0.22 + 0.56 * across), y = size.height - up * (size.height - top)
                        layer.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(.white.opacity(0.5)))
                    }
                }
                var line = Path()
                line.move(to: CGPoint(x: 0, y: top - tip))
                line.addLine(to: CGPoint(x: size.width, y: top + tip))
                canvas.drawLayer { layer in
                    layer.clip(to: inside)
                    layer.stroke(line, with: .color(.white.opacity(0.6)), lineWidth: level > 0.01 ? 2 : 0)
                }
                canvas.stroke(glass, with: .linearGradient(Gradient(colors: [.white.opacity(0.8), .white.opacity(0.25)]), startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)), lineWidth: 1.5)
                var shine = Path()
                shine.move(to: CGPoint(x: size.width * 0.17, y: 14))
                shine.addLine(to: CGPoint(x: size.width * 0.26, y: size.height - 26))
                canvas.stroke(shine, with: .color(.white.opacity(0.3)), style: StrokeStyle(lineWidth: 3, lineCap: .round))
            }
        }
    }

    private func sides(_ size: CGSize, inset: Double) -> Path {
        Path { path in
            let (w, h, taper) = (size.width, size.height, size.width * 0.13)
            path.move(to: CGPoint(x: inset, y: inset))
            path.addLine(to: CGPoint(x: w - inset, y: inset))
            path.addArc(tangent1End: CGPoint(x: w - taper - inset, y: h - inset), tangent2End: CGPoint(x: w / 2, y: h - inset), radius: 12)
            path.addArc(tangent1End: CGPoint(x: taper + inset, y: h - inset), tangent2End: CGPoint(x: inset, y: inset), radius: 12)
            path.closeSubpath()
        }
    }
}

#Preview {
    SplitBillView()
}
${KIT}`;
