import React, { useEffect, useState } from 'react';
import mammoth from 'mammoth';
import DOMPurify from 'dompurify';
import { slugifyHeading } from '../utils/formats';
import type { TocItem } from '../types';

interface DocxViewerProps {
  data: Uint8Array;
  onOutlineExtracted?: (items: TocItem[]) => void;
}

export const DocxViewer: React.FC<DocxViewerProps> = ({ data, onOutlineExtracted }) => {
  const [html, setHtml] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function convert() {
      try {
        const arrayBuffer = data.buffer.slice(
          data.byteOffset,
          data.byteOffset + data.byteLength
        ) as ArrayBuffer;
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (cancelled) return;
        const clean = DOMPurify.sanitize(result.value);

        // Inject IDs into headings for TOC
        const parser = new DOMParser();
        const doc = parser.parseFromString(clean, 'text/html');
        const toc: TocItem[] = [];
        const used = new Map<string, number>();
        doc.querySelectorAll('h1, h2, h3, h4').forEach((el) => {
          const text = el.textContent?.trim() || '';
          if (!text) return;
          const base = slugifyHeading(text);
          const count = used.get(base) || 0;
          used.set(base, count + 1);
          const id = count === 0 ? base : `${base}-${count}`;
          el.id = id;
          toc.push({ id, level: Number(el.tagName[1]), text });
        });
        setHtml(doc.body.innerHTML);
        onOutlineExtracted?.(toc);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'DOCX 解析失败');
          setLoading(false);
        }
      }
    }

    convert();
    return () => {
      cancelled = true;
    };
  }, [data]);

  if (loading) {
    return (
      <div className="py-16 text-center text-sm" style={{ color: 'var(--ink-subtle)' }}>
        正在解析 Word 文档…
      </div>
    );
  }
  if (error) {
    return (
      <div className="py-16 text-center text-sm text-red-500">
        无法解析 DOCX：{error}
      </div>
    );
  }
  return <div className="folio-prose" dangerouslySetInnerHTML={{ __html: html }} />;
};

export default DocxViewer;
