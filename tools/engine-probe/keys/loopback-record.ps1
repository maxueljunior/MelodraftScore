# Records what this computer plays (WASAPI loopback on the default output device) into a WAV file,
# for comparing the real app's live playback with the web version's. Every packet is placed on the
# timeline by its QPC time, so a gap with no packets becomes silence instead of shifting what follows.
# Writes <out>.json with the QPC time of the first sample, in the same units as
# [Diagnostics.Stopwatch]::GetTimestamp(), so key presses logged with that clock line up with it.
# Stops after <seconds>, or earlier when the file <out>.stop appears.
# Usage: loopback-record.ps1 <out.wav> <seconds>
param($out, $seconds = 60)
$ErrorActionPreference = 'Stop'

Add-Type @"
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
}
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
}
[ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioClient {
  int Initialize(int shareMode, int streamFlags, long bufferDuration, long periodicity, IntPtr format, IntPtr sessionGuid);
  int GetBufferSize(out uint frames);
  int GetStreamLatency(out long latency);
  int GetCurrentPadding(out uint padding);
  int IsFormatSupported(int shareMode, IntPtr format, out IntPtr closest);
  int GetMixFormat(out IntPtr format);
  int GetDevicePeriod(out long defaultPeriod, out long minimumPeriod);
  int Start();
  int Stop();
  int Reset();
  int SetEventHandle(IntPtr handle);
  int GetService(ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object service);
}
[ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioCaptureClient {
  int GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong devicePosition, out ulong qpcPosition);
  int ReleaseBuffer(uint frames);
  int GetNextPacketSize(out uint frames);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumerator {}

public static class Loopback {
  static void Check(int hr, string what) { if (hr != 0) throw new Exception(what + " failed: 0x" + hr.ToString("X8")); }

  // Returns the QPC time (100 ns units) of the first sample written.
  public static string Record(string path, double seconds, string stopFile) {
    var enumerator = (IMMDeviceEnumerator)new MMDeviceEnumerator();
    IMMDevice device;
    Check(enumerator.GetDefaultAudioEndpoint(0, 0, out device), "GetDefaultAudioEndpoint");
    Guid iidClient = new Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2");
    object o;
    Check(device.Activate(ref iidClient, 23, IntPtr.Zero, out o), "Activate");
    var client = (IAudioClient)o;
    IntPtr format;
    Check(client.GetMixFormat(out format), "GetMixFormat");
    int channels = Marshal.ReadInt16(format, 2);
    int rate = Marshal.ReadInt32(format, 4);
    int blockAlign = Marshal.ReadInt16(format, 12);
    int cbSize = Marshal.ReadInt16(format, 16);
    byte[] fmt = new byte[18 + cbSize];
    Marshal.Copy(format, fmt, 0, fmt.Length);
    Check(client.Initialize(0, 0x00020000, 10000000, 0, format, IntPtr.Zero), "Initialize");
    Guid iidCapture = new Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317");
    Check(client.GetService(ref iidCapture, out o), "GetService");
    var capture = (IAudioCaptureClient)o;

    var data = new MemoryStream();
    long firstQpc = -1;
    long framesWritten = 0;
    Check(client.Start(), "Start");
    var started = DateTime.UtcNow;
    while ((DateTime.UtcNow - started).TotalSeconds < seconds && !File.Exists(stopFile)) {
      Thread.Sleep(5);
      uint packet;
      Check(capture.GetNextPacketSize(out packet), "GetNextPacketSize");
      while (packet > 0) {
        IntPtr buf; uint frames; uint flags; ulong devPos; ulong qpc;
        Check(capture.GetBuffer(out buf, out frames, out flags, out devPos, out qpc), "GetBuffer");
        if (firstQpc < 0) firstQpc = (long)qpc;
        // Where this packet belongs on the timeline; fill a gap with silence.
        long at = (long)Math.Round(((long)qpc - firstQpc) / 1e7 * rate);
        if (at > framesWritten + rate / 100) {
          data.Write(new byte[(at - framesWritten) * blockAlign], 0, (int)((at - framesWritten) * blockAlign));
          framesWritten = at;
        }
        byte[] bytes = new byte[frames * blockAlign];
        if ((flags & 2) == 0) Marshal.Copy(buf, bytes, 0, bytes.Length);
        data.Write(bytes, 0, bytes.Length);
        framesWritten += frames;
        Check(capture.ReleaseBuffer(frames), "ReleaseBuffer");
        Check(capture.GetNextPacketSize(out packet), "GetNextPacketSize");
      }
    }
    client.Stop();

    using (var f = new FileStream(path, FileMode.Create)) {
      var w = new BinaryWriter(f);
      w.Write(new char[] { 'R', 'I', 'F', 'F' }); w.Write((int)(4 + 8 + fmt.Length + 8 + data.Length));
      w.Write(new char[] { 'W', 'A', 'V', 'E', 'f', 'm', 't', ' ' }); w.Write(fmt.Length); w.Write(fmt);
      w.Write(new char[] { 'd', 'a', 't', 'a' }); w.Write((int)data.Length); data.WriteTo(f);
    }
    return "{\"firstSampleQpc100ns\":" + firstQpc + ",\"rate\":" + rate + ",\"channels\":" + channels + ",\"blockAlign\":" + blockAlign + ",\"frames\":" + framesWritten + "}";
  }
}
"@

$info = [Loopback]::Record($out, [double]$seconds, "$out.stop")
Set-Content -Path "$out.json" -Value $info -Encoding ascii
$info
