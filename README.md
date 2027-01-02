<p align="center">
  <img src="docs/images/deskfit-hero.jpg" alt="Deskfit showing a 180 by 80 cm gaming desk in 3D with a curved monitor on an arm, a PC case, speakers and a lamp. The verdict reads: It fits." width="100%">
</p>

# Deskfit

**Deskfit is a 3D web app that tells you whether a desk setup fits before you buy it.**

Choose a desk, add your monitors, PC case and accessories at their real size, and move them around. Deskfit checks the layout as you go. When something is too big, it shows where, by how much, and what you could change.

<p align="center">
  <img src="docs/images/deskfit-compare.jpg" alt="Two 27 inch monitors extend 116 mm past each side of a 100 by 60 cm desk. The same monitors fit on a 160 by 80 cm desk." width="100%">
</p>

## What you can do

- **Start from a real size.** Seven desk sizes, including corner desks, or your own dimensions.
- **Add your gear.** Monitors, monitor arms, PC cases, keyboards, mice, desk mats, speakers, lamps and controller stands, all adjustable.
- **Arrange it in 3D.** Drag, rotate and duplicate objects with the mouse or the keyboard.
- **See what doesn't fit.** Deskfit measures anything that extends past the desk or overlaps, and checks that the desk is deep enough.
- **Fix it in one click.** Each suggested change is checked first, so it never causes a new problem.
- **Keep your work.** Setups are saved in your browser and can be exported to a file. Undo and redo cover every change.

There is no account, and your setup stays on your computer.

## Status

Deskfit is in development and is not online yet. It targets desktop browsers, and its interface is in English. The 3D models are simple placeholders with accurate dimensions. Detailed models, colours, materials and lighting come after the first version.

## Run it locally

You need [Node.js](https://nodejs.org) 24.15 or later in the 24.x line, pnpm 10 and Git LFS.

```sh
npm i -g pnpm@10.34.7
git lfs install
pnpm install
pnpm dev
```

Then open http://localhost:5173.

## Development

Deskfit is built with React, TypeScript, three.js (React Three Fiber) and Vite.

| Command                               | What it does                                                                                  |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pnpm dev`                            | Starts the development server                                                                 |
| `pnpm test`                           | Runs the unit tests. `pnpm test:cov` adds coverage                                            |
| `pnpm check`                          | Runs formatting, lint, types, unit tests with coverage, the build and the bundle size check   |
| `pnpm build`                          | Builds for production in `dist/`                                                              |
| `pnpm build:e2e` then `pnpm test:e2e` | Runs the browser tests. The first time, run `pnpm exec playwright install chromium`           |
| `pnpm check:assets`                   | Fails on files over 1 MiB that are not in Git LFS                                             |
| `pnpm audit --audit-level high`       | Checks the dependencies for known vulnerabilities                                             |

- Copy `.env.example` to `.env` for local settings. It is never committed.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org).
- Property tests use a fixed seed. Try other inputs with `FC_SEED=<32-bit integer> pnpm test`.
- `pnpm-workspace.yaml` lists the packages allowed to run install scripts and makes new releases wait three days.

The [vision](docs/vision.md), [backlog](docs/backlog.md) and [architecture](docs/architecture/index.md) are written in French. To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Licence

Copyright © 2026 Carol MBONZIMA. All rights reserved. The code is public to read, but you need written permission to use, copy or modify it. See [LICENSE](LICENSE). Third-party components keep their own licences.
