using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Text.RegularExpressions;
using System.Threading;

// LeadRadar full-stack launcher.
// Double-clickable .exe that starts the whole stack and opens the browser:
//   1. embedded PostgreSQL (server `npm run db:dev`)
//   2. first-run Prisma migrate + seed
//   3. the NestJS API on :4000 (server `npm run start:prod` -> node dist/src/main.js)
//   4. the Next.js frontend on :3000, BUILT against the API
//
// The frontend is (re)built whenever its API binding changes, because Next.js
// inlines NEXT_PUBLIC_API_URL at build time — setting it only at runtime has no
// effect. Real Gmail e-mails are sent when SMTP_USER/SMTP_PASS are set in
// server/.env (otherwise links are logged to the API console).
// Requires Node.js 20+ on PATH.
class Launcher
{
    const string FrontUrl = "http://localhost:3000";
    const string ApiUrl = "http://localhost:4000";
    const int FrontPort = 3000;
    const int ApiPort = 4000;

    static string root = "";
    static string server = "";

    static int Main()
    {
        Console.Title = "LeadRadar";
        root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        server = Path.Combine(root, "server");

        Console.WriteLine("==================================================");
        Console.WriteLine("           LeadRadar  —  Lancement complet");
        Console.WriteLine("==================================================");
        Console.WriteLine("Dossier : " + root);
        Console.WriteLine();

        if (!File.Exists(Path.Combine(root, "package.json")))
            return Fail("package.json introuvable. Placez LeadRadar.exe a la racine du projet.");
        if (!Directory.Exists(server))
            return Fail("Dossier 'server' introuvable a cote de LeadRadar.exe.");
        if (!CommandExists("node"))
            return Fail("Node.js introuvable. Installez Node 20+ depuis https://nodejs.org puis relancez.");

        // 1. Dependencies (first run only).
        if (!Directory.Exists(Path.Combine(root, "node_modules")))
        {
            Console.WriteLine("Installation des dependances frontend (premiere execution)...");
            if (RunBlocking(root, "npm install", null) != 0)
                return Fail("L'installation des dependances frontend a echoue.");
        }
        if (!Directory.Exists(Path.Combine(server, "node_modules")))
        {
            Console.WriteLine("Installation des dependances backend (premiere execution)...");
            if (RunBlocking(server, "npm install", null) != 0)
                return Fail("L'installation des dependances backend a echoue.");
        }

        ReportSmtp();

        // 2. Embedded database in its own window. db:dev defaults to 5432, so we
        // pin it to the port DATABASE_URL expects (otherwise the API can't reach it).
        int dbPort = DbPort();
        Console.WriteLine("Demarrage de la base de donnees (PostgreSQL embarquee, port " + dbPort + ")...");
        StartInNewWindow("LeadRadar - Base de donnees", server, "set PG_DEV_PORT=" + dbPort + "&& npm run db:dev");
        if (!WaitPort(dbPort, 60))
            return Fail("La base de donnees n'a pas demarre a temps.");

        // 3. First-run migration + demo seed.
        if (!File.Exists(Path.Combine(server, ".setup-done")))
        {
            Console.WriteLine("Initialisation de la base (migration + donnees de demo)...");
            RunBlocking(server, "npx prisma migrate deploy", null);
            RunBlocking(server, "npm run seed", null);
            File.WriteAllText(Path.Combine(server, ".setup-done"), "done");
        }

        // 4. API in its own window.
        // Use start:prod (node dist/src/main.js), NOT "npm run start" (nest start):
        // nest start is a dev command that needs tsconfig.json/src, which are not
        // shipped in the installed build — it fails with "Could not find tsconfig.json".
        Console.WriteLine("Demarrage de l'API sur " + ApiUrl + " ...");
        StartInNewWindow("LeadRadar - API", server, "npm run start:prod");
        if (!WaitPort(ApiPort, 90))
            return Fail("L'API n'a pas demarre a temps.");

        // 5/6. Frontend.
        // The installed build ships a self-contained Next.js standalone server
        // (.next/standalone/server.js) with NEXT_PUBLIC_API_URL already inlined at
        // packaging time and static/public bundled in. It needs neither a rebuild
        // nor the root node_modules — running "next build"/"next start" there fails
        // because the installed app has no Next.js CLI. Only in source mode (no
        // standalone output) do we (re)build and use `next start`.
        string standalone = Path.Combine(root, ".next", "standalone", "server.js");
        Process front;
        if (File.Exists(standalone))
        {
            Console.WriteLine("Demarrage de l'interface (standalone) sur " + FrontUrl + " ...");
            Console.WriteLine("(Fermez cette fenetre pour arreter l'interface LeadRadar.)\n");
            var env = new Dictionary<string, string>
            {
                { "PORT", FrontPort.ToString() },
                { "HOSTNAME", "127.0.0.1" },
                { "NEXT_PUBLIC_API_URL", ApiUrl },
            };
            front = StartProcess(Path.Combine(root, ".next", "standalone"), "node server.js", env);
        }
        else
        {
            // Source mode: (re)build bound to the API (NEXT_PUBLIC_* is inlined here),
            // then start with `next start`.
            if (!EnsureFrontendBuild())
                return Fail("La compilation de l'interface a echoue.");

            Console.WriteLine("Demarrage de l'interface sur " + FrontUrl + " ...");
            Console.WriteLine("(Fermez cette fenetre pour arreter l'interface LeadRadar.)\n");
            var env = new Dictionary<string, string> { { "NEXT_PUBLIC_API_URL", ApiUrl } };
            front = StartProcess(root, "npm run start", env);
        }

        OpenBrowserWhenReady();

        front.WaitForExit();
        return front.ExitCode;
    }

