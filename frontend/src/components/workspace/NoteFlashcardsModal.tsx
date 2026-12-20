import toast from 'react-hot-toast';
import { useCloudModule } from '../../hooks/useCloudModule';
import type { Note } from '../../types';
import {
  DEFAULT_FLASHCARDS,
  type FlashcardItem,
  type FlashcardState,
} from '../../types/workspace';
import SmartFlashcardsModal from './SmartFlashcardsModal';

interface NoteFlashcardsModalProps {
  open: boolean;
  note: Note;
  onClose: () => void;
  onOpenStudyHub?: () => void;
}

export default function NoteFlashcardsModal({
  open,
  note,
  onClose,
  onOpenStudyHub,
}: NoteFlashcardsModalProps) {
  const { data: flashState, setData: setFlashState } =
    useCloudModule<FlashcardState>('flashcards', DEFAULT_FLASHCARDS);

  const handleAddCards = (newCards: FlashcardItem[]) => {
    setFlashState((prev) => ({
      ...prev,
      cards: [...newCards, ...prev.cards],
    }));
    toast.success(
      `Added ${newCards.length} flashcard${newCards.length === 1 ? '' : 's'} to SM-2 Study`
    );
  };

  return (
    <SmartFlashcardsModal
      open={open}
      singleNoteMode
      defaultDeck={note.folder?.name?.trim() || note.title?.trim() || 'Notes'}
      notes={[note]}
      existingCards={flashState.cards}
      onClose={onClose}
      onAddCards={handleAddCards}
      onOpenStudyHub={onOpenStudyHub}
    />
  );
}
