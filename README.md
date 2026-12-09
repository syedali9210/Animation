# Feel

A motion and interaction playground: interactions you can touch, tune and take apart.

Each piece runs live, with its springs and timings on sliders, the code that matches, and a page on why it's tuned the way it is.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Build it

```bash
npm run build
npm start
```

## Light and dark

It follows your system until you pick one with the sun or moon button, then keeps your choice.

## The assistant

This web version leaves the assistant out. To turn it on in your own copy, add this to `.env.local`:

```bash
NEXT_PUBLIC_FEEL_AI=on
```
