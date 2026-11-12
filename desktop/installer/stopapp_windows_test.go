package main

import (
	"strings"
	"testing"
)

func TestStopAppAcceptsAlreadyExitedSnapshotProcess(t *testing.T) {
	// Keep the real Process object after its exit, as happens when a parent's children
	// disappear between the installer's snapshot and Stop-Process.
	prefix := "$dead=Start-Process -FilePath cmd.exe -ArgumentList '/c exit 0' -PassThru -WindowStyle Hidden;if(-not $dead.WaitForExit(10000)){throw 'fixture exit timeout'};"
	script := stopAppScript("unused-test-executable")
	start := strings.Index(script, "$targets=@(")
	end := strings.Index(script[start:], ";foreach(") + start
	if start < 0 || end < start {
		t.Fatal("snapshot clause missing")
	}
	script = prefix + script[:start] + "$targets=@($dead)" + script[end:]
	if e := powershell(strings.TrimSuffix(script, ";exit 0")); e == nil {
		t.Fatal("fixture did not reproduce the implicit PowerShell failure")
	}
	if e := powershell(script); e != nil {
		t.Fatal("already exited snapshot child rejected", e)
	}
}
