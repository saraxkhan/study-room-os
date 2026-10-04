import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export function ConsentDialog({
  open,
  onAccept,
  onDecline,
}: {
  open: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(val) => !val && onDecline()}>
      <DialogContent hideClose className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enable AI Transcription?</DialogTitle>
          <DialogDescription>
            This room uses AI to generate study reports and flashcards. If you accept, your microphone audio will be sent to a third-party AI provider (Google Gemini) for transcription and is not stored.
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-3 pt-4">
          <Button variant="ghost" onClick={onDecline}>
            Decline
          </Button>
          <Button variant="primary" onClick={onAccept}>
            Accept & Join
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
