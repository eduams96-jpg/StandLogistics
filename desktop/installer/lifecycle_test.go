package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestRejectDangerousInstallTargets(t *testing.T) {
	base := t.TempDir()
	for _, pair := range [][2]string{{base, base}, {base, filepath.Join(base, "data")}, {filepath.Join(base, "program"), base}} {
		if safeInstallTarget(pair[0], pair[1]) == nil {
			t.Fatal("unsafe overlap accepted", pair)
		}
	}
	if safeInstallTarget(filepath.Join(base, "program"), filepath.Join(base, "userdata")) != nil {
		t.Fatal("separate paths rejected")
	}
}
func TestDefaultInstallDirIsProgramFilesX86(t *testing.T) {
	orig := os.Getenv("STAND_INSTALL_DIR")
	defer os.Setenv("STAND_INSTALL_DIR", orig)
	os.Unsetenv("STAND_INSTALL_DIR")
	expected := filepath.Join(programFilesX86(), product)
	if got := installDir(); got != expected {
		t.Fatalf("expected default installDir %q, got %q", expected, got)
	}
}
func TestUninstallerRefusesUnknownFolder(t *testing.T) {
	base := t.TempDir()
	dir := filepath.Join(base, "unrelated")
	os.MkdirAll(dir, 0755)
	sentinel := filepath.Join(dir, "personal.txt")
	os.WriteFile(sentinel, []byte("keep"), 0644)
	if cleanUninstall(dir, filepath.Join(base, "data")) == nil {
		t.Fatal("unknown directory accepted")
	}
	if _, e := os.Stat(sentinel); e != nil {
		t.Fatal("personal file touched")
	}
}
