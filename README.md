# Improved Meter

A [Run Meter](https://github.com/kyan0045/opencode-plugins/tree/main/packages/run-meter) fork for [OpenCode Desktop](https://opencode.ai). The session header shows a rolling 10-second token rate, the original turn rate, and what the session is doing.

See [installation, rate definitions, and status labels](packages/run-meter/README.md). A prebuilt plugin is available from [Releases](https://github.com/gkoogz/Improved-Meter/releases).

## Packages

- [`@kyan-plugins/go-usage`](packages/go-usage): ambient OpenCode Go allowance meter in the session header.
- [Improved Meter](packages/run-meter) shows live throughput and session activity. This is the package maintained in this fork.
- [`@kyan-plugins/memory-monitor`](packages/memory-monitor): app and OpenCode server memory in the titlebar, Linux only.

The two upstream companion packages install from npm:

```bash
opencode plugin add @kyan-plugins/<name>
```

Requires OpenCode Desktop 2.2.0 or newer.

## Development

```bash
bun install
bun run build
bun run typecheck
```

Each package also has `bun run dev` for a watch build. To load a local checkout, point `plugins` in the global
`~/.config/opencode/opencode.jsonc` at the package directory.

## License

[MIT](LICENSE)
