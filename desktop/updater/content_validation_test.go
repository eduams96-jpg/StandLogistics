package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestRejectNonCanonicalFileContent(t *testing.T) {
	for _, encoded := range []string{"eA==ignored", "eA", "eA===", "eA==\n", "eB==", " eA=="} {
		t.Run(encoded, func(t *testing.T) {
			p := UpdatePackage{Format: "stand-logistics-update-v1", Product: "Stand Logistics", Version: "9.0.0", Files: []UpdateFile{{Path: "docs/content.txt", Size: 1, SHA256: sha([]byte("x")), DataBase64: encoded}}}
			b, err := json.Marshal(p)
			if err != nil {
				t.Fatal(err)
			}
			file := filepath.Join(t.TempDir(), "bad.slupdate")
			if err = os.WriteFile(file, b, 0600); err != nil {
				t.Fatal(err)
			}
			if _, err = loadPackage(file); err == nil {
				t.Fatalf("malformed content accepted: %q", encoded)
			}
		})
	}
}

func TestRejectWindowsControlCharacters(t *testing.T) {
	for _, part := range []string{"docs/control\x01.txt", "docs/control\x1f.txt", "docs/control\t.txt", "docs/control\n.txt"} {
		if _, err := safeRel(part); err == nil {
			t.Errorf("invalid Windows path accepted: %q", part)
		}
	}
}
