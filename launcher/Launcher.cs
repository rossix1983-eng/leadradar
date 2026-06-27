using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Sockets;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

// LeadRadar full-stack launcher — WINDOWLESS edition.
//
// Compiled as a Windows GUI app (csc /target:winexe) so launching LeadRadar.exe
// opens NO console window. It starts the whole stack entirely in the background
// (no visible cmd windows) and opens the browser:
//   1. embedded PostgreSQL (server `npm run db:dev`)
//   2. first-run Prisma migrate + seed
//   3. the NestJS API on :4000 (server `npm run start:prod` -> node dist/src/main.js)
//   4. the Next.js frontend on :3000
//
// A system-tray icon stays in the notification area while the app runs; its
// right-click menu lets the user re-open the browser or quit (which stops every
// background service). Fatal startup problems are surfaced through a dialog box,
// not a console. A rolling log is written to launcher.log next to the exe for
// troubleshooting.
//
// The installed build ships a self-contained Next.js standalone server
// (.next/standalone/server.js) with NEXT_PUBLIC_API_URL inlined at packaging
// time. Only in source mode (no standalone output) do we (re)build and use
// `next start`. Real Gmail e-mails are sent when SMTP_USER/SMTP_PASS are set in
// server/.env. Requires Node.js 20+ on PATH.
class Launcher
{
    const string FrontUrl = "http://localhost:3000";
    const string ApiUrl = "http://localhost:4000";
    const int FrontPort = 3000;
    const int ApiPort = 4000;

    static string root = "";
    static string server = "";
    static string logPath = "";

    // cmd.exe parents of the long-running services; killed (with their child
    // node/postgres trees) when the user quits.
    static readonly List<Process> children = new List<Process>();
    static NotifyIcon tray;
    static bool quitting;

    [STAThread]
    static void Main()
    {
        root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        server = Path.Combine(root, "server");
        logPath = Path.Combine(root, "launcher.log");
        try { File.WriteAllText(logPath, "LeadRadar launcher — " + DateTime.Now + Environment.NewLine); }
        catch { }

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        SetupTray();

        // Boot the stack off the UI thread; this thread runs the tray message loop.
        var boot = new Thread(BootSequence) { IsBackground = true };
        boot.Start();

        Application.Run();
    }

    // ── system tray ──────────────────────────────────────────────────────────
    static void SetupTray()
    {
        tray = new NotifyIcon { Text = "LeadRadar — démarrage…", Visible = true };
        try
        {
            string ico = Path.Combine(root, "launcher", "leadradar.ico");
            tray.Icon = File.Exists(ico) ? new Icon(ico) : SystemIcons.Application;
        }
        catch { tray.Icon = SystemIcons.Application; }

        var menu = new ContextMenuStrip();
        menu.Items.Add("Ouvrir LeadRadar", null, (s, e) => OpenBrowser());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Quitter LeadRadar", null, (s, e) => QuitAll());
        tray.ContextMenuStrip = menu;
        tray.DoubleClick += (s, e) => OpenBrowser();
    }

