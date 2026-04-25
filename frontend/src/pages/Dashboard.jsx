import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import {
  BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, CartesianGrid,
} from "recharts";
import { Plus, FileText, Upload, Users, TrendingUp, Award } from "lucide-react";

const COLORS = ["#4F46E5", "#10B981", "#F59E0B", "#EF4444", "#6366F1", "#14B8A6"];

export default function Dashboard() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    client.get("/dashboard/stats").then((r) => setStats(r.data)).catch(() => setStats(null));
  }, []);

  return (
    <Layout>
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="Your grading activity at a glance — class performance, recent batches, and grade distribution."
        actions={
          <Link to="/evaluations/new"><Button className="gap-2" data-testid="dashboard-new-eval"><Plus className="w-4 h-4" /> New evaluation</Button></Link>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-border border border-border rounded-md overflow-hidden mb-8" data-testid="stats-row">
        <StatCell icon={FileText} label="Schemas" value={stats?.schemas ?? 0} testid="stat-schemas" />
        <StatCell icon={Upload} label="Evaluations" value={stats?.evaluations ?? 0} testid="stat-evals" />
        <StatCell icon={Users} label="Sheets graded" value={stats?.students ?? 0} testid="stat-students" />
        <StatCell icon={TrendingUp} label="Class Avg %" value={`${stats?.class_avg ?? 0}%`} testid="stat-classavg" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-8">
        <Card data-testid="grade-distribution-card">
          <CardContent className="p-6">
            <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground mb-1">Distribution</div>
            <h3 className="font-heading text-xl font-semibold mb-6">Grade Distribution</h3>
            {stats?.grade_distribution?.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={stats.grade_distribution}
                    dataKey="count"
                    nameKey="grade"
                    cx="50%" cy="50%"
                    innerRadius={50} outerRadius={90}
                    paddingAngle={2}
                    label={(e) => `${e.grade} (${e.count})`}
                  >
                    {stats.grade_distribution.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : <Empty msg="No graded papers yet." />}
          </CardContent>
        </Card>

        <Card data-testid="recent-evaluations-card">
          <CardContent className="p-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground mb-1">Recent</div>
                <h3 className="font-heading text-xl font-semibold">Latest Evaluations</h3>
              </div>
              <Link to="/evaluations"><Button variant="ghost" size="sm" data-testid="view-all-evals">View all</Button></Link>
            </div>
            {stats?.recent_evaluations?.length ? (
              <div className="divide-y divide-border">
                {stats.recent_evaluations.map((e) => (
                  <Link to={`/evaluations/${e.id}`} key={e.id} className="flex items-center justify-between py-3 hover:bg-muted/40 px-2 -mx-2 rounded transition-colors" data-testid={`recent-eval-${e.id}`}>
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">{e.title}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {new Date(e.created_at).toLocaleDateString()} · {e.progress?.done || 0}/{e.progress?.total || 0} graded
                      </div>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded font-semibold tracking-wider uppercase ${
                      e.status === "completed" ? "bg-emerald-100 text-emerald-700" :
                      e.status === "processing" ? "bg-amber-100 text-amber-700" :
                      "bg-muted text-muted-foreground"
                    }`}>{e.status}</span>
                  </Link>
                ))}
              </div>
            ) : <Empty msg="No evaluations yet." />}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-md bg-primary/10 text-primary flex items-center justify-center">
              <Award className="w-6 h-6" strokeWidth={1.6} />
            </div>
            <div>
              <h3 className="font-heading text-lg font-semibold">Ready to grade?</h3>
              <p className="text-sm text-muted-foreground">Create a marking schema, then upload your students' papers in bulk.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link to="/schemas/new"><Button variant="outline" data-testid="cta-new-schema">New schema</Button></Link>
            <Link to="/evaluations/new"><Button data-testid="cta-new-eval">Start evaluation</Button></Link>
          </div>
        </CardContent>
      </Card>
    </Layout>
  );
}

const StatCell = ({ icon: Icon, label, value, testid }) => (
  <div className="bg-white p-6" data-testid={testid}>
    <Icon className="w-5 h-5 text-muted-foreground mb-3" strokeWidth={1.6} />
    <div className="text-xs tracking-[0.2em] uppercase font-semibold text-muted-foreground">{label}</div>
    <div className="font-heading text-3xl font-bold mt-1">{value}</div>
  </div>
);

const Empty = ({ msg }) => (
  <div className="text-center py-10 text-sm text-muted-foreground">{msg}</div>
);
