export default function Home() {
  return (
    <main className="min-h-screen bg-background text-foreground p-10">
      <h1 className="font-display text-4xl font-bold tracking-tight">LeadRadar</h1>
      <p className="text-muted-foreground mt-2">Design tokens preview</p>
      <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border bg-card p-4 shadow-[var(--shadow-md)]">
          <div className="h-10 rounded-md bg-primary" />
          <p className="mt-2 text-sm text-muted-foreground">primary</p>
        </div>
        <div className="rounded-lg border bg-card p-4 shadow-[var(--shadow-md)]">
          <div className="h-10 rounded-md bg-success" />
          <p className="mt-2 text-sm text-muted-foreground">success</p>
        </div>
        <div className="rounded-lg border bg-card p-4 shadow-[var(--shadow-md)]">
          <div className="h-10 rounded-md bg-warning" />
          <p className="mt-2 text-sm text-muted-foreground">warning</p>
        </div>
        <div className="rounded-lg border bg-card p-4 shadow-[var(--shadow-md)]">
          <div className="h-10 rounded-md bg-destructive" />
          <p className="mt-2 text-sm text-muted-foreground">destructive</p>
        </div>
      </div>
    </main>
  );
}
