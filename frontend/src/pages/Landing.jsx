import React from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { ArrowRight, Sparkles, ScanLine, BarChart3, ShieldCheck, GraduationCap } from "lucide-react";

const FEATURES = [
  { icon: ScanLine, title: "OCR + AI Semantic Eval", desc: "Reads handwriting and grades meaning, not just keywords." },
  { icon: BarChart3, title: "Class Analytics", desc: "Toppers, weak topics, question-wise performance." },
  { icon: ShieldCheck, title: "Plagiarism Detection", desc: "Flags duplicate or near-identical answer sheets." },
  { icon: Sparkles, title: "Auto Feedback", desc: "Per-question feedback with improvement suggestions." },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="max-w-6xl mx-auto px-6 lg:px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-foreground text-background rounded-md flex items-center justify-center">
              <GraduationCap className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <span className="font-heading font-bold text-lg">AI Teacher Assistant</span>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/login"><Button variant="ghost" data-testid="landing-login-btn">Sign in</Button></Link>
            <Link to="/signup"><Button data-testid="landing-signup-btn">Get started</Button></Link>
          </div>
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-6 lg:px-8 py-16 md:py-24 grid md:grid-cols-12 gap-12 items-center">
        <div className="md:col-span-7">
          <div className="text-xs tracking-[0.25em] uppercase font-semibold text-muted-foreground mb-5">
            Automatic Paper Evaluation
          </div>
          <h1 className="font-heading text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05]">
            Grade a class of papers <span className="text-primary">in minutes</span>, not weekends.
          </h1>
          <p className="mt-6 text-base md:text-lg text-muted-foreground max-w-xl leading-relaxed">
            Upload a marking schema and your students' answer sheets — handwritten or typed.
            Our AI reads, evaluates with semantic understanding, and produces detailed,
            override-friendly results with class-wide analytics.
          </p>
          <div className="mt-8 flex gap-3">
            <Link to="/signup">
              <Button size="lg" className="gap-2" data-testid="hero-cta-btn">
                Start grading <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button size="lg" variant="outline" data-testid="hero-login-btn">Sign in</Button>
            </Link>
          </div>
          <div className="mt-10 flex items-center gap-6 text-xs text-muted-foreground">
            <div className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Step-wise marking</div>
            <div className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Strict / Moderate / Lenient</div>
            <div className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Manual override</div>
          </div>
        </div>

        <div className="md:col-span-5">
          <div className="relative">
            <img
              src="https://images.pexels.com/photos/8363162/pexels-photo-8363162.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"
              alt="Teacher grading"
              className="w-full rounded-md border border-border shadow-sm"
            />
            <div className="absolute -bottom-5 -left-5 bg-white border border-border rounded-md px-4 py-3 shadow-md hidden md:block">
              <div className="text-xs text-muted-foreground">Class average</div>
              <div className="font-heading text-2xl font-bold">82.4%</div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-muted/30">
        <div className="max-w-6xl mx-auto px-6 lg:px-8 py-16">
          <div className="text-xs tracking-[0.25em] uppercase font-semibold text-muted-foreground mb-3">
            What you get
          </div>
          <h2 className="font-heading text-3xl md:text-4xl font-semibold tracking-tight max-w-2xl">
            Built for teachers who care about every mark.
          </h2>

          <div className="mt-10 grid md:grid-cols-2 lg:grid-cols-4 gap-px bg-border border border-border rounded-md overflow-hidden">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-white p-6">
                <f.icon className="w-7 h-7 text-primary mb-4" strokeWidth={1.5} />
                <div className="font-heading font-semibold text-lg mb-2">{f.title}</div>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="max-w-6xl mx-auto px-6 lg:px-8 py-6 flex justify-between text-xs text-muted-foreground">
          <span>© 2026 AI Teacher Assistant</span>
          <span>Powered by Gemini</span>
        </div>
      </footer>
    </div>
  );
}