    // True when the existing .next was already built for this API binding.
    static bool EnsureFrontendBuild()
    {
        string next = Path.Combine(root, ".next");
        string marker = Path.Combine(next, ".api-url");
        bool upToDate = Directory.Exists(next)
            && File.Exists(marker)
            && File.ReadAllText(marker).Trim() == ApiUrl;
        if (upToDate)
        {
            Console.WriteLine("Interface deja compilee pour l'API.");
            return true;
        }
        Console.WriteLine("Compilation de l'interface (liee a l'API)...");
        var env = new Dictionary<string, string> { { "NEXT_PUBLIC_API_URL", ApiUrl } };
        if (RunBlocking(root, "npm run build", env) != 0) return false;
        File.WriteAllText(marker, ApiUrl);
        return true;
    }

    static void ReportSmtp()
    {
        string user = ReadEnvValue("SMTP_USER");
        string pass = ReadEnvValue("SMTP_PASS");
        if (!string.IsNullOrEmpty(user) && !string.IsNullOrEmpty(pass))
            Console.WriteLine("Email : envoi reel active (Gmail SMTP, " + user + ").");
        else
            Console.WriteLine("Email : non configure -> les liens seront affiches dans la console de l'API."
                + "\n        (Renseignez SMTP_USER / SMTP_PASS dans server\\.env pour activer Gmail.)");
        Console.WriteLine();
    }

    // Reads the embedded DB port from server/.env (DATABASE_URL), default 5432.
    static int DbPort()
    {
        try
        {
            string env = Path.Combine(server, ".env");
            if (File.Exists(env))
            {
                var m = Regex.Match(File.ReadAllText(env), @"DATABASE_URL\s*=\s*""?[^@""]*@[^:]+:(\d+)");
                if (m.Success) return int.Parse(m.Groups[1].Value);
            }
        }
        catch { }
        return 5432;
    }

    static string ReadEnvValue(string key)
    {
        try
        {
            string env = Path.Combine(server, ".env");
            if (File.Exists(env))
            {
                foreach (var raw in File.ReadAllLines(env))
                {
                    var line = raw.Trim();
                    if (line.Length == 0 || line.StartsWith("#")) continue;
                    int eq = line.IndexOf('=');
                    if (eq < 0) continue;
                    string k = line.Substring(0, eq).Trim();
                    if (k == key)
                        return line.Substring(eq + 1).Trim().Trim('"', '\'');
                }
            }
        }
        catch { }
        return "";
    }

    static int Fail(string message)
    {
        Console.WriteLine("\nERREUR : " + message);
        Console.WriteLine("\nAppuyez sur une touche pour fermer...");
        Console.ReadKey();
        return 1;
    }

    // Runs a command in a separate, persistent console window (cmd /k).
    static void StartInNewWindow(string title, string workingDir, string command)
    {
        var psi = new ProcessStartInfo
        {
            FileName = "cmd.exe",
            Arguments = "/c start \"" + title + "\" cmd /k \"cd /d \"" + workingDir + "\" && " + command + "\"",
            UseShellExecute = false,
        };
        Process.Start(psi);
    }

    static Process StartProcess(string workingDir, string command, Dictionary<string, string> env)
    {
        var psi = new ProcessStartInfo
        {
            FileName = "cmd.exe",
            Arguments = "/c " + command,
            WorkingDirectory = workingDir,
            UseShellExecute = false,
        };
        if (env != null)
            foreach (var kv in env) psi.EnvironmentVariables[kv.Key] = kv.Value;
        return Process.Start(psi);
    }

    static int RunBlocking(string workingDir, string command, Dictionary<string, string> env)
    {
        var p = StartProcess(workingDir, command, env);
        p.WaitForExit();
        return p.ExitCode;
    }

    static void OpenBrowserWhenReady()
    {
        var t = new Thread(() =>
        {
            for (int i = 0; i < 120; i++)
            {
                if (PortOpen(FrontPort))
                {
                    Console.WriteLine("\nLeadRadar est pret -> " + FrontUrl + "\n");
                    try { Process.Start(new ProcessStartInfo(FrontUrl) { UseShellExecute = true }); }
                    catch { }
                    return;
                }
                Thread.Sleep(1000);
            }
        });
        t.IsBackground = true;
        t.Start();
    }

    static bool CommandExists(string exe)
    {
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = "/c where " + exe,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            var p = Process.Start(psi);
            p.WaitForExit();
            return p.ExitCode == 0;
        }
        catch { return false; }
    }

    static bool WaitPort(int port, int seconds)
    {
        for (int i = 0; i < seconds; i++)
        {
            if (PortOpen(port)) return true;
            Thread.Sleep(1000);
        }
        return false;
    }

    static bool PortOpen(int port)
    {
        try
        {
            using (var c = new TcpClient())
            {
                var ar = c.BeginConnect("127.0.0.1", port, null, null);
                bool ok = ar.AsyncWaitHandle.WaitOne(500);
                if (ok) { c.EndConnect(ar); return true; }
                return false;
            }
        }
        catch { return false; }
    }
}
