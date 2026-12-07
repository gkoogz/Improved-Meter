import type { SessionMessageAssistant, SessionMessageInfo } from "@opencode/client"

const windowMs = 10_000

interface OutputHistory {
  first: number
  samples: { at: number; tokens: number }[]
}

export function createRollingOutput() {
  const sessions = new Map<string, OutputHistory>()

  const trim = (history: OutputHistory, now: number) => {
    const first = history.samples.findIndex((sample) => sample.at > now - windowMs)
    if (first !== 0) history.samples = first === -1 ? [] : history.samples.slice(first)
  }

  return {
    add(sessionID: string, delta: string, now: number) {
      if (!delta) return
      let tokens = 0
      for (const character of delta) tokens += character.charCodeAt(0) <= 0x7f ? 0.25 : 1
      const history = sessions.get(sessionID) ?? { first: now, samples: [] }
      trim(history, now)

      // Group chunks received in the same 100 ms interval to bound the sample buffer.
      const previous = history.samples.at(-1)
      if (previous && Math.floor(previous.at / 100) === Math.floor(now / 100)) previous.tokens += tokens
      else history.samples.push({ at: now, tokens })

      sessions.set(sessionID, history)
    },
    rate(sessionID: string, now: number): number | undefined {
      const history = sessions.get(sessionID)
      if (!history) return undefined
      trim(history, now)
      const elapsed = Math.min(windowMs, Math.max(1_000, now - history.first))
      return history.samples.reduce((sum, sample) => sum + sample.tokens, 0) / (elapsed / 1_000)
    },
    clear(sessionID: string) {
      sessions.delete(sessionID)
    },
  }
}

export type Phase =
  | "queued"
  | "waiting"
  | "generating"
  | "toolInput"
  | "tool"
  | "approval"
  | "answer"
  | "compacting"
  | "retrying"
  | "backgroundTool"
  | "subagent"
  | "finished"
  | "failed"
  | "stopped"

export interface ActivityInput {
  readonly now: number
  readonly running: boolean
  readonly queued: boolean
  readonly approval: boolean
  readonly answer: boolean
  readonly backgroundTool: boolean
  readonly subagent: boolean
  readonly firstOutput?: (step: SessionMessageAssistant) => number | undefined
}

export interface SessionActivity {
  readonly phase: Phase
  readonly toolName?: string
}

export function sessionActivity(
  messages: readonly SessionMessageInfo[],
  state: ActivityInput,
): SessionActivity | undefined {
  if (state.approval) return { phase: "approval" }
  if (state.answer) return { phase: "answer" }

  const last = messages.at(-1)
  if (!state.running) {
    if (state.queued) return { phase: "queued" }
    if (state.backgroundTool) return { phase: "backgroundTool", toolName: "shell" }
    if (state.subagent) return { phase: "subagent" }
    if (last?.type !== "idle" || state.now - last.time.created > 2_000) return
    if (last.outcome === "failed") return { phase: "failed" }
    if (last.outcome === "interrupted") return { phase: "stopped" }
    return { phase: "finished" }
  }

  const idle = messages.findLastIndex((message) => message.type === "idle")
  const activity = messages.slice(idle + 1).findLast((message) =>
    message.type === "assistant" || message.type === "compaction" || message.type === "shell",
  )
  if (activity?.type === "compaction" && activity.status === "running") return { phase: "compacting" }
  if (activity?.type === "shell" && activity.status === "running") return { phase: "tool", toolName: "shell" }
  if (activity?.type !== "assistant") return { phase: "waiting" }
  if (activity.retry && activity.retry.at > state.now) return { phase: "retrying" }
  const tools = activity.content.filter((part) => part.type === "tool")
  const streaming = tools.find((part) => part.state.status === "streaming")
  if (streaming) return { phase: "toolInput", toolName: streaming.name }
  const running = tools.find((part) => part.state.status === "running")
  if (running) return { phase: "tool", toolName: running.name }
  if (
    activity.time.streamed === undefined &&
    (state.firstOutput?.(activity) !== undefined ||
    activity.content.some((part) => (part.type === "text" || part.type === "reasoning") && part.text.length > 0)
    )
  ) return { phase: "generating" }
  return { phase: "waiting" }
}
