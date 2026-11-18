type CommentSheetProps = {
  username: string;
  text: string;
  posting: boolean;
  error: string | null;
  onPost: () => void;
  onClose: () => void;
};

/**
 * Shows exactly what will be posted, and from which account, before the
 * player confirms posting their score as a comment.
 */
export const CommentSheet = ({ username, text, posting, error, onPost, onClose }: CommentSheetProps) => (
  <div className="sheet-backdrop" onClick={onClose}>
    <div
      className="sheet"
      role="dialog"
      aria-labelledby="comment-title"
      onClick={(e) => e.stopPropagation()}
    >
      <header className="sheet-head">
        <h2 id="comment-title">Post score as comment</h2>
        <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      <p className="caption sheet-note">
        This comment will be posted from <strong>your account, u/{username}</strong>, as a reply in the
        pinned results thread on this post. Everyone who views the post can see it.
      </p>

      <pre className="comment-preview">{text}</pre>

      <div className="action-row">
        <button type="button" className="paper-btn" onClick={onClose} disabled={posting}>
          Cancel
        </button>
        <button type="button" className="cta" onClick={onPost} disabled={posting}>
          {posting ? 'Posting…' : 'Post'}
        </button>
      </div>
      {error && (
        <p className="sheet-status bad" aria-live="polite">
          {error}
        </p>
      )}
    </div>
  </div>
);
