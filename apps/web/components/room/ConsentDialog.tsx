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
            This session transcribes break-time discussion to generate study notes and flashcards.
            If you allow, your microphone audio is sent in memory to our transcription provider
            (Groq Whisper) and is never stored. Declining sends zero audio.
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-3 pt-4">
          <Button variant="ghost" onClick={onDecline}>
            Join without transcription
          </Button>
          <Button variant="primary" onClick={onAccept}>
            Allow
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
