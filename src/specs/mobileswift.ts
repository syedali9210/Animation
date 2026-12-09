import type { CodeCtx } from "./types";

/*
 * The phone screens again, in SwiftUI. Each one's a whole file: paste it into Xcode, and the preview's at the bottom.
 * String.raw, because Swift's as fond of a backslash as JavaScript is.
 */

export const voice = (c: CodeCtx) => String.raw`
import AVFoundation
import SwiftUI

struct Voice: Identifiable {
    let id: UUID
    let url: URL
    let seconds: Double
    let levels: [Double]
}

struct VoiceChat: View {
    @State private var recorder = Recorder()
    @State private var messages: [Voice] = []
    @State private var next = UUID()
    @Namespace private var space

    var body: some View {
        ScrollView {
            VStack(alignment: .trailing, spacing: 6) {
                ForEach(messages) { VoiceBubble(message: $0, space: space) }
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(12)
        }
        .defaultScrollAnchor(.bottom)
        .background(Color(.systemGroupedBackground))
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VoiceBar(recorder: recorder, id: next, space: space, send: send)
        }
    }

    private func send() {
        guard let said = recorder.stop() else { return }
        // The button takes its name with it, so SwiftUI knows the play button’s the same button.
        withAnimation(.spring(response: ${c.n("response", { mul: 1.15 })}, dampingFraction: 0.9)) {
            messages.append(Voice(id: next, url: said.url, seconds: said.seconds, levels: said.levels))
            next = UUID()
        }
    }
}

/// Hold to talk, let go to send. Slide left to throw it away, or up to let go of it.
struct VoiceBar: View {
    enum Phase { case idle, holding, locked }

    let recorder: Recorder
    let id: UUID
    let space: Namespace.ID
    let send: () -> Void

    @State private var phase = Phase.idle
    /// What it was doing when your finger went down.
    @State private var began: Phase?
    @State private var pull = CGSize.zero
    @State private var text = ""
    @State private var isTipShown = false

    private let grow = ${c.n("grow")}
    private let bin: CGFloat = ${c.n("pull")}
    private let lock: CGFloat = 92

    private var pulled: Double { min(1, -pull.width / bin) }

    var body: some View {
        HStack(spacing: 10) {
            if phase != .idle {
                Button("Delete it", systemImage: "trash", role: .destructive, action: cancel)
                    .labelStyle(.iconOnly)
                    .frame(width: 44, height: 44)
                    .opacity(phase == .locked ? 1 : pulled)
            }
            field
            button
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(.background)
        .animation(.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")}), value: phase)
        .animation(.spring(response: 0.34, dampingFraction: 0.86), value: pull == .zero)
        .sensoryFeedback(.impact, trigger: phase)
        .popover(isPresented: $isTipShown) {
            Text("Hold to record, let go to send")
                .padding(12)
                .presentationCompactAdaptation(.popover)
        }
    }

    private var field: some View {
        HStack(spacing: 12) {
            if phase == .idle {
                TextField("Message", text: $text)
            } else {
                Circle().fill(.red).frame(width: 10, height: 10)
                Text(Duration.seconds(recorder.seconds), format: .time(pattern: .minuteSecond)).monospacedDigit()
                if phase == .locked {
                    Bars(levels: recorder.levels.suffix(24)).frame(maxWidth: .infinity, alignment: .trailing).clipped()
                } else {
                    Label("Slide to cancel", systemImage: "chevron.left")
                        .foregroundStyle(.secondary)
                        .fixedSize()
                        .offset(x: pull.width * 0.4)
                        .opacity(1 - pulled * 2.5)
                }
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, 16)
        .frame(height: 40)
        .background(Color(.secondarySystemBackground), in: .capsule)
    }

    private var button: some View {
        let size = 40 * (phase == .holding ? grow * (1 - pulled * 0.36) : 1)
        return Image(systemName: phase == .locked ? "arrow.up" : "mic.fill")
            .contentTransition(.symbolEffect(.replace))
            .font(.title3.weight(.semibold))
            .foregroundStyle(.white)
            .frame(width: 40, height: 40)
            .background {
                Circle()
                    .fill(.blue)
                    // Filling up with red, rather than turning it: halfway from blue to red is purple.
                    .overlay { Circle().fill(.red).scaleEffect(max(0, pulled * 1.33 - 0.33)) }
                    .matchedGeometryEffect(id: id, in: space)
                    .frame(width: size, height: size)
                    .background {
                        Circle()
                            .fill(.blue.opacity(0.16))
                            .scaleEffect(phase == .holding ? 1.15 + (recorder.levels.last ?? 0) * 0.35 : 0)
                            .animation(.easeOut(duration: 0.12), value: recorder.levels.count)
                    }
                    .id(id)
                    .transition(.asymmetric(insertion: .scale.animation(.spring(response: 0.34, dampingFraction: 0.78).delay(0.18)), removal: .identity))
            }
            .offset(pull)
            .gesture(hold)
            .zIndex(1)
            .accessibilityLabel(phase == .idle ? "Record a voice message" : "Send")
            .accessibilityAddTraits(.isButton)
            // Not everybody can hold a button. From VoiceOver it locks itself on.
            .accessibilityAction {
                if phase == .idle {
                    recorder.start()
                    phase = .locked
                } else {
                    finish()
                }
            }
    }

    private var hold: some Gesture {
        DragGesture(minimumDistance: 0)
            .onChanged { drag in
                if began == nil {
                    began = phase
                    if phase == .idle {
                        recorder.start()
                        phase = .holding
                    }
                }
                guard phase == .holding else { return }
                // One way or the other. Nobody means both.
                let x = min(0, drag.translation.width), y = min(0, drag.translation.height)
                pull = x < y ? CGSize(width: x, height: 0) : CGSize(width: 0, height: y)
                if -pull.width >= bin {
                    cancel()
                } else if -pull.height >= lock {
                    pull = .zero
                    phase = .locked
                }
            }
            .onEnded { _ in
                defer { began = nil }
                if began == .locked || (phase == .holding && recorder.seconds > 0.45) {
                    finish()
                } else if phase == .holding {
                    cancel()
                    isTipShown = true
                }
            }
    }

    private func finish() {
        send()
        (phase, pull) = (.idle, .zero)
    }

    private func cancel() {
        _ = recorder.stop()
        (phase, pull) = (.idle, .zero)
    }
}

struct VoiceBubble: View {
    let message: Voice
    let space: Namespace.ID

    @State private var player = Player()

    var body: some View {
        HStack(spacing: 10) {
            Button(player.isPlaying ? "Pause" : "Play", systemImage: player.isPlaying ? "pause.fill" : "play.fill") { player.toggle(message.url) }
                .labelStyle(.iconOnly)
                .contentTransition(.symbolEffect(.replace))
                .foregroundStyle(.white)
                .frame(width: 40, height: 40)
                .background { Circle().fill(.blue).matchedGeometryEffect(id: message.id, in: space) }
            Bars(levels: message.levels.squeezed(to: 30), played: player.progress)
                .contentShape(.rect)
                .gesture(DragGesture(minimumDistance: 0).onChanged { player.seek(to: $0.location.x / 148, in: message.url) })
                .accessibilityRepresentation {
                    Slider(value: Binding { player.progress } set: { player.seek(to: $0, in: message.url) })
                }
            Text(Duration.seconds(message.seconds), format: .time(pattern: .minuteSecond))
                .font(.footnote.monospacedDigit())
                .foregroundStyle(.secondary)
        }
        .padding(10)
        .background(.blue.opacity(0.16), in: .rect(cornerRadius: 20))
    }
}

/// What it sounded like. Blue’s what you’ve heard.
struct Bars: View {
    var levels: [Double]
    var played = 0.0

    init(levels: some Sequence<Double>, played: Double = 0) {
        self.levels = Array(levels)
        self.played = played
    }

    var body: some View {
        HStack(spacing: 2) {
            ForEach(levels.indices, id: \.self) { i in
                Capsule()
                    .fill(Double(i) < played * Double(levels.count) ? Color.blue : .secondary.opacity(0.45))
                    .frame(width: 3, height: 4 + levels[i] * 22)
            }
        }
        .frame(height: 36)
    }
}

extension [Double] {
    /// The same thing, in this many bars, with the loudest one full height.
    func squeezed(to n: Int) -> [Double] {
        guard !isEmpty else { return Array(repeating: 0.04, count: n) }
        let bars = (0..<n).map { i in
            let part = self[(i * count / n)..<Swift.max(i * count / n + 1, (i + 1) * count / n)]
            return part.reduce(0, +) / Double(part.count)
        }
        let top = Swift.max(0.1, bars.max() ?? 1)
        return bars.map { $0 / top }
    }
}

/// The microphone. It asks the first time you hold the button, and not before.
@Observable @MainActor
final class Recorder {
    private(set) var seconds = 0.0
    private(set) var levels: [Double] = []
    private var audio: AVAudioRecorder?
    private var listening: Task<Void, Never>?

    func start() {
        (seconds, levels) = (0, [])
        listening = Task {
            guard await AVAudioApplication.requestRecordPermission(), !Task.isCancelled else { return }
            try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, options: .defaultToSpeaker)
            try? AVAudioSession.sharedInstance().setActive(true)
            let url = URL.temporaryDirectory.appending(path: "\(UUID()).m4a")
            audio = try? AVAudioRecorder(url: url, settings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44_100, AVNumberOfChannelsKey: 1])
            audio?.isMeteringEnabled = true
            audio?.record()
            while !Task.isCancelled, let audio {
                audio.updateMeters()
                seconds = audio.currentTime
                levels.append(max(0.04, 1 + Double(audio.averagePower(forChannel: 0)) / 50))
                try? await Task.sleep(for: .seconds(1 / 24.0))
            }
        }
    }

    func stop() -> (url: URL, seconds: Double, levels: [Double])? {
        listening?.cancel()
        audio?.stop()
        defer { audio = nil }
        return audio.map { ($0.url, seconds, levels) }
    }
}

@Observable @MainActor
final class Player {
    private(set) var isPlaying = false
    private(set) var progress = 0.0
    private var audio: AVAudioPlayer?
    private var watching: Task<Void, Never>?

    func toggle(_ url: URL) {
        if isPlaying {
            audio?.pause()
            isPlaying = false
            return
        }
        guard let audio = load(url) else { return }
        isPlaying = audio.play()
        watching?.cancel()
        watching = Task {
            while isPlaying, !Task.isCancelled {
                progress = audio.currentTime / audio.duration
                if !audio.isPlaying { (isPlaying, progress) = (false, 0) }
                try? await Task.sleep(for: .seconds(1 / 60.0))
            }
        }
    }

    func seek(to place: Double, in url: URL) {
        guard let audio = load(url) else { return }
        progress = min(max(place, 0), 1)
        audio.currentTime = progress * audio.duration
    }

    private func load(_ url: URL) -> AVAudioPlayer? {
        if audio == nil { audio = try? AVAudioPlayer(contentsOf: url) }
        return audio
    }
}

#Preview {
    VoiceChat()
}
`.trim();

