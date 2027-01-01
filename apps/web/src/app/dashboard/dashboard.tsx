"use client";

import { Button } from "@content-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@content-os/ui/components/card";
import { Skeleton } from "@content-os/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { orpc } from "@/utils/orpc";

import { Pipeline, ReviewQueue } from "./board";
import { BoardDrag } from "./board-drag";
import { Bots } from "./bots";
import { DraftDialog } from "./draft-dialog";
import { GetIdeas, Ideas } from "./ideas";
import { ImpressionsChart } from "./impressions-chart";
import { dayKey, formatDay } from "./lib";
import type { Draft, Overview } from "./lib";
import { NoWorkspace, SampleNotice, SetupNotice } from "./sample-workspace";
import { Stats } from "./stats";
import { useDraftActions } from "./use-draft-actions";
import { Week } from "./week";

const headline = (waiting: number) => {
  if (waiting === 0) {
    return "Nothing needs your review";
  }
  return waiting === 1
    ? "1 draft needs your review"
    : `${waiting} drafts need your review`;
};

const Loaded = ({ now, overview }: { now: number; overview: Overview }) => {
  const { account, drafts, ideas, metrics, runs, workspace } = overview;
  const { timeZone } = workspace;
  const [openId, setOpenId] = useState<string | null>(null);
  const actions = useDraftActions(timeZone);
  const canApprove = account?.status === "connected";
  const waiting = drafts.filter(({ status }) => status === "review").length;

  return (
    <>
      {workspace.isSample ? (
        <SampleNotice />
      ) : (
        <SetupNotice
          accountStatus={account?.status}
          hasModel={workspace.hasModel}
        />
      )}
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {headline(waiting)}
        </h1>
        <p className="text-muted-foreground text-sm">
          {account ? `@${account.handle}, ` : ""}
          {formatDay(dayKey(new Date(now), timeZone), {
            day: "numeric",
            month: "long",
            weekday: "long",
          })}
        </p>
      </header>
      <BoardDrag actions={actions}>
        <div className="grid items-start gap-6 xl:grid-cols-[2fr_3fr]">
          <ReviewQueue
            actions={actions}
            canApprove={canApprove}
            drafts={drafts}
            onOpen={setOpenId}
            timeZone={timeZone}
          />
          <div className="flex min-w-0 flex-col gap-6">
            <Pipeline
              canApprove={canApprove}
              drafts={drafts}
              isBusy={actions.isPending}
              onOpen={setOpenId}
              timeZone={timeZone}
            />
            <Stats overview={overview} />
            <Card>
              <CardHeader>
                <CardTitle>Impressions, last 30 days</CardTitle>
              </CardHeader>
              <CardContent>
                <ImpressionsChart metrics={metrics} />
              </CardContent>
            </Card>
          </div>
        </div>
      </BoardDrag>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Next 7 days</h2>
        <Week
          drafts={drafts}
          now={now}
          onOpen={setOpenId}
          timeZone={timeZone}
        />
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Bots</CardTitle>
          </CardHeader>
          <CardContent>
            <Bots now={now} runs={runs} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Ideas and swipe file</CardTitle>
            {workspace.isSample ? null : (
              <CardAction>
                <GetIdeas
                  isRunning={runs.some(
                    ({ bot, status }) =>
                      bot === "idea_engine" &&
                      (status === "queued" || status === "running")
                  )}
                />
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            <Ideas canWrite={!workspace.isSample} ideas={ideas} />
          </CardContent>
        </Card>
      </div>
      <DraftDialog
        actions={actions}
        canApprove={canApprove}
        draft={drafts.find(({ id }) => id === openId)}
        onClose={() => setOpenId(null)}
        timeZone={timeZone}
      />
    </>
  );
};

export const DashboardSkeleton = () => (
  <>
    <Skeleton className="h-8 w-72" />
    <Skeleton className="h-96 w-full" />
    <Skeleton className="h-36 w-full" />
  </>
);

const isGoingOut = ({ isLate, publicationStatus, scheduledFor }: Draft) =>
  publicationStatus === "publishing" ||
  (publicationStatus === "scheduled" &&
    !isLate &&
    scheduledFor !== null &&
    scheduledFor.getTime() <= Date.now());

// Sample bots look busy forever, so only real ones are worth polling for.
const isBusy = (overview: Overview | null | undefined) =>
  Boolean(
    overview &&
    !overview.workspace.isSample &&
    (overview.drafts.some(isGoingOut) ||
      overview.runs.some(
        ({ status }) => status === "queued" || status === "running"
      ))
  );

export const Dashboard = () => {
  const overview = useQuery(
    orpc.dashboard.get.queryOptions({
      refetchInterval: ({ state }) => (isBusy(state.data) ? 3000 : false),
      staleTime: 30_000,
    })
  );

  if (overview.data) {
    return <Loaded now={overview.dataUpdatedAt} overview={overview.data} />;
  }
  if (overview.data === null) {
    return <NoWorkspace />;
  }
  if (overview.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p>Your dashboard didn&apos;t load.</p>
        <Button onClick={async () => await overview.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return <DashboardSkeleton />;
};
