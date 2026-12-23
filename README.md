# Head Clash

A pure-skill 1v1 big-head arcade soccer game inspired by **Kafa Topu 2 (Head Ball 2)** — zero superpowers, deterministic fixed-timestep physics, smart multi-bounce AI, and switchable **Cartoon** / **Hyper Real** graphics modes.

## Play Immediately (Download ZIP)
1. Click **Code → Download ZIP** and extract.
2. Run:
   - **Linux / macOS:** `./play.sh` (or `python3 -m http.server 4173 --directory dist`)
   - **Windows:** double-click `play.bat`
3. Open `http://localhost:4173` in your browser.

## Controls
- **1P vs AI:** `←`/`→` or `A`/`D` Move · `↑` or `W` Jump · `Space`/`Z`/`F` Low Kick · `Shift`/`X`/`G` High Kick
- **Local 2P:**
  - P1: `A`/`D` Move · `W` Jump · `F`/`C` Low Kick · `G`/`V` High Kick
  - P2: `←`/`→` Move · `↑` Jump · `K`/`,` Low Kick · `L`/`.` High Kick
- **Pause / Graphics Switch:** `Esc` or `P`

## Development
```bash
# With Deno 2:
deno install
deno run -A npm:vite
deno run -A npm:vite build
```

## Features
- Pure skill-based 90-second matches with **Golden Goal** on draw.
- Custom deterministic 120 Hz 2D physics (slanted goal roofs, bouncy arena walls, mild Magnus spin, crisp low skim vs. high rainbow lob kicks).
- 60 Hz multi-bounce trajectory AI (**Easy / Medium / Hard**).
- Switchable **Cartoon** and **Hyper Real** asset packs in the main menu or pause menu.
- Responsive edge-to-edge full-viewport HiDPI Canvas (no forced aspect ratio).
