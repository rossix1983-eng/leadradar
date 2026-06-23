using System;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Threading;

// LeadRadar launcher.
// Double-clickable .exe that builds (if needed) and starts the production
// frontend in demo mode (in-memory data, no database), then opens the browser.
// Requires Node.js to be installed and on PATH.
class Launcher
{
    const int Port = 3000;
    const string Url = "http://localhost:3000";

    static int Main()
    {
        Console.Title = "LeadRadar";
        // The .exe sits at the project root; its folder is the working dir.
        string root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');

        Console.WriteLine("==================================================");
        Console.WriteLine("              LeadRadar  —  Lancement");
        Console.WriteLine("==================================================");
        Console.WriteLine("Dossier : " + root);
        Console.WriteLine();

        if (!File.Exists(Path.Combine(root, "package.json")))
        {
            Console.WriteLine("ERREUR : package.json introuvable.");
            Console.WriteLine("Placez LeadRadar.exe a la racine du projet.");
            Console.WriteLine("\nAppuyez sur une touche pour fermer...");
            Console.ReadKey();
            return 1;
        }

        if (!CommandExists("node"))
        {
            Console.WriteLine("ERREUR : Node.js est introuvable.");
            Console.WriteLine("Installez Node.js 20+ depuis https://nodejs.org puis relancez.");
            Console.WriteLine("\nAppuyez sur une touche pour fermer...");
            Console.ReadKey();
            return 1;
        }

        // Install dependencies on first run.
        if (!Directory.Exists(Path.Combine(root, "node_modules")))
        {
            Console.WriteLine("Installation des dependances (premiere execution)...");
            if (RunBlocking(root, "npm install") != 0)
            {
                Fail("L'installation des dependances a echoue.");
                return 1;
            }
        }

        // Build the production bundle if missing.
        if (!Directory.Exists(Path.Combine(root, ".next")))
        {
            Console.WriteLine("Compilation de l'application...");
            if (RunBlocking(root, "npm run build") != 0)
            {
                Fail("La compilation a echoue.");
                return 1;
            }
        }

        Console.WriteLine("Demarrage du serveur sur " + Url + " ...");
        Console.WriteLine("(Fermez cette fenetre pour arreter LeadRadar.)\n");

        var server = StartProcess(root, "npm run start");

        // Open the browser once the port is accepting connections.
        var opener = new Thread(() =>
        {
            for (int i = 0; i < 90; i++)
            {
                if (PortOpen(Port))
                {
                    Console.WriteLine("\nLeadRadar est pret -> " + Url + "\n");
                    try { Process.Start(new ProcessStartInfo(Url) { UseShellExecute = true }); }
                    catch { }
                    return;
                }
                Thread.Sleep(1000);
            }
        });
        opener.IsBackground = true;
        opener.Start();

        server.WaitForExit();
        return server.ExitCode;
    }

    static void Fail(string message)
    {
        Console.WriteLine("\n" + message);
        Console.WriteLine("\nAppuyez sur une touche pour fermer...");
        Console.ReadKey();
    }

    static Process StartProcess(string workingDir, string command)
    {
        var psi = new ProcessStartInfo
        {
            FileName = "cmd.exe",
            Arguments = "/c " + command,
            WorkingDirectory = workingDir,
            UseShellExecute = false,
        };
        return Process.Start(psi);
    }

    static int RunBlocking(string workingDir, string command)
    {
        var p = StartProcess(workingDir, command);
        p.WaitForExit();
        return p.ExitCode;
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
