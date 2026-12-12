import SwiftUI

/// Where a piece is being shown: how to leave it, and how to open it in another state.
struct Stage {
  let piece: Piece
  let state: String
  let close: () -> Void
  let open: (String) -> Void
}

/// The round button that leaves a piece. Tap to go back, hold to pick another situation.
struct BackButton: View {
  let stage: Stage
  var symbol = "arrow.left"
  /// Just the arrow, on something that's already a button's background.
  var isPlain = false

  var body: some View {
    Menu {
      Section("Show this when") {
        ForEach(stage.piece.states) { state in
          Button {
            stage.open(state.id)
          } label: {
            if state.id == stage.state {
              Label(state.name, systemImage: "checkmark")
            } else {
              Text(state.name)
            }
          }
        }
      }
    } label: {
      Image(systemName: symbol)
        .font(.system(size: 17, weight: .semibold))
        .foregroundStyle(.primary)
        .frame(width: 44, height: 44)
        .contentShape(.circle)
    } primaryAction: {
      stage.close()
    }
    .buttonStyle(.plain)
    .modifier(Glass(isOn: !isPlain))
    .accessibilityLabel("Back")
    .accessibilityHint("Hold for other situations")
  }
}

private struct Glass: ViewModifier {
  let isOn: Bool

  func body(content: Content) -> some View {
    if isOn { content.glassEffect(.regular.interactive(), in: .circle) } else { content }
  }
}

/// The situations a piece can be in, behind any button.
struct Situations<Label: View>: View {
  let stage: Stage
  @ViewBuilder let label: Label

  var body: some View {
    Menu {
      Section("Show this when") {
        ForEach(stage.piece.states) { state in
          Button {
            stage.open(state.id)
          } label: {
            if state.id == stage.state {
              SwiftUI.Label(state.name, systemImage: "checkmark")
            } else {
              Text(state.name)
            }
          }
        }
      }
    } label: {
      label
    }
    .buttonStyle(.plain)
  }
}

/// The same button, for closing something that opened over a piece.
struct RoundButton: View {
  let symbol: String
  let label: String
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Image(systemName: symbol)
        .font(.system(size: 17, weight: .semibold))
        .foregroundStyle(.primary)
        .frame(width: 44, height: 44)
        .contentShape(.circle)
    }
    .buttonStyle(.plain)
    .glassEffect(.regular.interactive(), in: .circle)
    .accessibilityLabel(label)
  }
}
