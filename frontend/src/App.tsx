import { useEffect, useState, useCallback, useRef } from 'react';

const API = 'http://localhost:8000';

type Submission = {
  id: string;
  exam_id: string;
  student_id: string;
  ocr_markdown: string;
  final_score: number | null;
  final_justification: string | null;
  status: string;
  created_at: string | null;
};

type Stats = {
  total: number;
  pending: number;
  approved: number;
  overridden: number;
  avg_score: number;
};

// ─── Toast Notification ───────────────────────────────────────────────────────

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3000);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div className="fixed bottom-6 right-6 z-50 fade-in">
      <div className="bg-emerald-600/90 backdrop-blur-lg text-white px-5 py-3 rounded-xl shadow-2xl shadow-emerald-500/20 flex items-center gap-3 text-sm font-medium">
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
        {message}
      </div>
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, accent }: { label: string; value: string | number; icon: string; accent: string }) {
  return (
    <div className="stat-card">
      <div className={`absolute top-0 right-0 w-24 h-24 rounded-full blur-3xl opacity-10 ${accent}`} />
      <div className="flex items-center gap-3 mb-3">
        <span className="text-xl">{icon}</span>
        <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-3xl font-extrabold tracking-tight">{value}</div>
    </div>
  );
}

// ─── Score Ring ────────────────────────────────────────────────────────────────

function ScoreRing({ score }: { score: number | null }) {
  if (score === null) return <span className="text-slate-500 text-sm">—</span>;
  const pct = score;
  const color = pct >= 80 ? 'text-emerald-400' : pct >= 50 ? 'text-amber-400' : 'text-rose-400';
  const strokeColor = pct >= 80 ? '#34d399' : pct >= 50 ? '#fbbf24' : '#fb7185';
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="relative flex items-center justify-center w-14 h-14">
      <svg className="w-14 h-14 -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="3" className="text-slate-800" />
        <circle cx="22" cy="22" r={r} fill="none" stroke={strokeColor} strokeWidth="3" strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" style={{ transition: 'stroke-dashoffset 0.6s ease' }} />
      </svg>
      <span className={`absolute text-xs font-bold ${color}`}>{score}</span>
    </div>
  );
}

// ─── Upload Panel ─────────────────────────────────────────────────────────────

