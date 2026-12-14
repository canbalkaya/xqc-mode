---
name: show-me
description: Compare competing builds or design variants side by side, explain their trade-offs, and integrate the user's pick. Use for “show me” after a swarm or when a user wants to choose between existing versions.
---

# Show me

Keep the same letters from first preview through application. Hide model and author names until the user chooses. Compare the same viewport, data, interaction state and acceptance test. A useful caption names the decision, for example “Keeps filters visible but leaves room for only four results.”

## Present the work

With a swarm, resolve `SWARM` to the installed swarm-it skill's `scripts/swarm.mjs`, and `SHOW` to this skill's [scripts/show.mjs](scripts/show.mjs). Use Node 20+ in the original checkout. Recover a missing ID with `node "$SWARM" list`. Use the requested round or ask if multiple rounds match.

```sh
node "$SWARM" status "$ID"
node "$SWARM" status "$ID" | node "$SHOW" - @png "$NOTES" > "$REPORT"
```

- Set `REPORT` to a new private HTML path outside the candidates. For `@png` put screenshots named `A.png`, `B.png`, etc. in the run's `dir`. Replace old captures after any change. `@txt` works for measured CLI output. Each file must be under 4 MiB.
- Alternatively pass a common relative path like `preview.html` inside every candidate for trusted self-contained static HTML. Scripts and remote resources are disabled in frames. Omit the preview argument or pass `-` for a file comparison. Omit `"$NOTES"` or use a JSON file mapping letters to concise captions.
- For independent variants, present them directly. In Codz use `show_design` for actual HTML or Swift design options in the project, or `show_html` for a compact comparison report. For other hosts attach the report or present the previews inline. If a preview failed, show the failure and restore it when possible. Never substitute a mock for a running build without labeling it.
- Show test outcomes and the strongest reason to choose each version. Call out any missing evidence, including checks that passed without a live replay. A report is a local snapshot. Its buttons prepare a chat reply and cannot write to a checkout.

## Apply the pick

Only integrate on a clear selection or delegated choice. For a swarm, compare a fresh status against the reviewed candidates. If the chosen patch changed, recheck and show the update. Inspect `node "$SWARM" diff "$ID" B`, including new files. Use `node "$SWARM" apply "$ID" B "$DIGEST"` for a confirmed B with the original preview’s digest (the first 12 characters suffice), then rerun its check in the original checkout. Preserve unrelated edits and report any remaining failure. A request to mix versions creates a new candidate requiring its own review and checks.
