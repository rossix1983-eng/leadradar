using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using Microsoft.Win32;

class LeadRadarInstaller
{
    const string APP_NAME    = "LeadRadar";
    const string APP_VERSION = "0.1.0";
    const string EXE_NAME    = "LeadRadar.exe";
    const string BAT_NAME    = "Lancer-FullStack.bat";
    const string ICON_REL    = @"launcher\leadradar.ico";

    const string UNINST_NAME = "LeadRadar-Uninstall.exe";

    static string sourceDir = "";
    static string destDir   = "";
    static bool   silent    = false;   // --silent: no prompts, non-interactive

    [STAThread]
    static int Main(string[] args)
    {
        Console.Title = APP_NAME + " — Installateur v" + APP_VERSION;
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        foreach (var a in args)
            if (a.ToLowerInvariant() == "--silent" || a.ToLowerInvariant() == "/silent")
                silent = true;

        foreach (var a in args)
            if (a.ToLowerInvariant() == "--uninstall")
                return RunUninstall();

        PrintHeader();

        sourceDir = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        destDir   = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs", APP_NAME);

        // ── pre-flight checks ──────────────────────────────────────────────
        if (!File.Exists(Path.Combine(sourceDir, EXE_NAME)))
        {
            PrintError("LeadRadar.exe introuvable dans : " + sourceDir);
            PrintError("Lancez LeadRadar-Setup.exe depuis la racine du projet.");
            Pause(); return 1;
        }

        if (!NodeExists())
        {
            PrintWarn("Node.js 20+ non detecte sur ce systeme.");
            PrintWarn("Telechargez-le sur https://nodejs.org avant de lancer l'application.");
            Console.WriteLine();
        }

        // ── display paths ──────────────────────────────────────────────────
        PrintInfo("Source  : " + sourceDir);
        PrintInfo("Dest    : " + destDir);
        Console.WriteLine();

        if (!silent)
        {
            Console.Write("  Continuer l'installation ? [O/n] : ");
            char answer = char.ToLower(Console.ReadKey().KeyChar);
            Console.WriteLine();
            if (answer == 'n') { PrintInfo("Installation annulee."); Pause(); return 0; }
            Console.WriteLine();
        }

        // ── step 1: copy files ─────────────────────────────────────────────
        PrintStep("1/4  Copie des fichiers...");

        var dirs = new[] {
            ".next", "public", "electron", "launcher",
            @"server\dist", @"server\prisma", @"server\scripts", @"server\node_modules"
        };
        var files = new[] { EXE_NAME, BAT_NAME, "package.json" };
        var serverFiles = new[] { @"server\package.json", @"server\.env" };

        try
        {
            Directory.CreateDirectory(destDir);

            foreach (var f in files)
            {
                string src = Path.Combine(sourceDir, f);
                if (File.Exists(src))
                    File.Copy(src, Path.Combine(destDir, f), overwrite: true);
            }
            foreach (var f in serverFiles)
            {
                string src = Path.Combine(sourceDir, f);
                string dst = Path.Combine(destDir, f);
                if (File.Exists(src))
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(dst));
                    File.Copy(src, dst, overwrite: true);
                }
            }

            // Copy this installer into the install dir as the uninstaller, so that
            // "Programmes et fonctionnalites" runs the real uninstall logic (the
            // bundled LeadRadar.exe is the app launcher and ignores --uninstall).
            try
            {
                string selfExe = Assembly.GetExecutingAssembly().Location;
                if (File.Exists(selfExe))
                    File.Copy(selfExe, Path.Combine(destDir, UNINST_NAME), overwrite: true);
            }
            catch (Exception ex) { PrintWarn("Copie du desinstalleur : " + ex.Message); }

