import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import TaskCard from './TaskCard';

/** Wires a TaskCard into dnd-kit's sortable machinery (drag + reorder). */
export default function SortableTaskCard({ task, onOpen }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task._id,
    data: { type: 'task', columnId: task.columnId },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return <TaskCard task={task} onOpen={onOpen} cardRef={setNodeRef} style={style} dragHandleProps={{ ...attributes, ...listeners }} />;
}
