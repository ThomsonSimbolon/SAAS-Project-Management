/**
 * Utility to convert task objects into a downloadable CSV file.
 * Handles proper CSV escaping for quotes, commas, and newlines.
 */
export function exportTasksToCsv(tasks = [], columns = [], projectName = 'Proyek') {
  if (!tasks || tasks.length === 0) return false;

  const columnMap = {};
  for (const col of columns) {
    columnMap[col._id || col.id] = col.name;
  }

  // Define headers
  const headers = [
    'ID Task',
    'Judul Task',
    'Deskripsi',
    'Status Kolom',
    'Prioritas',
    'Tenggat Waktu',
    'Jumlah Lampiran',
    'Jumlah Komentar',
    'Tanggal Dibuat',
  ];

  function escapeCsvField(val) {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  }

  // Generate rows
  const rows = tasks.map((task) => {
    const colId = task.columnId || task.column?._id || task.column?.id;
    const statusName = columnMap[colId] || 'Default';
    const attachmentCount = task.attachmentsCount ?? task.attachments?.length ?? 0;
    const commentCount = task.commentsCount ?? task.comments?.length ?? 0;
    const dueDate = task.dueDate || task.deadline ? new Date(task.dueDate || task.deadline).toISOString().split('T')[0] : '-';
    const createdAt = task.createdAt ? new Date(task.createdAt).toISOString().split('T')[0] : '-';

    return [
      escapeCsvField(task._id || task.id),
      escapeCsvField(task.title),
      escapeCsvField(task.description || ''),
      escapeCsvField(statusName),
      escapeCsvField((task.priority || 'medium').toUpperCase()),
      escapeCsvField(dueDate),
      escapeCsvField(attachmentCount),
      escapeCsvField(commentCount),
      escapeCsvField(createdAt),
    ].join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsvField).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const sanitizedProjName = projectName.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
  const dateStr = new Date().toISOString().split('T')[0];
  const filename = `${sanitizedProjName}-tasks-${dateStr}.csv`;

  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return true;
}
