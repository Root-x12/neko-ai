using System.Diagnostics;
using System.Text.Json;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        using var window = new Launcher();
        Application.Run(window);
    }
}

internal sealed class Launcher : Form
{
    private const string Url = "http://127.0.0.1:8080/";
    private const string Ready = "NEKO_DESKTOP_READY ";
    private readonly Label status = new() { Text = "Starting Neko AI…", AutoSize = true, Margin = new(0, 8, 0, 8) };
    private readonly TextBox code = new() { ReadOnly = true, Width = 250, Visible = false, AccessibleName = "First-run setup code" };
    private readonly Button open = new() { Text = "Open Neko in browser", AutoSize = true, Enabled = false };
    private readonly Button stop = new() { Text = "Stop and exit", AutoSize = true };
    private readonly CancellationTokenSource closed = new();
    private Process? server;

    public Launcher()
    {
        Text = "Neko AI";
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(420, 195);
        MinimumSize = new Size(390, 220);
        var page = new FlowLayoutPanel
        {
            Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, WrapContents = false,
            Padding = new(18), AutoScroll = true,
        };
        var title = new Label { Text = "Neko AI", AutoSize = true, Font = new Font(Font.FontFamily, 16, FontStyle.Bold) };
        var buttons = new FlowLayoutPanel { AutoSize = true, WrapContents = true };
        buttons.Controls.AddRange(new Control[] { open, stop });
        page.Controls.AddRange(new Control[] { title, status, code, buttons });
        Controls.Add(page);
        Shown += async (_, _) => await StartAsync();
        open.Click += (_, _) => OpenBrowser();
        stop.Click += (_, _) => Close();
        FormClosing += (_, _) => closed.Cancel();
    }

    private async Task StartAsync()
    {
        try
        {
            var baseDir = AppContext.BaseDirectory;
            var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Neko AI", "Data");
            if (!File.Exists(Path.Combine(baseDir, "web", "index.html")))
                throw new IOException("The bundled web interface is missing.");
            var start = new ProcessStartInfo(Path.Combine(baseDir, "neko-ai.exe"), "--desktop")
            {
                UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = baseDir,
                RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            };
            start.Environment["NEKO_DATA_DIR"] = data;
            start.Environment["NEKO_WEB_DIR"] = Path.Combine(baseDir, "web");
            var ready = new TaskCompletionSource<string?>(TaskCreationOptions.RunContinuationsAsynchronously);
            var child = new Process { StartInfo = start, EnableRaisingEvents = true };
            child.OutputDataReceived += (_, ev) =>
            {
                if (ev.Data is not string line || !line.StartsWith(Ready, StringComparison.Ordinal)) return;
                try
                {
                    using var value = JsonDocument.Parse(line[Ready.Length..]);
                    ready.TrySetResult(value.RootElement.GetProperty("setup_code").GetString());
                }
                catch (Exception) { ready.TrySetException(new IOException("Invalid local startup response.")); }
            };
            child.ErrorDataReceived += (_, _) => { }; // Drain, but do not persist logs or setup codes.
            child.Exited += (_, _) => ready.TrySetException(new IOException("The local server stopped before startup completed."));
            if (!child.Start()) { child.Dispose(); throw new IOException("Could not start the local server."); }
            server = child;
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            var setup = await ready.Task.WaitAsync(TimeSpan.FromSeconds(30), closed.Token);
            if (closed.IsCancellationRequested) return;
            status.Text = setup is null ? "Running on this computer only." : "Copy this code into the browser to create the first account.";
            code.Text = setup ?? "";
            code.Visible = setup is not null;
            open.Enabled = true;
            OpenBrowser();
        }
        catch (OperationCanceledException) when (closed.IsCancellationRequested) { }
        catch (Exception)
        {
            status.Text = "Could not start Neko AI. Check the installation and port 8080.";
            open.Enabled = false;
            StopServer();
        }
    }

    private void OpenBrowser()
    {
        try { Process.Start(new ProcessStartInfo(Url) { UseShellExecute = true })?.Dispose(); }
        catch (Exception)
        {
            MessageBox.Show(this, "Open this address in your browser: " + Url, "Neko AI", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    private void StopServer()
    {
        var child = server;
        server = null;
        if (child is null) return;
        try
        {
            if (!child.HasExited)
            {
                try { child.StandardInput.WriteLine("stop"); child.StandardInput.Close(); }
                catch (IOException) { }
                if (!child.WaitForExit(2000)) { child.Kill(entireProcessTree: true); child.WaitForExit(2000); }
            }
        }
        catch (InvalidOperationException) { }
        catch (System.ComponentModel.Win32Exception) { }
        finally { child.Dispose(); }
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        StopServer();
        code.Text = "";
        base.OnFormClosed(e);
    }
}
