import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../components/ui/select";
import { Upload, Image as ImageIcon, X } from "lucide-react";
import { toast } from "sonner";

export default function NewEvaluation() {
  const nav = useNavigate();
  const [schemas, setSchemas] = useState([]);
  const [title, setTitle] = useState("");
  const [schemaId, setSchemaId] = useState("");
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    client.get("/schemas").then((r) => setSchemas(r.data));
  }, []);

  const onPick = (e) => {
    const list = Array.from(e.target.files || []);
    setFiles((prev) => [...prev, ...list.map((f) => ({ file: f, name: f.name.replace(/\.[^/.]+$/, "") }))]);
  };

  const onDrop = (e) => {
    e.preventDefault();
    const list = Array.from(e.dataTransfer.files || []);
    setFiles((prev) => [...prev, ...list.map((f) => ({ file: f, name: f.name.replace(/\.[^/.]+$/, "") }))]);
  };

  const removeFile = (i) => setFiles((f) => f.filter((_, idx) => idx !== i));
  const renameFile = (i, n) => setFiles((f) => { const c = [...f]; c[i] = { ...c[i], name: n }; return c; });

  const submit = async (e) => {
    e.preventDefault();
    if (!schemaId) return toast.error("Select a schema");
    if (files.length === 0) return toast.error("Upload at least one answer sheet");
    setBusy(true);
    try {
      const { data: ev } = await client.post("/evaluations", { schema_id: schemaId, title });
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f.file));
      fd.append("student_names", files.map((f) => f.name).join(","));
      await client.post(`/evaluations/${ev.id}/upload`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Sheets uploaded — AI evaluation started");
      nav(`/evaluations/${ev.id}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layout>
      <PageHeader
        eyebrow="New evaluation"
        title="Start grading"
        description="Pair a schema with answer sheets. AI will OCR and evaluate each one in the background."
      />

      <form onSubmit={submit} className="space-y-6 max-w-3xl" data-testid="new-eval-form">
        <Card>
          <CardContent className="p-6 space-y-5">
            <div>
              <Label htmlFor="title" className="text-xs tracking-widest uppercase font-semibold">Evaluation title</Label>
              <Input id="title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Class 11 - Physics Mid-term" className="mt-1.5" data-testid="eval-title" />
            </div>
            <div>
              <Label className="text-xs tracking-widest uppercase font-semibold">Marking schema</Label>
              <Select value={schemaId} onValueChange={setSchemaId}>
                <SelectTrigger className="mt-1.5" data-testid="eval-schema-select">
                  <SelectValue placeholder={schemas.length ? "Pick a schema" : "No schemas — create one first"} />
                </SelectTrigger>
                <SelectContent>
                  {schemas.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.subject} — {s.exam_name} ({s.questions.length}Q · {s.total_marks}m)</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-4">
            <Label className="text-xs tracking-widest uppercase font-semibold">Answer sheets</Label>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
              className="border-2 border-dashed border-border rounded-md p-10 text-center bg-muted/30 hover:bg-muted/50 transition-colors"
              data-testid="upload-dropzone"
            >
              <Upload className="w-8 h-8 mx-auto mb-3 text-muted-foreground" strokeWidth={1.4} />
              <p className="text-sm font-medium mb-1">Drop images or PDFs here</p>
              <p className="text-xs text-muted-foreground mb-4">JPG, PNG, WEBP, PDF — up to 50 files</p>
              <label className="inline-block">
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={onPick} className="hidden" data-testid="file-input" />
                <span className="cursor-pointer inline-flex items-center px-4 py-2 rounded-md border border-border bg-white text-sm font-medium hover:bg-muted">
                  Choose files
                </span>
              </label>
              <label className="inline-block ml-2 md:hidden">
                <input type="file" multiple accept="image/*" capture="environment" onChange={onPick} className="hidden" data-testid="camera-input" />
                <span className="cursor-pointer inline-flex items-center px-4 py-2 rounded-md border border-border bg-white text-sm font-medium hover:bg-muted">
                  Use camera
                </span>
              </label>
            </div>

            {files.length > 0 && (
              <div className="space-y-2 mt-3" data-testid="file-list">
                {files.map((f, i) => (
                  <div key={i} className="flex items-center gap-3 p-3 rounded-md border border-border bg-white">
                    <ImageIcon className="w-4 h-4 text-muted-foreground" strokeWidth={1.6} />
                    <Input
                      value={f.name}
                      onChange={(e) => renameFile(i, e.target.value)}
                      className="flex-1 h-9"
                      placeholder="Student name"
                      data-testid={`file-name-${i}`}
                    />
                    <span className="text-xs text-muted-foreground truncate max-w-[160px]">{f.file.name}</span>
                    <button type="button" onClick={() => removeFile(i)} className="text-muted-foreground hover:text-destructive" data-testid={`remove-file-${i}`}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => nav("/evaluations")} data-testid="cancel-eval-btn">Cancel</Button>
          <Button type="submit" disabled={busy} data-testid="submit-eval-btn">
            {busy ? "Uploading…" : `Start AI evaluation (${files.length})`}
          </Button>
        </div>
      </form>
    </Layout>
  );
}
