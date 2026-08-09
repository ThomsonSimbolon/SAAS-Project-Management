import { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import KanbanColumn from './KanbanColumn';
import AddColumnButton from './AddColumnButton';
import TaskCard from './TaskCard';

/** Groups a flat task array into `{ [columnId]: Task[] }`, sorted by `order`. */
function groupByColumn(tasks) {
  const map = {};
  for (const task of tasks) {
    if (!map[task.columnId]) map[task.columnId] = [];
    map[task.columnId].push(task);
  }
  Object.values(map).forEach((list) => list.sort((a, b) => a.order - b.order));
  return map;
}

/**
 * Kanban board: drag-drop task between columns + reorder within a column,
 * and drag-drop reorder of the columns themselves (PRD Fitur 02 §4.2/§4.4,
 * §6.2 touch requirements).
 *
 * Touch vs. mouse activation (PRD §6.2 — "drag task antar kolom di touch
 * screen butuh long-press aktivasi (~200ms) untuk membedakan dari scroll
 * gesture biasa"):
 * - PointerSensor with a `distance` constraint handles mouse/pen: a small
 *   accidental wiggle on click doesn't start a drag, so `onClick` (opening
 *   the task detail panel) still fires normally for a plain tap/click.
 * - TouchSensor with a `delay` + `tolerance` constraint handles touch: the
 *   finger must stay down ~200ms before a drag starts, so a normal vertical
 *   swipe (page/column scroll) is not hijacked into a drag.
 * - KeyboardSensor (arrow keys) keeps the board operable without a pointer.
 *
 * Local visual state (`columnOrder`/`tasksByColumn`) is optimistic: it's
 * mutated immediately during the drag so the UI feels instant, while the
 * actual persistence + rollback-on-failure is delegated to the parent via
 * `onMoveTask`/`onReorderColumns` (see src/pages/ProjectBoard.jsx).
 */
export default function KanbanBoard({
  columns,
  tasks,
  onMoveTask,
  onReorderColumns,
  onOpenTask,
  onAddTask,
  onRenameColumn,
  onDeleteColumn,
  onAddColumn,
  canManageColumns = true,
}) {
  const [columnOrder, setColumnOrder] = useState(() => columns.map((column) => column._id));
  const [tasksByColumn, setTasksByColumn] = useState(() => groupByColumn(tasks));
  const [activeTask, setActiveTask] = useState(null);
  const [activeColumnId, setActiveColumnId] = useState(null);

  // Re-sync local visual state whenever the source-of-truth data changes
  // (initial load, filters applied, or a rollback triggered by the parent
  // after a failed API call) — never during an in-flight drag, since drags
  // only touch local state until `onDragEnd` commits them upstream.
  useEffect(() => {
    setColumnOrder(columns.map((column) => column._id));
  }, [columns]);

  useEffect(() => {
    setTasksByColumn(groupByColumn(tasks));
  }, [tasks]);

  const columnsById = useMemo(() => Object.fromEntries(columns.map((column) => [column._id, column])), [columns]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function findColumnOfTask(taskId) {
    return Object.keys(tasksByColumn).find((columnId) => tasksByColumn[columnId].some((task) => task._id === taskId));
  }

  function handleDragStart(event) {
    const { active } = event;
    if (active.data.current?.type === 'column') {
      if (!canManageColumns) return;
      setActiveColumnId(active.id);
      setActiveTask(null);
      return;
    }
    const columnId = findColumnOfTask(active.id);
    const task = columnId ? tasksByColumn[columnId].find((item) => item._id === active.id) : null;
    setActiveColumnId(null);
    setActiveTask(task || null);
  }

  function handleDragOver(event) {
    const { active, over } = event;
    if (!over || active.data.current?.type === 'column') return;

    const activeColumn = findColumnOfTask(active.id);
    const overColumn = over.data.current?.type === 'column' ? over.id : findColumnOfTask(over.id);
    if (!activeColumn || !overColumn || activeColumn === overColumn) return;

    setTasksByColumn((prev) => {
      const activeItems = [...(prev[activeColumn] || [])];
      const overItems = [...(prev[overColumn] || [])];
      const activeIndex = activeItems.findIndex((task) => task._id === active.id);
      if (activeIndex === -1) return prev;

      const [moved] = activeItems.splice(activeIndex, 1);
      const overIndex = overItems.findIndex((task) => task._id === over.id);
      const insertAt = overIndex === -1 ? overItems.length : overIndex;
      overItems.splice(insertAt, 0, { ...moved, columnId: overColumn });

      return { ...prev, [activeColumn]: activeItems, [overColumn]: overItems };
    });
  }

  function handleDragEnd(event) {
    const { active, over } = event;
    setActiveTask(null);
    setActiveColumnId(null);
    if (!over) return;

    if (active.data.current?.type === 'column') {
      if (!canManageColumns) return;
      if (active.id === over.id) return;
      const oldIndex = columnOrder.indexOf(active.id);
      const newIndex = columnOrder.indexOf(over.id);
      if (oldIndex === -1 || newIndex === -1) return;

      const reordered = arrayMove(columnOrder, oldIndex, newIndex);
      setColumnOrder(reordered);
      onReorderColumns(reordered);
      return;
    }

    const columnId = findColumnOfTask(active.id);
    if (!columnId) return;

    const items = tasksByColumn[columnId];
    const oldIndex = items.findIndex((task) => task._id === active.id);
    const overId = over.data.current?.type === 'column' ? null : over.id;
    const overIndex = overId ? items.findIndex((task) => task._id === overId) : items.length - 1;

    let finalItems = items;
    if (overId && oldIndex !== -1 && overIndex !== -1 && oldIndex !== overIndex) {
      finalItems = arrayMove(items, oldIndex, overIndex);
      setTasksByColumn((prev) => ({ ...prev, [columnId]: finalItems }));
    }

    const finalIndex = finalItems.findIndex((task) => task._id === active.id);
    const afterTask = finalIndex > 0 ? finalItems[finalIndex - 1] : null;

    onMoveTask({
      taskId: active.id,
      toColumnId: columnId,
      afterTaskId: afterTask ? afterTask._id : undefined,
    });
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={handleDragStart} onDragOver={handleDragOver} onDragEnd={handleDragEnd}>
      <div className="flex h-full flex-1 snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 pt-3">
        <SortableContext items={columnOrder} strategy={horizontalListSortingStrategy}>
          {columnOrder.map((columnId) => {
            const column = columnsById[columnId];
            if (!column) return null;
            return (
              <KanbanColumn
                key={column._id}
                column={column}
                tasks={tasksByColumn[column._id] || []}
                onOpenTask={onOpenTask}
                onAddTask={onAddTask}
                onRenameColumn={onRenameColumn}
                onDeleteColumn={onDeleteColumn}
                canManageColumns={canManageColumns}
              />
            );
          })}
        </SortableContext>

        {canManageColumns && <AddColumnButton onAdd={onAddColumn} />}
      </div>

      <DragOverlay>
        {activeTask ? (
          <TaskCard task={activeTask} isOverlay />
        ) : activeColumnId ? (
          <div className="w-72 rounded-xl border border-accent/40 bg-bg-subtle/90 px-3 py-2.5 text-sm font-semibold text-text-heading shadow-lg">
            {columnsById[activeColumnId]?.name}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
