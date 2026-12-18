# MAPPA build progress

The agent updates this file at the end of every block. Keep it short: it is read at the start of every session.

## Kickoff prompt (founder pastes this to start each session)

> You are building Mappa. Read `docs/build/CORE.md`, then `docs/build/PROGRESS.md`, then only the block file for the next block listed under "Next" below. Do only that block, following CORE §1: session protocol, test-driven development (write each test from the block's Tests first list, see it fail, then make it pass, then refactor) and output hygiene. When its exit checks pass, update PROGRESS.md and DECISIONS.md, commit, and stop with a short report of what passed, what did not, and anything I need to do.

## Status

| Block | Status | Date | Tests (written / passing) | Notes |
|---|---|---|---|---|
| 0 Downloads | not started | | harness only | Laptop was offline on 18 Dec 2026 (`brew` could not resolve hosts). |
| A Spikes | not started | | exempt (spike) | |
| B Backend | not started | |  | |
| C Command UI | not started | |  | |
| D Pairing + video | not started | |  | |
| E Live AI | not started | |  | |
| F Capture | not started | |  | |
| G Fallbacks + polish | not started | |  | |
| H Rehearsal + recording | not started | |  | |
| I Showcase + submit | not started | |  | |

Statuses: `not started` · `in progress` · `done` · `done with gaps` (list them) · `skipped` (say why).

## Next
Block 0 (`docs/build/blocks/0-downloads.md`).

## Key decisions (one line each; details in DECISIONS.md)
- Model: _tbd (Block A)_
- Inference median on mps: _tbd_
- Thresholds: box _0.30_, text _0.25_ (starting values)
- Transport: _tbd (Block A: webrtc or relay)_
- Phone / browser / hotspot tested: _tbd_
- `transformers` version and post-process threshold argument name: _tbd (Block 0/A)_

## Founder tasks outstanding
- [ ] Get the laptop online and run Block 0.
- [ ] Photograph 6–10 real Ilorin scenes safely; print 3–4. Record one short real clip.
- [ ] Trust the mkcert root CA on the capture phone (Block A2).
- [ ] Hotspot device + power bank for demo day.
- [ ] Record the demo, upload it, deploy the showcase (Blocks H–I).

## Files created so far
_(agent appends: path – one-line purpose)_

## Problems and workarounds
_(agent appends)_

## Notes for later blocks
_(agent appends anything found that belongs to a later block)_

## Session log
_(agent appends: date, block, outcome, tests written / first red seen / passing, where it stopped)_
