"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { GripVertical } from "lucide-react";
import Modal from "@/app/components/admin/ui/modal";
import ActionButton from "@/app/components/admin/ui/action-button";
import type { AdminCategory } from "@/lib/admin/use-categories";
import { titleCase } from "@/lib/utils";

/**
 * Drag to reorder the menu categories, the same way branches are reordered.
 * Each drop saves straight away, and the live menu page follows this order.
 */
export default function CategoryOrderModal({
  categories,
  onReorder,
  onClose,
}: {
  categories: AdminCategory[];
  onReorder: (orderedIds: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [reordering, setReordering] = useState(false);
  // Category being dragged, and the order shown while the drag is in progress.
  const [dragId, setDragId] = useState<string | null>(null);
  const [preview, setPreview] = useState<AdminCategory[] | null>(null);
  // Category whose new position is being saved, so its row shows a spinner.
  const [savingId, setSavingId] = useState<string | null>(null);
  const rows = preview ?? categories;

  /** Saves a new order. The moved category decides the toast text. */
  const saveOrder = async (ordered: AdminCategory[], movedId: string) => {
    const changed = ordered.some((category, index) => category.id !== categories[index]?.id);
    if (!changed || reordering) {
      setPreview(null);
      return;
    }
    const moved = ordered.find((category) => category.id === movedId);
    const position = ordered.findIndex((category) => category.id === movedId) + 1;
    setPreview(ordered);
    setSavingId(movedId);
    setReordering(true);
    try {
      await onReorder(ordered.map((category) => category.id));
      if (moved) toast.success(`${titleCase(moved.title)} now shows as number ${position} on the live menu`);
    } catch {
      toast.error("Could not save the category order");
    } finally {
      setPreview(null);
      setSavingId(null);
      setReordering(false);
    }
  };

  /** Moves the dragged category to the slot of the one under the pointer. */
  const dragOver = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const current = [...rows];
    const from = current.findIndex((category) => category.id === dragId);
    const to = current.findIndex((category) => category.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = current.splice(from, 1);
    current.splice(to, 0, moved);
    setPreview(current);
  };

  /** A drop outside the list or Esc reports "none", so the old order comes back. */
  const endDrag = (cancelled: boolean) => {
    const id = dragId;
    setDragId(null);
    if (id && preview && !cancelled) void saveOrder(preview, id);
    else setPreview(null);
  };

  /** Keyboard fallback on the drag handle: arrow keys move one step. */
  const moveByKey = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (reordering || target < 0 || target >= rows.length) return;
    const ordered = [...rows];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(target, 0, moved);
    void saveOrder(ordered, moved.id);
  };

  return (
    <Modal onClose={onClose} title="Reorder categories" busy={reordering}>
      <p className="mb-4 text-sm leading-relaxed text-white/60">
        Drag a category by its handle, or focus the handle and use the up and down arrow keys. Each move saves
        straight away, and the live menu page shows categories in this order.
      </p>

      <div className="relative overflow-hidden rounded-xl border border-white/10" aria-busy={reordering}>
        {reordering && (
          <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-white/5" aria-hidden>
            <div className="h-full w-1/3 animate-pulse bg-brand-red" />
          </div>
        )}
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-white/50">No categories yet.</p>
        ) : (
          <ol className="divide-y divide-white/5">
            {rows.map((category, index) => (
              <li
                key={category.id}
                onDragOver={(event) => {
                  if (!dragId) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  dragOver(category.id);
                }}
                onDrop={(event) => event.preventDefault()}
                className={`flex items-center gap-3 px-3 py-2.5 text-sm transition-colors ${
                  dragId === category.id
                    ? "bg-white/[0.06] opacity-50"
                    : savingId === category.id
                      ? "bg-white/[0.05]"
                      : reordering
                        ? "opacity-60"
                        : "hover:bg-white/[0.03]"
                }`}
              >
                <span
                  aria-hidden
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-xs font-semibold tabular-nums text-white/80"
                >
                  {savingId === category.id ? (
                    <span className="size-4 animate-spin rounded-full border-2 border-white/25 border-t-white" />
                  ) : (
                    String(index + 1).padStart(2, "0")
                  )}
                </span>
                <button
                  type="button"
                  draggable={!reordering}
                  disabled={reordering || rows.length < 2}
                  aria-label={`Reorder ${titleCase(category.title)}. Drag, or use the up and down arrow keys.`}
                  title="Drag to reorder"
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", category.id);
                    const row = event.currentTarget.closest("li");
                    if (row) event.dataTransfer.setDragImage(row, 24, 24);
                    // Changing the source in the same tick cancels the drag in Chrome.
                    const id = category.id;
                    requestAnimationFrame(() => setDragId(id));
                  }}
                  onDragEnd={(event) => endDrag(event.dataTransfer.dropEffect === "none")}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowUp") { event.preventDefault(); moveByKey(index, -1); }
                    if (event.key === "ArrowDown") { event.preventDefault(); moveByKey(index, 1); }
                  }}
                  className="inline-flex size-9 shrink-0 cursor-grab items-center justify-center rounded-lg border border-white/10 text-white/60 transition-colors hover:bg-white/10 hover:text-white active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <GripVertical aria-hidden className="size-4" />
                </button>
                <span className="min-w-0 flex-1 truncate font-medium text-white">
                  {titleCase(category.title)}
                  {savingId === category.id && <span className="ms-2 text-xs font-normal text-white/50">Saving order…</span>}
                </span>
                <span className="shrink-0 text-xs text-white/40">
                  {category.itemCount} {category.itemCount === 1 ? "item" : "items"}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-5 flex justify-end">
        <ActionButton type="button" onClick={onClose} disabled={reordering} className="rounded-full px-6">
          Done
        </ActionButton>
      </div>
    </Modal>
  );
}
