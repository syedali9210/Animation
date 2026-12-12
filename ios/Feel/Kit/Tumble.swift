import SwiftUI

/// Round things that fall, roll, bump into each other and can be thrown.
@Observable
final class Tumble {
  struct Body {
    var picture: Int
    var r: CGFloat
    var x: CGFloat
    var y: CGFloat
    var vx: CGFloat = 0
    var vy: CGFloat = 0
    var angle: CGFloat = 0
    var spin: CGFloat = 0
    /// Seconds before it starts falling.
    var wait: CGFloat = 0
  }

  /// Nothing is moving, so there's nothing to draw again.
  private(set) var isAsleep = false

  @ObservationIgnored private(set) var bodies: [Body] = []
  @ObservationIgnored var size = CGSize.zero
  @ObservationIgnored var bounce: CGFloat = 0.32
  @ObservationIgnored var pull = CGVector(dx: 0, dy: 2100)
  @ObservationIgnored private var clock: Date?
  @ObservationIgnored private var quiet: CGFloat = 0
  @ObservationIgnored private var held: Int?
  @ObservationIgnored private var finger = CGPoint.zero
  @ObservationIgnored private var lastPat = Date.distantPast

  func add(_ body: Body) {
    bodies.append(body)
    wake()
  }

  /// Keeps only the newest ones.
  func keep(_ most: Int) {
    if bodies.count > most { bodies.removeFirst(bodies.count - most) }
  }

  /// Knocks everything upward, like a shelf being bumped.
  func jolt(_ speed: CGFloat) {
    guard abs(speed) > 30 else { return }
    for i in bodies.indices where bodies[i].wait <= 0 {
      let give = CGFloat.random(in: 0.7...1.1)
      bodies[i].vy -= speed * give
      bodies[i].vx += speed * .random(in: -0.12...0.12)
      bodies[i].spin += .random(in: -2...2)
    }
    wake()
  }

  // A finger

  func isOn(_ point: CGPoint) -> Bool { nearest(point) != nil }

  func grab(_ point: CGPoint) {
    if held == nil {
      held = nearest(point)
      if held != nil { Haptic.tick() }
    }
    finger = point
    wake()
  }

  func letGo() {
    if let held {
      bodies[held].vx = bodies[held].vx.clamped(to: -1600...1600)
      bodies[held].vy = bodies[held].vy.clamped(to: -1600...1600)
      bodies[held].spin = bodies[held].vx / bodies[held].r * 0.5
    }
    held = nil
  }

  private func nearest(_ point: CGPoint) -> Int? {
    bodies.indices
      .filter { hypot(bodies[$0].x - point.x, bodies[$0].y - point.y) < max(bodies[$0].r, 22) }
      .min { hypot(bodies[$0].x - point.x, bodies[$0].y - point.y) < hypot(bodies[$1].x - point.x, bodies[$1].y - point.y) }
  }

  private func wake() {
    quiet = 0
    if isAsleep {
      clock = nil
      isAsleep = false
    }
  }

  // Time passing

  func step(to now: Date) {
    let dt = min(CGFloat(now.timeIntervalSince(clock ?? now)), 1 / 30)
    clock = now
    guard dt > 0, size.width > 0 else { return }
    for _ in 0..<4 { advance(dt / 4) }

    let isStill = held == nil && bodies.allSatisfy { $0.wait <= 0 && abs($0.vx) + abs($0.vy) < 24 }
    quiet = isStill ? quiet + dt : 0
    if quiet > 0.6, !isAsleep { Task { if quiet > 0.6 { isAsleep = true } } }
  }

  private func advance(_ h: CGFloat) {
    for i in bodies.indices {
      var b = bodies[i]
      if b.wait > 0 {
        bodies[i].wait -= h
        continue
      }
      if i == held {
        b.vx = (finger.x - b.x) * 26
        b.vy = (finger.y - b.y) * 26
      } else {
        b.vx += pull.dx * h
        b.vy += pull.dy * h
      }
      b.x += b.vx * h
      b.y += b.vy * h
      b.angle += b.spin * h

      if b.y > size.height - b.r {
        b.y = size.height - b.r
        if b.vy > 260 { pat(b.vy) }
        b.vy = b.vy > 90 ? -b.vy * bounce : 0
        b.vx *= 1 - 3.2 * h
        b.spin += (b.vx / b.r - b.spin) * min(14 * h, 1)
      }
      if b.x < b.r {
        b.x = b.r
        b.vx = abs(b.vx) * bounce
      } else if b.x > size.width - b.r {
        b.x = size.width - b.r
        b.vx = -abs(b.vx) * bounce
      }
      bodies[i] = b
    }

    for _ in 0..<2 {
      for i in bodies.indices where bodies[i].wait <= 0 {
        for j in (i + 1)..<max(bodies.count, i + 1) where bodies[j].wait <= 0 { part(i, j) }
      }
    }
  }

