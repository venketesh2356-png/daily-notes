import toast from 'react-hot-toast';

/** Say what was removed and offer to bring it back. */
export function showUndoToast(message: string, onUndo: () => void): string {
  return toast(
    (t) => (
      <span className="flex items-center gap-3">
        <span>{message}</span>
        <button
          type="button"
          onClick={() => {
            toast.dismiss(t.id);
            onUndo();
          }}
          className="shrink-0 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
        >
          Undo
        </button>
      </span>
    ),
    { duration: 10_000 }
  );
}