function UploadPanel({ onUpload }: { onUpload: () => void }) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [examId, setExamId] = useState('EXAM-201');
  const [studentId, setStudentId] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    if (!studentId.trim()) { alert('Enter a student ID first.'); return; }
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('exam_id', examId);
    fd.append('student_id', studentId);
    try {
      await fetch(`${API}/api/upload`, { method: 'POST', body: fd });
      setStudentId('');
      onUpload();
    } catch (err) {
      console.error(err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="glass-card p-6 fade-in">
      <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
        <span>📤</span> Upload Answer Sheet
      </h3>
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <label className="block text-xs text-slate-500 mb-1 font-medium">Exam ID</label>
          <input
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1 font-medium">Student ID</label>
          <input
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            placeholder="e.g. Jane-Doe"
            className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
          />
        </div>
      </div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); }}
        onClick={() => fileRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all duration-200 ${
          dragging
            ? 'border-blue-500/60 bg-blue-500/5'
            : 'border-slate-700/50 hover:border-slate-600 hover:bg-slate-800/30'
        }`}
      >
        <input ref={fileRef} type="file" className="hidden" accept="image/*" onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />
        {uploading ? (
          <div className="flex items-center justify-center gap-2 text-blue-400">
            <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-400 border-t-transparent" />
            <span className="text-sm font-medium">Uploading & queuing...</span>
          </div>
        ) : (
          <>
            <div className="text-2xl mb-2">📄</div>
            <p className="text-sm text-slate-400">Drop an image here or <span className="text-blue-400 font-medium">click to browse</span></p>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────

type PlagiarismPair = { student_a: string; student_b: string; similarity: number };
type ExamInfo = { id: string; title: string; rubric: string; submission_count: number };

function App() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, pending: 0, approved: 0, overridden: 0, avg_score: 0 });
  const [loading, setLoading] = useState(true);
  const [selectedSub, setSelectedSub] = useState<Submission | null>(null);
  const [overrideScore, setOverrideScore] = useState<number | ''>('');
  const [overrideReason, setOverrideReason] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  // Rubric editor
  const [showRubric, setShowRubric] = useState(false);
  const [exams, setExams] = useState<ExamInfo[]>([]);
  const [newExamId, setNewExamId] = useState('');
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newRubric, setNewRubric] = useState('');
  // Plagiarism
  const [showPlagiarism, setShowPlagiarism] = useState(false);
  const [plagiarismExamId, setPlagiarismExamId] = useState('');
  const [plagiarismResults, setPlagiarismResults] = useState<PlagiarismPair[]>([]);
  const [plagiarismLoading, setPlagiarismLoading] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [subRes, statsRes] = await Promise.all([
        fetch(`${API}/api/submissions`),
        fetch(`${API}/api/stats`)
      ]);
      const subData = await subRes.json();
      const statsData = await statsRes.json();
      setSubmissions(subData);
      setStats(statsData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 4000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleApprove = async () => {
    if (!selectedSub) return;
    await fetch(`${API}/api/submissions/${selectedSub.id}/approve`, { method: 'POST' });
    setToast(`✅ Approved grade for ${selectedSub.student_id}`);
    setSelectedSub(null);
    fetchData();
  };

  const handleOverride = async () => {
    if (!selectedSub || overrideScore === '') return;
    await fetch(`${API}/api/submissions/${selectedSub.id}/override`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ new_score: Number(overrideScore), new_justification: overrideReason })
    });
    setToast(`📝 Overrode grade for ${selectedSub.student_id}`);
    setSelectedSub(null);
    fetchData();
  };

  // ── Rubric CRUD ──
  const fetchExams = async () => {
    const res = await fetch(`${API}/api/exams`);
    setExams(await res.json());
  };
  const createExam = async () => {
    if (!newExamId || !newExamTitle || !newRubric) return;
    await fetch(`${API}/api/exams`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: newExamId, title: newExamTitle, rubric: newRubric })
    });
    setNewExamId(''); setNewExamTitle(''); setNewRubric('');
    setToast('📋 Exam rubric created'); fetchExams();
  };

  // ── Plagiarism Check ──
  const runPlagiarismCheck = async () => {
    if (!plagiarismExamId) return;
    setPlagiarismLoading(true);
    const res = await fetch(`${API}/api/plagiarism/${plagiarismExamId}?threshold=0.85`);
    const data = await res.json();
    setPlagiarismResults(data.flagged_pairs || []);
    setPlagiarismLoading(false);
  };

  // ── Keyboard Shortcuts ──
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'a' && selectedSub?.status === 'pending_review') { handleApprove(); }
      if (e.key === 'j') {
        const idx = filtered.findIndex(s => s.id === selectedSub?.id);
        const next = filtered[idx + 1];
        if (next) { setSelectedSub(next); setOverrideScore(next.final_score ?? ''); setOverrideReason(next.final_justification ?? ''); }
      }
      if (e.key === 'k') {
        const idx = filtered.findIndex(s => s.id === selectedSub?.id);
        const prev = filtered[idx - 1];
        if (prev) { setSelectedSub(prev); setOverrideScore(prev.final_score ?? ''); setOverrideReason(prev.final_justification ?? ''); }
      }
      if (e.key === 'Escape') { setSelectedSub(null); setShowRubric(false); setShowPlagiarism(false); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  const filtered = filter === 'all' ? submissions : submissions.filter(s => s.status === filter);

  const statusBadge = (status: string) => {
    const styles: Record<string, string> = {
      approved: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
      overridden: 'bg-violet-500/15 text-violet-400 border-violet-500/20',
      pending_review: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
      processing: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
    };
    return `text-[11px] px-2.5 py-1 rounded-full font-semibold border ${styles[status] || styles.processing}`;
  };

  return (
    <div className="min-h-screen p-6 lg:p-8 max-w-[1600px] mx-auto">
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      {/* ── Header ── */}
      <header className="flex justify-between items-center mb-8">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-black text-sm shadow-lg shadow-blue-500/20">
            G
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">GRADEOPS</span>
            </h1>
            <p className="text-xs text-slate-500 font-medium">AI-Powered Grading Pipeline</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setShowRubric(true); fetchExams(); }} className="btn-ghost">📋 Rubrics</button>
          <button onClick={() => setShowPlagiarism(true)} className="btn-ghost">🔍 Plagiarism</button>
          <button onClick={fetchData} className="btn-ghost">↻ Refresh</button>
        </div>
      </header>

      {/* Keyboard Shortcut Hint */}
      <div className="flex gap-3 mb-4 text-[10px] text-slate-600 font-mono">
        <span className="px-1.5 py-0.5 rounded bg-slate-800/50 border border-slate-800">A</span><span className="text-slate-500">approve</span>
        <span className="px-1.5 py-0.5 rounded bg-slate-800/50 border border-slate-800">J/K</span><span className="text-slate-500">navigate</span>
        <span className="px-1.5 py-0.5 rounded bg-slate-800/50 border border-slate-800">Esc</span><span className="text-slate-500">close</span>
      </div>

      {/* ── Stats Bar ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Total Graded" value={stats.total} icon="📊" accent="bg-blue-500" />
        <StatCard label="Avg Score" value={stats.avg_score > 0 ? `${stats.avg_score}%` : '—'} icon="🎯" accent="bg-indigo-500" />
        <StatCard label="Pending Review" value={stats.pending} icon="⏳" accent="bg-amber-500" />
        <StatCard label="Approved" value={stats.approved} icon="✅" accent="bg-emerald-500" />
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-400 border-t-transparent" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

          {/* ── Left Sidebar ── */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-5">

            {/* Upload Panel */}
            <UploadPanel onUpload={fetchData} />

            {/* Filter Tabs */}
            <div className="flex gap-1 p-1 bg-slate-900/60 rounded-xl">
              {['all', 'pending_review', 'approved', 'overridden'].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    filter === f
                      ? 'bg-slate-800 text-slate-100 shadow-sm'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {f === 'all' ? 'All' : f === 'pending_review' ? 'Pending' : f === 'approved' ? 'Approved' : 'Override'}
                </button>
              ))}
            </div>

            {/* Submission List */}
            <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
              {filtered.map((sub) => (
                <div
                  key={sub.id}
                  onClick={() => {
                    setSelectedSub(sub);
                    setOverrideScore(sub.final_score ?? '');
                    setOverrideReason(sub.final_justification ?? '');
                  }}
                  className={`submission-card ${
                    selectedSub?.id === sub.id
                      ? 'ring-1 ring-blue-500/50 border-blue-500/30 bg-blue-500/5'
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold text-sm text-slate-200">{sub.student_id}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">{sub.exam_id}</p>
                    </div>
                    <span className={statusBadge(sub.status)}>
                      {sub.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-600">Score</span>
                    <ScoreRing score={sub.final_score} />
                  </div>
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="text-center p-8 glass-card">
                  <p className="text-slate-500 text-sm">No submissions match this filter.</p>
                </div>
              )}
            </div>
          </div>

          {/* ── Main Panel ── */}
          <div className="lg:col-span-8 xl:col-span-9">
            {selectedSub ? (
              <div className="glass-card p-8 fade-in">
                {/* Header */}
                <div className="flex justify-between items-center border-b border-slate-800 pb-5 mb-6">
                  <div>
                    <h2 className="text-xl font-bold text-slate-100">Submission Review</h2>
                    <p className="text-xs text-slate-500 mt-1 font-mono">{selectedSub.id}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={statusBadge(selectedSub.status)}>
                      {selectedSub.status.replace('_', ' ')}
                    </span>
                    {selectedSub.status === 'pending_review' && (
                      <button onClick={handleApprove} className="btn-success flex items-center gap-2">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                        Approve
                      </button>
                    )}
                  </div>
                </div>

                {/* Two-column content */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                  {/* OCR Content */}
                  <div>
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                      <span>📝</span> Extracted Text (OCR)
                    </h3>
                    <div className="bg-slate-800/40 border border-slate-800/60 p-5 rounded-xl text-sm font-mono text-slate-300 whitespace-pre-wrap h-72 overflow-y-auto leading-relaxed">
                      {selectedSub.ocr_markdown || 'No text extracted.'}
                    </div>
                  </div>

                  {/* AI Grading */}
                  <div>
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                      <span>🤖</span> Agent Reasoning
                    </h3>
                    <div className="bg-slate-800/40 border border-slate-800/60 p-5 rounded-xl h-72 overflow-y-auto">
                      <div className="flex items-center gap-4 mb-5 pb-4 border-b border-slate-800/60">
                        <ScoreRing score={selectedSub.final_score} />
                        <div>
                          <span className="text-xs text-slate-500 block">AI Score</span>
                          <span className="text-2xl font-extrabold text-slate-100">{selectedSub.final_score}<span className="text-base text-slate-500 font-normal">/100</span></span>
                        </div>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 block mb-2 font-medium">Justification</span>
                        <p className="text-sm text-slate-300 leading-relaxed">
                          {selectedSub.final_justification || 'No justification provided.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Override Section */}
                {selectedSub.status !== 'approved' && (
                  <div className="border-t border-slate-800 pt-6">
                    <h3 className="text-sm font-bold text-slate-300 mb-4 flex items-center gap-2">
                      <span>✏️</span> Manual Override
                    </h3>
                    <div className="flex gap-4 items-end">
                      <div className="w-32">
                        <label className="block text-xs text-slate-500 mb-1.5 font-medium">New Score</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={overrideScore}
                          onChange={(e) => setOverrideScore(Number(e.target.value))}
                          className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2.5 text-sm text-slate-200 outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="block text-xs text-slate-500 mb-1.5 font-medium">Reason</label>
                        <input
                          type="text"
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="Why are you changing the AI's grade?"
                          className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
                        />
                      </div>
                      <button
                        onClick={handleOverride}
                        disabled={overrideScore === '' || overrideScore === selectedSub.final_score}
                        className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Save Override
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full min-h-[500px] flex flex-col items-center justify-center glass-card text-slate-500 p-12">
                <div className="w-16 h-16 rounded-2xl bg-slate-800/50 flex items-center justify-center mb-5">
                  <svg className="w-8 h-8 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <p className="text-lg font-medium text-slate-400">Select a submission to review</p>
                <p className="text-sm text-slate-600 mt-1">Click any card from the list on the left</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Rubric Modal ── */}
      {showRubric && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onClick={() => setShowRubric(false)}>
          <div className="glass-card p-8 w-full max-w-2xl max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-slate-100">📋 Exam Rubrics</h2>
              <button onClick={() => setShowRubric(false)} className="text-slate-500 hover:text-slate-300 text-xl">&times;</button>
            </div>
            {/* Create new */}
            <div className="space-y-3 mb-6 pb-6 border-b border-slate-800">
              <h3 className="text-sm font-semibold text-slate-400">Create New Exam</h3>
              <div className="grid grid-cols-2 gap-3">
                <input value={newExamId} onChange={e => setNewExamId(e.target.value)} placeholder="Exam ID (e.g. EXAM-301)" className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-600" />
                <input value={newExamTitle} onChange={e => setNewExamTitle(e.target.value)} placeholder="Exam Title" className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-600" />
              </div>
              <textarea value={newRubric} onChange={e => setNewRubric(e.target.value)} placeholder="Define rubric... e.g. 100pts for complete answer with diagram. 70pts if missing diagram. 40pts for partial." rows={3} className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-600 resize-none" />
              <button onClick={createExam} className="btn-primary">Create Exam</button>
            </div>
            {/* Existing exams */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-400">Existing Exams</h3>
              {exams.length === 0 && <p className="text-sm text-slate-600">No exams created yet.</p>}
              {exams.map(ex => (
                <div key={ex.id} className="bg-slate-800/40 border border-slate-800/60 rounded-xl p-4">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-semibold text-sm text-slate-200">{ex.title}</span>
                    <span className="text-xs text-slate-500 font-mono">{ex.id} · {ex.submission_count} submissions</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{ex.rubric || 'No rubric defined'}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Plagiarism Modal ── */}
      {showPlagiarism && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 fade-in" onClick={() => setShowPlagiarism(false)}>
          <div className="glass-card p-8 w-full max-w-xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-slate-100">🔍 Plagiarism Detection</h2>
              <button onClick={() => setShowPlagiarism(false)} className="text-slate-500 hover:text-slate-300 text-xl">&times;</button>
            </div>
            <div className="flex gap-3 mb-6">
              <input value={plagiarismExamId} onChange={e => setPlagiarismExamId(e.target.value)} placeholder="Enter Exam ID (e.g. EXAM-201)" className="flex-1 bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-600" />
              <button onClick={runPlagiarismCheck} disabled={plagiarismLoading} className="btn-primary">
                {plagiarismLoading ? 'Scanning...' : 'Scan'}
              </button>
            </div>
            {plagiarismResults.length > 0 ? (
              <div className="space-y-3">
                {plagiarismResults.map((p, i) => (
                  <div key={i} className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex justify-between items-center">
                    <div>
                      <span className="text-sm font-semibold text-rose-400">{p.student_a}</span>
                      <span className="text-slate-600 mx-2">↔</span>
                      <span className="text-sm font-semibold text-rose-400">{p.student_b}</span>
                    </div>
                    <span className="text-xs font-bold text-rose-300 bg-rose-500/20 px-2 py-1 rounded-full">{(p.similarity * 100).toFixed(0)}% match</span>
                  </div>
                ))}
              </div>
            ) : !plagiarismLoading && plagiarismExamId ? (
              <p className="text-sm text-slate-500 text-center py-4">No suspicious pairs found ✅</p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
