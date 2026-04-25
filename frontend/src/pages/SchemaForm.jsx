import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import client from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../components/ui/select";
import { Plus, Trash2, Save } from "lucide-react";
import { toast } from "sonner";

const blankQ = (n = 1) => ({
  q_no: n, question: "", expected_answer: "", keywords: [], step_marks: [], max_marks: 5, negative_marks: 0,
});

export default function SchemaForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = id && id !== "new";
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    subject: "",
    exam_name: "",
    grading_mode: "moderate",
    custom_rules: "",
    is_template: false,
    is_public: false,
    questions: [blankQ(1)],
  });

  useEffect(() => {
    if (!isEdit) return;
    client.get(`/schemas/${id}`).then((r) => {
      setForm(r.data);
      setLoading(false);
    });
  }, [id, isEdit]);

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const updateQ = (i, k, v) => setForm((f) => {
    const q = [...f.questions];
    q[i] = { ...q[i], [k]: v };
    return { ...f, questions: q };
  });
  const addQ = () => setForm((f) => ({ ...f, questions: [...f.questions, blankQ(f.questions.length + 1)] }));
  const removeQ = (i) => setForm((f) => ({ ...f, questions: f.questions.filter((_, idx) => idx !== i).map((q, idx) => ({ ...q, q_no: idx + 1 })) }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        questions: form.questions.map((q) => ({
          ...q,
          keywords: typeof q.keywords === "string" ? q.keywords.split(",").map((k) => k.trim()).filter(Boolean) : q.keywords,
          max_marks: Number(q.max_marks),
          negative_marks: Number(q.negative_marks || 0),
          step_marks: q.step_marks || [],
        })),
      };
      if (isEdit) {
        await client.put(`/schemas/${id}`, payload);
        toast.success("Schema updated");
      } else {
        await client.post("/schemas", payload);
        toast.success("Schema created");
      }
      navigate("/schemas");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Layout><div className="text-muted-foreground text-sm">Loading…</div></Layout>;

  const total = form.questions.reduce((s, q) => s + Number(q.max_marks || 0), 0);

  return (
    <Layout>
      <PageHeader
        eyebrow={isEdit ? "Edit schema" : "New schema"}
        title={isEdit ? form.exam_name || "Edit schema" : "Create marking schema"}
        description="Define each question with expected answer, keywords and marks. The AI uses this to grade student responses."
      />

      <form onSubmit={submit} className="space-y-6" data-testid="schema-form">
        <Card>
          <CardContent className="p-6 space-y-5">
            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <Label htmlFor="subject" className="text-xs tracking-widest uppercase font-semibold">Subject</Label>
                <Input id="subject" required value={form.subject} onChange={(e) => update("subject", e.target.value)} className="mt-1.5" data-testid="schema-subject" />
              </div>
              <div>
                <Label htmlFor="exam" className="text-xs tracking-widest uppercase font-semibold">Exam name</Label>
                <Input id="exam" required value={form.exam_name} onChange={(e) => update("exam_name", e.target.value)} className="mt-1.5" data-testid="schema-exam-name" />
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <Label className="text-xs tracking-widest uppercase font-semibold">Grading mode</Label>
                <Select value={form.grading_mode} onValueChange={(v) => update("grading_mode", v)}>
                  <SelectTrigger className="mt-1.5" data-testid="schema-mode"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="strict">Strict</SelectItem>
                    <SelectItem value="moderate">Moderate</SelectItem>
                    <SelectItem value="lenient">Lenient</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end pb-1">
                <div className="text-xs tracking-widest uppercase font-semibold text-muted-foreground">
                  Total marks: <span className="text-foreground text-lg font-heading font-bold ml-2">{total}</span>
                </div>
              </div>
            </div>
            <div>
              <Label htmlFor="rules" className="text-xs tracking-widest uppercase font-semibold">Custom rules (optional)</Label>
              <Textarea id="rules" value={form.custom_rules} onChange={(e) => update("custom_rules", e.target.value)} placeholder="e.g. Penalize 0.5 for missing units. Award full marks if final answer is correct." rows={3} className="mt-1.5" data-testid="schema-rules" />
            </div>
            <label className="flex items-center gap-3 pt-2 cursor-pointer" data-testid="schema-public-toggle-wrap">
              <input
                type="checkbox"
                checked={form.is_public}
                onChange={(e) => update("is_public", e.target.checked)}
                className="w-4 h-4 rounded border-border accent-primary"
                data-testid="schema-public-toggle"
              />
              <div>
                <div className="text-sm font-semibold">Share as public template</div>
                <div className="text-xs text-muted-foreground">Other teachers can clone this schema from the Templates marketplace.</div>
              </div>
            </label>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between">
          <h2 className="font-heading text-xl font-semibold">Questions ({form.questions.length})</h2>
          <Button type="button" variant="outline" onClick={addQ} className="gap-2" data-testid="add-question-btn">
            <Plus className="w-4 h-4" /> Add question
          </Button>
        </div>

        <div className="space-y-3">
          {form.questions.map((q, i) => (
            <Card key={i} data-testid={`question-card-${i}`}>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs tracking-[0.2em] uppercase font-semibold text-primary">Q{q.q_no}</div>
                  {form.questions.length > 1 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => removeQ(i)} className="text-destructive hover:text-destructive hover:bg-destructive/10" data-testid={`remove-q-${i}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
                <div>
                  <Label className="text-xs tracking-widest uppercase font-semibold">Question text</Label>
                  <Textarea required value={q.question} onChange={(e) => updateQ(i, "question", e.target.value)} rows={2} className="mt-1.5" data-testid={`q-text-${i}`} />
                </div>
                <div>
                  <Label className="text-xs tracking-widest uppercase font-semibold">Expected answer</Label>
                  <Textarea required value={q.expected_answer} onChange={(e) => updateQ(i, "expected_answer", e.target.value)} rows={3} className="mt-1.5" data-testid={`q-expected-${i}`} />
                </div>
                <div>
                  <Label className="text-xs tracking-widest uppercase font-semibold">Keywords (comma-separated)</Label>
                  <Input
                    value={Array.isArray(q.keywords) ? q.keywords.join(", ") : q.keywords}
                    onChange={(e) => updateQ(i, "keywords", e.target.value.split(",").map((k) => k.trim()).filter(Boolean))}
                    className="mt-1.5"
                    placeholder="photosynthesis, chlorophyll, sunlight"
                    data-testid={`q-keywords-${i}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs tracking-widest uppercase font-semibold">Max marks</Label>
                    <Input type="number" min={0} step="0.5" required value={q.max_marks} onChange={(e) => updateQ(i, "max_marks", e.target.value)} className="mt-1.5" data-testid={`q-max-${i}`} />
                  </div>
                  <div>
                    <Label className="text-xs tracking-widest uppercase font-semibold">Negative marks</Label>
                    <Input type="number" min={0} step="0.5" value={q.negative_marks} onChange={(e) => updateQ(i, "negative_marks", e.target.value)} className="mt-1.5" data-testid={`q-neg-${i}`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex justify-end gap-3 pt-4">
          <Button type="button" variant="outline" onClick={() => navigate("/schemas")} data-testid="cancel-schema-btn">Cancel</Button>
          <Button type="submit" disabled={saving} className="gap-2" data-testid="save-schema-btn">
            <Save className="w-4 h-4" /> {saving ? "Saving…" : isEdit ? "Update" : "Create schema"}
          </Button>
        </div>
      </form>
    </Layout>
  );
}
