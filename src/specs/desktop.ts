import { dedent } from "./code";
import { damping, num, response, springLines } from "./helpers";
import type { Spec } from "./types";

/*
 * Things for a bigger screen. Same light, same jokes, and a mouse instead of a thumb.
 */

export const drop: Spec = {
  id: "drop",
  name: "Drop files",
  shelf: "Desktop",
  tagline: "A tank that fills up with your files",
  params: [
    num("used", "In the tank", [0, 9.5, 0.1], { tuned: 6.4, villain: 6.4, unit: "GB", role: "amount", note: "What was in there already. Fill it up and see what won’t go in." }),
    num("speed", "Seconds a gigabyte", [0.4, 4, 0.1], { tuned: 1.3, villain: 4, unit: "s", role: "duration", note: "Just long enough to watch one go down. A real one takes as long as it takes." }),
    num("splash", "Splash", [0, 2, 0.05], { tuned: 1, villain: 0, role: "amount", note: "How hard it lands. It’s the only thing that tells you you’ve let go." }),
    num("calm", "Calms down", [0.3, 8, 0.1], { tuned: 1.5, villain: 8, role: "amount", note: "How quickly the waves give up. It’s soda, not custard, so not very." }),
    response({ tuned: 0.9, villain: 0.2, note: "How the level goes up. Slowly, because there’s a lot of it." }),
    damping({ tuned: 0.62, villain: 1.2, note: "It slops past where it’s going and comes back. Anything in a tank would." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Level" },
  line: {},
  code: { react: () => dedent(``) },
  explainer: {
    what: "Drop one in and it splashes, then bobs about while it uploads. It gets heavier as it goes, and once it’s all there, it sinks. The level’s gone up by exactly how big it was. And if it won’t fit, the tank spits it out.",
    villain: "Badly tuned, it doesn’t splash. A file lands like a spoon in custard and nothing moves. Some time later there’s a different number at the top, and you’re supposed to have noticed.",
    why: [
      { title: "Will it fit?", body: "That’s the question, and most uploaders answer it after you’ve waited. Storage is a tank: there’s only so much room, and some of it’s gone. Draw it that way, and you can see the answer before you let go." },
      { title: "It comes up to meet you", body: "Hold a file over the tank and the soda rises to reach for it. Nobody needs a dotted line and a cloud with an arrow in it when the thing’s already got its arms out." },
      { title: "Low means nearly done", body: "Each file’s got a percentage, but you can tell from across the room. One riding high has only just started. One that’s up to its neck is nearly there. And when it goes under, it’s in, so you knew before you’d read a word." },
      { title: "No is an answer too", body: "Twelve gigabytes won’t go into two. So it doesn’t pretend to try. It bobs once, the whole window goes cherry, and the file’s thrown back to exactly where you got it, with the two numbers that explain why. You’re back where you started, and you laughed." },
    ],
    beats: [
      { at: "Pick one up", what: "It comes off the desk a little, and leans the way you’re going.", how: "8% bigger · lift 0.26, 0.72 · lean 0.34, 0.6" },
      { at: "Bring it over", what: "The soda comes up underneath it.", how: "58 pt · spring 0.4, 0.8" },
      { at: "Let go", what: "It falls, and it keeps whatever sideways you gave it. So you can throw it in.", how: "1,900 pt/s²" },
      { at: "It lands", what: "Down where it hit, up on either side, out to the walls and back again.", how: "57 springs in a row · up to 620 pt/s · 30 drops" },
      { at: "0.3 s later", what: "It’s uploading. The more of it there is in there, the lower it floats.", how: "from 40% under to 84%" },
      { at: "It’s all there", what: "Too heavy to float now, so down it goes, and up comes the level.", how: "23 pt a gigabyte · spring 0.9, 0.62" },
      { at: "They’re all in", what: "Lime, from wherever the last one went under, until the whole screen’s lime.", how: "1.15 s · 1 − (1 − t)^2.4" },
      { at: "Or it’s too big", what: "One bob to think about it. Then cherry, and it’s thrown back where it came from.", how: "0.42 s · 210 pt up · 0.95 s, once round" },
      { at: "Undo", what: "They jump back out, one after another, the way they went in.", how: "0.14 s apart · 130 pt up · 0.8 s" },
    ],
    how: "The top of the soda is fifty-seven springs in a row, each pulled about by the ones on either side. Push one down, and the push runs along the row, hits the wall and comes back. That’s all a wave is. Files float because the code works out how much of each one’s under, and pushes up by that much, which is all Archimedes did. The light and the bubbles are a shader, and the files are plain buttons, so you can get to them with Tab.",
    behind: "Every upload box is the same box: a dotted line, with a cloud in it. So I ignored the box and wrote down what you’d want to know. Will it fit, how’s it going, and is it done? Then I looked for something that could answer all three without any writing, and it turned out to be a bath. It takes your own files too. Drag one in off your desktop. It won’t go anywhere, but it will float.",
  },
  rules: ["fast", "spring", "interrupt", "reduced"],
  checks: [
    { rule: "fast", key: "splash", ok: (v) => v.splash >= 0.35, say: (v) => `With the splash at ${v.splash}, you let go and nothing tells you it landed.` },
    { rule: "spring", key: "calm", ok: (v) => v.calm <= 4, say: (v) => `Waves give up at ${v.calm}. That isn’t soda any more, it’s custard.` },
    { rule: "spring", key: "damping", ok: (v) => v.damping <= 0.95, say: () => "The level goes up like a lift. It’s a liquid, so let it slop a bit: try 0.62." },
    { rule: "fast", key: "speed", ok: (v) => v.speed <= 2.6, say: (v) => `${v.speed} s a gigabyte is a long time to watch something bob.` },
  ],
  tryIt: ["splash", "calm"],
};

export const command: Spec = {
  id: "command",
  name: "Command menu",
  shelf: "Desktop",
  tagline: "See what it does before you do it",
  params: [
    num("wait", "Shows you after", [0, 1, 0.05], { tuned: 0.05, villain: 0.6, unit: "s", role: "duration", note: "Just long enough that holding the arrow key down doesn’t flash everything at you." }),
    { key: "enter", label: "Animates in", type: "toggle", tuned: false, villain: true, note: "It doesn’t. You’ll open it a hundred times today, so it’s simply there. Only putting it away moves." },
    response({ tuned: 0.14, villain: 0.9, note: "How quickly it goes away, and how it comes in, if it comes in at all. Hardly any time either way." }),
    damping({ tuned: 1, villain: 0.4, note: "No bounce. You pressed a key, you didn’t throw anything." }),
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Putting it away" },
  line: springLines("react"),
  code: {
    react: (c) => dedent(`
      import { useEffect, useId, useState, type KeyboardEvent } from "react";
      import { AnimatePresence, motion } from "motion/react";

      interface Command {
        id: string;
        name: string;
        run(): void;
        /** Show it, without doing it. What comes back stops showing it. */
        preview(): () => void;
      }
      interface Props { commands: Command[]; ask(text: string): void }

      export function CommandMenu(props: Props) {
        const [isOpen, setOpen] = useState(false);

        useEffect(() => {
          const onKey = (e: globalThis.KeyboardEvent) => {
            if (e.key !== "k" || !(e.metaKey || e.ctrlKey)) return;
            e.preventDefault();
            setOpen((was) => !was);
          };
          window.addEventListener("keydown", onKey);
          return () => window.removeEventListener("keydown", onKey);
        }, []);

        return <AnimatePresence>{isOpen && <Menu {...props} close={() => setOpen(false)} />}</AnimatePresence>;
      }

      function Menu({ commands, ask, close }: Props & { close(): void }) {
        const [query, setQuery] = useState("");
        const [row, setRow] = useState(0);
        const [hasChosen, setChosen] = useState(false);
        const id = useId();

        const typed = query.trim().toLowerCase();
        const found = commands.filter((c) => c.name.toLowerCase().includes(typed));
        const current = found[row];

        // Whatever you’re on, show it. Leaving it, or leaving the menu, puts it back.
        useEffect(() => {
          if (!hasChosen || !current) return;
          let stop: (() => void) | undefined;
          const timer = setTimeout(() => (stop = current.preview()), ${c.n("wait")} * 1000);
          return () => {
            clearTimeout(timer);
            stop?.();
          };
        }, [current, hasChosen]);

        const pick = (i: number) => {
          setRow(i);
          setChosen(true);
        };
        const keep = (command?: Command) => {
          close();
          if (command) command.run();
          else if (typed) ask(query.trim());
        };
        const onKeyDown = (e: KeyboardEvent) => {
          const does = {
            ArrowDown: () => pick((row + 1) % Math.max(1, found.length)),
            ArrowUp: () => pick((row - 1 + found.length) % Math.max(1, found.length)),
            Enter: () => keep(current),
            Escape: close,
          }[e.key];
          if (!does) return;
          e.preventDefault();
          does();
        };

        return (
          <motion.div
            role="dialog"
            aria-label="Command menu"
            className="menu"
            // You open it a hundred times a day, so it’s simply there. Only putting it away moves,
            // and on a spring, so pressing ⌘K again halfway catches it.
            initial={false}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: ${c.k()}, damping: ${c.c()} }}
          >
            <input
              autoFocus
              role="combobox"
              aria-label="Do, find or ask"
              aria-expanded
              aria-controls={id}
              aria-activedescendant={current && id + current.id}
              placeholder="Do, find or ask…"
              value={query}
              onKeyDown={onKeyDown}
              onChange={(e) => {
                setQuery(e.target.value);
                pick(0);
              }}
            />
            <ul id={id} role="listbox">
              {found.map((command, i) => (
                <li
                  key={command.id}
                  id={id + command.id}
                  role="option"
                  aria-selected={i === row}
                  // A mouse that’s only sitting there doesn’t count.
                  onPointerMove={(e) => (e.movementX || e.movementY) && pick(i)}
                  onClick={() => keep(command)}
                >
                  {command.name}
                </li>
              ))}
              {!found.length && <li role="option" aria-selected onClick={() => keep()}>Ask for “{query.trim()}”</li>}
            </ul>
          </motion.div>
        );
      }
    `),
  },
  explainer: {
    what: "Press ⌘K and go down the list. Whatever you’re on, the editor’s already showing you: the captions are on, the picture’s black and white, the playhead’s at that shot. Return keeps it. Escape puts it all back.",
    villain: "Badly tuned, it waits before it shows you anything, and the menu bounces on its way in. By the time you can see what something does, you’re three rows past it.",
    why: [
      { title: "See it, then pick it", body: "“Warm it up” could mean anything. VS Code worked this out for its themes: go down the list, and the whole window changes as you do. It’s even more use on a video, where the answer’s always “let me see”." },
      { title: "It opens over the chat", body: "Most of these open in the middle. In a video editor, the middle is the video. The chat is the one part you aren’t looking at, so it goes there, and nothing you need is covered up." },
      { title: "One box for three things", body: "Do something, find something or ask for something, and you don’t have to say which. Type “sun”, and it finds the shots with one in. Type something it doesn’t know, and that goes to the Director. It never comes back with nothing." },
      { title: "The list stays still", body: "You’ll open this a hundred times a day. The rows don’t slide, and the highlight doesn’t chase you. The cursor’s in the box before you can even see the box." },
    ],
    beats: [
      { at: "⌘K", what: "The menu opens with the cursor in it, and the video stops where it is.", how: "no animation · there on the next frame" },
      { at: "↓", what: "The editor changes to show you that one, with a dotted edge on anything that isn’t real yet.", how: "after 0.05 s · spring 0.24, 1" },
      { at: "Find a shot", what: "The playhead goes there, and it plays.", how: "no animation" },
      { at: "Type a title", what: "It’s on the video while you type it.", how: "no delay" },
      { at: "Return", what: "The dotted edge turns solid. You’ve got five seconds to undo it.", how: "spring 0.28, 1 · up 8 pt" },
      { at: "Escape", what: "Everything goes back, and so does the playhead. The menu fades as it goes.", how: "spring 0.14, 1" },
    ],
    how: "Everything it can do is a number between 0 and 1, and the editor draws whatever those say. Being on a row turns one up. Leaving turns it down again. All Return does is write down which ones to leave on, so showing you something and doing it are the same piece of code. Search looks at what’s in the shots, and at what was said in them.",
    behind: "Cardboard adds something most weeks, and the more there is, the harder it gets to find. A menu like this is the usual answer. I wanted to see if it could tell you what things do as well as where they are. Searching footage is on their list of hard problems, so that’s in the same box.",
  },
  rules: ["fast", "no-bounce", "interrupt", "reduced"],
  checks: [
    { rule: "interrupt", key: "wait", ok: (v) => v.wait <= 0.2, say: (v) => `It waits ${v.wait} s before it shows you anything. You’ll have moved on.` },
    { rule: "fast", key: "enter", ok: (v) => !v.enter, say: () => "It animates in. You’ll open it a hundred times today, and every one of them waits." },
    { rule: "fast", key: "response", ok: (v) => v.response <= 0.3, say: (v) => `It takes ${v.response} s to get out of the way.` },
    { rule: "no-bounce", key: "damping", ok: (v) => v.damping >= 0.8, say: () => "It bounces. You pressed a key, you didn’t throw anything." },
  ],
  tryIt: ["wait", "enter"],
};
