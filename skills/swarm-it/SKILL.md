---
name: swarm-it
description: Build multiple competing implementations of one request in separate Git worktrees. Use for “swarm it”, competing builds or an explicit request for alternative implementations.
---

# Swarm it

A swarm produces **alternatives**. Give every builder the same acceptance test and a different idea to try. For a slow search box, A might index, B might cache and C might cancel stale requests. A split by frontend, backend and QA would produce three incomplete candidates.

## Set up the round

Resolve `SWARM` to the absolute path of [scripts/swarm.mjs](scripts/swarm.mjs) beside this skill. Run the helper from the user's repository root with Node 20+ and Git. Use a concise, non-sensitive brief.

```sh
node "$SWARM" start 3 "Search should stay responsive on a large dataset"
```

- Choose 2–5 candidates, normally three. Respect the requested budget and concurrency. For more, work in rounds.
- The returned paths A, B, C are detached worktrees at the same HEAD. Check local changes **before** starting. Uncommitted work and ignored dependencies stay in the original checkout. If the task needs local edits, bring just those edits into each candidate deliberately and plan a manual integration that preserves them. Never copy credentials.
- Without a commit or permission to use worktrees, use isolated scratch copies for a prototype. Report this fallback and skip the Git helper.

## Build and verify

When the user requests parallel agents and the host permits them, dispatch one per path concurrently. In Codz use the available agent tools for requested cross-provider work. Otherwise build the alternatives independently in sequence and say so. Keep the coordinator out of the builders' paths until they finish.

Give each builder its absolute working directory, the brief, its design constraint, shared acceptance criteria, and the same validation command. Require a finished implementation, one concrete trade-off and a preview of the same state. Keep the test harness outside builder control where practical. No shared checkout edits, pushes, deployments or nested swarms.

From the original root run the **same meaningful check** per letter. Pass the executable and arguments separately. If several checks matter, use one trusted runner that fails on any failure. Checks replace the previous result for that letter.

```sh
node "$SWARM" check "$ID" A -- npm test
node "$SWARM" status "$ID"
```

The script snapshots committed changes and non-ignored working files with a temporary index. Review each candidate's files for generated output, secrets, removed tests and changes outside scope. A check that mutates the patch is stale. Inspect failures and recheck after fixing them. Do not pass secrets on the command line.

## Hand off

Use the show-me skill when installed. Otherwise present the ID, previews, measured results, trade-offs and any failures together. Keep the letters stable. Stop for the user's pick unless they delegated the decision. If asked to pick, prioritize the agreed acceptance criteria.

Review the full winning patch with `node "$SWARM" diff "$ID" B`. Use `node "$SWARM" apply "$ID" B "$DIGEST"` with the actual pick and its reviewed digest from status. This applies one checked patch unstaged. Rerun the acceptance check in the original checkout. If HEAD moved or local edits conflict, preserve both and reconcile explicitly. Use `node "$SWARM" list` to resume. Keep the worktrees until cleanup is requested.
