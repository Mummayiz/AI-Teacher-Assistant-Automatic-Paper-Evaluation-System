import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Plus, Trash2, Eye, Upload as UploadIcon } from "lucide-react";
import { toast } from "sonner";

export default function Evaluations() {
  const [evals, setEvals] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => client.get("/evaluations").then((r) => setEvals(r.data)).finally(() => setLoading(false));
  useEffect(() => { load(); const id = setInterval(load, 5000); return () => clearInterval(id); }, []);

  const remove = async (id) => {
    if (!window.confirm("Delete this evaluation and all results?")) return;
    await client.delete(`/evaluations/${id}`);
    toast.success("Deleted");
    load();
  };

  return (
    <Layout>
      <PageHeader
        eyebrow="Evaluations"
        title="Paper Evaluations"
        description="Each evaluation pairs a marking schema with a batch of student answer sheets."
        actions={
          <Link to="/evaluations/new"><Button className="gap-2" data-testid="new-eval-btn"><Plus className="w-4 h-4" /> New evaluation</Button></Link>
        }
      />

      {loading ? (
        <div className="text-muted-foreground text-sm">Loading…</div>
      ) : evals.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <UploadIcon className="w-10 h-10 mx-auto mb-4 text-muted-foreground" strokeWidth={1.4} />
            <h3 className="font-heading text-xl font-semibold mb-2">No evaluations yet</h3>
            <p className="text-sm text-muted-foreground mb-6">Start a new evaluation by selecting a schema and uploading sheets.</p>
            <Link to="/evaluations/new"><Button data-testid="empty-new-eval">Start evaluation</Button></Link>
          </CardContent>
        </Card>
      ) : (
        <Card data-testid="evals-table-card">
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/30">
                <tr className="text-left">
                  <Th>Title</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Progress</Th>
                  <Th className="text-right">Created</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {evals.map((e) => (
                  <tr key={e.id} className="border-b border-border hover:bg-muted/30 transition-colors" data-testid={`eval-row-${e.id}`}>
                    <td className="px-4 py-3 font-medium">{e.title}</td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] tracking-wider uppercase font-semibold px-2 py-1 rounded ${
                        e.status === "completed" ? "bg-emerald-100 text-emerald-700" :
                        e.status === "processing" ? "bg-amber-100 text-amber-700" :
                        "bg-secondary text-muted-foreground"
                      }`}>{e.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {e.progress?.done || 0}/{e.progress?.total || 0}
                    </td>
                    <td className="px-4 py-3 text-right text-muted-foreground text-xs">
                      {new Date(e.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/evaluations/${e.id}`}>
                        <Button variant="ghost" size="sm" className="gap-1" data-testid={`open-eval-${e.id}`}><Eye className="w-3.5 h-3.5" /> Open</Button>
                      </Link>
                      <Button variant="ghost" size="sm" onClick={() => remove(e.id)} className="text-destructive hover:text-destructive hover:bg-destructive/10" data-testid={`delete-eval-${e.id}`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </Layout>
  );
}

const Th = ({ children, className = "" }) => (
  <th className={`px-4 py-3 text-xs tracking-[0.15em] uppercase font-semibold text-muted-foreground ${className}`}>{children}</th>
);
