import { dedent } from "./code";
import { damping, num, response, springLines } from "./helpers";
import type { Spec } from "./types";

/*
 * Made for Cardboard, in Cardboard's editor. It's about the one thing on its timeline you can't see into.
 */

export const waveform: Spec = {
  id: "waveform",
  name: "Motion waveform",
  shelf: "Editor",
  tagline: "See the movement inside a graphic, and put it on the beat",
  params: [
    {
      key: "case", label: "Edge cases", type: "select", tuned: "usual", villain: "usual",
      note: "What it does when things aren’t the way they were drawn.",
      options: [
        { value: "usual", label: "A normal day" },
        { value: "silent", label: "There’s no song yet" },
        { value: "drift", label: "The background never stops" },
        { value: "hurry", label: "There’s no time to read it" },
        { value: "redo", label: "The Director changes it after you" },
        { value: "guest", label: "Someone else is editing" },
        { value: "making", label: "It’s still being made" },
      ],
    },
    { key: "pauses", label: "Only pauses stretch", type: "toggle", tuned: true, villain: false, note: "Make the clip longer and the moves keep their speed. Switch it off to see what most editors do." },
    num("snap", "Snaps from", [0, 40, 1], { tuned: 9, villain: 30, unit: "px", role: "distance", note: "How close to a beat before it pulls you in. Any further and you can’t put something between two beats on purpose." }),
    response({ tuned: 0.28, villain: 0.9, note: "How quickly a move gets to where it’s going. You’ll do this twenty times in a row, so it’s quick." }),
    damping({ tuned: 1, villain: 0.4, note: "No bounce. You’re placing these to a thirtieth of a second, and you can’t see which one if it’s wobbling." }),
    num("stagger", "One after another", [0, 0.3, 0.01], { tuned: 0.03, villain: 0.2, unit: "s", role: "stagger", note: "When they all go to the beat at once. A small gap, so you can see there were five of them." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Landing on a beat" },
  line: springLines("react"),
  code: {
    react: (c) => dedent(`
      import { useEffect, useRef, type PointerEvent } from "react";
      import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";

      /** A graphic is a function of time: ask for a moment, and it draws it. */
      type Draw = (g: OffscreenCanvasRenderingContext2D, time: number) => void;
      /** A run of change: when it starts, how much changes each frame, and how far in it’s fastest. */
      export interface Move { start: number; levels: number[]; hit: number }

      const FPS = 30, PX_PER_SEC = 48, HEIGHT = 78;
      const spring = { type: "spring", stiffness: ${c.k()}, damping: ${c.c()} } as const;
      const secs = (move: Move) => move.levels.length / FPS;

      /** Draw it small, a frame at a time, and see how much of the picture changes. */
      export function findMoves(draw: Draw, length: number) {
        const g = new OffscreenCanvas(96, 54).getContext("2d", { willReadFrequently: true })!;
        const frame = (f: number) => {
          g.clearRect(0, 0, 96, 54);
          draw(g, f / FPS);
          return g.getImageData(0, 0, 96, 54).data;
        };
        let last = frame(0);
        const change = Array.from({ length: Math.floor(length * FPS) }, (_, f) => {
          const next = frame(f + 1);
          const total = next.reduce((sum, v, i) => sum + Math.abs(v - last[i]), 0);
          last = next;
          return total;
        });
        // Whatever never stops is the background, so it doesn’t count.
        const floor = change.toSorted((a, b) => a - b)[Math.floor(change.length / 5)];
        const most = Math.max(...change) - floor || 1;

        const moves: Move[] = [];
        let still = 0;
        change.forEach((n, f) => {
          const loud = (n - floor) / most, move = moves.at(-1);
          if (loud < 0.02) return void still++;
          // A curve brings up the quiet ones. It’s how a song is drawn, too.
          const level = loud ** 0.34;
          if (move && still < 4) move.levels.push(...Array<number>(still).fill(0), level);
          else moves.push({ start: f / FPS, levels: [level], hit: 0 });
          still = 0;
        });
        for (const m of moves) m.hit = m.levels.indexOf(Math.max(...m.levels)) / FPS;
        return moves;
      }

      /** What time to ask the graphic for, now that its moves have moved. Each keeps its speed, and it waits in between. */
      export function remap(time: number, moves: Move[], starts: number[]) {
        const i = starts.findLastIndex((start) => start <= time);
        return i < 0 ? 0 : moves[i].start + Math.min(time - starts[i], secs(moves[i]));
      }

      ${c.v.pauses ? "/** Make it longer, and only the pauses grow. */" : "/** Make it longer, and every move slows down to fill it. */"}
      export function stretch(moves: Move[], starts: number[], from: number, to: number) {
        const moving = ${c.L(c.v.pauses ? "moves.reduce((sum, m) => sum + secs(m), 0)" : "0")};
        const k = (to - moving) / (from - moving);
        let before = 0;
        return starts.map((start, i) => {
          const at = before + (start - before) * k;
          before += ${c.L(c.v.pauses ? "secs(moves[i])" : "0")};
          return at;
        });
      }

      export function MotionWaveform({ moves, starts, length, beats, onPlace, onLook }: {
        moves: Move[];
        starts: number[];
        length: number;
        /** There aren’t any until there’s a song. */
        beats: number[];
        onPlace: (i: number, start: number) => void;
        /** Show this frame, for as long as something’s being dragged. */
        onLook: (time: number | null) => void;
      }) {
        return (
          <div style={{ position: "relative", width: length * PX_PER_SEC, height: HEIGHT }}>
            {moves.map((move, i) => (
              <Bump
                key={i}
                move={move}
                start={starts[i]}
                // It uses up the pauses either side of it, so nothing else has to shift.
                min={i > 0 ? starts[i - 1] + secs(moves[i - 1]) : 0}
                max={(starts[i + 1] ?? length) - secs(move)}
                beats={beats}
                delay={i * ${c.n("stagger")}}
                onPlace={(start) => onPlace(i, start)}
                onLook={onLook}
              />
            ))}
          </div>
        );
      }

      function Bump({ move, start, min, max, beats, delay, onPlace, onLook }: {
        move: Move; start: number; min: number; max: number; beats: number[]; delay: number;
        onPlace: (start: number) => void;
        onLook: (time: number | null) => void;
      }) {
        const x = useMotionValue(start * PX_PER_SEC);
        const isReduced = useReducedMotion();
        const held = useRef<{ from: number; at: number } | null>(null);
        const go = (to: number, wait = 0) => animate(x, to * PX_PER_SEC, isReduced ? { duration: 0 } : { ...spring, delay: wait });
        useEffect(() => void go(start, delay), [start]);

        const inside = (t: number) => Math.min(max, Math.max(min, t));
        const drag = (e: PointerEvent) => {
          if (!held.current) return;
          const want = start + (e.clientX - held.current.from) / PX_PER_SEC, can = inside(want);
          // Its fastest moment is the one you notice, so that’s the one that lands.
          const hit = can + move.hit;
          const [beat = hit] = beats.toSorted((a, b) => Math.abs(a - hit) - Math.abs(b - hit));
          const snaps = !e.metaKey && Math.abs(beat - hit) * PX_PER_SEC < ${c.n("snap")};
          held.current.at = snaps ? inside(beat - move.hit) : can;
          // Out of room? It gives a little.
          x.set((held.current.at + (want - can) * 0.1) * PX_PER_SEC);
          onLook(beat);
        };
        const letGo = (isKept: boolean) => {
          if (!held.current) return;
          const { at } = held.current;
          held.current = null;
          onLook(null);
          go(isKept ? at : start);
          if (isKept) onPlace(at);
        };

        const edge = (way: number) => move.levels.map((n, f) => \`\${(f / FPS) * PX_PER_SEC} \${HEIGHT / 2 + way * (1 + n * 18)}\`);
        return (
          <motion.svg
            role="slider"
            tabIndex={0}
            aria-label="Move"
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={start}
            width={secs(move) * PX_PER_SEC}
            height={HEIGHT}
            style={{ x, position: "absolute", overflow: "visible", cursor: "grab", touchAction: "none" }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              held.current = { from: e.clientX, at: start };
            }}
            onPointerMove={drag}
            onPointerUp={() => letGo(true)}
            onPointerCancel={() => letGo(false)}
            onKeyDown={(e) => {
              const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
              if (way) onPlace(inside(start + way / FPS));
              if (e.key === "Escape") letGo(false);
            }}
          >
            <path d={\`M\${edge(-1).join("L")}L\${edge(1).reverse().join("L")}Z\`} fill="#f4a6b6" />
          </motion.svg>
        );
      }
    `),
  },
  explainer: {
    what: "A motion graphic turns up on the timeline as one blank bar. This draws what’s moving inside it, the same way a song is drawn: fat where something moves, thin where it’s still. Now you can see each move, and drag it to the beat.",
    villain: "Here the badly tuned one is what you’re used to. Stretch the clip, and every move in it slows down. Moves jump to beats you weren’t aiming at, and bounce when they get there, so for half a second you can’t tell which frame they’re on.",
    why: [
      { title: "It looks like the song", body: "If you cut to music, you do it by eye. You find the tall bit of the song and put the cut there. A motion graphic doesn’t have a tall bit. You play it, stop, guess, and ask the Director to shift it a little. Drawn the same way as the song, it’s a job you already know: put this bump over that one." },
      { title: "Only the pauses stretch", body: "Make a title longer in most editors, and its slide-in gets slower too. But nobody makes a title longer to slow it down. They want more time to read it. So every move keeps the speed it was made at, and the still bits take up the rest." },
      { title: "Moving one leaves the others alone", body: "A move takes its time from the pause beside it. The pause before gets longer, the pause after gets shorter, and nothing else shifts. If the rest shuffled along, fixing one move would undo the last one you fixed." },
      { title: "The picture follows your hand", body: "While you drag, the preview waits on the beat you’re heading for, and the move runs back and forth through it. Let go, and it plays the second on either side. You don’t have to let go, press play and find out you missed." },
      { title: "Its fastest moment is what lands", body: "A move lasts most of a second, so which part of it goes on the beat? Not the start, because nobody notices the start. What you notice is the moment it’s going fastest, so that’s the part that lines up." },
      { title: "The line comes up from the song", body: "When a move catches a beat, a green line grows out of the song and up to the move. The move could have just lit up. But it’s the song that’s pulling it, so that’s where the line comes from, and you can look down it to see which beat you’re on." },
      { title: "It’s shut until you need it", body: "A timeline’s busy enough already. So a graphic is still the thin bar it’s always been, until you click it. It opens, the song moves down to make room, and when you’re done it shuts again." },
      { title: "It doesn’t bounce", body: "A little bounce would feel nice for a day. But you’re placing things to a thirtieth of a second, and while it’s wobbling you can’t see where it is. It goes to its frame and stops." },
    ],
    cases: [
      { id: "silent", title: "There’s no song yet", body: "Plenty of people pick the music last. So there are no beats to see, no dots, and no button that needs them, and a move only sticks to the playhead. Add a song and the rest turns up." },
      { id: "drift", title: "The background never stops", body: "If something’s always moving, the whole clip is loud and all you’d see is a slab. So whatever never stops is taken out, and left as a faint band behind the moves. There’s a switch if you want it back." },
      { id: "hurry", title: "There’s no time to read it", body: "Put two moves too close together and the words between them flash by. The gap turns amber and tells you how long people get. It lets you, because you might mean it, and one click gives the words their time back." },
      { id: "redo", title: "The Director changes it after you", body: "You’ve put three moves where you want them, and then you ask for something new. Anything you placed gets a pin, and the Director has to work around it. Otherwise one small request could cost you the last ten minutes." },
      { id: "guest", title: "Someone else is editing", body: "Only one person at a time can edit a Cardboard project. You can still play it, look around and watch what they’re moving. If you try to move something yourself, it gives a little and tells you whose turn it is." },
      { id: "making", title: "It’s still being made", body: "The Director can take a few minutes. Each move turns up as soon as it’s done, so you can be placing the first while it’s working on the last." },
    ],
    alsoCases: "And the small ones. Esc puts a move back where you picked it up. Hold ⌘ and it stops snapping. Type something that isn’t a time, and the old time comes back. Two moves can’t have the same beat, so the second one gets the next. Make the film longer than its song, and the part with no music is marked.",
    beats: [
      { at: "Click the clip", what: "It opens, and the moves draw themselves in from the left.", how: "34 px to 78 · spring 0.34, 1 · then 0.07 s apart" },
      { at: "Pick one up", what: "The beats appear behind it, and the preview goes to the nearest one.", how: "spring 0.22, 1" },
      { at: "Near a beat", what: "It’s pulled the rest of the way.", how: "inside 9 px · spring 0.11, 1" },
      { at: "On the beat", what: "A line grows up out of the song to meet it.", how: "spring 0.2, 1" },
      { at: "No more room", what: "It gives a little, and goes back when you let go.", how: "rubber band · spring 0.28, 1" },
      { at: "Let go", what: "It plays across the move once, and stops.", how: "from 0.75 s before to 0.7 s after" },
      { at: "All on the beat", what: "Each one goes to the beat it’s nearest, first to last.", how: "0.03 s apart · spring 0.28, 1" },
      { at: "Drag the end", what: "The pauses grow. The moves don’t.", how: "no delay" },
    ],
    how: "In Cardboard a motion graphic is a function: give it a time, and it gives you a picture. So you don’t need keyframes to know what’s moving. Ask it for two frames in a row and see how much changed, and do that all the way along. Every run of change is a move. Moving one only changes what time the graphic gets asked for, so nothing has to be made again and there’s nothing to wait for.",
    behind: "My portfolio film came back from the Director as one graphic, 41 seconds long. On the timeline that’s a pink bar with a song under it. You can see every beat in the song and nothing at all in the bar, so to bring one thing in a little earlier you’d have to ask for it, wait, and check. I wanted to just move it.",
  },
  rules: ["fast", "spring", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "no-bounce", key: "damping", ok: (v) => v.damping >= 0.85, say: (v) => `Damping is ${v.damping}, so a move swings past its beat before it settles. You can’t tell which frame it’s on.` },
    { rule: "spring", key: "response", ok: (v) => v.response <= 0.5, say: (v) => `A move takes ${v.response} s to land. You’ll have picked up the next one by then.` },
    { rule: "interrupt", key: "snap", ok: (v) => v.snap <= 16, say: (v) => `It snaps from ${v.snap} px away, and beats are 24 px apart. There’s no way to put something between two.` },
    { rule: "fast", key: "stagger", ok: (v) => v.stagger <= 0.06, say: (v) => `${v.stagger} s between moves means ${(v.stagger * 4).toFixed(1)} s before the last one sets off.` },
  ],
  tryIt: ["snap", "pauses"],
};
