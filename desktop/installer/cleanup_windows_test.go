package main

import (
	"os"
	"path/filepath"
	"syscall"
	"testing"
)

func TestLockedPreviousExecutableKeepsCleanupOwnership(t *testing.T) {
	base := t.TempDir()
	previous := filepath.Join(base, "program.previous")
	data := filepath.Join(base, "userdata")
	os.MkdirAll(previous, 0755)
	os.MkdirAll(data, 0755)
	file := filepath.Join(previous, "Stand Logistics.exe")
	if e := os.WriteFile(file, []byte("locked executable fixture"), 0644); e != nil {
		t.Fatal(e)
	}
	if e := writeInstallConfig(previous, filepath.Join(base, "program"), data); e != nil {
		t.Fatal(e)
	}
	name, e := syscall.UTF16PtrFromString(file)
	if e != nil {
		t.Fatal(e)
	}
	handle, e := syscall.CreateFile(name, syscall.GENERIC_READ, 0, nil, syscall.OPEN_EXISTING, syscall.FILE_ATTRIBUTE_NORMAL, 0)
	if e != nil {
		t.Fatal(e)
	}
	closed := false
	defer func() {
		if !closed {
			syscall.CloseHandle(handle)
		}
	}()
	if e := removePrevious(previous, data); e == nil {
		t.Fatal("locked executable unexpectedly deleted")
	}
	if _, e := os.Stat(filepath.Join(previous, "installation.json")); e != nil {
		t.Fatal("cleanup ownership lost after partial deletion", e)
	}
	if e := safeInstallTarget(previous, data); e != nil {
		t.Fatal("reinstallation cannot recognize residual directory", e)
	}
	syscall.CloseHandle(handle)
	closed = true
	if e := removePrevious(previous, data); e != nil {
		t.Fatal("cleanup failed after releasing executable", e)
	}
	if _, e := os.Stat(previous); !os.IsNotExist(e) {
		t.Fatal("previous directory remains")
	}
}
