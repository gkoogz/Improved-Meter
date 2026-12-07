import { expect, test } from "bun:test"
import type { SessionMessageAssistant, SessionMessageInfo } from "@opencode/client"
import type { Context } from "@opencode/plugin/gui"
import { createRollingOutput, sessionActivity } from "../src/activity"
import en from "../src/i18n/en"
import { compactLabel } from "../src/label"
import { liveMeter, turnMeter } from "../src/meter"

const input = {
  now: 10_000,
  running: true,
  queued: false,
  approval: false,
  answer: false,
  backgroundTool: false,
  subagent: false,
}

function step(overrides: Partial<SessionMessageAssistant> = {}): SessionMessageAssistant {
  return {
    id: "step",
    type: "assistant",
    agent: "build",
    model: { providerID: "local", id: "test" },
    time: { created: 1_000 },
    content: [],
    ...overrides,
  }
}

test("live throughput uses the last 10 seconds of output and decays to zero", () => {
  const output = createRollingOutput()
  expect(output.rate("chat", 0)).toBeUndefined()
  output.add("chat", "a".repeat(80), 0)
  output.add("chat", "a".repeat(200), 5_000)
  output.add("scout", "x".repeat(4_000), 5_000)
  expect(output.rate("chat", 5_000)).toBe(14)
  expect(output.rate("chat", 10_000)).toBe(5)
  expect(output.rate("chat", 15_000)).toBe(0)
  output.clear("chat")
  expect(output.rate("chat", 15_000)).toBeUndefined()
})

test("tool JSON and short deltas contribute without rounding every chunk", () => {
  const output = createRollingOutput()
  for (const character of '{"path":"résumé"}') output.add("chat", character, 100)
  expect(output.rate("chat", 1_100)).toBe(5.75)
})

test("the label can render while queued or waiting before any assistant output", () => {
  expect(liveMeter([], { ...input, running: false, queued: true })?.activity?.phase).toBe("queued")
  const meter = liveMeter([], input)
  expect(meter?.activity?.phase).toBe("waiting")
  expect(meter?.recentRate).toBeUndefined()
  expect(liveMeter([], { ...input, running: false })).toBeUndefined()
})

test("the same tool moves from writing its arguments to running", () => {
  const tool = {
    type: "tool" as const,
    id: "tool",
    name: "shell",
    time: { created: 2_000 },
  }
  const writing = step({ content: [{ ...tool, state: { status: "streaming", input: "{" } }] })
  expect(sessionActivity([writing], input)).toEqual({ phase: "toolInput", toolName: "shell" })
  const running = step({
    time: { created: 1_000, streamed: 3_000 },
    content: [{ ...tool, state: { status: "running", input: {}, metadata: {} } }],
  })
  expect(sessionActivity([running], input)).toEqual({ phase: "tool", toolName: "shell" })
  expect(sessionActivity([running], { ...input, approval: true })).toEqual({ phase: "approval" })
  expect(sessionActivity([running], { ...input, answer: true })).toEqual({ phase: "answer" })

  const ctx = {
    t: (key: keyof typeof en, values: Record<string, string> = {}) =>
      en[key].replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name]),
  } as unknown as Context
  expect(compactLabel(ctx, liveMeter([writing], input)!, false)).toBe("Writing shell call")
  expect(compactLabel(ctx, liveMeter([running], input)!, false)).toBe("Running shell")
  expect(compactLabel(ctx, liveMeter([], { ...input, running: false, backgroundTool: true })!, false))
    .toBe("Background shell")
})

test("compaction and background work have separate labels", () => {
  const compaction: SessionMessageInfo = {
    id: "summary",
    type: "compaction",
    status: "running",
    reason: "auto",
    summary: "",
    time: { created: 2_000 },
  }
  expect(sessionActivity([compaction], input)).toEqual({ phase: "compacting" })
  expect(sessionActivity([], { ...input, running: false, subagent: true })).toEqual({ phase: "subagent" })
  expect(sessionActivity([], { ...input, running: false, backgroundTool: true }))
    .toEqual({ phase: "backgroundTool", toolName: "shell" })
})

test("whole-turn throughput still uses the upstream formula", () => {
  const two: SessionMessageInfo[] = [
    step({
      time: { created: 1_000, streamed: 3_000, completed: 6_000 },
      tokens: { input: 100, output: 30, reasoning: 10, cache: { read: 0, write: 0 } },
    }),
    step({
      id: "second",
      time: { created: 6_000, streamed: 7_000, completed: 7_000 },
      tokens: { input: 5, output: 20, reasoning: 0, cache: { read: 0, write: 0 } },
    }),
  ]
  const all = [{ type: "idle" as const, id: "prior-idle", outcome: "succeeded" as const, time: { created: 500 } }, ...two]
  expect(turnMeter(all, { now: 7_000, running: true })?.rate).toBe(20)
  const live = liveMeter(all, { ...input, recentRate: 25 })
  expect(live?.rate).toBe(20)
  expect(live?.recentRate).toBe(25)
})
