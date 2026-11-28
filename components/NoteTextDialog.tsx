import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './Dialog';
import { Button } from './Button';
import { Skeleton } from './Skeleton';
import { getShopNoteText } from '../endpoints/shop/note-text_GET.schema';
import { wrapContentTables } from '../helpers/contentTables';
import { sanitizeHtml } from '../helpers/sanitizeHtml';
import styles from './NoteTextDialog.module.css';

interface NoteTextDialogProps {
  productId: number;
  /** The text to show; null keeps the dialog closed. */
  text: { id: number; title: string } | null;
  /** Shown beside the title, e.g. "Free preview". */
  note?: string;
  onClose: () => void;
}

// Reads one text note of a study note. The server decides access: free-preview
// texts are public, the rest need a purchase.
export const NoteTextDialog: React.FC<NoteTextDialogProps> = ({ productId, text, note, onClose }) => {
  const query = useQuery({
    queryKey: ['shop', 'note-text', productId, text?.id],
    queryFn: () => getShopNoteText({ productId, textId: text!.id }),
    enabled: !!text,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  return (
    <Dialog open={!!text} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={styles.dialog}>
        <DialogHeader>
          <DialogTitle className={styles.title}>
            {text?.title}
            {note && <span className={styles.note}>{note}</span>}
          </DialogTitle>
        </DialogHeader>
        {query.isLoading ? (
          <div className={styles.loading} aria-label="Loading text">
            <Skeleton className={styles.line} />
            <Skeleton className={styles.line} />
            <Skeleton className={styles.lineShort} />
          </div>
        ) : query.error ? (
          <div className={styles.error} role="alert">
            <AlertCircle size={20} aria-hidden="true" />
            <p>{query.error instanceof Error ? query.error.message : 'This text could not be loaded.'}</p>
            <Button variant="outline" size="sm" onClick={() => query.refetch()}>Try again</Button>
          </div>
        ) : (
          <div
            className={styles.content}
            onCopy={(e) => e.preventDefault()}
            dangerouslySetInnerHTML={{ __html: wrapContentTables(sanitizeHtml(query.data?.content)) }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};