# Improved Meter

Live throughput and activity in the OpenCode Desktop session header. Based on [Run Meter by Kyan Bosman](https://github.com/kyan0045/opencode-plugins/tree/main/packages/run-meter).

## What it shows

- The header can show `Generating · 10s ~48.0 tok/s · Turn ~22.1 tok/s · 2.3s · $0.00`.
- **10s** estimates recent output from streamed text, reasoning, tool arguments, and foreground compaction text. Idle seconds count in the trailing window, so a pause drops the rate to zero. The first reading uses the available interval, with a minimum of one second. The live window starts fresh when OpenCode reloads the plugin.
- **Turn** preserves Run Meter's original rate across the turn's model steps. It includes time to first output and excludes time spent executing tools between requests. Hover or focus for the full metrics. Press Escape to close the card.
- Click it to open **Run history** in the side panel for the current session.
- The settled rate is appended to the assistant footer's hover row, next to the agent, model, and duration.
- **Settings > Improved Meter** controls the session header, composer row, assistant footer, and whether turn cost appears.

The estimate loses its `~` when the step's response body ends. A settled turn uses the TUI's exact formula:

```text
(output tokens + reasoning tokens) / (streamed time / 1000)
```

While a step streams, tokens are estimated from the text and reasoning received so far, because the provider reports
usage only when the step ends. TTFT comes from the window's `session.text.started`, `session.reasoning.started`, and
`session.tool.input.started` events, with a reasoning or tool part timestamp as the fallback after a reload.

The cost is for the current turn only. The context usage indicator shows the session total.

## Status labels

| Status | Meaning |
| --- | --- |
| Queued | A prompt is in the OpenCode inbox and the session is waiting to start. |
| Waiting for model | No output has arrived for the next step. The provider may be queued, loading its model, or reading context. OpenCode's events group these waits together. |
| Generating | The model has begun streaming text or reasoning. |
| Writing tool call | The model is generating arguments for a tool. Includes the tool name when available, such as **Writing shell call**. |
| Running tool | A foreground tool is running. Includes the tool name when available, such as **Running shell**. |
| Waiting for approval | A tool permission is awaiting a decision. |
| Waiting for your answer | An OpenCode form or question is awaiting a reply. |
| Compacting | OpenCode is summarizing the chat to free context. |
| Retrying | OpenCode scheduled another attempt after a provider error. |
| Background shell | A shell task is still running after the chat went idle. |
| Subagent running | A child session is running after the parent went idle. |
| Finished, Failed, Stopped | The session just reached the corresponding outcome. |

## Where it appears

### Assistant footer

The settled rate appends to the assistant footer's hover row, next to the agent, model, and duration.

### Composer pill

Turn on **Composer row** in Settings to use the standard OpenCode composer pill above the prompt.

### Run history

Open the **+** menu in the session side panel and choose **Run history**, or pick it from the mobile view menu. The panel
covers successful turns recorded on this device. It summarizes turns per model with a p50 headline, a p10 to p90 band,
and a p95 marker for throughput and time to first token, plus the average cost per turn. A sparkline plots recent
throughput in time order, and the recent table lists the latest turns with a date when they are not from today.

Two filters sit above the content:

- **Time range** picks 24h (the default), 7d, or all recorded turns.
- **Model** picks all models or one model with history.

Both filters drive the summaries, sparkline, and recent list. They are local to the panel and are not saved.

Bands run from p10 at the start to p90 at the end, with a p50 tick and a p95 ring inside a shared per-metric scale so
models stay comparable. The legend above the cards marks both. TTFT bands read in the same direction as throughput.

A model with a single turn shows one value instead of a collapsed band. The sparkline covers the latest 60 turns and
says so when older turns are left out. It breaks at turns without a rate, draws a single sampled turn as a dot, and
labels its maximum plus its minimum unless the series is flat.

The recent table shows every column at the default 300px side panel width. The time column drops below a 264px panel,
and cost below 214px.

A turn that changes model mid-execution contributes to every model it used. Each model gets the tokens, active time,
cost, and throughput of its own steps, and a turn/model pair is recorded once. TTFT for a model is measured from the
start of its first step that produced text, reasoning, or tool input.

The history keeps the latest 500 turn/model records in the plugin's global store, so it survives a window reload. Only
successful executions are recorded; failed and interrupted attempts are dropped, so their cost is not included. Turns
still in flight, and events missed during a reload or reconnect, are not replayed and are not recorded. Windows record
independently, so two windows writing at the same moment can lose one record (last write wins).

## Install

1. Download the ZIP from [Improved Meter releases](https://github.com/gkoogz/Improved-Meter/releases) and extract it to a permanent folder.
2. In `~/.config/opencode/opencode.json` or `opencode.jsonc`, replace the `@kyan-plugins/run-meter` entry with the absolute path to the extracted folder containing `package.json`. Keep any other plugin entries. On Windows, forward slashes work in the path.
3. Reload OpenCode Desktop. **Settings > Extensions > Plugins** lists the plugin once it loads.

```jsonc
{
  "plugins": ["C:/Tools/Improved-Meter"]
}
```

Requires OpenCode Desktop 2.2.0 or newer.

## Settings

All four toggles live under **Settings > Improved Meter**.

- **Session header** is on. The compact indicator beside the other header indicators.
- **Composer row** is off. Enables the standard OpenCode composer pill above the prompt.
- **Assistant footer** is on. Appends the settled rate to the assistant footer's hover row.
- **Show turn cost** is on. Shows the per-turn cost in the header, tooltip, composer pill, and footer.

## How it decides

The meter reads `session.server.data.session.message.list()` and uses each step's `time.created`, `time.streamed`,
`tokens.output`, `tokens.reasoning`, and `cost`. It does not call the server itself.

The run history records successful turns from `session.execution.started`, `session.step.started`,
`session.step.streamed`, `session.step.ended`, and `session.execution.succeeded`. Failed and interrupted executions are
not recorded. Time to first token uses the same `session.text.started`, `session.reasoning.started`, and
`session.tool.input.started` events as the meter. Like the meter, the history does not call the server.

The assistant footer is app-owned and has no public plugin slot. The plugin appends a span to the metadata inside the
row the app already renders (`data-slot="text-part-meta"` inside `data-slot="text-part-copy-wrapper"`). It removes
itself with the plugin. If a future app update moves that row, the header indicator keeps working and the footer meter
stops appearing.

## Compatibility

The GUI plugin API is experimental, and this package is built against `@opencode/plugin` 2.2.0. A future desktop release
can change that API, so check the release notes before assuming a newer app works.

## Development

```bash
bun install
bun run --filter @gkoogz/improved-meter build
bun test packages/run-meter/test
```

To test a local checkout, point the global config at it instead of the package name:

```jsonc
// ~/.config/opencode/opencode.jsonc
{
  "plugins": ["/path/to/Improved-Meter/packages/run-meter"]
}
```

The app reloads the bundle in every window after each rebuild.

## License

[MIT](LICENSE)
