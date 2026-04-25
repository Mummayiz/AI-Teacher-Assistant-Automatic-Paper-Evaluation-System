import React, { useEffect, useState } from "react";
import client from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Library, Copy, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

export default function Templates() {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    client.get("/templates").then((r) => setTemplates(r.data)).finally(() => setLoading(false));
  }, []);

  const clone = async (id) => {
    try {
      const { data } = await client.post(`/templates/${id}/clone`);
      toast.success("Template added to your schemas");
      navigate(`/schemas/${data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Clone failed");
    }
  };

  return (
    <Layout>
      <PageHeader
        eyebrow="Marketplace"
        title="Schema Templates"
        description="Browse public marking schemas shared by other teachers. Clone any to your account and customise."
      />

      {loading ? (
        <div className="text-muted-foreground text-sm">Loading…</div>
      ) : templates.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Library className="w-10 h-10 mx-auto mb-4 text-muted-foreground" strokeWidth={1.4} />
            <h3 className="font-heading text-xl font-semibold mb-2">No public templates yet</h3>
            <p className="text-sm text-muted-foreground">Share your own schemas as templates to populate this marketplace.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="templates-grid">
          {templates.map((t) => (
            <Card key={t.id} className="hover:shadow-md transition-all" data-testid={`template-${t.id}`}>
              <CardContent className="p-5">
                <div className="flex justify-between items-start mb-2">
                  <div className="text-xs tracking-[0.2em] uppercase font-semibold text-primary">{t.subject}</div>
                  {t.is_mine && (
                    <span className="text-[10px] tracking-wider uppercase bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded font-semibold">Yours</span>
                  )}
                </div>
                <h3 className="font-heading text-lg font-semibold leading-tight mb-1">{t.exam_name}</h3>
                <p className="text-xs text-muted-foreground mb-4">By {t.owner_name}</p>
                <div className="grid grid-cols-3 gap-2 text-xs mb-5 pb-4 border-b border-border">
                  <Cell label="Questions" value={t.questions.length} />
                  <Cell label="Total" value={t.total_marks} />
                  <Cell label="Mode" value={t.grading_mode} />
                </div>
                <Button onClick={() => clone(t.id)} className="w-full gap-2" disabled={t.is_mine} data-testid={`clone-template-${t.id}`}>
                  {t.is_mine ? <><CheckCircle2 className="w-4 h-4" /> Already yours</> : <><Copy className="w-4 h-4" /> Clone to my schemas</>}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </Layout>
  );
}

const Cell = ({ label, value }) => (
  <div>
    <div className="text-[10px] tracking-widest uppercase text-muted-foreground">{label}</div>
    <div className="font-semibold">{value}</div>
  </div>
);
