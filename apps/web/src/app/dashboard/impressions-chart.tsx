"use client";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@content-os/ui/components/chart";
import type { ChartConfig } from "@content-os/ui/components/chart";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  XAxis,
  YAxis,
} from "recharts";

import { compact, formatDay } from "./lib";
import type { Overview } from "./lib";

const config = {
  impressions: { color: "var(--foreground)", label: "Impressions" },
} satisfies ChartConfig;

const axisNumber = (value: number) =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
    notation: "compact",
  }).format(value);

const shortDay = (key: string) =>
  formatDay(key, { day: "numeric", month: "short" });

export const ImpressionsChart = ({
  metrics,
}: {
  metrics: Overview["metrics"];
}) => {
  const [first] = metrics;
  if (!first) {
    return (
      <p className="text-muted-foreground py-12 text-center text-xs">
        Impressions show up here after your first day connected.
      </p>
    );
  }
  let best = first;
  for (const metric of metrics) {
    if (metric.impressions > best.impressions) {
      best = metric;
    }
  }

  return (
    <div className="relative">
      <ChartContainer
        aria-hidden
        className="aspect-auto h-64 w-full"
        config={config}
      >
        <AreaChart data={metrics} margin={{ right: 12, top: 28 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="day"
            minTickGap={48}
            tickFormatter={shortDay}
            tickLine={false}
            tickMargin={8}
          />
          <YAxis
            axisLine={false}
            tickFormatter={axisNumber}
            tickLine={false}
            width={40}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(label) => shortDay(String(label))}
              />
            }
          />
          <Area
            dataKey="impressions"
            fill="var(--color-impressions)"
            fillOpacity={0.08}
            isAnimationActive={false}
            stroke="var(--color-impressions)"
            strokeWidth={2}
            type="linear"
          />
          <ReferenceDot
            fill="var(--color-impressions)"
            label={{
              fill: "var(--foreground)",
              fontSize: 12,
              position: "top",
              value: `Best day: ${compact(best.impressions)}`,
            }}
            r={4}
            stroke="var(--card)"
            strokeWidth={2}
            x={best.day}
            y={best.impressions}
          />
        </AreaChart>
      </ChartContainer>
      <div className="sr-only">
        <table>
          <caption>Impressions per day</caption>
          <tbody>
            {metrics.map(({ day, impressions }) => (
              <tr key={day}>
                <th scope="row">{shortDay(day)}</th>
                <td>{impressions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
