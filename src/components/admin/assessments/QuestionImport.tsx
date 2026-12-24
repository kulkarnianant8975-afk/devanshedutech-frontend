import React, { useState } from 'react';
import { toPortalError } from '../../../portal/api';
import { IMPORT_TEMPLATE, ImportResult, StaffCourse, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, ErrorNote, useDialogFocus } from '../../../portal/ui';

/**
 * Brings many theory questions in from a spreadsheet saved as CSV. The file is checked first
 * and shown row by row; nothing is saved until "Import" is pressed, and a row with a problem
 * is never saved.
 */
const QuestionImport: React.FC<{ course: StaffCourse; onClose: (imported: boolean) => void }> = ({ course, onClose }) => {
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const boxRef = useDialogFocus<HTMLDivElement>(true, () => onClose(done));

  const run = async (text: string, commit: boolean) => {
    setBusy(true);
    setError('');
    try {
      const r = await staffApi.importQuestions(course.id, text, commit);
      setResult(r);
      if (commit) setDone(true);
    } catch (err) { setError(toPortalError(err).message); if (!commit) setResult(null); } finally { setBusy(false); }
  };

  const choose = async (file?: File) => {
    if (!file) return;
    setDone(false);
    setFileName(file.name);
    if (file.size > 1_000_000) { setError('That file is too large. Import up to 500 questions at a time.'); return; }
    const text = await file.text();
    setCsv(text);
    run(text, false);
  };

  const template = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + IMPORT_TEMPLATE], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'question-import-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div ref={boxRef} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="imp-title">
      <Card className="flex max-h-[90vh] w-full max-w-3xl flex-col p-6">
        <h3 id="imp-title" className="text-lg font-bold text-secondary">Import questions into {course.name}</h3>
        <p className="mt-1 text-sm text-gray-600">
          For multiple choice, numeric, short answer and written questions. Fill in the template in Excel or Google Sheets, save it as CSV, and choose it here.
          Coding, SQL and data science questions are written one at a time, because each is checked against its own solution.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-gray-200 bg-white px-5 text-sm font-semibold text-secondary hover:border-gray-400 focus-within:ring-2 focus-within:ring-primary">
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={e => choose(e.target.files?.[0])} />
            Choose a CSV file
          </label>
          <button type="button" onClick={template} className="rounded-lg text-sm font-semibold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Download the template</button>
          {fileName && <span className="text-sm text-gray-500">{fileName}</span>}
        </div>

        {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}

        {result && (
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
            <p className="text-sm font-semibold text-secondary" role="status">
              {done ? `${result.saved} question${result.saved === 1 ? '' : 's'} imported.` : `${result.ready} of ${result.total} rows are ready to import.`}
              {result.total - result.ready > 0 && ` ${result.total - result.ready} ${result.total - result.ready === 1 ? 'row has a problem and is' : 'rows have problems and are'} left out.`}
            </p>
            <table className="mt-2 w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="py-1 font-medium">Row</th><th className="py-1 font-medium">Question</th><th className="py-1 font-medium">Check</th></tr></thead>
              <tbody>
                {result.rows.map(r => (
                  <tr key={r.line} className="border-t border-gray-100 align-top">
                    <td className="py-1.5 pr-3 text-gray-500">{r.line}</td>
                    <td className="py-1.5 pr-3"><p className="font-medium text-secondary">{r.title || '(no title)'}</p><p className="text-xs text-gray-500">{r.type}{r.topic ? ` · ${r.topic}` : ''}</p></td>
                    <td className="py-1.5">
                      {r.problems.length === 0
                        ? <Chip tone="green">{r.saved ? 'Imported' : 'Ready'}</Chip>
                        : <ul className="space-y-0.5 text-xs text-red-700">{r.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-3">
          <Button tone="ghost" onClick={() => onClose(done)}>{done ? 'Close' : 'Cancel'}</Button>
          {!done && <Button busy={busy} disabled={!result || result.ready === 0} onClick={() => run(csv, true)}>Import {result?.ready ? `${result.ready} question${result.ready === 1 ? '' : 's'}` : ''}</Button>}
        </div>
      </Card>
    </div>
  );
};

export default QuestionImport;
