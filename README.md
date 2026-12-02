# Sunnybrook Garden

![Sunnybrook Garden on make.fun](https://make.fun/badge/best-gardening-game-20261201-2200.svg)
![Rank](https://make.fun/badge/best-gardening-game-20261201-2200/surebe/sunnybrook-garden/rank.svg)
![Reward](https://make.fun/badge/best-gardening-game-20261201-2200/surebe/sunnybrook-garden/reward.svg)

Bounty: [best-gardening-game-20261201-2200](https://make.fun/bounty/best-gardening-game-20261201-2200)

## What the game is

Sunnybrook Garden is a gardening game played on one single painting: a
sunny garden with a pond, a scarecrow, a glass greenhouse and seven
wooden beds. Seven of the painting's own beds are real, clickable
plots. You till them, sow six kinds of crop, water them from the pond,
watch them grow through the seasons, harvest them into a basket and
sell the harvest at market — while delivery contracts and a daily
energy budget keep every day interesting.

The shop, contracts and basket live in a side panel that opens only
when asked (the MENU chip or the I key), so the painting stays the
whole screen the rest of the time — the garden you play on is the
garden in the picture, beds, pond, scarecrow, greenhouse and all.

## How to play

The loop is: **till → plant → water → harvest → sell.**

- Tools: **1** Hoe, **2** Plant, **3** Water, **4** Harvest, **5** Sleep.
  Click a bed to use the selected tool on it, or click a tool chip.
- **Q** cycles the selected seed; click a shop row in the panel to
  select and buy one seed of that crop.
- **X** sells the whole harvest basket. **C** delivers the first ready
  delivery contract (or click its row in the panel).
- **R** refills the watering can at the pond (clicking the pond works
  too). The can holds 10 pours.
- **Enter** sleeps: crops grow overnight — a full step when watered,
  a quarter step when dry — and the morning summary reports the night.
- **I** opens and closes the shop panel; **M** toggles sound; **P**
  pauses. Move the gardener with WASD or the arrow keys.
- **Goal: earn 500 coins before the end of Day 56** (the end of
  Summer) and win the Harvest Festival.
- Every action costs energy; sleeping restores it. Weeds sprout in
  empty beds and aphids land on growing crops — click the bed to
  clear either.
- Four seasons of 28 days each change what thrives: radish, lettuce
  and carrot love Spring and Autumn, sunflower, tomato and pumpkin
  love Summer, and some crops cannot grow in Winter at all. Rain
  waters every bed for free.

## Run locally

```sh
node serve.ts
```

then open http://localhost:8080. To build the make.fun dossier:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/sunnybrook-out node main.ts
```

## Tech note

Plain ES modules with no dependencies and no build step: the game is
a handful of small files under `game/src/` (config, state, world,
input, render, audio, shots, main) drawn on a 2D canvas, with all
sound synthesized through WebAudio. The world runs on a deterministic
seeded RNG (mulberry32), so a given seed always grows the same garden.
