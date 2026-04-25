import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { GraduationCap, ArrowLeft } from "lucide-react";

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      toast.success("Welcome back!");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Let's get those papers graded.">
      <form onSubmit={submit} className="space-y-4" data-testid="login-form">
        <div>
          <Label htmlFor="email" className="text-xs tracking-widest uppercase font-semibold">Email</Label>
          <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="login-email" className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="password" className="text-xs tracking-widest uppercase font-semibold">Password</Label>
          <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} data-testid="login-password" className="mt-1.5" />
        </div>
        <Button type="submit" className="w-full" disabled={busy} data-testid="login-submit-btn">
          {busy ? "Signing in…" : "Sign in"}
        </Button>
        <p className="text-sm text-center text-muted-foreground">
          New here?{" "}
          <Link to="/signup" className="font-semibold text-foreground hover:underline" data-testid="link-signup">Create an account</Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("teacher");
  const [busy, setBusy] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register(name, email, password, role);
      toast.success("Account created!");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Sign-up failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create account" subtitle="Join in seconds. Start grading smarter.">
      <form onSubmit={submit} className="space-y-4" data-testid="signup-form">
        <div>
          <Label htmlFor="name" className="text-xs tracking-widest uppercase font-semibold">Full name</Label>
          <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} data-testid="signup-name" className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="email" className="text-xs tracking-widest uppercase font-semibold">Email</Label>
          <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="signup-email" className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="password" className="text-xs tracking-widest uppercase font-semibold">Password</Label>
          <Input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} data-testid="signup-password" className="mt-1.5" />
        </div>
        <div>
          <Label className="text-xs tracking-widest uppercase font-semibold">Role</Label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {["teacher", "admin"].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                data-testid={`signup-role-${r}`}
                className={`px-4 py-2.5 rounded-md text-sm font-medium border transition-colors ${
                  role === r ? "bg-foreground text-background border-foreground" : "bg-white text-foreground border-border hover:bg-muted"
                }`}
              >
                {r === "teacher" ? "Teacher" : "Admin"}
              </button>
            ))}
          </div>
        </div>
        <Button type="submit" className="w-full" disabled={busy} data-testid="signup-submit-btn">
          {busy ? "Creating…" : "Create account"}
        </Button>
        <p className="text-sm text-center text-muted-foreground">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-foreground hover:underline" data-testid="link-login">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-background">
      <div className="hidden md:flex relative bg-foreground text-background p-12 flex-col justify-between overflow-hidden">
        <Link to="/" className="flex items-center gap-2.5 text-background relative z-10" data-testid="auth-logo">
          <div className="w-9 h-9 bg-background text-foreground rounded-md flex items-center justify-center">
            <GraduationCap className="w-5 h-5" strokeWidth={1.8} />
          </div>
          <span className="font-heading font-bold text-lg">AI Teacher Assistant</span>
        </Link>
        <div className="relative z-10">
          <div className="text-xs tracking-[0.25em] uppercase opacity-60 mb-4">Why teachers love it</div>
          <h2 className="font-heading text-3xl lg:text-4xl font-semibold leading-tight">
            "I graded 86 physics papers in under 20 minutes. The semantic engine catches paraphrased answers I'd have flagged wrong."
          </h2>
          <div className="mt-6 text-sm opacity-70">— Pilot teacher, Grade 11 Physics</div>
        </div>
        <div className="text-xs opacity-50 relative z-10">© 2026 AI Teacher Assistant</div>
        <div className="absolute -right-32 -bottom-32 w-96 h-96 rounded-full bg-primary/30 blur-3xl" />
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-sm">
          <Link to="/" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 mb-6" data-testid="back-home">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to home
          </Link>
          <h1 className="font-heading text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground mb-8">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
