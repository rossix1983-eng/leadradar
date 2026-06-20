import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export default function Home() {
  return (
    <main className="min-h-screen bg-background-secondary text-foreground p-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">LeadRadar</h1>
          <p className="text-muted-foreground mt-2">Design system preview</p>
        </div>
        <ThemeToggle />
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="destructive">Destructive</Button>
        <Badge>Nouveau</Badge>
        <Badge variant="secondary">Qualifié</Badge>
        <Badge variant="outline">Forum</Badge>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Carte premium</CardTitle>
            <CardDescription>Ombres discrètes, bordures douces.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="rechercher un prospect…" />
            <div className="grid grid-cols-4 gap-2">
              <div className="h-8 rounded-md bg-primary" />
              <div className="h-8 rounded-md bg-success" />
              <div className="h-8 rounded-md bg-warning" />
              <div className="h-8 rounded-md bg-destructive" />
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
