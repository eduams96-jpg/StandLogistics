package main

import (
	"os"
	"path/filepath"
	"syscall"
	"testing"
	"time"
)

// Uma pasta presa por instantes (antivírus, Explorador) já não faz falhar a atualização.
func TestRenameRetryWaitsForTransientLock(t *testing.T) {
	source := filepath.Join(t.TempDir(), "app")
	sub := filepath.Join(source, "resources")
	if err := os.MkdirAll(sub, 0755); err != nil {
		t.Fatal(err)
	}
	name, _ := syscall.UTF16PtrFromString(sub)
	h, err := syscall.CreateFile(name, syscall.GENERIC_READ, syscall.FILE_SHARE_READ|syscall.FILE_SHARE_WRITE, nil, syscall.OPEN_EXISTING, 0x02000000, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(source, source+".previous"); err == nil {
		t.Fatal("expected the lock to block a plain rename")
	}
	go func() {
		time.Sleep(1200 * time.Millisecond)
		syscall.CloseHandle(h)
	}()
	if err := renameRetry(source, source+".previous"); err != nil {
		t.Fatalf("renameRetry: %v", err)
	}
	if _, err := os.Stat(source + ".previous"); err != nil {
		t.Fatal("target missing", err)
	}
}

// Erros que não são de bloqueio falham logo, sem esperar.
func TestRenameRetryFailsFastOnMissingSource(t *testing.T) {
	start := time.Now()
	if err := renameRetry(filepath.Join(t.TempDir(), "nao-existe"), filepath.Join(t.TempDir(), "x")); err == nil {
		t.Fatal("expected error")
	}
	if time.Since(start) > 2*time.Second {
		t.Fatal("waited on a non-lock error")
	}
}
