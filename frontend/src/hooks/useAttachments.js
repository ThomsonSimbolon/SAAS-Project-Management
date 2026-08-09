import { useCallback, useEffect, useState } from 'react';
import * as attachmentService from '../services/attachmentService';

/**
 * Loads a task's attachment list for the Attachments tab
 * (PRD-Fitur-03 §4.4/§4.5). Exposes `setAttachments` so the uploader/delete
 * flow can apply optimistic updates without a full refetch, and `refresh`
 * so <AttachmentSection> can reconcile with `attachment.added`/
 * `attachment.removed` SSE events (PRD-Fitur-05 §5) coming from the
 * project's stream (subscribed once in ProjectBoard, forwarded down as the
 * `streamEvent` prop — see src/components/attachment/AttachmentSection.jsx).
 */
export default function useAttachments(taskId) {
  const [attachments, setAttachments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    if (!taskId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await attachmentService.listAttachments(taskId);
      setAttachments(data.attachments || []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { attachments, isLoading, error, refresh, setAttachments };
}
