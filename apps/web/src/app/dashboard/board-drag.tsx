import { Accessibility, KeyboardSensor, PointerSensor } from "@dnd-kit/dom";
import type {
  DragEndEvent,
  Draggable,
  DragOverEvent,
  DragStartEvent,
} from "@dnd-kit/dom";
import { DragDropProvider } from "@dnd-kit/react";
import type { ReactNode } from "react";

import type { Draft } from "./lib";
import type { DraftActions } from "./use-draft-actions";

/** The two columns a card can move between. Bots own "Writing". */
export type DragColumn = "review" | "scheduled";

export const COLUMN_NAMES: Record<DragColumn, string> = {
  review: "Needs review",
  scheduled: "Scheduled",
};

export const dragColumnOf = (draft: Draft): DragColumn | null => {
  if (draft.status === "review") {
    return "review";
  }
  return draft.publicationStatus === "scheduled" ? "scheduled" : null;
};

const isColumn = (id: unknown): id is DragColumn =>
  id === "review" || id === "scheduled";

const titleOf = (source: Draggable | null) =>
  typeof source?.data.title === "string" ? source.data.title : "Draft";

const targetName = (target: { id: unknown } | null) =>
  isColumn(target?.id) ? COLUMN_NAMES[target.id] : null;

const accessibility = Accessibility.configure({
  announcements: {
    dragend: ({ canceled, operation: { source, target } }: DragEndEvent) => {
      const name = canceled ? null : targetName(target);
      return name
        ? `${titleOf(source)} dropped on ${name}.`
        : `${titleOf(source)} stayed where it was.`;
    },
    dragover: ({ operation: { target } }: DragOverEvent) => {
      const name = targetName(target);
      return name ? `Over ${name}.` : undefined;
    },
    dragstart: ({ operation: { source } }: DragStartEvent) =>
      `Picked up ${titleOf(source)}.`,
  },
  screenReaderInstructions: {
    draggable:
      "Press space to pick up, arrow keys to move between columns, space to drop, or escape to cancel.",
  },
});

const sensors = [
  // The whole card drags with a mouse or a long press, except its buttons.
  PointerSensor.configure({
    activatorElements: ({ element }) => [element],
    preventActivation: ({ target }) =>
      target instanceof Element && target.closest("[data-no-drag]") !== null,
  }),
  // The default step is 10px, which takes dozens of presses to cross a column.
  KeyboardSensor.configure({ offset: { x: 120, y: 80 } }),
];

/**
 * Dropping does exactly what the buttons do, so the same approval rules apply:
 * "Scheduled" approves a draft and "Needs review" takes the approval back.
 */
export const BoardDrag = ({
  actions,
  children,
}: {
  actions: DraftActions;
  children: ReactNode;
}) => (
  <DragDropProvider
    onDragEnd={({ canceled, operation: { source, target } }) => {
      if (canceled || !source || !target) {
        return;
      }
      const id = String(source.id);
      if (target.id === "scheduled") {
        actions.approve([id]);
      } else if (target.id === "review") {
        actions.unschedule(id);
      }
    }}
    plugins={(defaults) => [...defaults, accessibility]}
    sensors={sensors}
  >
    {children}
  </DragDropProvider>
);
