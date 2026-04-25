import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Plus, Trash2, Pencil, FileText } from "lucide-react";
import { toast } from "sonner";

export default function Schemas() {
  const [schemas, setSchemas] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => client.get("/schemas").then((r) => setSchemas(r.data)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const remove = async (id) => {
    if (!window.confirm("Delete this schema?")) return;
    await client.delete(`/schemas/${id}`);
    toast.success("Schema deleted");
    load();
  };

  return (
    <Layout>
      <PageHeader
        eyebrow="Marking schemas"
        title="Schemas & Rubrics"
        description="Define questions, expected answers, keywords and step-wise marks once — reuse across evaluations."
        actions={
          <Link to="/schemas/new"><Button className="gap-2" data-testid="new-schema-btn"><Plus className="w-4 h-4" /> New schema</Button></Link>
        }
      />

      {loading ? (
        <div className="text-muted-foreground text-sm">Loading…</div>
      ) : schemas.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <FileText className="w-10 h-10 mx-auto mb-4 text-muted-foreground" strokeWidth={1.4} />
            <h3 className="font-heading text-xl font-semibold mb-2">No schemas yet</h3>
            <p className="text-sm text-muted-foreground mb-6">Create your first marking schema to start evaluating papers.</p>
            <Link to="/schemas/new"><Button data-testid="empty-create-schema">Create schema</Button></Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="schemas-grid">
          {schemas.map((s) => (
            <Card key={s.id} data-testid={`schema-card-${s.id}`} className="group hover:shadow-md transition-all">
              <CardContent className="p-5">
                <div className="flex justify-between items-start mb-2">
                  <div className="text-xs tracking-[0.2em] uppercase font-semibold text-primary">{s.subject}</div>
                  <span className="text-[10px] tracking-wider uppercase font-semibold bg-secondary text-muted-foreground px-2 py-0.5 rounded">
                    {s.grading_mode}
                  </span>
                </div>
                <h3 className="font-heading text-lg font-semibold leading-tight mb-3">{s.exam_name}</h3>
                <div className="grid grid-cols-2 gap-2 text-xs mb-4">
                  <div><span className="text-muted-foreground">Questions:</span> <span className="font-semibold">{s.questions.length}</span></div>
                  <div><span className="text-muted-foreground">Total:</span> <span className="font-semibold">{s.total_marks}</span></div>
                </div>
                <div className="flex gap-2">
                  <Link to={`/schemas/${s.id}`} className="flex-1">
                    <Button variant="outline" size="sm" className="w-full gap-1.5" data-testid={`edit-schema-${s.id}`}><Pencil className="w-3.5 h-3.5" /> Edit</Button>
                  </Link>
                  <Button variant="ghost" size="sm" onClick={() => remove(s.id)} data-testid={`delete-schema-${s.id}`} className="text-destructive hover:text-destructive hover:bg-destructive/10">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </Layout>
  );
}
