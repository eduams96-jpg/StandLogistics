package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDesktopDataRootFallback(t *testing.T) {
	root := t.TempDir()
	t.Setenv("STAND_DATA_DIR", "")
	t.Setenv("STAND_DESKTOP_DATA_ROOT", root)
	if dataDir() != filepath.Join(root, "data") {
		t.Fatal("data path escaped the desktop user root")
	}
}

func TestRecoverCompletedOperationKeepsInstalledVersion(t *testing.T) {
	base := t.TempDir()
	root := filepath.Join(base, "program")
	updates := filepath.Join(base, "updates")
	data := filepath.Join(base, "data")
	for _, dir := range []string{filepath.Join(root, "app"), updates, data} {
		os.MkdirAll(dir, 0755)
	}
	t.Setenv("STAND_UPDATE_DIR", updates)
	t.Setenv("STAND_DATA_DIR", data)
	os.WriteFile(filepath.Join(root, "app", "version.mjs"), []byte("export const APP_VERSION='0.41.1';"), 0644)
	tx := Transaction{Root: root, Snapshot: filepath.Join(updates, "rollback", "old"), Stage: root + ".update.tmp", Previous: root + ".update.previous", From: "0.41.0", To: "0.41.1"}
	if e := saveTransaction(root, &tx, "complete"); e != nil {
		t.Fatal(e)
	}
	ok, e := recoverInterrupted(root)
	if e != nil || !ok {
		t.Fatal(ok, e)
	}
	if readVersion(root) != "0.41.1" {
		t.Fatal("completed version reverted")
	}
	bytes, e := os.ReadFile(filepath.Join(data, "update-result.json"))
	if e != nil {
		t.Fatal(e)
	}
	var result map[string]any
	if e = json.Unmarshal(bytes, &result); e != nil {
		t.Fatal(e)
	}
	if result["ok"] != true {
		t.Fatal("completed operation reported as failure")
	}
}

func TestRecoverInterruptedMissingRoot(t *testing.T) {
	base := t.TempDir()
	root := filepath.Join(base, "program")
	updates := filepath.Join(base, "updates")
	data := filepath.Join(base, "data")
	for _, dir := range []string{updates, data, filepath.Join(root, "app")} {
		os.MkdirAll(dir, 0755)
	}
	t.Setenv("STAND_UPDATE_DIR", updates)
	t.Setenv("STAND_DATA_DIR", data)
	marker := filepath.Join(base, "marker.json")
	t.Setenv("STAND_DESKTOP_UPDATE_MARKER", marker)
	os.WriteFile(marker, []byte("{}"), 0644)
	os.WriteFile(filepath.Join(root, "app", "version.mjs"), []byte("export const APP_VERSION='0.41.0';"), 0644)
	os.WriteFile(filepath.Join(data, "sentinel"), []byte("user data"), 0644)
	snap := filepath.Join(updates, "rollback", "original")
	if e := copyDir(root, snap); e != nil {
		t.Fatal(e)
	}
	tx := Transaction{Root: root, Snapshot: snap, Stage: root + ".update.tmp", Previous: root + ".update.previous", From: "0.41.0", To: "0.41.1"}
	if e := saveTransaction(root, &tx, "swapping"); e != nil {
		t.Fatal(e)
	}
	os.Rename(root, tx.Previous)
	// A truncated final line must not destroy the last durable phase.
	f, _ := os.OpenFile(journalFile(root), os.O_APPEND|os.O_WRONLY, 0600)
	f.WriteString("{broken")
	f.Close()
	recovered, e := recoverInterrupted(root)
	if e != nil || !recovered {
		t.Fatalf("recovery: %v %v", recovered, e)
	}
	if readVersion(root) != "0.41.0" {
		t.Fatal("version")
	}
	if _, e = os.Stat(marker); !os.IsNotExist(e) {
		t.Fatal("marker remained")
	}
	b, _ := os.ReadFile(filepath.Join(data, "sentinel"))
	if string(b) != "user data" {
		t.Fatal("user data changed")
	}
}
func TestRecoveryRefusesForeignPaths(t *testing.T) {
	base := t.TempDir()
	root := filepath.Join(base, "app")
	t.Setenv("STAND_UPDATE_DIR", filepath.Join(base, "updates"))
	tx := Transaction{Root: root, Stage: root + ".update.tmp", Previous: root + ".update.previous", Snapshot: filepath.Join(base, "personal")}
	if e := validateTransaction(root, tx); e == nil {
		t.Fatal("foreign snapshot accepted")
	}
}
func TestPrepareFailurePreservesProgram(t *testing.T) {
	base := t.TempDir()
	root := filepath.Join(base, "app")
	os.MkdirAll(root, 0755)
	os.WriteFile(filepath.Join(root, "original"), []byte("unchanged"), 0644)
	stage := root + ".update.tmp"
	copyDir(root, stage)
	os.WriteFile(filepath.Join(stage, "blocked"), []byte("cannot be a directory"), 0644)
	p := UpdatePackage{Files: []UpdateFile{{Path: "blocked/file", DataBase64: "eA==", Size: 1}}}
	if e := applyPackage(stage, p); e == nil {
		t.Fatal("blocked destination accepted")
	}
	b, _ := os.ReadFile(filepath.Join(root, "original"))
	if strings.TrimSpace(string(b)) != "unchanged" {
		t.Fatal("live program mutated")
	}
}
