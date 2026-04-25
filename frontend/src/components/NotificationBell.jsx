import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../lib/api";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "../components/ui/popover";
import { Bell, CheckCheck } from "lucide-react";

const ICON_BY_KIND = {
  evaluation_completed: "✓",
  plagiarism_detected: "!",
};

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [items, setItems] = useState([]);

  const refresh = async () => {
    const { data } = await client.get("/notifications/unread-count");
    setCount(data.count);
  };

  const loadAll = async () => {
    const { data } = await client.get("/notifications");
    setItems(data);
  };

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, []);

  const onOpen = (v) => {
    setOpen(v);
    if (v) loadAll();
  };

  const markAllRead = async () => {
    await client.post("/notifications/read-all");
    setCount(0);
    setItems(items.map((i) => ({ ...i, read: true })));
  };

  return (
    <Popover open={open} onOpenChange={onOpen}>
      <PopoverTrigger asChild>
        <button className="relative p-2 rounded-md hover:bg-muted transition-colors" data-testid="notif-bell">
          <Bell className="w-4 h-4" strokeWidth={1.8} />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-destructive text-destructive-foreground text-[10px] rounded-full font-bold flex items-center justify-center" data-testid="notif-badge">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <div className="font-heading text-sm font-semibold">Notifications</div>
          {count > 0 && (
            <button onClick={markAllRead} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1" data-testid="mark-all-read">
              <CheckCheck className="w-3 h-3" /> Mark all read
            </button>
          )}
        </div>
        <div className="max-h-80 overflow-auto">
          {items.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No notifications yet</div>
          ) : items.map((n) => (
            <Link
              key={n.id}
              to={n.target ? `/evaluations/${n.target}` : "#"}
              onClick={() => setOpen(false)}
              data-testid={`notif-${n.id}`}
              className={`block px-4 py-3 border-b border-border last:border-b-0 hover:bg-muted/50 transition-colors ${!n.read ? "bg-primary/5" : ""}`}
            >
              <div className="flex items-start gap-2.5">
                <div className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                  n.kind === "plagiarism_detected" ? "bg-destructive/10 text-destructive" : "bg-emerald-100 text-emerald-700"
                }`}>{ICON_BY_KIND[n.kind] || "•"}</div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm leading-snug">{n.message}</div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">
                    {new Date(n.ts).toLocaleString()}
                  </div>
                </div>
                {!n.read && <span className="w-2 h-2 rounded-full bg-primary mt-1.5 flex-shrink-0" />}
              </div>
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