    // ── boot sequence (background thread) ─────────────────────────────────────
    static void BootSequence()
    {
        try
        {
            if (!File.Exists(Path.Combine(root, "package.json")))
            { Fatal("package.json introuvable. Placez LeadRadar.exe à la racine du projet."); return; }
            if (!Directory.Exists(server))
            { Fatal("Dossier 'server' introuvable à côté de LeadRadar.exe."); return; }
            if (!CommandExists("node"))
            { Fatal("Node.js introuvable.\n\nInstallez Node 20+ depuis https://nodejs.org puis relancez LeadRadar."); return; }

            // The installed build ships a self-contained Next.js standalone server
            // (.next/standalone/server.js) that bundles its own dependencies, so the
            // root node_modules is intentionally NOT shipped. Only in source mode do
            // we need the root deps — running `npm install` at the root of an
            // installed app would needlessly pull the whole dev toolchain (incl. the
            // ~100 MB Electron binary) and can hang on restricted networks.
            string standalone = Path.Combine(root, ".next", "standalone", "server.js");
            bool standaloneMode = File.Exists(standalone);

            // 1. Dependencies (first run only).
            if (!standaloneMode && !Directory.Exists(Path.Combine(root, "node_modules")))
            {
                Log("Installation des dépendances frontend (première exécution)…");
                if (RunBlocking(root, "npm install", null) != 0)
                { Fatal("L'installation des dépendances frontend a échoué."); return; }
            }
            if (!Directory.Exists(Path.Combine(server, "node_modules")))
            {
                Log("Installation des dépendances backend (première exécution)…");
                if (RunBlocking(server, "npm install", null) != 0)
                { Fatal("L'installation des dépendances backend a échoué."); return; }
            }

            ReportSmtp();

            // 2. Embedded database (hidden). db:dev defaults to 5432, so we pin it
            // to the port DATABASE_URL expects (otherwise the API can't reach it).
            int dbPort = DbPort();
            Log("Démarrage de la base de données (PostgreSQL embarquée, port " + dbPort + ")…");
            StartBackground(server, "npm run db:dev",
                new Dictionary<string, string> { { "PG_DEV_PORT", dbPort.ToString() } });
            if (!WaitPort(dbPort, 60))
            { Fatal("La base de données n'a pas démarré à temps."); return; }

            // 3. First-run migration + demo seed.
            if (!File.Exists(Path.Combine(server, ".setup-done")))
            {
                Log("Initialisation de la base (migration + données de démo)…");
                RunBlocking(server, "npx prisma migrate deploy", null);
                RunBlocking(server, "npm run seed", null);
                File.WriteAllText(Path.Combine(server, ".setup-done"), "done");
            }

            // 4. API (hidden). Use start:prod (node dist/src/main.js), NOT nest start
            // (a dev command needing tsconfig.json/src, absent from the shipped build).
            Log("Démarrage de l'API sur " + ApiUrl + " …");
            StartBackground(server, "npm run start:prod", null);
            if (!WaitPort(ApiPort, 90))
            { Fatal("L'API n'a pas démarré à temps."); return; }

            // 5. Frontend (hidden).
            if (standaloneMode)
            {
                Log("Démarrage de l'interface (standalone) sur " + FrontUrl + " …");
                StartBackground(
                    Path.Combine(root, ".next", "standalone"),
                    "node server.js",
                    new Dictionary<string, string>
                    {
                        { "PORT", FrontPort.ToString() },
                        { "HOSTNAME", "127.0.0.1" },
                        { "NEXT_PUBLIC_API_URL", ApiUrl },
                    });
            }
            else
            {
                // Source mode: (re)build bound to the API (NEXT_PUBLIC_* is inlined
                // here), then start with `next start`.
                if (!EnsureFrontendBuild())
                { Fatal("La compilation de l'interface a échoué."); return; }

                Log("Démarrage de l'interface sur " + FrontUrl + " …");
                StartBackground(root, "npm run start",
                    new Dictionary<string, string> { { "NEXT_PUBLIC_API_URL", ApiUrl } });
            }

            if (!WaitPort(FrontPort, 120))
            { Fatal("L'interface n'a pas démarré à temps."); return; }

            Log("LeadRadar est prêt -> " + FrontUrl);
            tray.Text = "LeadRadar — en cours d'exécution";
            try { tray.ShowBalloonTip(4000, "LeadRadar", "LeadRadar est prêt. Clic droit sur l'icône pour quitter.", ToolTipIcon.Info); }
            catch { }
            OpenBrowser();
        }
        catch (Exception ex)
        {
            Fatal("Erreur inattendue : " + ex.Message);
        }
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
            Log("Interface déjà compilée pour l'API.");
            return true;
        }
        Log("Compilation de l'interface (liée à l'API)…");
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
            Log("Email : envoi réel activé (Gmail SMTP, " + user + ").");
        else
            Log("Email : non configuré -> les liens seront affichés dans le log de l'API.");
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

    // ── process helpers ───────────────────────────────────────────────────────

    // Starts a long-running service hidden (no console window) and tracks it so it
    // can be stopped on quit.
    static Process StartBackground(string workingDir, string command, Dictionary<string, string> env)
    {
        var p = StartHidden(workingDir, command, env);
        if (p != null) children.Add(p);
        return p;
    }

    static Process StartHidden(string workingDir, string command, Dictionary<string, string> env)
    {
        var psi = new ProcessStartInfo
        {
            FileName = "cmd.exe",
            Arguments = "/c " + command,
            WorkingDirectory = workingDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
        };
        if (env != null)
            foreach (var kv in env) psi.EnvironmentVariables[kv.Key] = kv.Value;
        return Process.Start(psi);
    }

    static int RunBlocking(string workingDir, string command, Dictionary<string, string> env)
    {
        var p = StartHidden(workingDir, command, env);
        if (p == null) return -1;
        p.WaitForExit();
        return p.ExitCode;
    }

    static void OpenBrowser()
    {
        try { Process.Start(new ProcessStartInfo(FrontUrl) { UseShellExecute = true }); }
        catch { }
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
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden,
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

    // ── shutdown ──────────────────────────────────────────────────────────────
    static void QuitAll()
    {
        if (quitting) return;
        quitting = true;
        Log("Arrêt de LeadRadar (services en cours de fermeture)…");
        foreach (var p in children)
        {
            try
            {
                if (p != null && !p.HasExited)
                    KillTree(p.Id);
            }
            catch { }
        }
        try { if (tray != null) { tray.Visible = false; tray.Dispose(); } } catch { }
        Application.Exit();
        Environment.Exit(0);
    }

    // Kills a process and its whole child tree (node, postgres spawned by cmd).
    static void KillTree(int pid)
    {
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "taskkill.exe",
                Arguments = "/PID " + pid + " /T /F",
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            var p = Process.Start(psi);
            p.WaitForExit();
        }
        catch { }
    }

    // ── error / logging ───────────────────────────────────────────────────────
    static void Fatal(string message)
    {
        Log("ERREUR : " + message);
        try
        {
            MessageBox.Show(
                message + "\n\nDétails techniques dans :\n" + logPath,
                "LeadRadar — Erreur de démarrage",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        catch { }
        QuitAll();
    }

    static void Log(string msg)
    {
        try { File.AppendAllText(logPath, DateTime.Now.ToString("HH:mm:ss") + "  " + msg + Environment.NewLine); }
        catch { }
    }
}
