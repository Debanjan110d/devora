'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Play, XCircle } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import { aiApi, api } from '../../../lib/api';

export default function PracticePage() {
  const { user } = useAuth();
  const [topics, setTopics] = useState([]);
  const [summary, setSummary] = useState(null);
  const [activeTopic, setActiveTopic] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [grade, setGrade] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadInitial = useCallback(async () => {
    try {
      const [ov, pSum] = await Promise.all([api.getOverview('30d'), api.getPracticeSummary()]);
      setSummary(pSum);

      const langEdits = {};
      for (const l of ov.languages || []) {
        langEdits[l.languageId] = l.editEventCount;
      }
      const recommended = await aiApi.recommendTopics(langEdits);
      setTopics(recommended);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadInitial();
    }
  }, [user, loadInitial]);

  async function startTopic(topic) {
    setError('');
    setGrade(null);
    setAnswers({});
    setActiveTopic(topic);
    try {
      const qs = await aiApi.startSession(topic.topic_id, 3);
      setQuestions(qs);
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitAnswers(e) {
    e.preventDefault();
    if (!activeTopic) return;
    setError('');
    try {
      const payload = questions.map((q) => ({
        question_id: q.question_id,
        selected_index: Number(answers[q.question_id] ?? -1)
      }));
      const result = await aiApi.gradeSession(activeTopic.topic_id, payload);
      setGrade(result);

      await api.recordPracticeAttempt({
        topicId: activeTopic.topic_id,
        languageId: activeTopic.language_id,
        score: result.score,
        totalQuestions: result.total_questions
      });
      const updatedSum = await api.getPracticeSummary();
      setSummary(updatedSum);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">Contextual Learning</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Coding Practice &amp; Rapid-Fire Drills</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Topics are prioritized based on the programming languages you actively edit in VS Code.
          </p>
        </div>
        {summary && (
          <div className="rounded-xl border border-[#1E293B] bg-[#0D121A] px-4 py-2 text-right">
            <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">Practice Accuracy</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400">
              {summary.accuracyPercent}%{' '}
              <span className="text-xs font-normal text-[#94A3B8]">({summary.totalSessions} sessions)</span>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Recommended Practice Tracks
          </h2>
          {loading ? (
            <div className="h-40 animate-pulse rounded-2xl border border-[#1E293B] bg-[#0D121A]" />
          ) : (
            topics.map((t) => (
              <div
                key={t.topic_id}
                className={`rounded-2xl border p-4 transition-colors ${
                  activeTopic?.topic_id === t.topic_id
                    ? 'border-sky-500/40 bg-[#141C28]'
                    : 'border-[#1E293B] bg-[#0D121A]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded bg-[#06090F] px-2 py-0.5 text-[11px] font-semibold uppercase text-emerald-400">
                      {t.language_id} · {t.difficulty}
                    </span>
                    <h3 className="mt-2 text-sm font-semibold text-white">{t.title}</h3>
                    <p className="mt-1 text-xs text-[#94A3B8]">{t.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startTopic(t)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Start</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6 lg:col-span-7">
          {!activeTopic ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
              <BookOpen className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-white">Select a topic to begin a quick drill</h2>
              <p className="mt-1 max-w-md text-xs text-[#94A3B8]">
                Each drill includes output-prediction, debugging, and conceptual questions with instant explanations.
              </p>
            </div>
          ) : (
            <form onSubmit={submitAnswers} className="space-y-6">
              <div className="border-b border-[#1E293B] pb-3">
                <h2 className="text-base font-semibold text-white">{activeTopic.title}</h2>
                <p className="text-xs text-[#94A3B8]">{questions.length} question(s)</p>
              </div>

              {questions.map((q, idx) => {
                const res = grade?.results?.find((r) => r.question_id === q.question_id);
                return (
                  <div key={q.question_id} className="space-y-3 rounded-xl border border-[#1E293B] bg-[#06090F] p-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                      Q{idx + 1} · {q.kind.replace('_', ' ')}
                    </div>
                    <p className="text-sm font-medium text-white">{q.prompt}</p>
                    {q.code_snippet && (
                      <pre className="font-mono-num overflow-x-auto rounded-lg border border-[#1E293B] bg-[#0D121A] p-3 text-xs text-emerald-200">
                        <code>{q.code_snippet}</code>
                      </pre>
                    )}
                    <div className="space-y-2">
                      {q.options.map((opt, oi) => (
                        <label
                          key={oi}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                            answers[q.question_id] === oi
                              ? 'border-sky-500 bg-sky-500/10 text-white'
                              : 'border-[#1E293B] text-[#CBD5E1] hover:bg-[#141C28]'
                          }`}
                        >
                          <input
                            type="radio"
                            name={q.question_id}
                            required
                            checked={answers[q.question_id] === oi}
                            onChange={() => setAnswers({ ...answers, [q.question_id]: oi })}
                            disabled={Boolean(grade)}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>

                    {res && (
                      <div
                        className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                          res.correct
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-red-500/40 bg-red-500/10 text-red-200'
                        }`}
                      >
                        {res.correct ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                        )}
                        <div>
                          <div className="font-semibold">
                            {res.correct ? 'Correct' : `Incorrect (Answer: ${q.options[res.correct_index]})`}
                          </div>
                          <p className="mt-0.5 text-[#CBD5E1]">{res.explanation}</p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {!grade ? (
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Submit &amp; Check Answers
                </button>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <div className="text-sm font-semibold text-white">
                    Score: {grade.score} / {grade.total_questions} ({grade.accuracy_percent}%)
                  </div>
                  <button
                    type="button"
                    onClick={() => startTopic(activeTopic)}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    Practice Again
                  </button>
                </div>
              )}
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
