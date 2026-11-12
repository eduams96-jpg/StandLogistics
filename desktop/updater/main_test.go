package main

import (
	"encoding/base64"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestRejectProtectedAndAmbiguousPaths(t *testing.T) {
	for _, p := range []string{"../escape", "data/db", "Data/db", "email-smtp.JSON", "docs/file:stream", "docs/NUL.txt", "docs/name.", "docs/../app.js", "docs//file"} {
		if _, err := safeRel(p); err == nil {
			t.Errorf("accepted %q", p)
		}
	}
	if _, err := safeRel("public/modules/fair-preparation.js"); err != nil {
		t.Fatal(err)
	}
}

func TestRejectCaseCollision(t *testing.T) {
	d := []byte("test")
	f := UpdateFile{Path: "docs/A.txt", Size: int64(len(d)), SHA256: sha(d), DataBase64: base64.StdEncoding.EncodeToString(d)}
	g := f
	g.Path = "docs/a.txt"
	p := UpdatePackage{Format: "stand-logistics-update-v1", Product: "Stand Logistics", Version: "0.41.0", Files: []UpdateFile{f, g}}
	b, _ := json.Marshal(p)
	file := filepath.Join(t.TempDir(), "test.slupdate")
	os.WriteFile(file, b, 0644)
	if _, err := loadPackage(file); err == nil {
		t.Fatal("accepted case collision")
	}
}
