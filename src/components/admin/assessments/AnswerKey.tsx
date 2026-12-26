import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Printer } from 'lucide-react';
import { toPortalError } from '../../../portal/api';
import { KeyedPaper, StaffTest, staffApi } from '../../../portal/staffApi';
import { Button, Card, Chip, ErrorNote, Spinner, TYPE_LABEL, cx, formatDuration } from '../../../portal/ui';

const Code: React.FC<{ children: string }> = ({ children }) => (
  <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-gray-900 p-3 font-mono text-xs leading-relaxed text-gray-100">{children}</pre>
);

const Answer: React.FC<{ q: KeyedPaper['sections'][number]['questions'][number] }> = ({ q }) => {
  const { body, key } = q;
  if (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') {
    const correct = new Set(key?.correct ?? []);
    return (
      <ul className="space-y-1.5">
        {(body.options ?? []).map(o => (
          <li key={o.id} className={cx('flex items-start gap-2 rounded-lg border px-3 py-1.5 text-sm', correct.has(o.id) ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900' : 'border-gray-200 text-gray-700')}>
            {correct.has(o.id) ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-label="Correct answer" /> : <span className="inline-block w-4 shrink-0" />}
            <span className="whitespace-pre-wrap">{o.text}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (q.type === 'CODING' && key?.code) {
    const reference = Object.entries(key.code.reference ?? {}).filter(([, v]) => v?.trim());
    return (
      <div className="space-y-3">
        {reference.map(([language, source]) => (
          <div key={language}><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">Correct program ({language})</p><Code>{source}</Code></div>
        ))}
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-600">Tests it is marked on ({key.code.tests.length}): each one that passes earns an equal share</p>
          <div className="space-y-2">
            {key.code.tests.map((t, i) => (
              <div key={t.id} className="grid gap-2 rounded-lg border border-gray-200 p-2 sm:grid-cols-2">
                <div><p className="mb-1 text-xs text-gray-500">Test {i + 1}: the program is given {t.visible && <Chip tone="blue">students see this one</Chip>}</p><pre className="whitespace-pre-wrap rounded bg-gray-50 p-2 font-mono text-xs">{t.input || '(nothing)'}</pre></div>
                <div><p className="mb-1 text-xs text-gray-500">It must print</p><pre className="whitespace-pre-wrap rounded bg-emerald-50 p-2 font-mono text-xs">{t.expected || '(nothing)'}</pre></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (q.type === 'SQL' && key?.sql) {
    return (
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">Correct query</p>
        <Code>{key.sql.reference}</Code>
        <p className="mt-1 text-xs text-gray-600">A student is right when their query gives the same rows{key.sql.orderMatters ? ', in the same order' : ' (the order of the rows does not matter)'}.</p>
      </div>
    );
  }
  if (q.type === 'NUMERIC') return <p className="text-sm"><span className="font-semibold text-emerald-800">Correct answer:</span> {key?.value}{key?.tolerance ? ` (± ${key.tolerance})` : ''}{body.unit ? ` ${body.unit}` : ''}</p>;
  if (key?.accepted?.length) return <p className="text-sm"><span className="font-semibold text-emerald-800">Accepted answers:</span> {key.accepted.join(' / ')}</p>;
  if (q.type === 'DATA_SCIENCE' && key?.ds) return <p className="text-sm text-gray-700">Marked by the model&apos;s score: no marks at {key.ds.zeroAt}, full marks at {key.ds.fullAt}.</p>;
  return <p className="text-sm text-gray-700"><span className="font-semibold">Marked by the teacher.</span> {key?.rubric ?? ''}</p>;
};

/** The whole paper of one test with every correct answer, on one page. For staff only. */
const AnswerKey: React.FC<{ test: StaffTest; onClose: () => void }> = ({ test, onClose }) => {
  const [paper, setPaper] = useState<KeyedPaper | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { staffApi.answerKey(test.id).then(setPaper).catch(err => setError(toPortalError(err).message)); }, [test.id]);

  if (error) return <div className="space-y-3"><ErrorNote>{error}</ErrorNote><Button tone="ghost" onClick={onClose}>Back to the tests</Button></div>;
  if (!paper) return <Spinner />;
  // Questions are numbered straight through the paper, across its parts.
  const firstNumber = paper.sections.map((_, si) => paper.sections.slice(0, si).reduce((n, x) => n + x.questions.length, 0) + 1);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button onClick={onClose} className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden="true" /> Back to the tests</button>
        <Button tone="ghost" onClick={() => window.print()}><Printer size={15} aria-hidden="true" /> Print</Button>
      </div>
      <Card className="p-6">
        <h3 className="text-xl font-bold text-secondary">{paper.test.title}: questions and answers</h3>
        <p className="text-sm text-gray-600">{paper.test.questions} questions · {paper.test.totalMarks} marks · {formatDuration(paper.test.durationSeconds)}</p>
        <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">This page shows every correct answer. Only staff can open it; do not show it on a screen students can see.
          {paper.test.shuffled ? ' Each student gets the questions and options in a different order, so their “Question 3” may not be this Question 3.' : ''}</p>
      </Card>
      {paper.sections.map((s, si) => (
        <section key={si} className="space-y-3">
          <h4 className="text-lg font-bold text-secondary">{s.title || `Part ${si + 1}`} <span className="text-sm font-normal text-gray-500">{s.questions.length} questions · {s.marks} marks{s.countBest ? ` · students solve any ${s.countBest}, their best ${s.countBest} count` : ''}</span></h4>
          {s.questions.map((q, qi) => {
            const number = firstNumber[si] + qi;
            const lab = q.type === 'CODING' || q.type === 'SQL';
            return (
              <Card key={q.id} className="space-y-3 p-5 break-inside-avoid">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-secondary">Question {number} <span className="ml-1 text-sm font-normal text-gray-500">{TYPE_LABEL[q.type]}</span></p>
                  <Chip tone="gray">{q.marks} mark{q.marks === 1 ? '' : 's'}</Chip>
                </div>
                {lab ? (
                  <details open={q.body.prompt.length < 400}>
                    <summary className="cursor-pointer text-sm font-semibold text-secondary">{q.title || q.body.prompt.split('\n')[0]}</summary>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-gray-800">{q.body.prompt}</p>
                  </details>
                ) : <p className="whitespace-pre-wrap text-sm font-medium text-secondary">{q.body.prompt}</p>}
                {q.body.snippet && <Code>{q.body.snippet}</Code>}
                <Answer q={q} />
                {q.key?.explanation && <p className="text-sm text-gray-600"><span className="font-semibold">Why:</span> {q.key.explanation}</p>}
              </Card>
            );
          })}
        </section>
      ))}
    </div>
  );
};

export default AnswerKey;
