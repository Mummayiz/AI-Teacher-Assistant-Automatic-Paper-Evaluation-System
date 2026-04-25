import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { Card, CardContent } from "../components/ui/card";
import { GraduationCap, AlertTriangle } from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function PublicResult() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    axios.get(`${API}/public/results/${token}`)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.response?.data?.detail || "Could not load report"));
  }, [token]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardContent className="p-12 text-center">
            <AlertTriangle className="w-10 h-10 mx-auto mb-4 text-destructive" strokeWidth={1.4} />
            <h2 className="font-heading text-xl font-bold mb-2">Report unavailable</h2>
            <p className="text-sm text-muted-foreground">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (!data) return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">Loading…</div>;

  const r = data.result;

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b border-border bg-white">
        <div className="max-w-4xl mx-auto px-6 py-5 flex items-center gap-3">
          <div className="w-9 h-9 bg-foreground text-background rounded-md flex items-center justify-center">
            <GraduationCap className="w-5 h-5" strokeWidth={1.8} />
          </div>
          <div>
            <div className="font-heading font-bold">AI Teacher Assistant</div>
            <div className="text-xs text-muted-foreground">Shared evaluation report</div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10">
        <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground mb-2">{data.subject}</div>
        <h1 className="font-heading text-3xl md:text-4xl font-bold tracking-tight">{r.student_name}</h1>
        <p className="text-muted-foreground mt-1">{data.exam_name} · {data.evaluation_title}</p>

        <Card className="mt-8">
          <CardContent className="p-6 grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Awarded</div>
              <div className="font-heading text-3xl font-bold">{r.total_awarded}<span className="text-muted-foreground text-lg">/{r.total_max}</span></div>
            </div>
            <div>
              <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Percentage</div>
              <div className="font-heading text-3xl font-bold text-primary">{r.percentage}%</div>
            </div>
            <div>
              <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Grade</div>
              <div className="font-heading text-3xl font-bold">{r.grade}</div>
            </div>
          </CardContent>
        </Card>

        <h2 className="font-heading text-xl font-semibold mt-10 mb-4">Question-wise breakdown</h2>
        <div className="space-y-3">
          {r.per_question.map((q) => {
            const pct = q.max_marks > 0 ? (q.awarded / q.max_marks) * 100 : 0;
            return (
              <Card key={q.q_no}>
                <CardContent className="p-5">
                  <div className="flex justify-between items-start mb-2">
                    <div className="text-xs tracking-widest uppercase font-semibold text-primary">Q{q.q_no}</div>
                    <span className={`font-heading font-bold ${pct >= 70 ? "text-emerald-600" : pct >= 40 ? "text-amber-600" : "text-destructive"}`}>
                      {q.awarded}/{q.max_marks}
                    </span>
                  </div>
                  <div className="text-sm font-medium mb-3">{q.question}</div>
                  {q.feedback && (
                    <div className="text-sm bg-muted/50 p-3 rounded-md text-foreground/80">{q.feedback}</div>
                  )}
                  {q.missing_keywords?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="text-xs text-muted-foreground">Missing:</span>
                      {q.missing_keywords.map((k, i) => (
                        <span key={i} className="text-xs bg-amber-50 text-amber-900 px-2 py-0.5 rounded border border-amber-200">{k}</span>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <footer className="mt-12 pt-8 border-t border-border text-center text-xs text-muted-foreground">
          Powered by AI Teacher Assistant — automated paper evaluation
        </footer>
      </main>
    </div>
  );
}
