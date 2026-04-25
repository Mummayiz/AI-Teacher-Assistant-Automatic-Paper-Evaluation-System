import React, { useEffect, useState } from "react";
import client from "../lib/api";
import Layout, { PageHeader } from "../components/Layout";
import { Card, CardContent } from "../components/ui/card";

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    client.get("/audit-logs").then((r) => setLogs(r.data));
  }, []);

  return (
    <Layout>
      <PageHeader
        eyebrow="Activity"
        title="Audit Logs"
        description="Recent actions performed in your account — useful for accountability and review."
      />

      <Card>
        <CardContent className="p-0">
          {logs.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground text-sm">No activity yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/30 border-b border-border">
                <tr className="text-left">
                  <th className="px-6 py-3 text-xs tracking-[0.15em] uppercase font-semibold text-muted-foreground">Action</th>
                  <th className="px-6 py-3 text-xs tracking-[0.15em] uppercase font-semibold text-muted-foreground">Target</th>
                  <th className="px-6 py-3 text-xs tracking-[0.15em] uppercase font-semibold text-muted-foreground text-right">When</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-border hover:bg-muted/30" data-testid={`audit-row-${l.id}`}>
                    <td className="px-6 py-3 font-mono text-xs">{l.action}</td>
                    <td className="px-6 py-3 font-mono text-xs text-muted-foreground truncate max-w-[280px]">{l.target}</td>
                    <td className="px-6 py-3 text-right text-xs text-muted-foreground">{new Date(l.ts).toLocaleString()}</td>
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
