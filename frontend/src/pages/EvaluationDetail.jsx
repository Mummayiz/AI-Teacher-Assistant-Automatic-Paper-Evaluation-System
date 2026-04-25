import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import client, { API } from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Progress } from "../components/ui/progress";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import {
  BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, Cell, CartesianGrid,
} from "recharts";
import {
  Download, Edit2, Save, X, AlertTriangle, CheckCircle2, RefreshCw, Trophy, Award, Share2, FileSpreadsheet, FileText, Copy, Link as LinkIcon, GraduationCap as GcIcon,
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { toast } from "sonner";

export default function EvaluationDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [openResult, setOpenResult] = useState(null);

  const load = async () => {
    const [d, a] = await Promise.all([
      client.get(`/evaluations/${id}`),
      client.get(`/evaluations/${id}/analytics`),
    ]);
    setData(d.data);
    setAnalytics(a.data);
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [id]);

  if (!data) return <Layout><div className="text-muted-foreground text-sm">Loading…</div></Layout>;

  const ev = data.evaluation;
  const results = data.results || [];
  const progress = ev.progress?.total ? Math.round((ev.progress.done / ev.progress.total) * 100) : 0;

  const exportFile = (kind, ext = "csv") => {
    const token = localStorage.getItem("token");
    const url = `${API}/exports/${kind}/${id}`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((b) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `${ev.title}_results.${ext}`;
        a.click();
      });
  };

  return (
    <Layout>
      <PageHeader
        eyebrow={ev.schema_snapshot?.subject || "Evaluation"}
        title={ev.title}
        description={`${ev.schema_snapshot?.exam_name} · ${ev.schema_snapshot?.questions?.length} questions · Total ${ev.schema_snapshot?.total_marks} marks`}
        actions={
          <>
            <Button variant="outline" onClick={load} className="gap-2" data-testid="refresh-eval"><RefreshCw className="w-4 h-4" /> Refresh</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className="gap-2" data-testid="export-menu-btn"><Download className="w-4 h-4" /> Export</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => exportFile("csv", "csv")} data-testid="export-csv"><Download className="w-3.5 h-3.5 mr-2" /> CSV</DropdownMenuItem>
                <DropdownMenuItem onClick={() => exportFile("excel", "xlsx")} data-testid="export-excel"><FileSpreadsheet className="w-3.5 h-3.5 mr-2" /> Excel (.xlsx)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => exportFile("google-classroom", "csv")} data-testid="export-gc"><GcIcon className="w-3.5 h-3.5 mr-2" /> Google Classroom CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <Card className="mb-6" data-testid="progress-card">
        <CardContent className="p-5">
          <div className="flex justify-between items-center mb-2">
            <div>
              <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground mb-1">Status</div>
              <div className="font-heading text-lg font-semibold capitalize">{ev.status}</div>
            </div>
            <div className="text-right">
              <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground">Progress</div>
              <div className="font-heading text-lg font-semibold">{ev.progress?.done || 0} / {ev.progress?.total || 0}</div>
            </div>
          </div>
          <Progress value={progress} className="h-2" data-testid="progress-bar" />
        </CardContent>
      </Card>

      {analytics && results.length > 0 && (
        <div className="grid lg:grid-cols-3 gap-6 mb-6">
          <Card className="lg:col-span-2" data-testid="qwise-chart">
            <CardContent className="p-6">
              <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground mb-1">Performance</div>
              <h3 className="font-heading text-xl font-semibold mb-5">Question-wise Average</h3>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={analytics.question_wise}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                  <XAxis dataKey="q_no" tickFormatter={(v) => `Q${v}`} fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="avg_pct" radius={[6, 6, 0, 0]}>
                    {analytics.question_wise.map((d, i) => (
                      <Cell key={i} fill={d.avg_pct >= 70 ? "#10B981" : d.avg_pct >= 40 ? "#F59E0B" : "#EF4444"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card data-testid="toppers-card">
            <CardContent className="p-6">
              <div className="flex items-center gap-2 mb-1">
                <Trophy className="w-3.5 h-3.5 text-amber-500" strokeWidth={2} />
                <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground">Toppers</div>
              </div>
              <h3 className="font-heading text-xl font-semibold mb-5">Top Performers</h3>
              <div className="space-y-3">
                {analytics.toppers.map((t, i) => (
                  <div key={i} className="flex justify-between items-center" data-testid={`topper-${i}`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-foreground text-background text-xs font-bold flex items-center justify-center">{i+1}</span>
                      <span className="text-sm font-medium truncate">{t.student_name}</span>
                    </div>
                    <div className="text-right">
                      <div className="font-heading font-bold text-sm">{t.percentage}%</div>
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{t.grade}</div>
                    </div>
                  </div>
                ))}
                {analytics.toppers.length === 0 && <div className="text-sm text-muted-foreground">No results yet</div>}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {analytics?.weak_topics?.length > 0 && (
        <Card className="mb-6" data-testid="weak-topics">
          <CardContent className="p-6">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" strokeWidth={2} />
              <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground">Class Weak Areas</div>
            </div>
            <h3 className="font-heading text-xl font-semibold mb-4">Most-missed concepts</h3>
            <div className="flex flex-wrap gap-2">
              {analytics.weak_topics.map((w, i) => (
                <span key={i} className="px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-sm text-amber-900 font-medium">
                  {w.keyword} <span className="text-amber-600 font-bold ml-1">·{w.count}</span>
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card data-testid="results-table">
        <CardContent className="p-0">
          <div className="px-6 py-4 border-b border-border flex justify-between items-center">
            <h3 className="font-heading text-lg font-semibold">Student Results ({results.length})</h3>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-muted/30 border-b border-border">
              <tr className="text-left">
                <Th>Student</Th>
                <Th className="text-right">Awarded</Th>
                <Th className="text-right">Percentage</Th>
                <Th>Grade</Th>
                <Th>Flags</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id} className="border-b border-border hover:bg-muted/30" data-testid={`result-row-${r.id}`}>
                  <td className="px-6 py-3 font-medium">{r.student_name}</td>
                  <td className="px-6 py-3 text-right font-mono">{r.total_awarded}/{r.total_max}</td>
                  <td className="px-6 py-3 text-right font-mono font-semibold">{r.percentage}%</td>
                  <td className="px-6 py-3">
                    <span className="text-[10px] tracking-wider uppercase font-semibold bg-foreground text-background px-2 py-0.5 rounded">{r.grade}</span>
                  </td>
                  <td className="px-6 py-3">
                    {r.plagiarism?.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs text-destructive font-medium">
                        <AlertTriangle className="w-3 h-3" /> Similarity
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <Button variant="ghost" size="sm" onClick={() => setOpenResult(r.id)} data-testid={`view-result-${r.id}`}>
                      View details
                    </Button>
                  </td>
                </tr>
              ))}
              {results.length === 0 && (
                <tr><td colSpan="6" className="px-6 py-12 text-center text-muted-foreground">{ev.status === "processing" ? "AI evaluation in progress…" : "No results yet"}</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {openResult && <ResultDetail rid={openResult} onClose={() => { setOpenResult(null); load(); }} />}
    </Layout>
  );
}

const Th = ({ children, className = "" }) => (
  <th className={`px-6 py-3 text-xs tracking-[0.15em] uppercase font-semibold text-muted-foreground ${className}`}>{children}</th>
);

function ResultDetail({ rid, onClose }) {
  const [r, setR] = useState(null);
  const [edit, setEdit] = useState({});
  const [shareToken, setShareToken] = useState(null);

  useEffect(() => {
    client.get(`/results/${rid}`).then((res) => {
      setR(res.data);
      setShareToken(res.data.share_token || null);
    });
  }, [rid]);

  const startEdit = (q) => setEdit({ q_no: q.q_no, awarded: q.awarded, feedback: q.feedback });
  const cancelEdit = () => setEdit({});
  const save = async () => {
    await client.put(`/results/${rid}/override`, edit);
    toast.success("Marks updated");
    const res = await client.get(`/results/${rid}`);
    setR(res.data);
    setEdit({});
  };

  const generateShare = async () => {
    const { data } = await client.post(`/results/${rid}/share`);
    setShareToken(data.share_token);
    toast.success("Share link ready");
  };
  const revokeShare = async () => {
    await client.delete(`/results/${rid}/share`);
    setShareToken(null);
    toast.success("Share link revoked");
  };
  const copyShare = async () => {
    const url = `${window.location.origin}/r/${shareToken}`;
    await navigator.clipboard.writeText(url);
    toast.success("Link copied to clipboard");
  };

  const downloadPdf = () => {
    const token = localStorage.getItem("token");
    fetch(`${API}/exports/pdf/${rid}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => res.blob())
      .then((b) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `${r.student_name}_report.pdf`;
        a.click();
      });
  };

  if (!r) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" data-testid="result-modal">
      <div className="bg-white rounded-md w-full max-w-6xl max-h-[92vh] overflow-hidden flex flex-col border border-border shadow-2xl">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground">Result</div>
            <h2 className="font-heading text-2xl font-bold">{r.student_name}</h2>
          </div>
          <div className="flex items-center gap-3">
            <Button size="sm" variant="outline" onClick={downloadPdf} className="gap-1.5" data-testid="download-pdf-btn">
              <FileText className="w-3.5 h-3.5" /> PDF
            </Button>
            {shareToken ? (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-md" data-testid="share-active">
                <LinkIcon className="w-3.5 h-3.5 text-emerald-700" />
                <span className="text-xs text-emerald-900 font-mono">/r/{shareToken.slice(0, 8)}…</span>
                <Button size="sm" variant="ghost" onClick={copyShare} className="h-6 px-2" data-testid="copy-share"><Copy className="w-3 h-3" /></Button>
                <Button size="sm" variant="ghost" onClick={revokeShare} className="h-6 px-2 text-destructive" data-testid="revoke-share"><X className="w-3 h-3" /></Button>
              </div>
            ) : (
              <Button size="sm" onClick={generateShare} className="gap-1.5" data-testid="share-btn"><Share2 className="w-3.5 h-3.5" /> Share</Button>
            )}
            <div className="text-right">
              <div className="text-xs tracking-[0.2em] uppercase text-muted-foreground">Total</div>
              <div className="font-heading text-2xl font-bold">{r.total_awarded}/{r.total_max} <span className="text-primary">({r.percentage}%)</span></div>
            </div>
            <div className="text-center">
              <div className="text-xs tracking-[0.2em] uppercase text-muted-foreground">Grade</div>
              <div className="font-heading text-2xl font-bold">{r.grade}</div>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-muted rounded" data-testid="close-result"><X className="w-5 h-5" /></button>
          </div>
        </div>

        <div className="grid md:grid-cols-2 flex-1 overflow-hidden">
          <div className="border-r border-border bg-muted/30 overflow-auto p-6">
            <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground mb-3">Original Sheet</div>
            {r.mime?.startsWith("image/") ? (
              <img src={`data:${r.mime};base64,${r.file_b64}`} alt="answer sheet" className="w-full rounded-md border border-border" />
            ) : (
              <embed src={`data:${r.mime};base64,${r.file_b64}`} type={r.mime} className="w-full h-[600px] rounded-md border border-border" />
            )}
            {r.plagiarism?.length > 0 && (
              <div className="mt-4 p-3 rounded-md bg-destructive/10 border border-destructive/30">
                <div className="text-xs uppercase font-semibold text-destructive mb-1 tracking-wider flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Similar to
                </div>
                {r.plagiarism.map((p, i) => (
                  <div key={i} className="text-sm flex justify-between"><span>{p.student}</span><span className="font-mono">{(p.similarity * 100).toFixed(0)}%</span></div>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-auto p-6 space-y-4">
            <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground">Per-question evaluation</div>
            {r.per_question.map((q) => {
              const isEditing = edit.q_no === q.q_no;
              const pct = q.max_marks > 0 ? (q.awarded / q.max_marks) * 100 : 0;
              return (
                <div key={q.q_no} className="border border-border rounded-md p-4" data-testid={`pq-${q.q_no}`}>
                  <div className="flex justify-between items-start mb-2">
                    <div className="text-xs tracking-[0.2em] uppercase font-semibold text-primary">Q{q.q_no} {q.overridden && "· edited"}</div>
                    <div className="flex items-center gap-2">
                      <span className={`font-heading font-bold ${pct >= 70 ? "text-emerald-600" : pct >= 40 ? "text-amber-600" : "text-destructive"}`}>
                        {q.awarded}/{q.max_marks}
                      </span>
                      {!isEditing && (
                        <Button variant="ghost" size="sm" onClick={() => startEdit(q)} data-testid={`edit-q-${q.q_no}`}>
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="text-sm font-medium mb-2">{q.question}</div>
                  <div className="text-xs tracking-widest uppercase text-muted-foreground mt-3 mb-1">Student answer</div>
                  <div className="text-sm font-mono bg-muted/50 p-2.5 rounded text-foreground/80 whitespace-pre-wrap">{q.student_answer || <span className="italic text-muted-foreground">(no answer detected)</span>}</div>

                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <Score label="Semantic" v={q.semantic_score} />
                    <Score label="Keyword" v={q.keyword_score} />
                  </div>

                  {q.missing_keywords?.length > 0 && (
                    <div className="mt-3">
                      <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Missing keywords</div>
                      <div className="flex flex-wrap gap-1.5">
                        {q.missing_keywords.map((k, i) => (
                          <span key={i} className="text-xs bg-amber-50 text-amber-900 px-2 py-0.5 rounded border border-amber-200">{k}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {q.incorrect_steps?.length > 0 && (
                    <div className="mt-2">
                      <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Incorrect / missing steps</div>
                      <ul className="text-xs space-y-0.5 list-disc list-inside text-foreground/80">
                        {q.incorrect_steps.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  )}

                  {isEditing ? (
                    <div className="mt-3 space-y-2 pt-3 border-t border-border">
                      <div>
                        <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Override marks</div>
                        <Input type="number" step="0.5" value={edit.awarded} onChange={(e) => setEdit({ ...edit, awarded: Number(e.target.value) })} data-testid={`override-marks-${q.q_no}`} />
                      </div>
                      <Textarea rows={2} value={edit.feedback || ""} onChange={(e) => setEdit({ ...edit, feedback: e.target.value })} placeholder="Feedback (optional)" data-testid={`override-feedback-${q.q_no}`} />
                      <div className="flex gap-2 justify-end">
                        <Button variant="ghost" size="sm" onClick={cancelEdit}>Cancel</Button>
                        <Button size="sm" onClick={save} className="gap-1.5" data-testid={`save-override-${q.q_no}`}><Save className="w-3.5 h-3.5" /> Save</Button>
                      </div>
                    </div>
                  ) : (
                    q.feedback && (
                      <div className="mt-3 pt-3 border-t border-border">
                        <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3 h-3" /> Feedback
                        </div>
                        <div className="text-sm text-foreground/80">{q.feedback}</div>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

const Score = ({ label, v }) => (
  <div>
    <div className="text-[10px] tracking-widest uppercase text-muted-foreground mb-0.5">{label}</div>
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className="h-full bg-primary rounded-full" style={{ width: `${(v || 0) * 100}%` }} />
      </div>
      <span className="text-xs font-mono">{((v || 0) * 100).toFixed(0)}%</span>
    </div>
  </div>
);
