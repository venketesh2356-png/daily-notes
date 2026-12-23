import type { AnchorHTMLAttributes, ImgHTMLAttributes } from 'react';
import { useFileLinks } from '../../hooks/useFileLinks';

/** A picture in a note, which may be one of the person's private uploads. */
export function FileImage({ src, alt, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  const { text, ready } = useFileLinks(src);
  return <img {...rest} src={ready ? text : undefined} alt={alt} />;
}

/** A link in a note, which may be to one of the person's private uploads. */
export function FileAnchor({
  href,
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { text } = useFileLinks(href);
  return (
    <a {...rest} href={text} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
