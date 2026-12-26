import React, { useState } from 'react';
import { CheckCircle2, Play, RotateCcw, Send, XCircle } from 'lucide-react';
import { CaseReport, GradeResult, LabApi, PaperQuestion, ResponseValue, RunResult, SavedAnswer, portalApi, toPortalError } from '../api';
import { Button, Chip, LANGUAGE_LABEL, OUTCOME_LABEL, cx } from '../ui';
import CodeEditor from './CodeEditor';
import Split from './Split';

interface Props {
  q: PaperQuestion;
  response: ResponseValue | null;
  saved?: SavedAnswer;
  onChange: (r: ResponseValue | null) => void;
  attemptId: string;
  lease: string;
  practice: boolean;
  available: string[] | null;
  flushNow: () => void;
  /** The practice area supplies its own calls and wording; an exam leaves these out. */
  api?: LabApi;
  arena?: boolean;
  onGraded?: (g: GradeResult) => void;
}

export const CaseList: React.FC<{ cases: CaseReport[] }> = ({ cases }) => (
  <ul className="space-y-2">
    {cases.map(c => (
      <li key={c.id} className="rounded-xl border border-gray-200 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-secondary">{c.visible ? `Sample ${c.id}` : c.group}</span>
          <span className={cx('inline-flex items-center gap-1 font-semibold', c.outcome === 'PASSED' ? 'text-emerald-700' : 'text-red-700')}>
            {c.outcome === 'PASSED' ? <CheckCircle2 size={14} aria-hidden="true" /> : <XCircle size={14} aria-hidden="true" />} {OUTCOME_LABEL[c.outcome] ?? c.outcome}
            {c.timeMs != null && <span className="font-normal text-gray-500"> · {c.timeMs} ms</span>}
          </span>
        </div>
        {c.visible && (
          <dl className="mt-2 grid gap-2 sm:grid-cols-3">
            <div><dt className="text-xs text-gray-500">Input</dt><dd><pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-2 font-mono text-xs">{c.input || '(none)'}</pre></dd></div>
            <div><dt className="text-xs text-gray-500">Expected</dt><dd><pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-2 font-mono text-xs">{c.expected}</pre></dd></div>
            <div><dt className="text-xs text-gray-500">Your output</dt><dd><pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-2 font-mono text-xs">{c.actual ?? '(none)'}</pre></dd></div>
            {c.stderr && <div className="sm:col-span-3"><dt className="text-xs text-gray-500">Error output</dt><dd><pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-red-50 p-2 font-mono text-xs text-red-800">{c.stderr}</pre>{plainError(c.stderr) && <p className="mt-1 text-xs text-gray-700">{plainError(c.stderr)}</p>}</dd></div>}
          </dl>
        )}
      </li>
    ))}
  </ul>
);

/**
 * What a common Python error means, in plain words. It explains the message the student is
 * already looking at; it does not write the program for them.
 */
export const plainError = (stderr?: string | null): string | null => {
  if (!stderr) return null;
  const many = stderr.match(/ValueError: invalid literal for int\(\) with base 10: '([^']*)'/);
  if (many) {
    return /\s/.test(many[1].trim())
      ? `In plain words: this line of input holds several values ('${many[1].trim().slice(0, 40)}'), so it cannot be turned into one whole number. Check in the question how the input is given.`
      : `In plain words: '${many[1].slice(0, 40)}' is not a whole number, so int() cannot read it. Check which line of the input your program is reading here.`;
  }
  if (/ValueError: could not convert string to float/.test(stderr)) return 'In plain words: the text being read is not a number, so float() cannot read it. Check which line of the input your program is reading here.';
  if (/EOFError/.test(stderr)) return 'In plain words: your program asked for more lines of input than the test gives. Check the input format in the question: several values may be on one line.';
  if (/IndentationError|TabError/.test(stderr)) return 'In plain words: the spaces at the start of a line are not lined up. Lines inside the same block must start at the same position.';
  if (/SyntaxError/.test(stderr)) return 'In plain words: Python could not read this line. Look for a missing bracket, quote or colon on that line or the line before.';
  if (/NameError: name '([^']+)' is not defined/.test(stderr)) return `In plain words: the name '${stderr.match(/NameError: name '([^']+)'/)![1]}' is used before it is given a value, or it is spelled differently somewhere.`;
  if (/IndexError/.test(stderr)) return 'In plain words: the program asked for a position that is not in the list or string. Remember that positions start at 0.';
  if (/KeyError/.test(stderr)) return 'In plain words: the program looked up a key that is not in the dictionary.';
  if (/TypeError: .*(int|str|list|NoneType)/.test(stderr)) return 'In plain words: two different kinds of value are being used together (for example text and a number). Convert one of them first.';
  if (/ZeroDivisionError/.test(stderr)) return 'In plain words: the program divided by zero.';
  return null;
};

const CodeWorkspace: React.FC<Props> = ({ q, response, saved, onChange, attemptId, lease, practice, available, flushNow, api, arena, onGraded }) => {
  const spec = q.body.code ?? { languages: [] };
  // Only languages that can really run on this server are offered.
  const languages = spec.languages.filter(l => !available || available.includes(l));
  const language = response?.language && languages.includes(response.language) ? response.language : languages[0] ?? spec.languages[0] ?? 'python';
  const starter = spec.starter?.[language] ?? '';
  const source = response?.text ?? starter;

  const [tab, setTab] = useState<'input' | 'output' | 'samples' | 'graded'>('input');
  const [panelOpen, setPanelOpen] = useState(true);
  const [stdin, setStdin] = useState('');
  const [busy, setBusy] = useState<'' | 'run' | 'samples' | 'grade'>('');
  const [run, setRun] = useState<RunResult | null>(null);
  const [samples, setSamples] = useState<RunResult | null>(null);
  const [graded, setGraded] = useState<GradeResult | null>(null);
  const [problem, setProblem] = useState('');
  const [fontSize, setFontSize] = useState(14);
  const [plain, setPlain] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const submissions = graded?.submissions ?? saved?.submissions ?? 0;

  const setSource = (text: string) => onChange({ text, language, drafts: response?.drafts ?? null });
  const switchLanguage = (next: string) => {
    // Each language keeps its own draft, so switching back loses nothing.
    const drafts = { ...(response?.drafts ?? {}), [language]: source };
    onChange({ text: drafts[next] ?? spec.starter?.[next] ?? '', language: next, drafts });
  };

  const call = async (kind: 'run' | 'samples' | 'grade') => {
    setBusy(kind);
    setProblem('');
    setPanelOpen(true);   // whatever comes back must be seen
    flushNow();
    try {
      if (kind === 'grade') {
        const g = api ? await api.grade({ text: source, language }) : await portalApi.gradeQuestion(attemptId, lease, q.id, { text: source, language });
        setGraded(g);
        setTab('graded');
        onGraded?.(g);
      } else {
        const body = { language, source, stdin, samples: kind === 'samples' };
        const r = api ? await api.runCode(body) : await portalApi.runCode(attemptId, lease, q.id, body);
        if (kind === 'samples') { setSamples(r); setTab('samples'); } else { setRun(r); setTab('output'); }
      }
    } catch (err) { setProblem(toPortalError(err).message); } finally { setBusy(''); }
  };

  const statement = (
    <div className="space-y-4 pr-1">
      {arena ? (() => {
        // A practice statement has three parts: what to do, what comes in, what to print.
        const [task, rest = ''] = q.body.prompt.split('\n\nInput\n');
        const [input, output = ''] = rest.split('\n\nOutput\n');
        return (
          <div id="question-text" className="space-y-3">
            <p className="whitespace-pre-wrap text-base text-secondary">{task}</p>
            {input && <div><h2 className="text-sm font-semibold text-secondary">Input</h2><p className="whitespace-pre-wrap text-sm text-gray-700">{input}</p></div>}
            {output && <div><h2 className="text-sm font-semibold text-secondary">Output</h2><p className="whitespace-pre-wrap text-sm text-gray-700">{output}</p></div>}
          </div>
        );
      })() : <h1 className={`whitespace-pre-wrap font-medium text-secondary ${q.body.prompt.length > 500 ? 'text-[15px] leading-relaxed' : 'text-lg'}`} id="question-text">{q.body.prompt}</h1>}
      {spec.constraints && <div><h2 className="text-sm font-semibold text-secondary">Constraints</h2><p className="whitespace-pre-wrap text-sm text-gray-700">{spec.constraints}</p></div>}
      <p className="text-sm text-gray-600">Time limit {((spec.timeLimitMs ?? 2000) / 1000).toFixed(1)} s per test · memory {spec.memoryMb ?? 256} MB. Read from standard input, print to standard output.</p>
      {(spec.samples ?? []).map((s, i) => (
        <div key={i} className="rounded-xl border border-gray-200 p-3">
          <h2 className="text-sm font-semibold text-secondary">Example {i + 1}</h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <div><p className="text-xs text-gray-500">Input</p><pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-2 font-mono text-sm">{s.input}</pre></div>
            <div><p className="text-xs text-gray-500">Output</p><pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-2 font-mono text-sm">{s.output}</pre></div>
          </div>
          {s.explanation && <p className="mt-2 text-sm text-gray-600">{s.explanation}</p>}
        </div>
      ))}
      {arena ? (
        <div className="rounded-xl bg-orange-50 p-3 text-sm text-gray-800">
          <p className="font-semibold text-secondary">How it is judged</p>
          <p><strong>Submit</strong> runs your code on every test, including hidden ones that check unusual inputs and speed. You earn points for the share of tests you pass, and the problem is solved when you pass them all. Submit as often as you like: your best result counts.</p>
        </div>
      ) : (
        <div className="rounded-xl bg-orange-50 p-3 text-sm text-gray-800">
          <p className="font-semibold text-secondary">What gets marked</p>
          <p><strong>Submit for grading</strong> marks this question only and the test carries on. Your most recent submission is the one that counts.
            If you never press it, the code saved when the test ends is marked. {submissions > 0 ? `Submitted ${submissions} time${submissions === 1 ? '' : 's'} so far.` : ''}</p>
        </div>
      )}
    </div>
  );

  const tabs: { id: typeof tab; label: string }[] = [
    { id: 'input', label: 'Your input' }, { id: 'output', label: 'Output' }, { id: 'samples', label: 'Sample tests' }, { id: 'graded', label: arena ? 'Result' : 'Grading' },
  ];

  const workbench = (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-3 py-2">
        <label className="flex items-center gap-2 text-sm"><span className="sr-only">Language</span>
          <select value={language} onChange={e => switchLanguage(e.target.value)} className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary">
            {languages.map(l => <option key={l} value={l}>{LANGUAGE_LABEL[l] ?? l}</option>)}
          </select></label>
        <div className="flex items-center gap-1" role="group" aria-label="Editor text size">
          <button type="button" onClick={() => setFontSize(s => Math.max(11, s - 1))} aria-label="Smaller text" className="h-8 w-8 rounded-lg border border-gray-200 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">A−</button>
          <button type="button" onClick={() => setFontSize(s => Math.min(24, s + 1))} aria-label="Larger text" className="h-8 w-8 rounded-lg border border-gray-200 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">A+</button>
        </div>
        <label className="flex items-center gap-1.5 text-xs text-gray-600"><input type="checkbox" checked={plain} onChange={e => setPlain(e.target.checked)} className="accent-[#FF6A00]" /> Plain text editor</label>
        <button type="button" onClick={() => setConfirmReset(true)} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-600 hover:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <RotateCcw size={13} aria-hidden="true" /> Reset code
        </button>
      </div>
      {confirmReset && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 px-3 py-2 text-sm" role="alertdialog" aria-label="Reset code">
          <span>Replace your {LANGUAGE_LABEL[language] ?? language} code with the starting code? This cannot be undone.</span>
          <span className="flex gap-2"><Button tone="ghost" className="min-h-8 px-3" onClick={() => setConfirmReset(false)}>Keep my code</Button>
            <Button tone="danger" className="min-h-8 px-3" onClick={() => { setSource(starter); setConfirmReset(false); }}>Reset</Button></span>
        </div>
      )}
      <div className="min-h-48 flex-1 overflow-hidden">
        <CodeEditor value={source} onChange={setSource} language={language} fontSize={fontSize} plain={plain} label={`${LANGUAGE_LABEL[language] ?? language} code editor`} onRun={() => call('run')} />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-gray-200 px-3 py-2">
        <Button tone="ghost" className="min-h-9 px-3" busy={busy === 'run'} disabled={!!busy} onClick={() => call('run')}><Play size={14} aria-hidden="true" /> Run</Button>
        <Button tone="ghost" className="min-h-9 px-3" busy={busy === 'samples'} disabled={!!busy} onClick={() => call('samples')}>Run samples</Button>
        <Button tone="dark" className="ml-auto min-h-9 px-3" busy={busy === 'grade'} disabled={!!busy || !source.trim()} onClick={() => call('grade')}><Send size={14} aria-hidden="true" /> {arena ? 'Submit' : 'Submit for grading'}</Button>
      </div>
      <div className="border-t border-gray-200">
        <div role="tablist" aria-label="Results" className="flex gap-1 px-2 pt-1">
          {tabs.map(t => <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setPanelOpen(true); }}
            className={cx('rounded-t-lg px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', tab === t.id && panelOpen ? 'bg-gray-100 text-secondary' : 'text-gray-500')}>{t.label}</button>)}
          {/* A long program needs the room more than the results do. */}
          <button type="button" aria-expanded={panelOpen} onClick={() => setPanelOpen(o => !o)}
            className="ml-auto rounded-lg px-3 py-1.5 text-xs font-semibold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {panelOpen ? 'Hide this panel: more room for code' : 'Show this panel'}
          </button>
        </div>
        <div className={cx('overflow-auto bg-gray-50 p-3 text-sm', panelOpen ? 'h-44' : 'hidden')} role="tabpanel" aria-live="polite">
          {problem && <p className="mb-2 rounded-lg bg-red-50 p-2 text-red-800" role="alert">{problem}</p>}
          {tab === 'input' && (
            <label className="block"><span className="mb-1 block text-xs text-gray-500">Typed here, read by your program as standard input when you press Run.</span>
              <textarea value={stdin} onChange={e => setStdin(e.target.value)} rows={4} spellCheck={false} className="w-full rounded-lg border border-gray-200 p-2 font-mono text-sm select-text focus:outline-none focus:ring-2 focus:ring-primary" /></label>
          )}
          {tab === 'output' && (!run ? <p className="text-gray-500">Press Run to see what your program prints.</p> : (
            <div className="space-y-2">
              <p className="flex flex-wrap items-center gap-2"><Chip tone={run.status === 'OK' ? 'green' : 'red'}>{OUTCOME_LABEL[run.status] ?? run.status}</Chip>
                {run.timeMs != null && <span className="text-xs text-gray-500">{run.timeMs} ms</span>}{run.memoryKb != null && <span className="text-xs text-gray-500">{Math.round(run.memoryKb / 1024)} MB peak</span>}</p>
              {run.compileError && <pre className="whitespace-pre-wrap rounded-lg bg-red-50 p-2 font-mono text-xs text-red-800">{run.compileError}</pre>}
              {run.stdout != null && <div><p className="text-xs text-gray-500">Output</p><pre className="whitespace-pre-wrap rounded-lg bg-white p-2 font-mono text-xs">{run.stdout || '(nothing printed)'}</pre></div>}
              {run.stderr && <div><p className="text-xs text-gray-500">Error output</p><pre className="whitespace-pre-wrap rounded-lg bg-red-50 p-2 font-mono text-xs text-red-800">{run.stderr}</pre>{plainError(run.stderr) && <p className="mt-1 text-xs text-gray-700">{plainError(run.stderr)}</p>}</div>}
            </div>
          ))}
          {tab === 'samples' && (!samples ? <p className="text-gray-500">Press Run samples to try the examples from the question.</p> : (
            <div className="space-y-2">
              {samples.compileError ? <pre className="whitespace-pre-wrap rounded-lg bg-red-50 p-2 font-mono text-xs text-red-800">{samples.compileError}</pre>
                : <><p className="font-semibold text-secondary">{samples.passed} of {samples.total} sample tests passed</p><CaseList cases={samples.cases ?? []} /></>}
              <p className="text-xs text-gray-500">Passing the samples does not mean every test passes. The private tests also check edge cases and speed.</p>
            </div>
          ))}
          {tab === 'graded' && (!graded ? <p className="text-gray-500">{arena ? 'Press Submit to have your code judged on every test.' : `Nothing submitted for grading yet${submissions ? ' in this session' : ''}.`}</p> : (
            <div className="space-y-2">
              {arena ? (
                <p className="flex flex-wrap items-center gap-2 font-semibold text-secondary">
                  <Chip tone={graded.verdict === 'ACCEPTED' ? 'green' : graded.verdict === 'PARTIAL' ? 'amber' : 'red'}>
                    {graded.verdict === 'ACCEPTED' ? 'Solved' : graded.verdict === 'PARTIAL' ? 'Partly right' : graded.verdict === 'COMPILE_ERROR' ? 'Did not compile' : 'Not yet'}</Chip>
                  {graded.passed} of {graded.total} tests passed · {graded.awarded} of {graded.marks} points
                </p>
              ) : (
                <>
                  <p className="font-semibold text-secondary">Recorded at {new Date(graded.submittedAt).toLocaleTimeString()} · submission {graded.submissions} of {graded.limit}</p>
                  <p className="text-xs text-gray-600">{graded.rule}</p>
                </>
              )}
              {!graded.graded && <p className="rounded-lg bg-amber-50 p-2 text-amber-900">{graded.message}</p>}
              {graded.feedback?.compileError && <pre className="whitespace-pre-wrap rounded-lg bg-red-50 p-2 font-mono text-xs text-red-800">{graded.feedback.compileError}</pre>}
              {practice && !arena && graded.awarded != null && <p className="font-semibold">Marks: {graded.awarded} of {graded.marks}</p>}
              {graded.feedback?.groups && <ul className="text-sm">{graded.feedback.groups.map(g => <li key={g.group}>{g.group}: {g.passed} of {g.total} passed</li>)}</ul>}
              {graded.feedback?.cases && <CaseList cases={graded.feedback.cases} />}
              {graded.feedback?.heldBack && <p className="text-xs text-gray-500">The private tests ran too. Their result is shown when results are released.</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  if (languages.length === 0) {
    return <div><h1 className="text-lg font-medium text-secondary">{q.body.prompt}</h1>
      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="alert">Running code is not available right now. You can still write your answer below; it is saved and will be marked.</p>
      <CodeEditor value={source} onChange={setSource} language={language} fontSize={fontSize} plain label="Code" height="320px" /></div>;
  }
  return <Split left={statement} right={workbench} label="Resize the question and the editor" />;
};

export default CodeWorkspace;
