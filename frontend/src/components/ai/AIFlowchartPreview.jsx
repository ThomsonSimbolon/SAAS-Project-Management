import { useEffect, useRef, useState } from 'react';

/**
 * AI Flowchart Preview - Renders Mermaid diagram from syntax
 *
 * Uses mermaid package for rendering with dark/light mode support
 * Includes error fallback if Mermaid fails to render
 */
export default function AIFlowchartPreview({ mermaidSyntax, className = '' }) {
  const containerRef = useRef(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [diagramId] = useState(() => `mermaid-${Math.random().toString(36).slice(2, 9)}`);

  useEffect(() => {
    let mounted = true;
    const isDark = document.documentElement.classList.contains('dark');

    const renderDiagram = async () => {
      if (!containerRef.current || !mermaidSyntax) return;

      setIsLoading(true);
      setError(null);

      try {
        // Dynamic import of mermaid
        const mermaid = (await import('mermaid')).default;

        // Initialize mermaid with appropriate theme based on dark/light mode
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

        // Clear previous content
        containerRef.current.innerHTML = '';

        // Render the diagram
        const { svg } = await mermaid.render(diagramId, mermaidSyntax);

        if (mounted) {
          containerRef.current.innerHTML = svg;
          // Make SVG responsive
          const svgElement = containerRef.current.querySelector('svg');
          if (svgElement) {
            svgElement.removeAttribute('height');
            svgElement.style.maxWidth = '100%';
            svgElement.style.height = 'auto';
          }
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Mermaid render error:', err);
        if (mounted) {
          setError('Gagal merender flowchart. Silakan coba lagi.');
          setIsLoading(false);
        }
      }
    };

    renderDiagram();

    // Listen for theme changes
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.attributeName === 'class') {
          renderDiagram();
        }
      });
    });

    observer.observe(document.documentElement, { attributes: true });

    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [mermaidSyntax, diagramId]);

  return (
    <div className={`relative ${className}`}>
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-subtle">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      )}

      {error ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-bg-subtle p-8">
          <p className="text-sm text-text-muted">{error}</p>
        </div>
      ) : (
        <div
          ref={containerRef}
          className={`flex justify-center overflow-x-auto p-4 ${isLoading ? 'invisible' : 'visible'}`}
        />
      )}
    </div>
  );
}
