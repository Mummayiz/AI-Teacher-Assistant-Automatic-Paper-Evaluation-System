import React, { useEffect, useState } from "react";
import client from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Card, CardContent } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Search, Users } from "lucide-react";

export default function Students() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      client.get(`/students/history?q=${encodeURIComponent(q)}`).then((r) => setList(r.data));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <Layout>
      <PageHeader
        eyebrow="Student History"
        title="Searchable Student Records"
        description="Find any student's grading history across evaluations."
      />
      <div className="relative max-w-md mb-6">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search by student name…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-9"
          data-testid="student-search"
        />
      </div>

      <Card>
        <CardContent className="p-0">
          {list.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <div className="text-sm">No student records found.</div>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/30 border-b border-border">
                <tr className="text-left">
                  <Th>Student</Th>
                  <Th className="text-right">Awarded</Th>
                  <Th className="text-right">Percentage</Th>
                  <Th>Grade</Th>
                  <Th className="text-right">Date</Th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="border-b border-border hover:bg-muted/30" data-testid={`student-row-${r.id}`}>
                    <td className="px-6 py-3 font-medium">{r.student_name}</td>
                    <td className="px-6 py-3 text-right font-mono">{r.total_awarded}/{r.total_max}</td>
                    <td className="px-6 py-3 text-right font-mono font-semibold">{r.percentage}%</td>
                    <td className="px-6 py-3">
                      <span className="text-[10px] tracking-wider uppercase font-semibold bg-foreground text-background px-2 py-0.5 rounded">{r.grade}</span>
                    </td>
                    <td className="px-6 py-3 text-right text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </Layout>
  );
}

const Th = ({ children, className = "" }) => (
  <th className={`px-6 py-3 text-xs tracking-[0.15em] uppercase font-semibold text-muted-foreground ${className}`}>{children}</th>
);