export const signIn = (c: CodeCtx) => String.raw`
import SwiftUI

struct SignIn: View {
    enum Phase: Equatable { case typing, checking, wrong(left: Int), tooOld, locked(until: Date), done }
    enum Route { case text, whatsApp }

    let phone: String
    /// Both of these are your server.
    let check: @MainActor (String) async -> Phase
    let send: @MainActor (Route) async -> Void

    @State private var code = ""
    @State private var phase = Phase.typing
    @State private var sent = Date.now
    /// It all came at once, off the top of the keyboard.
    @State private var isFilling = false
    /// Green, and then round.
    @State private var isRound = false
    @State private var shakes = 0
    @FocusState private var isFocused: Bool
    @Namespace private var space
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let spring = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})
    private let gap = ${c.n("gap")}
    private let shake = ${c.n("rattle")}

    private var isDone: Bool { phase == .done }
    private var isWrong: Bool {
        switch phase {
        case .wrong, .locked: true
        default: false
        }
    }

    var body: some View {
        VStack(alignment: isDone ? .center : .leading, spacing: 12) {
            if !isDone {
                Text("Enter your code").font(.largeTitle.bold())
                Text("We texted it to \(phone)").foregroundStyle(.secondary)
            }
            boxes.padding(.vertical, 8)
            status.font(.subheadline)
            Spacer()
        }
        .padding(20)
        .animation(spring, value: phase)
        .sensoryFeedback(.success, trigger: isDone) { _, done in done }
        .sensoryFeedback(.error, trigger: shakes)
        .onAppear { isFocused = true }
    }

    private var boxes: some View {
        let far = reduceMotion ? 0 : shake
        return ZStack {
            HStack(spacing: isDone ? 0 : 7) {
                ForEach(0..<6, id: \.self, content: box)
            }
            .opacity(isDone ? 0 : 1)
            RoundedRectangle(cornerRadius: isRound ? 38 : 14)
                .fill(.green)
                .frame(maxWidth: isRound ? 76 : .infinity)
                .frame(height: isRound ? 76 : 58)
                .overlay {
                    Tick()
                        .trim(to: isRound ? 1 : 0)
                        .stroke(.white, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
                        .frame(width: 30, height: 22)
                }
                .opacity(isDone ? 1 : 0)
        }
        .frame(maxWidth: .infinity)
        .keyframeAnimator(initialValue: 0.0, trigger: shakes) { [far] row, x in
            row.offset(x: x * far)
        } keyframes: { _ in
            KeyframeTrack {
                CubicKeyframe(10, duration: 0.05)
                CubicKeyframe(-8, duration: 0.08)
                CubicKeyframe(5, duration: 0.08)
                CubicKeyframe(-2, duration: 0.08)
                CubicKeyframe(0, duration: 0.08)
            }
        }
        .accessibilityHidden(true)
        // This is the real one. The boxes are only drawn.
        .overlay {
            TextField("Six-digit code", text: $code)
                .keyboardType(.numberPad)
                .textContentType(.oneTimeCode)
                .foregroundStyle(.clear)
                .tint(.clear)
                .frame(maxHeight: .infinity)
                .contentShape(.rect)
                .focused($isFocused)
                .disabled(isDone || phase == .checking)
                .onChange(of: code, typed)
        }
    }

    private func box(_ i: Int) -> some View {
        let figure = code.dropFirst(i).first
        return RoundedRectangle(cornerRadius: 14)
            .fill(isWrong ? AnyShapeStyle(.red.opacity(0.1)) : AnyShapeStyle(.fill.tertiary))
            .overlay {
                // A light, going along.
                RoundedRectangle(cornerRadius: 14)
                    .fill(.tint.opacity(phase == .checking ? 0.22 : 0))
                    .animation(phase == .checking ? .easeInOut(duration: 0.45).repeatForever().delay(Double(i) * 0.09) : spring, value: phase)
            }
            .overlay {
                if i == min(code.count, 5), isFocused, phase != .checking, !isWrong {
                    RoundedRectangle(cornerRadius: 14)
                        .strokeBorder(.tint, lineWidth: 2)
                        .matchedGeometryEffect(id: "ring", in: space)
                }
            }
            .overlay {
                if let figure {
                    Text(String(figure))
                        .font(.title.weight(.semibold).monospacedDigit())
                        .foregroundStyle(isWrong ? .red : .primary)
                        .transition(.asymmetric(insertion: arriving, removal: .opacity))
                }
            }
            .frame(height: 58)
            .animation(spring.delay(isFilling ? Double(i) * gap : 0), value: code)
    }

    private var arriving: AnyTransition {
        guard !reduceMotion else { return .opacity }
        return .offset(y: isFilling ? 260 : 7).combined(with: .scale(scale: isFilling ? 0.62 : 0.9)).combined(with: .opacity)
    }

    @ViewBuilder private var status: some View {
        switch phase {
        case .typing:
            Resend(sent: sent) { route in
                sent = .now
                code = ""
                Task { await send(route) }
            }
        case .checking:
            Text("Checking…").foregroundStyle(.secondary)
        case .wrong(let left):
            Label("That code isn’t right. ^[\(left) try](inflect: true) left.", systemImage: "exclamationmark.circle").foregroundStyle(.red)
        case .tooOld:
            Text("That code ran out, so here’s a new one.").foregroundStyle(.secondary)
        case .locked(let until):
            Label("Too many tries. New code in \(until, style: .timer)", systemImage: "exclamationmark.circle").foregroundStyle(.red)
        case .done:
            VStack(spacing: 4) {
                Text("You’re signed in").font(.title2.bold())
                Text("as \(phone)").foregroundStyle(.secondary)
            }
        }
    }

    private func typed(old: String, new: String) {
        let figures = String(new.filter(\.isNumber).prefix(6))
        guard figures == new else { return code = figures }
        isFilling = new.count - old.count > 1
        guard !new.isEmpty else { return }
        phase = .typing
        if new.count == 6 { Task { await submit() } }
    }

    private func submit() async {
        phase = .checking
        phase = await check(code)
        switch phase {
        case .done:
            isFocused = false
            try? await Task.sleep(for: .seconds(0.26))
            withAnimation(spring) { isRound = true }
        case .wrong, .locked:
            shakes += 1
            try? await Task.sleep(for: .seconds(0.75))
            code = ""
        case .tooOld:
            // You got it right, so it isn’t a mistake. It doesn’t go red.
            code = ""
            sent = .now
            await send(.text)
        default:
            break
        }
    }
}

/// You can’t ask again straight away. When you can, there are two ways to.
struct Resend: View {
    let sent: Date
    let send: (SignIn.Route) -> Void

    var body: some View {
        let ready = sent.addingTimeInterval(30)
        TimelineView(.periodic(from: sent, by: 1)) { now in
            if now.date < ready {
                Text("Didn’t get it? Try again in \(ready, style: .timer)").foregroundStyle(.secondary)
            } else {
                HStack {
                    Button("Text me again") { send(.text) }
                    Button("Send it on WhatsApp") { send(.whatsApp) }
                }
                .buttonStyle(.bordered)
                .buttonBorderShape(.capsule)
            }
        }
    }
}

struct Tick: Shape {
    func path(in rect: CGRect) -> Path {
        Path { p in
            p.move(to: CGPoint(x: 0, y: rect.height * 0.55))
            p.addLine(to: CGPoint(x: rect.width * 0.36, y: rect.height))
            p.addLine(to: CGPoint(x: rect.width, y: 0))
        }
    }
}

#Preview {
    SignIn(phone: "+91 98765 43210") { code in
        try? await Task.sleep(for: .seconds(0.8))
        return code == "482913" ? .done : .wrong(left: 2)
    } send: { _ in }
}
`.trim();

