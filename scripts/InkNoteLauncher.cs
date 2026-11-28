using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("InkNote 墨记")]
[assembly: AssemblyProduct("InkNote 墨记")]
[assembly: AssemblyDescription("手写笔记与 PDF 批注")]
[assembly: AssemblyCompany("InkNote")]
[assembly: AssemblyVersion("1.1.0.0")]
[assembly: AssemblyFileVersion("1.1.0.0")]

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        try
        {
            string dir = AppDomain.CurrentDomain.BaseDirectory;
            string app = Path.Combine(dir, "InkNoteApp.exe");
            if (!File.Exists(app))
            {
                MessageBox.Show("找不到 InkNoteApp.exe。请重新安装 InkNote。", "InkNote 墨记",
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            Environment.SetEnvironmentVariable("ELECTRON_DISABLE_SANDBOX", "1");
            var info = new ProcessStartInfo
            {
                FileName = app,
                WorkingDirectory = dir,
                UseShellExecute = false,
                Arguments = "--no-sandbox " + BuildArguments(args)
            };
            using (Process process = Process.Start(info))
            {
                if (process != null) process.WaitForExit();
            }
        }
        catch (Exception ex)
        {
            MessageBox.Show("InkNote 启动失败：" + ex.Message, "InkNote 墨记",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static string BuildArguments(string[] args)
    {
        if (args == null || args.Length == 0) return string.Empty;
        var builder = new StringBuilder();
        foreach (string arg in args)
        {
            if (builder.Length > 0) builder.Append(' ');
            builder.Append('"').Append(arg.Replace("\"", "\\\"")).Append('"');
        }
        return builder.ToString();
    }
}
