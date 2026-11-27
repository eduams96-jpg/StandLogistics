package main

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

// Regression: payloads built by Windows PowerShell 5.1 Compress-Archive contain
// directory entries named "resources\app\node_modules\" without the dir attribute.
func TestUnzipBytesBackslashDirectoryEntries(t *testing.T) {
	var buf bytes.Buffer
	w := zip.NewWriter(&buf)
	for _, name := range []string{`res\app\node_modules\`, `res\app\node_modules\pkg\a.txt`} {
		fw, err := w.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if name[len(name)-1] != byte(92) {
			fw.Write([]byte("x"))
		}
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	dest := t.TempDir()
	if err := unzipBytes(buf.Bytes(), dest); err != nil {
		t.Fatal(err)
	}
	st, err := os.Stat(filepath.Join(dest, "res", "app", "node_modules"))
	if err != nil || !st.IsDir() {
		t.Fatalf("node_modules should be a directory: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dest, "res", "app", "node_modules", "pkg", "a.txt")); err != nil {
		t.Fatal(err)
	}
}

// The real payload must extract cleanly (guards against the Setup failing at install time).
func TestUnzipRealPayload(t *testing.T) {
	data, err := os.ReadFile("payload.zip")
	if err != nil {
		t.Skip("payload.zip not present")
	}
	dest := t.TempDir()
	if err := unzipBytes(data, dest); err != nil {
		t.Fatal(err)
	}
	if st, err := os.Stat(filepath.Join(dest, "resources", "app", "node_modules")); err != nil || !st.IsDir() {
		t.Fatalf("node_modules should be a directory: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dest, "resources", "app", "desktop", "main.cjs")); err != nil {
		t.Fatal(err)
	}
}