export const addToCart = (c: CodeCtx) => String.raw`
import SwiftUI

struct Good: Identifiable, Equatable {
    /// The name of its picture, too.
    let id: String
    let name: String
    let unit: String
    var price: Int
    /// How many you can have. It’s ten, unless the shop hasn’t got ten.
    var stock = 10
}

struct Line: Identifiable, Equatable {
    var good: Good
    var count = 1
    var oldPrice: Int?
    /// You took it out. It’ll wait a few seconds, in case you didn’t mean to.
    var isOut = false

    var id: String { good.id }
    var isGone: Bool { good.stock == 0 }
    var cost: Int { isOut || isGone ? 0 : count * good.price }
}

struct Shop: View {
    enum Answer {
        case ordered(by: Date)
        /// Something costs more now, or it’s gone. That isn’t what you said yes to.
        case changed([Good])
    }
    enum Phase: Equatable { case shopping, sending, waiting, ordered(by: Date) }

    let goods: [Good]
    let freeAt: Int
    let fee: Int
    /// Your server. It gets the same ID however many times it’s asked, so you can’t order twice.
    let place: @MainActor (UUID, [Line]) async throws -> Answer

    @State private var lines: [Line] = []
    @State private var phase = Phase.shopping
    @State private var isOpen = false
    @State private var opened = Date.distantPast
    @State private var pull: CGFloat = 0
    @State private var order: Task<Void, Never>?
    @Namespace private var space
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let spring = Animation.spring(response: ${c.n("response")}, dampingFraction: ${c.n("damping")})
    private let flight = ${c.n("flight")}
    private let arc: CGFloat = ${c.n("hop")}

    private var price: IntegerFormatStyle<Int>.Currency { .currency(code: "INR").precision(.fractionLength(0)) }
    private var sum: Int { lines.map(\.cost).reduce(0, +) }
    private var short: Int { max(0, freeAt - sum) }
    private var total: Int { sum == 0 || short == 0 ? sum : sum + fee }
    private var isOrdered: Bool { if case .ordered = phase { true } else { false } }

    var body: some View {
        ZStack(alignment: .bottom) {
            shelf
            if isOpen {
                Color.black.opacity(0.42)
                    .ignoresSafeArea()
                    .onTapGesture { show(false) }
                    .transition(.opacity)
                list
                    .offset(y: max(0, pull))
                    .gesture(pulling)
                    .transition(reduceMotion ? .opacity : .move(edge: .bottom))
            }
            if !lines.isEmpty || isOrdered {
                bar.transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(spring, value: phase)
        .sensoryFeedback(.success, trigger: isOrdered) { _, done in done }
        .sensoryFeedback(.impact, trigger: lines.count)
    }

    // MARK: The shelf

    private var shelf: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(spacing: 12), GridItem()], spacing: 20) {
                ForEach(goods) { good in
                    let line = lines.first { $0.id == good.id }
                    VStack(alignment: .leading, spacing: 2) {
                        picture(good)
                            .padding(8)
                            .overlay {
                                // This one goes. The one underneath stays on the shelf.
                                if line == nil { picture(good).padding(8).matchedGeometryEffect(id: good.id, in: space) }
                            }
                            .background(.fill.quaternary, in: .rect(cornerRadius: 18))
                            .overlay(alignment: .bottomTrailing) {
                                Adder(count: line?.count ?? 0, most: good.stock) { change(good, by: $0) }
                                    .padding(8)
                            }
                        Text(good.name).fontWeight(.medium).padding(.top, 5)
                        HStack {
                            Text(good.price, format: price).bold()
                            Text(good.unit).foregroundStyle(.secondary)
                        }
                    }
                    .font(.subheadline)
                }
            }
            .padding(16)
        }
        .contentMargins(.bottom, 90)
    }

    private func picture(_ good: Good) -> some View {
        Image(good.id).resizable().scaledToFit().accessibilityHidden(true)
    }

    private func change(_ good: Good, by much: Int) {
        guard phase == .shopping || isOrdered else { return }
        if isOrdered { finish() }
        guard let i = lines.firstIndex(where: { $0.id == good.id }) else {
            // It’s thrown, so it gets faster and faster. Only the first one goes.
            return withAnimation(reduceMotion ? nil : .timingCurve(0.3, 0, 0.9, 0.7, duration: flight)) { lines.append(Line(good: good)) }
        }
        withAnimation(spring) {
            if lines[i].count + much > 0 {
                lines[i].count += much
            } else if isOpen {
                lines[i].isOut = true
            } else {
                drop(good.id)
            }
        }
    }

    private func drop(_ id: String) {
        lines.removeAll { $0.id == id }
        if lines.isEmpty { isOpen = false }
    }

    // MARK: The cart

    private var list: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Your cart").font(.title2.bold())
                Spacer()
                Button("Close", systemImage: "xmark.circle.fill") { show(false) }
                    .labelStyle(.iconOnly)
                    .font(.title2)
                    .symbolRenderingMode(.hierarchical)
                    .foregroundStyle(.secondary)
            }
            .frame(height: 72)
            ForEach($lines) { $line in
                row($line)
            }
            Divider()
            HStack {
                Text("Delivery")
                if short > 0 { Text("\(short, format: price) more and it’s free").font(.footnote).foregroundStyle(.secondary) }
                Spacer()
                Text(short > 0 ? fee.formatted(price) : "Free").bold().foregroundStyle(short > 0 ? Color.primary : .green)
            }
            .font(.subheadline)
            .frame(height: 44)
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 74)
        .background {
            UnevenRoundedRectangle(topLeadingRadius: 32, topTrailingRadius: 32).fill(.background).ignoresSafeArea()
        }
    }

    private func row(_ line: Binding<Line>) -> some View {
        let it = line.wrappedValue
        return HStack(spacing: 12) {
            picture(it.good)
                .matchedGeometryEffect(id: it.id, in: space)
                .frame(width: 48, height: 48)
                .opacity(it.cost == 0 ? 0.35 : 1)
                .background(.fill.quaternary, in: .rect(cornerRadius: 14))
            VStack(alignment: .leading) {
                Text(it.good.name).fontWeight(.medium)
                status(it).font(.footnote)
            }
            Spacer()
            if it.isOut {
                Button("Undo") { withAnimation(spring) { line.wrappedValue.isOut = false } }.buttonStyle(.bordered)
            } else if it.isGone {
                Button("Remove") { withAnimation(spring) { drop(it.id) } }.buttonStyle(.bordered)
            } else {
                Button("One less", systemImage: "minus") { change(it.good, by: -1) }
                TextField("How many", value: many(line), format: .number)
                    .keyboardType(.numberPad)
                    .multilineTextAlignment(.center)
                    .frame(width: 32)
                Button("One more", systemImage: "plus") { change(it.good, by: 1) }
                    .disabled(it.count >= it.good.stock)
                Text(it.cost, format: price)
                    .bold()
                    .contentTransition(.numericText(value: Double(it.cost)))
                    .frame(width: 64, alignment: .trailing)
            }
        }
        .labelStyle(.iconOnly)
        .buttonBorderShape(.capsule)
        .frame(height: 68)
        // Undo cancels this.
        .task(id: it.isOut) {
            guard it.isOut, (try? await Task.sleep(for: .seconds(4.5))) != nil else { return }
            withAnimation(spring) { drop(it.id) }
        }
    }

    /// Type 500 and you’ll get as many as there are.
    private func many(_ line: Binding<Line>) -> Binding<Int> {
        Binding { line.wrappedValue.count } set: { many in
            line.wrappedValue.count = min(max(many, 1), line.wrappedValue.good.stock)
            line.wrappedValue.isOut = many == 0
        }
    }

    private func status(_ line: Line) -> some View {
        if line.isOut { return Text("Taken out").foregroundStyle(.secondary) }
        if line.isGone { return Text("Sold out").foregroundStyle(.red) }
        if let old = line.oldPrice { return Text("Was \(old, format: price) each").foregroundStyle(.orange) }
        if line.count == line.good.stock, line.good.stock < 10 { return Text("Only \(line.good.stock) left").foregroundStyle(.orange) }
        return Text(line.good.unit).foregroundStyle(.secondary)
    }

    // MARK: The bar

    /// It opens the cart, places the order, and says when it’s coming. It doesn’t move.
    private var bar: some View {
        Button(action: act) {
            HStack(spacing: 12) {
                if isOrdered {
                    Image(systemName: "checkmark.circle.fill").font(.largeTitle).symbolRenderingMode(.hierarchical)
                } else if !isOpen {
                    HStack(spacing: -18) {
                        ForEach(lines) { line in
                            picture(line.good)
                                .matchedGeometryEffect(id: line.id, in: space)
                                .padding(3)
                                .frame(width: 38, height: 38)
                                .background(.white, in: .circle)
                                .modifier(Thrown(arc: reduceMotion ? 0 : arc, time: flight))
                        }
                    }
                }
                VStack(alignment: .leading) {
                    Text(title).font(.headline)
                    Text(note).font(.footnote)
                }
                .contentTransition(.opacity)
                Spacer()
                if isOrdered {
                    Text("Done").fontWeight(.semibold)
                } else {
                    Text(total, format: price).font(.headline.monospacedDigit()).contentTransition(.numericText(value: Double(total)))
                }
            }
            .padding(.horizontal, 14)
            .frame(height: 62)
            .background {
                Capsule().fill(tint.mix(with: .black, by: 0.28))
                // How close you are to free delivery.
                Rectangle().fill(tint).scaleEffect(x: isOpen || isOrdered ? 1 : min(1, CGFloat(sum) / CGFloat(max(freeAt, 1))), anchor: .leading)
            }
            .clipShape(.capsule)
        }
        .buttonStyle(.plain)
        .foregroundStyle(.white)
        .highPriorityGesture(pulling)
        .animation(spring, value: lines)
        .padding(.horizontal, 16)
        .padding(.bottom, 4)
    }

    private var tint: Color { isOrdered ? .green : phase == .waiting ? .gray : .blue }

    private var title: String {
        switch phase {
        case .shopping: isOpen ? "Place order" : "View cart"
        case .sending: "Placing your order"
        case .waiting: "Waiting for signal"
        case .ordered: "Ordered"
        }
    }

    private var note: String {
        switch phase {
        case .shopping where isOpen:
            let more = lines.map { $0.count * max(0, $0.good.price - ($0.oldPrice ?? $0.good.price)) }.reduce(0, +)
            return more > 0 ? "\(more.formatted(price)) more than before" : "Pay at the door"
        case .shopping: return short > 0 ? "\(short.formatted(price)) more for free delivery" : "Free delivery"
        case .sending: return "Pay at the door"
        case .waiting: return "Tap to cancel"
        case .ordered(let by): return "Here by \(by.formatted(date: .omitted, time: .shortened))"
        }
    }

    private var pulling: some Gesture {
        DragGesture(minimumDistance: 8)
            .onChanged { pull = isOpen ? $0.translation.height : 0 }
            .onEnded { drag in
                // Where it would have ended up, not where you let go.
                let far = drag.predictedEndTranslation.height
                if abs(far) > 120 { show(far < 0) }
                withAnimation(spring) { pull = 0 }
            }
    }

    private func show(_ on: Bool) {
        guard phase == .shopping, on != isOpen else { return }
        opened = .now
        withAnimation(spring) {
            isOpen = on
            if !on { lines.removeAll(where: \.isOut) }
        }
    }

    private func act() {
        switch phase {
        case .ordered: withAnimation(spring) { finish() }
        case .waiting: order?.cancel(); phase = .shopping
        case .sending: break
        case .shopping where !isOpen: show(true)
        // The button’s where the bar was. This is the second half of a double tap.
        case .shopping where Date.now < opened + 0.45: break
        case .shopping: order = Task { await send() }
        }
    }

    private func finish() {
        lines = []
        phase = .shopping
    }

    private func send() async {
        let id = UUID()
        lines.removeAll(where: \.isOut)
        phase = .sending
        while !Task.isCancelled {
            do {
                switch try await place(id, lines) {
                case .ordered(let by):
                    withAnimation(spring) { isOpen = false }
                    phase = .ordered(by: by)
                case .changed(let now):
                    for good in now { update(good) }
                    phase = .shopping
                }
                return
            } catch is URLError {
                // No signal. It’ll go when there is.
                phase = .waiting
                try? await Task.sleep(for: .seconds(2))
            } catch {
                return phase = .shopping
            }
        }
    }

    private func update(_ good: Good) {
        guard let i = lines.firstIndex(where: { $0.id == good.id }) else { return }
        withAnimation(spring) {
            if good.price > lines[i].good.price { lines[i].oldPrice = lines[i].good.price }
            lines[i].good = good
            lines[i].count = min(lines[i].count, max(1, good.stock))
        }
    }
}

/// A plus, until you press it. It opens to the left, so the plus stays under your thumb.
struct Adder: View {
    let count: Int
    let most: Int
    let change: (Int) -> Void

    @State private var shakes = 0

    var body: some View {
        HStack(spacing: 0) {
            if count > 0 {
                Button("One less", systemImage: "minus") { change(-1) }.frame(width: 36, height: 36)
                Text(count, format: .number)
                    .font(.callout.weight(.semibold).monospacedDigit())
                    .contentTransition(.numericText(value: Double(count)))
                    .frame(width: 40)
            }
            Button("One more", systemImage: "plus") {
                if count < most { change(1) } else { shakes += 1 }
            }
            .frame(width: 36, height: 36)
            .opacity(count < most ? 1 : 0.45)
        }
        .labelStyle(.iconOnly)
        .fontWeight(.bold)
        .buttonStyle(.plain)
        .foregroundStyle(count > 0 ? Color.white : .blue)
        .background(count > 0 ? Color.blue : .white, in: .capsule)
        .shadow(color: .black.opacity(0.12), radius: 4, y: 2)
        .keyframeAnimator(initialValue: 0.0, trigger: shakes) { view, x in
            view.offset(x: x)
        } keyframes: { _ in
            KeyframeTrack {
                CubicKeyframe(4, duration: 0.05)
                CubicKeyframe(-3, duration: 0.07)
                CubicKeyframe(0, duration: 0.07)
            }
        }
        .sensoryFeedback(.error, trigger: shakes)
    }
}

/// Up a bit on the way down, the way it would if you threw it.
struct Thrown: ViewModifier {
    let arc: CGFloat
    let time: Double
    @State private var isThrown = false

    func body(content: Content) -> some View {
        content
            .keyframeAnimator(initialValue: 0.0, trigger: isThrown) { [arc] view, up in
                view.offset(y: -up * arc)
            } keyframes: { _ in
                KeyframeTrack {
                    CubicKeyframe(1, duration: time * 0.5)
                    CubicKeyframe(0, duration: time * 0.5)
                }
            }
            .onAppear { isThrown = true }
    }
}

#Preview {
    Shop(goods: [
        Good(id: "avocados", name: "Avocados", unit: "2 pieces", price: 129),
        Good(id: "oranges", name: "Oranges", unit: "4 pieces", price: 89),
        Good(id: "eggs", name: "Brown eggs", unit: "6 pack", price: 75),
        Good(id: "blueberries", name: "Blueberries", unit: "125 g", price: 179, stock: 2),
    ], freeAt: ${c.n("free")}, fee: 25) { _, _ in
        try await Task.sleep(for: .seconds(1))
        return .ordered(by: .now + 8 * 60)
    }
}
`.trim();
