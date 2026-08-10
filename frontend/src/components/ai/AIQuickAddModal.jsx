import { useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Textarea from '../ui/Textarea';
import { useToast } from '../../hooks/useToast';
import * as aiService from '../../services/aiService';
import AITaskPreviewCard from './AITaskPreviewCard';

const MAX_PROMPT_LENGTH = 2000;

/**
 * AI Quick Add Modal - Natural language task creation
 *
 * User flows:
 * 1. Type natural language description
 * 2. Click "Generate" → API call
 * 3. Show AI-generated task preview
 * 4. User can edit or accept/reject
 */
export default function AIQuickAddModal({ isOpen, onClose, projectId, onTaskCreated }) {
  const { showToast } = useToast();
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationResult, setGenerationResult] = useState(null);
  const [error, setError] = useState(null);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      showToast('Ketik deskripsi task terlebih dahulu', { variant: 'warning' });
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const result = await aiService.quickAdd(projectId, { prompt });
      setGenerationResult(result);
    } catch (err) {
      const errorCode = err.response?.data?.error;
      const resetAt = err.response?.data?.resetAt;

      if (errorCode === 'AI_QUOTA_EXCEEDED') {
        const resetDate = resetAt ? new Date(resetAt).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }) : 'bulan depan';
        setError(`Kuota AI bulanan telah habis. Kuota akan direset pada ${resetDate}.`);
      } else if (errorCode === 'AI_SERVICE_UNAVAILABLE') {
        setError('Layanan AI sedang tidak tersedia. Silakan coba lagi beberapa saat.');
      } else {
        setError('Gagal membuat task. Silakan coba lagi.');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAccept = async (editedTask) => {
    try {
      const result = await aiService.acceptGeneration(generationResult.generationId, {
        edits: {
          tasks: {
            0: {
              title: editedTask.title,
              description: editedTask.description,
            },
          },
        },
      });

      showToast('Task berhasil dibuat!', { variant: 'success' });
      onTaskCreated?.(result.tasksCreated?.[0]);
      handleClose();
    } catch (err) {
      showToast('Gagal membuat task', { variant: 'danger' });
    }
  };

  const handleReject = async () => {
    try {
      await aiService.rejectGeneration(generationResult.generationId);
      setGenerationResult(null);
      setPrompt('');
    } catch (err) {
      showToast('Gagal menolak suggestion', { variant: 'danger' });
    }
  };

  const handleClose = () => {
    setPrompt('');
    setGenerationResult(null);
    setError(null);
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleGenerate();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={generationResult ? 'Preview Task' : '✨ AI Quick Add'}
      size="md"
    >
      {!generationResult ? (
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            Ketik deskripsi task dalam bahasa natural. AI akan membuat task terstruktur untukmu.
          </p>

          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, MAX_PROMPT_LENGTH))}
            onKeyDown={handleKeyDown}
            placeholder="Ketik apa yang perlu dikerjakan... e.g. 'Buatkan task untuk fix bug login mobile, urgent, assign ke Dhiya'"
            rows={4}
            className="resize-none"
            disabled={isGenerating}
          />

          <div className="flex items-center justify-between">
            <span className="text-xs text-text-muted">
              {prompt.length}/{MAX_PROMPT_LENGTH} karakter
            </span>
            <Button
              onClick={handleGenerate}
              isLoading={isGenerating}
              disabled={!prompt.trim() || isGenerating}
            >
              Generate
            </Button>
          </div>

          {error && (
            <div className="rounded-md border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
              {error}
            </div>
          )}

          <p className="text-xs text-text-muted">
            💡 Tips: Tekan Ctrl+Enter untuk generate lebih cepat
          </p>
        </div>
      ) : (
        <AITaskPreviewCard
          preview={generationResult.preview}
          onAccept={handleAccept}
          onReject={handleReject}
          onEdit={(editedTask) => setGenerationResult((prev) => ({
            ...prev,
            preview: { ...prev.preview, ...editedTask },
          }))}
        />
      )}
    </Modal>
  );
}
