import type { ReactElement } from 'react';
import { hasInlineMarkup, renderInline } from './inlineMarkdown';

interface FormattedFieldProps {
  /** The text box itself. Its text and look are copied for the formatted view. */
  children: ReactElement<{ value?: string | number | readonly string[]; className?: string }>;
  onOpenWikiLink?: (title: string) => void;
}

/**
 * Shows bold, italic, links and code as they will look, until you click into the
 * text box. Then you see and edit the plain symbols. See .formatted-field in index.css.
 */
export default function FormattedField({ children, onOpenWikiLink }: FormattedFieldProps) {
  const text = String(children.props.value ?? '');
  const formatted = hasInlineMarkup(text);
  return (
    <div className={`formatted-field ${formatted ? 'is-formatted' : ''}`}>
      {children}
      {formatted && (
        <div className={`${children.props.className ?? ''} formatted-text`}>
          {renderInline(text, 'f', onOpenWikiLink)}
        </div>
      )}
    </div>
  );
}
