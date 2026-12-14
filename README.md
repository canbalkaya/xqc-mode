# xqc-mode

**Swarm it. Show me. Clip it.**

Build three versions of a feature, compare them blind, and apply the one you like. When something breaks on screen, give your agent the recording and get a regression check for the fix.

An unofficial skill pack inspired by xQc’s coding streams. Works with Claude Code and Codex, including in [Codz](https://codz.com).

| A · Pixel flame | B · Prize ticket | C · Gold star |
| :---: | :---: | :---: |
| ![Pixel flame](demo/flame.svg) | ![Prize ticket](demo/ticket.svg) | ![Gold star](demo/star.svg) |

*Three versions from the [runnable demo](#run-the-demo-without-a-model). Pick a winner and replay the fix.*

## Install

Run this from the project you want to work on. Pick your agent when prompted.

```sh
npx skills add canbalkaya/xqc-mode
```

The helpers use Node.js 20+ and Git. They have no runtime dependencies or API keys. Your coding agent supplies the models and any parallel workers.

## Try a round

In Claude Code, start with this prompt. In Codex, use `$swarm-it`, `$show-me` and `$clip-it`.

```text
/swarm-it Make the 7-day streak reward feel legendary. Use three
parallel agents. Try pixel art, a prize ticket and a gold star.
One tap should grant exactly 500 XP. Test all three.
```

```text
/show-me Put the three versions side by side. Hide who made each one.
```

Pick a letter. The comparison prepares a reply you can send back to your agent. Your choice applies as an unstaged patch, so you can still review it. If someone changed the winning version after the preview, the patch ID catches it.

```text
/clip-it I tapped Claim once and got 1,000 XP. Check the attached
recording for other bugs too. Reproduce each one and replay the fixes.
```

You can use Clip It on an existing project without running a swarm.

| Skill | What happens |
| --- | --- |
| [Swarm It](skills/swarm-it/SKILL.md) | Two to five detached Git worktrees start at the same commit. Builders take different approaches to the same brief. A passing check is tied to the exact bytes of the patch. |
| [Show Me](skills/show-me/SKILL.md) | Compare screenshots, static HTML, terminal output or changed files. The report keeps failed and stale builds visible. Only a checked version can be applied. |
| [Clip It](skills/clip-it/SKILL.md) | The agent turns recorded moments into timestamped issues and runs the same regression command before and after each fix. It reports UI replay separately. |

In Codz, the agent can compare designs on the canvas and inspect narration and individual frames. Other hosts can use the standalone HTML report and their own video reader. If video input is unavailable, provide timestamped notes or stills. When parallel workers are unavailable, the agent can build versions sequentially in the same isolated worktrees.

## Run the demo without a model

Run the demo from a checkout of this repository.

```sh
node demo/run.mjs B
```

The demo creates a disposable Git repo with a double-award bug. It captures a failing test, builds three preset reward cards, prints the path to a local HTML comparison, applies B, and reruns the original test. Omit `B` to stop at the comparison. It uses fixture notes and code, with no model calls or video uploads.

```text
1. [0:04] regression passed — One claim awards 1000 XP → One claim awards 500 XP
```

## Try Clip It on a video

Create a temporary project with the buggy reward logic, an [eight-second synthetic clip](demo/claim.mp4), and project-local copies of Clip It for Claude Code and Codex.

```sh
node demo/run.mjs --practice
```

Open the printed folder in your agent and send this prompt. In Codex, start it with `$clip-it`.

```text
/clip-it Watch claim.mp4. Find the bug, write a failing regression
test, fix claim.mjs, and show me the before and after results.
```

If your agent needs an attachment, drag in `claim.mp4`. The sample includes the reward function and a silent video. You can check the fix in code without running a UI.

<details>
<summary>Check the result</summary>

At 0:04, Claim raises the balance from 120 to 1,120 XP. The displayed reward is 500 XP, so the test should expect 620 XP. Run `node --test` in the practice folder to repeat the check once your agent has written the test.

</details>

## What stays on your machine

- A round starts at committed HEAD. Local edits and ignored dependencies stay in your original checkout. The helper refuses to apply if HEAD moved, an affected file has local changes, or the selected patch no longer matches its passing check.
- Rounds live under the checkout’s Git directory in `xqc-mode/<id>`. Each candidate includes its committed changes and non-ignored working files. Review the full patch before applying. The helper never stages your selection, commits it, or pushes it.
- Use a trusted repo and review test commands. Worktrees isolate files. Processes, network access and databases can still be shared. Use separate ports and test data. Keep secrets out of briefs, command arguments and reports.
- The worktrees remain for follow-up edits. Ask your agent to list the round, save any work worth keeping, and remove the worktrees with Git when you are finished.

<details>
<summary>Manual install and contributor checks</summary>

Copy all three directories under `skills/` into your project’s `.claude/skills/` or `.agents/skills/`. Preserve each directory’s scripts and metadata. Open a fresh agent session.

The integration tests run from the repository root.

```sh
npm test
```

The suite runs against temporary repositories and covers patch integrity, overlapping edits, stale checks, comparison reports and regression replays.

</details>

[MIT](LICENSE) · Independent fan project. No affiliation with or endorsement by xQc.
