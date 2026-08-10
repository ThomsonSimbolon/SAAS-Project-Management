import { useEffect, useRef, useState, useCallback } from 'react';
import { GitBranch, AlertTriangle, RefreshCw, Loader2 } from 'lucide-react';
import mermaid from 'mermaid';
import EmptyState from '../EmptyState';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import Skeleton from '../ui/Skeleton';
import * as aiService from '../../services/aiService';

// Initialize mermaid with dark mode support
mermaid.initialize({
  startOnLoad: false,
  theme: 'default',
  securityLevel: 'loose',
  flowchart: {
    useMaxWidth: true,
    htmlLabels: true,
    curve: 'basis',
  },
  themeVariables: {
    // Status colors matching app design
    grayColor: '#6b7280',
    yellowColor: '#eab308',
    greenColor: '#22c55e',
    primaryColor: '#6366f1',
    primaryTextColor: '#1f2937',
    lineColor: '#9ca3af',
    secondaryColor: '#f3f4f6',
    tertiaryColor: '#ffffff',
  },
});

const STATUS_COLORS = {
  todo: '#6b7280',
  'in progress': '#eab308',
  done: '#22c55e',
};

/**
 * FlowchartView - Displays task dependencies as a Mermaid flowchart
 *
 * Features:
 * - Fetches flowchart data from GET /api/projects/:projectId/ai/flowchart
 * - Renders Mermaid diagram with status-based node colors
 * - Clickable nodes open task detail
 * - Empty state if no tasks with dependencies
 */
export default function FlowchartView({ projectId, onOpenTask }) {
  const [mermaidSyntax, setMermaidSyntax] = useState('');
  const [taskCount, setTaskCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [renderError, setRenderError] = useState(null);
  const [isRetrying, setIsRetrying] = useState(false);

  const containerRef = useRef(null);
  const mermaidIdRef = useRef(`mermaid-${Date.now()}`);

  // Update mermaid theme based on dark mode
  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    mermaid.initialize({
      startOnLoad: false,
      theme: isDark ? 'dark' : 'default',
      securityLevel: 'loose',
      flowchart: {
        useMaxWidth: true,
        htmlLabels: true,
        curve: 'basis',
      },
    });
  }, []);

  // Listen for dark mode changes
  useEffect(() => {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.attributeName === 'class') {
          const isDark = document.documentElement.classList.contains('dark');
          mermaid.initialize({
            startOnLoad: false,
            theme: isDark ? 'dark' : 'default',
            securityLevel: 'loose',
            flowchart: {
              useMaxWidth: true,
              htmlLabels: true,
              curve: 'basis',
            },
          });
        }
      });
    });

    observer.observe(document.documentElement, { attributes: true });
    return () => observer.disconnect();
  }, []);

  const renderMermaid = useCallback(async (syntax) => {
    if (!syntax || !containerRef.current) return;

    setRenderError(null);
    const container = containerRef.current;
    container.innerHTML = '';

    try {
      const id = mermaidIdRef.current;
      const { svg } = await mermaid.render(id, syntax);
      container.innerHTML = svg;

      // Add click handlers to nodes
      const nodes = container.querySelectorAll('.node');
      nodes.forEach((node) => {
        node.style.cursor = 'pointer';
        node.addEventListener('click', () => {
          const taskId = node.getAttribute('data-task-id');
          if (taskId && onOpenTask) {
            onOpenTask(taskId);
          }
        });
      });
    } catch (err) {
      console.error('Mermaid render error:', err);
      setRenderError('Gagal merender flowchart. Coba muat ulang.');
    }
  }, [onOpenTask]);

  const fetchFlowchart = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIsRetrying(true);

    try {
      const data = await aiService.getFlowchart(projectId);
      setMermaidSyntax(data.mermaidSyntax);
      setTaskCount(data.taskCount || 0);
    } catch (err) {
      console.error('Failed to fetch flowchart:', err);
      setError(err.response?.data?.message || 'Gagal memuat flowchart. Coba lagi.');
    } finally {
      setIsLoading(false);
      setIsRetrying(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchFlowchart();
  }, [fetchFlowchart]);

  useEffect(() => {
    if (mermaidSyntax) {
      renderMermaid(mermaidSyntax);
    }
  }, [mermaidSyntax, renderMermaid]);

  if (isLoading) {
    return (
      <div className="flex flex-col h-full p-6 gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-full w-full min-h-[400px]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col h-full p-6 gap-4">
        <div className="flex items-center gap-2">
          <GitBranch size={20} className="text-accent" />
          <h2 className="text-lg font-semibold text-text-heading">Flowchart Task</h2>
        </div>
        <Alert variant="danger" className="flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </Alert>
        <Button
          variant="secondary"
          onClick={fetchFlowchart}
          className="w-fit"
          disabled={isRetrying}
        >
          {isRetrying ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              <span>Memuat...</span>
            </>
          ) : (
            <>
              <RefreshCw size={14} />
              <span>Coba Lagi</span>
            </>
          )}
        </Button>
      </div>
    );
  }

  if (taskCount === 0) {
    return (
      <div className="flex flex-col h-full p-6">
        <div className="flex items-center gap-2 mb-4">
          <GitBranch size={20} className="text-accent" />
          <h2 className="text-lg font-semibold text-text-heading">Flowchart Task</h2>
        </div>
        <EmptyState
          title="Belum ada flowchart"
          description="Task dengan dependency akan ditampilkan di sini. Gunakan AI Breakdown untuk membuat task dengan relasi."
          className="flex-1"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <GitBranch size={20} className="text-accent" />
          <h2 className="text-lg font-semibold text-text-heading">Flowchart Task</h2>
          <span className="text-sm text-text-muted">({taskCount} task)</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={fetchFlowchart}
          disabled={isRetrying}
          className="gap-1.5"
        >
          <RefreshCw size={14} className={isRetrying ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mb-4 text-xs text-text-muted">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#6b7280]" />
          <span>To Do</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#eab308]" />
          <span>In Progress</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#22c55e]" />
          <span>Done</span>
        </span>
      </div>

      {/* Flowchart Container */}
      <div className="flex-1 overflow-auto rounded-xl border border-border bg-bg-subtle p-4">
        {renderError ? (
          <div className="flex flex-col items-center justify-center h-full gap-3">
            <AlertTriangle size={32} className="text-status-warning" />
            <p className="text-sm text-text-muted">{renderError}</p>
            <Button variant="secondary" size="sm" onClick={() => renderMermaid(mermaidSyntax)}>
              Coba Render Ulang
            </Button>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="flex items-center justify-center min-h-[300px]"
          />
        )}
      </div>

      <p className="text-xs text-text-muted mt-3 text-center">
        Klik node untuk melihat detail task
      </p>
    </div>
  );
}
