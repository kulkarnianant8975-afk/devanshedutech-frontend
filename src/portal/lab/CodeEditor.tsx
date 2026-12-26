import React, { Suspense, lazy, useEffect, useState } from 'react';
import type { Extension } from '@codemirror/state';

/**
 * The code editor used in labs.
 *
 * CodeMirror gives syntax colours, line numbers and indentation. A screen reader, or anyone
 * who prefers it, can switch to a plain text box that holds exactly the same text: the editor
 * is a convenience, never the only way in.
 */
const CodeMirror = lazy(() => import('@uiw/react-codemirror'));

const loaders: Record<string, () => Promise<Extension>> = {
  python: () => import('@codemirror/lang-python').then(m => m.python()),
  javascript: () => import('@codemirror/lang-javascript').then(m => m.javascript()),
  java: () => import('@codemirror/lang-java').then(m => m.java()),
  c: () => import('@codemirror/lang-cpp').then(m => m.cpp()),
  cpp: () => import('@codemirror/lang-cpp').then(m => m.cpp()),
  sql: () => import('@codemirror/lang-sql').then(m => m.sql({ dialect: m.PostgreSQL, upperCaseKeywords: false })),
};

interface Props {
  value: string;
  onChange: (value: string) => void;
  language: string;
  fontSize: number;
  plain: boolean;
  label: string;
  height?: string;
  readOnly?: boolean;
  onRun?: () => void;
}

const CodeEditor: React.FC<Props> = ({ value, onChange, language, fontSize, plain, label, height = '100%', readOnly, onRun }) => {
  const [extension, setExtension] = useState<Extension | null>(null);

  useEffect(() => {
    let live = true;
    const load = loaders[language];
    if (!load) return;
    load().then(ext => { if (live) setExtension(ext); }).catch(() => undefined);
    return () => { live = false; };
  }, [language]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (onRun && (e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onRun(); }
  };

  const textarea = (
    <textarea aria-label={label} value={value} readOnly={readOnly} spellCheck={false} onChange={e => onChange(e.target.value)} onKeyDown={onKeyDown}
      style={{ fontSize, height, tabSize: 4 }}
      className="block w-full resize-none border-0 bg-white p-3 font-mono leading-relaxed text-secondary select-text focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary" />
  );
  if (plain) return textarea;

  // The library puts its own div between this box and the editor. It must be given the box's
  // height too, or the editor grows as tall as the program and cannot be scrolled.
  return (
    <div onKeyDown={onKeyDown} style={{ fontSize, height }} className="portal-code-editor overflow-hidden select-text [&>div]:h-full [&_.cm-editor]:h-full [&_.cm-scroller]:overflow-auto [&_.cm-editor.cm-focused]:outline-2 [&_.cm-editor.cm-focused]:outline-[#FF6A00] [&_.cm-scroller]:font-mono">
      <Suspense fallback={textarea}>
        <CodeMirror value={value} onChange={onChange} extensions={extension ? [extension] : []} height={height} readOnly={readOnly}
          aria-label={label} basicSetup={{ lineNumbers: true, foldGutter: false, autocompletion: false, highlightActiveLine: true, tabSize: 4, indentOnInput: true }} />
      </Suspense>
    </div>
  );
};

export default CodeEditor;