            int totalDirs = dirs.Length;
            int done = 0;
            foreach (var d in dirs)
            {
                string src = Path.Combine(sourceDir, d);
                if (Directory.Exists(src))
                {
                    PrintProgress("  Copie : " + d);
                    CopyDirRecursive(src, Path.Combine(destDir, d));
                }
                done++;
                DrawProgressBar(done, totalDirs);
            }
            Console.WriteLine();
        }
        catch (Exception ex)
        {
            PrintError("Erreur lors de la copie : " + ex.Message);
            Pause(); return 1;
        }
        PrintOk("Fichiers copies dans " + destDir);

        // ── step 2: shortcuts ──────────────────────────────────────────────
        PrintStep("2/4  Creation des raccourcis...");

        string targetExe = Path.Combine(destDir, EXE_NAME);
        string iconPath  = Path.Combine(destDir, ICON_REL);

        // Start Menu
        try
        {
            string smDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.StartMenu),
                "Programs", APP_NAME);
            Directory.CreateDirectory(smDir);
            CreateShortcutViaPS(
                Path.Combine(smDir, APP_NAME + ".lnk"),
                targetExe, destDir, iconPath);
            PrintOk("Menu Demarrer : " + smDir);
        }
        catch (Exception ex) { PrintWarn("Menu Demarrer : " + ex.Message); }

        // Desktop
        char dk = 'o';
        if (!silent)
        {
            Console.Write("  Creer un raccourci sur le Bureau ? [O/n] : ");
            dk = char.ToLower(Console.ReadKey().KeyChar);
            Console.WriteLine();
        }
        if (dk != 'n')
        {
            try
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                CreateShortcutViaPS(
                    Path.Combine(desktop, APP_NAME + ".lnk"),
                    targetExe, destDir, iconPath);
                PrintOk("Raccourci Bureau cree.");
            }
            catch (Exception ex) { PrintWarn("Bureau : " + ex.Message); }
        }

        // ── step 3: add/remove programs ────────────────────────────────────
        PrintStep("3/4  Enregistrement dans Programmes et Fonctionnalites...");
        try
        {
            string uninstExe     = Path.Combine(destDir, UNINST_NAME);
            // Fall back to the launcher only if the uninstaller copy is missing.
            if (!File.Exists(uninstExe)) uninstExe = targetExe;
            string uninstallCmd  = "\"" + uninstExe + "\" --uninstall";
            string regKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + APP_NAME;
            using (var rk = Registry.CurrentUser.CreateSubKey(regKey))
            {
                rk.SetValue("DisplayName",     APP_NAME + " " + APP_VERSION);
                rk.SetValue("DisplayVersion",  APP_VERSION);
                rk.SetValue("Publisher",       APP_NAME);
                rk.SetValue("InstallLocation", destDir);
                rk.SetValue("UninstallString", uninstallCmd);
                rk.SetValue("DisplayIcon",     iconPath);
                rk.SetValue("NoModify",        1, RegistryValueKind.DWord);
                rk.SetValue("NoRepair",        1, RegistryValueKind.DWord);
            }
            PrintOk("Enregistre dans Ajout/Suppression de programmes.");
        }
        catch (Exception ex) { PrintWarn("Registre : " + ex.Message); }

        // ── step 4: done ───────────────────────────────────────────────────
        PrintStep("4/4  Installation terminee !");
        Console.ForegroundColor = ConsoleColor.Green;
        Console.WriteLine();
        Console.WriteLine("  LeadRadar est installe dans :");
        Console.WriteLine("  " + destDir);
        Console.WriteLine();
        Console.WriteLine("  Raccourci dans le Menu Demarrer : OK");
        Console.WriteLine();
        Console.ResetColor();

        // In silent mode we never auto-launch (the caller drives the lifecycle).
        char lk = silent ? 'n' : '\0';
        if (!silent)
        {
            Console.Write("  Lancer LeadRadar maintenant ? [O/n] : ");
            lk = char.ToLower(Console.ReadKey().KeyChar);
            Console.WriteLine();
        }
        if (lk != 'n')
        {
            try
            {
                Process.Start(new ProcessStartInfo(targetExe)
                {
                    WorkingDirectory = destDir,
                    UseShellExecute  = true
                });
            }
            catch (Exception ex) { PrintWarn("Impossible de lancer : " + ex.Message); }
        }

        Pause();
        return 0;
    }

    // ── uninstaller ────────────────────────────────────────────────────────
    static int RunUninstall()
    {
        PrintHeader();
        Console.ForegroundColor = ConsoleColor.Yellow;
        Console.WriteLine("  DESINSTALLATION de " + APP_NAME + "\n");
        Console.ResetColor();

        string installDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs", APP_NAME);

        Console.WriteLine("  Dossier : " + installDir);
        if (!silent)
        {
            Console.Write("  Supprimer " + APP_NAME + " ? [O/n] : ");
            char k = char.ToLower(Console.ReadKey().KeyChar);
            Console.WriteLine();
            if (k == 'n') { Pause(); return 0; }
        }

        // Registre
        try { Registry.CurrentUser.DeleteSubKey(
            @"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + APP_NAME, false); }
        catch { }

        // Menu Demarrer
        try
        {
            string sm = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.StartMenu),
                "Programs", APP_NAME);
            if (Directory.Exists(sm)) Directory.Delete(sm, true);
        }
        catch { }

        // Bureau
        try
        {
            string lnk = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                APP_NAME + ".lnk");
            if (File.Exists(lnk)) File.Delete(lnk);
        }
        catch { }

        // Fichiers — best-effort immediate delete, then a detached cleanup that
        // removes whatever stays locked (this very uninstaller runs from inside
        // installDir, so its own .exe can't be deleted while running).
        if (Directory.Exists(installDir))
        {
            try { Directory.Delete(installDir, true); }
            catch { /* locked files handled by the detached cleanup below */ }

            if (Directory.Exists(installDir))
                ScheduleFolderDeletion(installDir);
        }

        Console.ForegroundColor = ConsoleColor.Green;
        Console.WriteLine("\n  " + APP_NAME + " a ete desinstalle.\n");
        Console.ResetColor();
        Pause();
        return 0;
    }

    // Detached, hidden cmd that waits for this process to release its files then
    // deletes the install folder (needed because the uninstaller runs from inside it).
    static void ScheduleFolderDeletion(string folder)
    {
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName  = "cmd.exe",
                Arguments = "/c ping 127.0.0.1 -n 3 >nul & rmdir /s /q \"" + folder + "\"",
                UseShellExecute = false,
                CreateNoWindow  = true,
                WindowStyle     = ProcessWindowStyle.Hidden,
            };
            Process.Start(psi);
        }
        catch { }
    }

    // ── helpers ────────────────────────────────────────────────────────────
    static void CopyDirRecursive(string src, string dst)
    {
        Directory.CreateDirectory(dst);
        foreach (var f in Directory.GetFiles(src))
        {
            try { File.Copy(f, Path.Combine(dst, Path.GetFileName(f)), overwrite: true); }
            catch { /* skip locked files */ }
        }
        foreach (var d in Directory.GetDirectories(src))
            CopyDirRecursive(d, Path.Combine(dst, Path.GetFileName(d)));
    }

    static void CreateShortcutViaPS(string lnkPath, string target, string workDir, string icon)
    {
        // Use PowerShell to create the .lnk (avoids COM dynamic dependency)
        string lnkEsc    = lnkPath .Replace("'", "''");
        string targetEsc = target  .Replace("'", "''");
        string wdEsc     = workDir .Replace("'", "''");
        string iconEsc   = icon    .Replace("'", "''");

        string cmd = string.Format(
            "$s=(New-Object -COM WScript.Shell).CreateShortcut('{0}');" +
            "$s.TargetPath='{1}';" +
            "$s.WorkingDirectory='{2}';" +
            "$s.IconLocation='{3},0';" +
            "$s.Save()",
            lnkEsc, targetEsc, wdEsc, iconEsc);

        RunHidden("powershell.exe",
            "-NoProfile -NonInteractive -WindowStyle Hidden -Command \"" + cmd + "\"");
    }

    static void RunHidden(string exe, string args)
    {
        var p = new Process();
        p.StartInfo = new ProcessStartInfo(exe, args)
        {
            UseShellExecute        = false,
            RedirectStandardOutput = true,
            RedirectStandardError  = true,
            CreateNoWindow         = true
        };
        p.Start();
        p.WaitForExit();
    }

    static bool NodeExists()
    {
        try
        {
            var p = new Process();
            p.StartInfo = new ProcessStartInfo("cmd.exe", "/c where node")
            {
                UseShellExecute        = false,
                RedirectStandardOutput = true,
                RedirectStandardError  = true,
                CreateNoWindow         = true
            };
            p.Start();
            p.WaitForExit();
            return p.ExitCode == 0;
        }
        catch { return false; }
    }

    // ── UI ─────────────────────────────────────────────────────────────────
    static void PrintHeader()
    {
        try { Console.Clear(); } catch { /* redirected/no console (silent mode) */ }
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.WriteLine();
        Console.WriteLine(@"  +---------------------------------------------------------+");
        Console.WriteLine(@"  |                                                         |");
        Console.WriteLine(@"  |           L E A D R A D A R   v" + APP_VERSION + "                    |");
        Console.WriteLine(@"  |              Installateur Windows                       |");
        Console.WriteLine(@"  |                                                         |");
        Console.WriteLine(@"  +---------------------------------------------------------+");
        Console.WriteLine();
        Console.ResetColor();
    }

    static void PrintStep(string msg)
    {
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.Write("\n  >> ");
        Console.ResetColor();
        Console.WriteLine(msg);
    }

    static void PrintOk(string msg)
    {
        Console.ForegroundColor = ConsoleColor.Green;
        Console.Write("     [OK] ");
        Console.ResetColor();
        Console.WriteLine(msg);
    }

    static void PrintInfo(string msg)
    {
        Console.ForegroundColor = ConsoleColor.DarkGray;
        Console.WriteLine("     " + msg);
        Console.ResetColor();
    }

    static void PrintWarn(string msg)
    {
        Console.ForegroundColor = ConsoleColor.Yellow;
        Console.WriteLine("  [!] " + msg);
        Console.ResetColor();
    }

    static void PrintError(string msg)
    {
        Console.ForegroundColor = ConsoleColor.Red;
        Console.WriteLine("  [X] " + msg);
        Console.ResetColor();
    }

    static void PrintProgress(string msg)
    {
        Console.ForegroundColor = ConsoleColor.DarkCyan;
        Console.Write("\r     " + msg.PadRight(60));
        Console.ResetColor();
    }

    static void DrawProgressBar(int done, int total)
    {
        int width = 40;
        int filled = (int)((double)done / total * width);
        string bar = "[" + new string('#', filled) + new string('-', width - filled) + "]";
        Console.Write("\r     " + bar + " " + done + "/" + total + "    ");
    }

    static void Pause()
    {
        if (silent) return;
        Console.WriteLine();
        Console.Write("  Appuyez sur une touche pour fermer... ");
        Console.ReadKey();
        Console.WriteLine();
    }
}
