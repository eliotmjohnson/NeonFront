# Plan: a neural "plays like Eliot" bot

Status: **steps 1–4 built (Dec 20, 2026).** The neural net replaced the Trained tier's small softmax models; the habit
stats stayed as the human-limits layer. Waiting on real recordings of Eliot's play. Section 4 (RL) not started.

What was built, and how it differs from the sketch below:
- `src/07n_neural.js`: 76-number observation, 10 Hz recorder (IndexedDB), export, model loading, JS inference.
  Trained bots use the net for movement in fights, stance, sprint, aim-down-sights and push-vs-hold after losing sight.
  Aim, reaction, accuracy, trigger bursts, movement tech and objective play stay hand-written.
- `ml/train.py`: model ~51k parameters (enemy encoder 32, MLP 128, GRU 64; raise `--hidden` once there are many hours).
  Trains and exports in one script. Keeps the old model unless the new one is at least as good on held-out matches.
- Fallback: the brain takes over when the situation is unlike the recordings (average input far outside the training
  range) or the movement choice is close to random.
- Copycat guard: own stance / ADS / sprint / velocity inputs are scrambled on 30% of training frames. Without it the net
  learned "keep doing what I'm doing" and drifted (found by `tests/trained.py`).
- Look and fire are recorded and learned but not used in game yet.

## Goal

Bots that play like Eliot: same movement, peeking, firing and stance habits. The method is
imitation learning ("behaviour cloning"): record the situation he was in and what he did, then
learn "in a situation like this, Eliot does that." It's the same idea as Tesla's end-to-end FSD,
which learns from human driving instead of hand-written rules, but for an FPS. Bots pick actions
**in his proportions** (sampling), not always the single most likely one, so they don't feel robotic.

It is a bigger version of the current **Trained** tier (`src/07t_trained.js`). That tier uses a few
hand-picked features and small softmax models per decision (lost-sight push/hold/back, fight
movement, ADS, stance, sprint) plus habit stats (reaction, accuracy, trigger bursts, reload
point, heatmap, hill rotation). The neural version learns his actual controls from a full snapshot.

## Architecture

```
TRAINING (between sessions)
  Your matches --> Recorder --> Trainer (Python/PyTorch on the Mac) --> Model file

IN THE GAME (about 10 times a second per bot)
  Observation --> Neural net --> Human limits --> Bot actions
  (legal info)   (small + memory) (reaction, aim caps)    ^
                                                          |
                                Current brain (paths, objective, fallback)
```

### 1. Recorder (in game, JavaScript)
- About 10 snapshots a second while Eliot plays (not while spectating). It extends the existing recorder in `07t_trained.js`.
- **Observation, legal info only**: what a bot could know, never true enemy positions. That includes his
  health, ammo, stance, velocity and ADS state; up to N visible enemies as relative position,
  velocity, facing and estimated health; sounds and minimap pings; teammates; 12–16 short wall-distance
  rays around him (cover geometry); objective info (the hill and how long until it rotates); last known
  enemy positions; the time since he last had contact.
- **Action**: his controls at that moment: move direction (8 directions + none), sprint, stance, look delta
  (yaw/pitch, as discrete bins), fire, ADS, reload, grenade.
- Saved as compact numbers. Export the file from Settings, like the current training export.

### 2. Trainer (Python on the Mac)
- PyTorch, running on the Mac GPU through Apple's Metal (MPS) backend.
- **Model**: per-entity encoder for the enemies (set/attention pooling), plus a small MLP, plus a GRU memory
  (about 128 units), plus one output head per action group. Roughly 100–300k parameters.
- **Loss**: cross-entropy per head, checked against held-out matches (not just held-out frames).
- **Data needed**: about 5–10 hours of his play for decent results, 20+ hours to really feel like him.
- **Output**: weights file (compact JSON/binary, or ONNX).

### 3. Runtime (in the game)
- Run the net with **hand-written JS math**: about 150 lines, no library, which keeps the game a single file.
  (ONNX Runtime Web or TensorFlow.js would also work, but they add a dependency.)
- Each bot calls it about 10 times a second; well under 1 ms per bot.
- **Human limits layer (keep it hand-written)**: reaction time, turn speed, aim error and the
  accuracy matching from the Trained tier. This stops the net from becoming an aimbot.
- **Current brain stays underneath**: pathfinding, objective play (Hardpoint), the legal knowledge
  system (TEAM_INTEL / canSee). It takes over when the net is unsure, or the situation looks unlike
  anything in his recordings (out-of-distribution). This works around the "copied bot drifts into
  situations he never was in" problem.
- New bot tier (e.g. "Neural") alongside Trained; Recruit..Master untouched, as before.

### 4. Optional: reinforcement learning polish
- Headless bot-vs-bot matches overnight. The game already runs headless for the tests (Playwright/Chrome);
  Node would be faster.
- PPO in PyTorch. Reward = kills and objective time, **minus a penalty for drifting from his style**
  (KL divergence to the imitation model), so it gets better without losing his feel.
- Watch for exploits (endless corner camping, hill glitches): careful rewards and replay review.

## Day-to-day loop (as built)
1. Run `ml/.venv/bin/python ml/serve.py` and play at http://localhost:8800.
2. Matches upload by themselves; after 15 new minutes of play the helper retrains, and the next match uses the new model
   if it predicts you at least as well.
3. To ship: `python3 build.py` builds the best model and your habits into `index.html` (production: no training controls).

## Risks / rules to keep
- **No wall-hacks**: observations only contain legal info; `tests/wallhack.sh` must keep passing with neural bots.
- **No aimbot**: the human limits layer always applies.
- **Don't touch other tiers**: Recruit, Regular, Veteran, Master and Varied stay exactly as they are (tests check this).
- **Debuggability**: log the net's top choices and confidence per bot in Spectate mode.

## Rough effort
- Imitation prototype: a few days of building, plus Eliot's playtime for data.
- RL polish: a few weeks of iteration with overnight runs.
- Pure end-to-end with no hand-written brain: research project, not recommended.

## Suggested first steps
1. Define the observation and action format, and extend the recorder; add an export button.
2. Write `ml/train.py` (PyTorch) and `ml/export.py` (weights file).
3. Write the JS inference and the "Neural" tier, with fallback to the current brain.
4. Tests: synthetic player with known habits produces matching bot behaviour; wall-hack test; full suite.
