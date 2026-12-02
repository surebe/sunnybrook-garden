# Sunnybrook Garden

[![Best Gardening Game](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![Rank](https://make.fun/badge/best-gardening-game-20261201-2200/surebe/sunnybrook-garden/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![Reward](https://make.fun/badge/best-gardening-game-20261201-2200/surebe/sunnybrook-garden/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)

A complete original 2D gardening game for the [best-gardening-game-20261201-2200 bounty](https://make.fun/bounty/best-gardening-game-20261201-2200). Grow a garden through four seasons and win the Harvest Festival.

## How to play

- **Hoe (1)** — till a bed of soil.
- **Plant (2)** — sow the selected seed. **Q** cycles seeds; click a row in the Seed Shop to buy one.
- **Water (3)** — pour from the watering can (10 pours). Refill free at the pond — click it or press **R**.
- **Harvest (4)** — pick crops when they are READY. **X** sells the whole basket at market.
- **Contracts (C)** — buyers post delivery orders on the panel: fill one from your basket before its deadline for a 50% premium over market price. Click a contract row (or press **C** for the first ready one) to deliver.
- **Sleep (5 / Enter)** — end the day. Watered crops grow overnight; rain waters every bed for free.
- **Move** with WASD / arrow keys, or click a bed to work it with the current tool. **P** pauses, **M** toggles sound.
- **Energy** — every job costs a little stamina (the bar at the top of the panel). A tired gardener must sleep to restore it.

## The garden

Six crops on different schedules — fast cheap radishes (2 days), lettuce, carrots, sunflowers, tomatoes, and slow rich pumpkins (9 days). Each crop loves a season: sunflowers and tomatoes thrive in Summer, lettuce and radishes in Spring and Autumn, and nothing tender grows in Winter. Water and soil carry between days: a watered bed grows a full day overnight, a dry one only a quarter. Weeds sprout in empty beds and aphids settle on growing crops — click a bed to clear them.

**Goal:** earn 500 coins by the end of Summer (Day 56) to win the Harvest Festival.

## Play it

Serve `game/` with any static server (for example `node serve.ts`, then open http://localhost:8080) — the game runs fully offline, no network requests. The garden is one single painting: the beds, pond, greenhouse, scarecrow, fence and trees are all one painted scene, and the game is played on the painting itself — seven of its beds are real, clickable plots whose state (soil, sprouts, growing crops, ready glow) is overlaid on the painted bed, the gardener walks its path, and the seed shop / contracts / basket panel opens over the scene only when asked (I or the MENU chip). All sound is synthesized with Web Audio.

Screenshots in `screenshots/` are real renders of the game in a browser: the Summer cover garden, Spring planting, the harvest market, and a rainy Autumn day.
