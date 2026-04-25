import React from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  LayoutDashboard, FileText, Upload, Users, ScrollText, LogOut, GraduationCap, BookOpen, Library,
} from "lucide-react";
import { Button } from "./ui/button";
import NotificationBell from "./NotificationBell";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, testid: "nav-dashboard" },
  { to: "/schemas", label: "Schemas", icon: FileText, testid: "nav-schemas" },
  { to: "/templates", label: "Templates", icon: Library, testid: "nav-templates" },
  { to: "/evaluations", label: "Evaluations", icon: Upload, testid: "nav-evaluations" },
  { to: "/students", label: "Students", icon: Users, testid: "nav-students" },
  { to: "/audit-logs", label: "Audit Logs", icon: ScrollText, testid: "nav-audit" },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex bg-background">
      <aside className="w-64 border-r border-border bg-white flex flex-col" data-testid="sidebar">
        <Link to="/dashboard" className="px-6 py-6 border-b border-border flex items-center gap-3 group">
          <div className="w-10 h-10 bg-foreground text-background rounded-md flex items-center justify-center">
            <GraduationCap className="w-5 h-5" strokeWidth={1.8} />
          </div>
          <div>
            <div className="font-heading font-bold text-lg leading-tight">AI Teacher</div>
            <div className="text-[10px] tracking-[0.2em] uppercase text-muted-foreground">Assistant</div>
          </div>
        </Link>

        <nav className="flex-1 py-4 px-3 space-y-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              data-testid={n.testid}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-foreground text-background"
                    : "text-foreground/70 hover:bg-muted hover:text-foreground"
                }`
              }
            >
              <n.icon className="w-4 h-4" strokeWidth={1.8} />
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-border">
          <div className="px-3 py-2 mb-2">
            <div className="text-sm font-semibold truncate" data-testid="current-user-name">{user?.name}</div>
            <div className="text-xs text-muted-foreground truncate">{user?.email}</div>
            <div className="mt-1 inline-flex px-2 py-0.5 rounded text-[10px] tracking-widest uppercase bg-secondary text-secondary-foreground font-semibold">
              {user?.role}
            </div>
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start gap-2 text-sm"
            onClick={handleLogout}
            data-testid="logout-btn"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.8} />
            Sign out
          </Button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <div className="flex justify-end px-8 lg:px-12 pt-4 pb-0">
          <NotificationBell />
        </div>
        <div className="p-8 lg:p-12 pt-4 max-w-[1400px]">{children}</div>
      </main>
    </div>
  );
}

export const PageHeader = ({ eyebrow, title, description, actions }) => (
  <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 mb-8 border-b border-border">
    <div>
      {eyebrow && (
        <div className="text-xs tracking-[0.25em] uppercase font-semibold text-muted-foreground mb-2 flex items-center gap-2">
          <BookOpen className="w-3.5 h-3.5" strokeWidth={1.8} /> {eyebrow}
        </div>
      )}
      <h1 className="font-heading text-3xl md:text-4xl font-bold tracking-tight">{title}</h1>
      {description && <p className="mt-2 text-muted-foreground text-sm md:text-base max-w-2xl">{description}</p>}
    </div>
    {actions && <div className="flex gap-2">{actions}</div>}
  </div>
);
