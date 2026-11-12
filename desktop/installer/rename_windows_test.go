package main

import (
	"errors"
	"os"
	"path/filepath"
	"syscall"
	"testing"
	"time"
)

func lockedRenameFixture(t *testing.T) (string, string, syscall.Handle) {
	t.Helper()
	source := filepath.Join(t.TempDir(), "installed")
	sub := filepath.Join(source, "resources", "app")
	if err := os.MkdirAll(sub, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(source, "original.txt"), []byte("preserve original"), 0644); err != nil {
		t.Fatal(err)
	}
	name, _ := syscall.UTF16PtrFromString(sub)
	h, err := syscall.CreateFile(name, syscall.GENERIC_READ, syscall.FILE_SHARE_READ|syscall.FILE_SHARE_WRITE, nil, syscall.OPEN_EXISTING, 0x02000000, 0)
	if err != nil {
		t.Fatal(err)
	}
	return source, source + ".previous", h
}

func TestRenameTransientSubdirectoryLockRecoversOnObservedFailure(t *testing.T) {
	source, target, h := lockedRenameFixture(t)
	closed := false
	defer func() {
		if !closed {
			syscall.CloseHandle(h)
		}
	}()
	if code := renameBlockCode(os.Rename(source, target)); code != 5 {
		t.Fatalf("expected causal Win32 5, got %d", code)
	}
	blocks := 0
	err := renameWithRetry(source, target, time.Second, time.Millisecond, func(_ int, code uint32, _ error) {
		blocks++
		if code != 5 {
			t.Errorf("wrong code %d", code)
		}
		// Release is caused by the observed failed operation, never a timed pause.
		syscall.CloseHandle(h)
		closed = true
	})
	if err != nil || blocks != 1 {
		t.Fatalf("recovery: err=%v blocks=%d", err, blocks)
	}
	if _, err := os.Stat(source); !os.IsNotExist(err) {
		t.Fatal("source still present")
	}
	if b, err := os.ReadFile(filepath.Join(target, "original.txt")); err != nil || string(b) != "preserve original" {
		t.Fatal("original bytes lost", err)
	}
}

func TestRenamePersistentSubdirectoryLockFailsWithinBudget(t *testing.T) {
	source, target, h := lockedRenameFixture(t)
	defer syscall.CloseHandle(h)
	start := time.Now()
	blocks := 0
	err := renameWithRetry(source, target, 150*time.Millisecond, 20*time.Millisecond, func(_ int, code uint32, _ error) {
		blocks++
		if code != 5 {
			t.Errorf("code %d", code)
		}
	})
	if err == nil || renameBlockCode(err) != 5 || blocks < 2 {
		t.Fatalf("persistent blocker accepted: %v %d", err, blocks)
	}
	if elapsed := time.Since(start); elapsed < 150*time.Millisecond || elapsed > time.Second {
		t.Fatalf("budget violated: %s", elapsed)
	}
	if _, err := os.Stat(target); !os.IsNotExist(err) {
		t.Fatal("partial destination created")
	}
	if b, err := os.ReadFile(filepath.Join(source, "original.txt")); err != nil || string(b) != "preserve original" {
		t.Fatal("original not preserved", err)
	}
}

func TestRenameOtherErrorsDoNotRetry(t *testing.T) {
	root := t.TempDir()
	calls := 0
	err := renameWithRetry(filepath.Join(root, "missing"), filepath.Join(root, "target"), time.Second, time.Millisecond, func(int, uint32, error) { calls++ })
	if !errors.Is(err, os.ErrNotExist) || calls != 0 {
		t.Fatalf("unexpected retry: %v %d", err, calls)
	}
	for _, code := range []syscall.Errno{2, 3, 18, 87} {
		if renameBlockCode(code) != 0 {
			t.Fatalf("unsupported retry code %d", code)
		}
	}
	for _, code := range []syscall.Errno{5, 32} {
		if renameBlockCode(code) != uint32(code) {
			t.Fatalf("missing retry code %d", code)
		}
	}
}
