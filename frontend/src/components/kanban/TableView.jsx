import { useState, useMemo } from 'react';
import { 
  Search, 
  Calendar, 
  Paperclip, 
  MessageSquare, 
  User, 
  ArrowUpDown,
  Download
} from 'lucide-react';
import { PriorityBadge } from '../ui/Badge';
import { formatShortDate } from '../../lib/dateFormat';

/**
 * TableView component — provides a sleek tabular grid view of tasks
 * alternative to the Kanban column board.
 */
export default function TableView({ tasks = [], columns = [], orgMembersById = {}, onSelectTask, onExportCsv }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  const columnMap = useMemo(() => {
    const map = {};
    for (const col of columns) {
      map[col._id || col.id] = col.name;
    }
    return map;
  }, [columns]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesSearch = 
        task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (task.description && task.description.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const colId = task.columnId || task.column?._id || task.column?.id;
      const matchesStatus = statusFilter === 'all' || colId === statusFilter;

      return matchesSearch && matchesStatus;
    }).sort((a, b) => {
      let valA = a[sortField] || '';
      let valB = b[sortField] || '';
      if (sortField === 'title') {
        valA = valA.toLowerCase();
        valB = valB.toLowerCase();
      }
      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [tasks, searchTerm, statusFilter, sortField, sortOrder]);

  function toggleSort(field) {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  }

  return (
    <div className="w-full space-y-4 select-none">
      {/* Table Toolbar / Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-surface p-3 rounded-2xl border border-border">
        {/* Search */}
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari task di tabel..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-bg border border-border rounded-xl focus:outline-none focus:border-accent text-text"
          />
        </div>

        {/* Column Filter & Export Button */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor="table-status-filter" className="text-xs font-semibold text-text-muted shrink-0">
              Kolom:
            </label>
            <select
              id="table-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-bg border border-border rounded-xl text-text font-medium focus:outline-none focus:border-accent shrink-0"
            >
              <option value="all">Semua Kolom ({tasks.length})</option>
              {columns.map((col) => {
                const colId = col._id || col.id;
                const count = tasks.filter((t) => (t.columnId || t.column?._id || t.column?.id) === colId).length;
                return (
                  <option key={colId} value={colId}>
                    {col.name} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          {onExportCsv && (
            <button
              type="button"
              onClick={() => onExportCsv(filteredTasks)}
              disabled={filteredTasks.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-accent/10 text-accent hover:bg-accent hover:text-accent-fg transition-all disabled:opacity-50 disabled:cursor-not-allowed shrink-0 border border-accent/20"
              title="Unduh data tabel ke file CSV"
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Data View */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-sm">
        <table className="w-full text-left text-sm text-text">
          <thead className="bg-bg-subtle/80 text-xs uppercase tracking-wider text-text-muted border-b border-border">
            <tr>
              <th 
                className="px-4 py-3.5 font-bold cursor-pointer hover:text-accent transition-colors"
                onClick={() => toggleSort('title')}
              >
                <div className="flex items-center gap-1.5">
                  <span>Judul Task</span>
                  <ArrowUpDown size={13} />
                </div>
              </th>
              <th className="px-4 py-3.5 font-bold">Status Kolom</th>
              <th className="px-4 py-3.5 font-bold">Prioritas</th>
              <th className="px-4 py-3.5 font-bold">Penanggung Jawab</th>
              <th className="px-4 py-3.5 font-bold">Tenggat Waktu</th>
              <th className="px-4 py-3.5 font-bold text-right">Lampiran & Komentar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-text-muted">
                  Tidak ada task yang cocok dengan pencarian atau filter ini.
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => {
                const taskId = task._id || task.id;
                const colId = task.columnId || task.column?._id || task.column?.id;
                const colName = columnMap[colId] || 'Draft';
                
                // Extract assignees
                const assignees = task.assignees || [];
                const attachmentCount = task.attachmentsCount ?? task.attachments?.length ?? 0;
                const commentCount = task.commentsCount ?? task.comments?.length ?? 0;

                return (
                  <tr
                    key={taskId}
                    onClick={() => onSelectTask && onSelectTask(task)}
                    className="hover:bg-accent/5 transition-colors cursor-pointer group"
                  >
                    {/* Task Title */}
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-text-heading group-hover:text-accent transition-colors line-clamp-1">
                        {task.title}
                      </div>
                      {task.description && (
                        <p className="text-xs text-text-muted line-clamp-1 mt-0.5 font-normal">
                          {task.description}
                        </p>
                      )}
                    </td>

                    {/* Status Column */}
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-lg bg-accent/10 text-accent border border-accent/20">
                        {colName}
                      </span>
                    </td>

                    {/* Priority */}
                    <td className="px-4 py-3.5">
                      <PriorityBadge priority={task.priority} />
                    </td>

                    {/* Assignees */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center -space-x-1.5 overflow-hidden">
                        {assignees.length === 0 ? (
                          <span className="text-xs text-text-muted italic flex items-center gap-1">
                            <User size={13} /> Unassigned
                          </span>
                        ) : (
                          assignees.slice(0, 3).map((a) => {
                            const uId = typeof a === 'string' ? a : a.userId || a.user?._id || a._id;
                            const memberObj = orgMembersById[uId] || a.user;
                            const name = memberObj?.name || memberObj?.user?.name || 'User';
                            const initials = name.slice(0, 2).toUpperCase();

                            return (
                              <div
                                key={uId}
                                title={name}
                                className="w-7 h-7 rounded-full bg-accent/20 text-accent border-2 border-surface flex items-center justify-center text-[10px] font-bold"
                              >
                                {initials}
                              </div>
                            );
                          })
                        )}
                        {assignees.length > 3 && (
                          <div className="w-7 h-7 rounded-full bg-bg-subtle text-text-muted border-2 border-surface flex items-center justify-center text-[10px] font-bold">
                            +{assignees.length - 3}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Due Date */}
                    <td className="px-4 py-3.5 text-xs text-text-muted">
                      {task.dueDate || task.deadline ? (
                        <span className="inline-flex items-center gap-1 font-medium text-status-warning">
                          <Calendar size={13} />
                          {formatShortDate(task.dueDate || task.deadline)}
                        </span>
                      ) : (
                        <span>-</span>
                      )}
                    </td>

                    {/* Attachment & Comment counts */}
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-3 text-xs text-text-muted">
                        {attachmentCount > 0 && (
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Paperclip size={13} /> {attachmentCount}
                          </span>
                        )}
                        {commentCount > 0 && (
                          <span className="inline-flex items-center gap-1 font-medium">
                            <MessageSquare size={13} /> {commentCount}
                          </span>
                        )}
                        {attachmentCount === 0 && commentCount === 0 && <span>-</span>}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