  private func part(_ i: Int, _ j: Int) {
    let dx = bodies[j].x - bodies[i].x, dy = bodies[j].y - bodies[i].y
    let reach = bodies[i].r + bodies[j].r, square = dx * dx + dy * dy
    guard square < reach * reach, square > 0.01 else { return }
    let d = square.squareRoot(), nx = dx / d, ny = dy / d
    let overlap = (reach - d) * 0.8
    // Whatever the finger has hold of doesn't give way.
    let wi: CGFloat = i == held ? 0 : j == held ? 1 : 0.5
    let wj = 1 - wi
    bodies[i].x -= nx * overlap * wi
    bodies[i].y -= ny * overlap * wi
    bodies[j].x += nx * overlap * wj
    bodies[j].y += ny * overlap * wj

    let vx = bodies[j].vx - bodies[i].vx, vy = bodies[j].vy - bodies[i].vy
    let along = vx * nx + vy * ny
    guard along < 0 else { return }
    let push = -(1 + (along < -140 ? bounce : 0)) * along
    bodies[i].vx -= nx * push * wi
    bodies[i].vy -= ny * push * wi
    bodies[j].vx += nx * push * wj
    bodies[j].vy += ny * push * wj

    // They rub as they pass, which slows them and turns them.
    let across = -vx * ny + vy * nx
    let rub = across * 0.06
    bodies[i].vx -= ny * rub * wi
    bodies[i].vy += nx * rub * wi
    bodies[j].vx += ny * rub * wj
    bodies[j].vy -= nx * rub * wj
    bodies[i].spin += rub / bodies[i].r * 0.5
    bodies[j].spin += rub / bodies[j].r * 0.5
  }

  private func pat(_ speed: CGFloat) {
    let now = Date.now
    guard now.timeIntervalSince(lastPat) > 0.07 else { return }
    lastPat = now
    Haptic.pat(min(speed / 1400, 0.7))
  }
}

/// Draws them, and lets a finger pick one up. Everywhere else still scrolls.
struct TumbleView: View {
  let tumble: Tumble
  let pictures: [String]
  /// How wide a picture is for every point of radius.
  let spread: CGFloat
  /// The middle of the thing in its picture.
  let middle: UnitPoint
  /// Room above, for things thrown high.
  var headroom: CGFloat = 160
  @State private var isSeen = true

  var body: some View {
    TimelineView(.animation(paused: tumble.isAsleep || !isSeen)) { time in
      let now = time.date
      Canvas { context, _ in
        tumble.step(to: now)
        let drawn = pictures.map { context.resolve(Image($0)) }
        for body in tumble.bodies where body.wait <= 0 {
          var here = context
          here.translateBy(x: body.x, y: body.y + headroom)
          here.rotate(by: .radians(body.angle))
          let side = body.r * spread
          here.draw(drawn[body.picture % drawn.count], in: CGRect(x: -side * middle.x, y: -side * middle.y, width: side, height: side))
        }
      }
      .contentShape(Touchables(circles: tumble.bodies.filter { $0.wait <= 0 }.map { (CGPoint(x: $0.x, y: $0.y + headroom), max($0.r, 20)) }))
      .gesture(Grab(in: .local) { finger, _ in
        tumble.grab(CGPoint(x: finger.x, y: finger.y - headroom))
      } ended: {
        tumble.letGo()
      })
    }
    .padding(.top, -headroom)
    .onGeometryChange(for: CGSize.self) { $0.size } action: { tumble.size = $0 }
    .onScrollVisibilityChange(threshold: 0.05) { isSeen = $0 }
    .accessibilityHidden(true)
  }
}

private nonisolated struct Touchables: Shape {
  let circles: [(CGPoint, CGFloat)]

  func path(in rect: CGRect) -> Path {
    var path = Path()
    for (c, r) in circles { path.addEllipse(in: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)) }
    return path
  }
}
