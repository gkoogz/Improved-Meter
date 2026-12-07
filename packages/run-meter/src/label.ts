import type { Context } from "@opencode/plugin/gui"
import { formatCost, formatDuration, formatRate, type LiveMeter, type TurnMeter } from "./meter"

export function compactLabel(ctx: Context, meter: LiveMeter, showCost = true) {
  const parts: string[] = []
  const status = activityLabel(ctx, meter)
  if (status) parts.push(status)
  if (meter.recentRate !== undefined) {
    parts.push(ctx.t("meter.recent", { rate: formatRate(meter.recentRate) }))
  }
  if (meter.rate !== undefined) {
    parts.push(ctx.t("meter.turn", { rate: `${meter.estimated ? "~" : ""}${formatRate(meter.rate)}` }))
  }
  if (meter.ttft !== undefined) parts.push(formatDuration(meter.ttft))
  if (showCost && meter.turnId) parts.push(ctx.t("meter.cost", { cost: formatCost(meter.cost) }))
  return parts.join(" · ") || ctx.t("meter.empty")
}

function activityLabel(ctx: Context, meter: LiveMeter) {
  if (!meter.activity) return undefined
  const { phase, toolName } = meter.activity
  if (toolName && (phase === "tool" || phase === "toolInput" || phase === "backgroundTool")) {
    const tool = toolName === "execute" ? "Code Mode" : toolName.replace(/[_-]+/g, " ")
    return ctx.t(`phase.${phase}.named`, { tool })
  }
  return ctx.t(`phase.${phase}`)
}

export function fullLabel(ctx: Context, meter: TurnMeter, showCost = true) {
  const rate =
    meter.rate === undefined
      ? undefined
      : meter.estimated
        ? ctx.t("meter.rate.live", { rate: formatRate(meter.rate) })
        : ctx.t("meter.rate", { rate: formatRate(meter.rate) })
  const ttft = meter.ttft === undefined ? undefined : ctx.t("meter.ttft", { duration: formatDuration(meter.ttft) })
  const head = [rate, ttft].filter((part) => part !== undefined)

  return head.length
    ? [...head, ...(showCost ? [ctx.t("meter.cost", { cost: formatCost(meter.cost) })] : [])].join(" · ")
    : undefined
}

export function meterDetails(ctx: Context, meter: LiveMeter, showCost = true) {
  const status = meter.activity?.phase === "waiting" ? ctx.t("meter.waitingDetails") : activityLabel(ctx, meter)
  return [
    ...(status ? [{
      label: ctx.t("meter.status"),
      value: status,
    }] : []),
    ...(meter.recentRate === undefined ? [] : [{
      label: ctx.t("meter.recentLabel"),
      value: ctx.t("meter.rate.live", { rate: formatRate(meter.recentRate) }),
    }]),
    ...(meter.rate === undefined ? [] : [{
      label: ctx.t("meter.turnLabel"),
      value: ctx.t(meter.estimated ? "meter.rate.live" : "meter.rate", { rate: formatRate(meter.rate) }),
    }]),
    {
      label: ctx.t("meter.output"),
      value: `${meter.estimated ? "~" : ""}${ctx.plural("meter.tokens", Math.round(meter.output))}`,
    },
    { label: ctx.t("meter.time"), value: formatDuration(meter.duration) },
    ...(meter.ttft === undefined ? [] : [{ label: ctx.t("meter.ttftRow"), value: formatDuration(meter.ttft) }]),
    ...(showCost ? [{ label: ctx.t("meter.costRow"), value: formatCost(meter.cost) }] : []),
  ]
}
