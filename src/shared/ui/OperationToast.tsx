import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTimes } from '@fortawesome/free-solid-svg-icons';

interface OperationToastProps {
  readonly message: string;
  readonly onDismiss: () => void;
}

export default function OperationToast({ message, onDismiss }: OperationToastProps) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed right-4 top-4 z-50 flex max-w-md items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-lg"
    >
      <p className="flex-1 break-words">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="rounded p-1 text-red-500 hover:bg-red-100 hover:text-red-700"
      >
        <FontAwesomeIcon icon={faTimes} />
      </button>
    </div>
  );
}
