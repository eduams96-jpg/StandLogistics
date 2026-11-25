package main

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
)

type UpdateFile struct {
	Path       string `json:"path"`
	Size       int64  `json:"size"`
	SHA256     string `json:"sha256"`
	DataBase64 string `json:"dataBase64"`
}
type UpdatePackage struct {
	Format        string       `json:"format"`
	Product       string       `json:"product"`
	Version       string       `json:"version"`
	VersionTag    string       `json:"versionTag"`
	SchemaVersion int          `json:"schemaVersion"`
	RollbackSafe  *bool        `json:"rollbackSafe"`
	Files         []UpdateFile `json:"files"`
	Remove        []string     `json:"remove"`
	ReleaseNotes  []string     `json:"releaseNotes"`
}
type HistoryEntry struct {
	ID           string `json:"id"`
	Type         string `json:"type"`
	From         string `json:"from"`
	To           string `json:"to"`
	Rollback     string `json:"rollback,omitempty"`
	SchemaBefore int    `json:"schemaBefore"`
	SchemaAfter  int    `json:"schemaAfter"`
	UpdatedAt    string `json:"updatedAt"`
	Desktop      bool   `json:"desktop"`
	Success      bool   `json:"success"`
	Message      string `json:"message,omitempty"`
}
type Ready struct {
	OK      bool   `json:"ok"`
	Version string `json:"version"`
	PID     int    `json:"pid"`
	At      string `json:"at"`
}

var versionRx = regexp.MustCompile(`APP_VERSION=['\"]([^'\"]+)['\"]`)

func fatal(err error) {
	fmt.Fprintln(os.Stderr, "Stand Logistics Updater:", err)
	writeResult(false, "", err.Error())
	clearMarker()
	os.Exit(1)
}
func envPath(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
func dataDir() string {
	return envPath("STAND_DATA_DIR", filepath.Join(envPath("STAND_DESKTOP_DATA_ROOT", "."), "data"))
}
func updateDir(root string) string {
	return envPath("STAND_UPDATE_DIR", filepath.Join(filepath.Dir(root), "updates"))
}
func markerPath() string { return os.Getenv("STAND_DESKTOP_UPDATE_MARKER") }
func clearMarker() {
	if p := markerPath(); p != "" {
		_ = os.Remove(p)
	}
}
func sha(b []byte) string { s := sha256.Sum256(b); return hex.EncodeToString(s[:]) }
func safeRel(p string) (string, error) {
	parts := strings.Split(strings.ReplaceAll(p, "\\", "/"), "/")
	for _, part := range parts {
		if part == "" || part == "." || part == ".." || strings.ContainsAny(part, "<>:\"|?*") || strings.IndexFunc(part, func(r rune) bool { return r < 32 }) >= 0 || strings.HasSuffix(part, ".") || strings.HasSuffix(part, " ") {
			return "", errors.New("caminho inválido no update: " + p)
		}
		if regexp.MustCompile(`(?i)^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)`).MatchString(part) {
			return "", errors.New("nome reservado no update: " + p)
		}
	}
	p = filepath.Clean(strings.Join(parts, string(os.PathSeparator)))
	if p == "." || filepath.IsAbs(p) || strings.HasPrefix(p, ".."+string(os.PathSeparator)) || p == ".." {
		return "", errors.New("caminho inválido no update: " + p)
	}
	first := strings.ToLower(strings.Split(p, string(os.PathSeparator))[0])
	for _, x := range []string{"data", "backups", "runtime", "updates", "migration-reports", ".git"} {
		if first == x {
			return "", errors.New("caminho protegido: " + p)
		}
	}
	for _, name := range []string{"PRIMEIRO-LOGIN.txt", "BACKUP-EXTERNO.txt", "EMAIL-SMTP.json"} {
		if strings.EqualFold(p, name) {
			return "", errors.New("ficheiro protegido: " + p)
		}
	}
	return p, nil
}
func inside(root, target string) bool {
	r, _ := filepath.Abs(root)
	t, _ := filepath.Abs(target)
	rel, e := filepath.Rel(r, t)
	return e == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator))
}
func copyFile(src, dst string) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0755); err != nil {
		return err
	}
	in, e := os.Open(src)
	if e != nil {
		return e
	}
	defer in.Close()
	out, e := os.Create(dst)
	if e != nil {
		return e
	}
	_, copyErr := io.Copy(out, in)
	closeErr := out.Close()
	if copyErr != nil {
		return copyErr
	}
	return closeErr
}
func copyDir(src, dst string) error {
	return filepath.Walk(src, func(p string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		rel, e := filepath.Rel(src, p)
		if e != nil {
			return e
		}
		target := filepath.Join(dst, rel)
		if info.IsDir() {
			return os.MkdirAll(target, 0755)
		}
		if info.Mode().IsRegular() {
			return copyFile(p, target)
		}
		return nil
	})
}
func readVersion(root string) string {
	b, e := os.ReadFile(filepath.Join(root, "app", "version.mjs"))
	if e != nil {
		return "0.0.0"
	}
	m := versionRx.FindSubmatch(b)
	if len(m) > 1 {
		return string(m[1])
	}
	return "0.0.0"
}
func readSchema() int {
	b, e := os.ReadFile(filepath.Join(dataDir(), "update-schema.json"))
	if e != nil {
		return 0
	}
	var x struct {
		Schema int `json:"schema"`
	}
	_ = json.Unmarshal(b, &x)
	return x.Schema
}
func loadPackage(file string) (UpdatePackage, error) {
	var p UpdatePackage
	info, err := os.Stat(file)
	if err != nil {
		return p, err
	}
	if info.Size() > 64*1024*1024 {
		return p, errors.New("pacote demasiado grande")
	}
	b, e := os.ReadFile(file)
	if e != nil {
		return p, e
	}
	if e = json.Unmarshal(b, &p); e != nil {
		return p, e
	}
	if p.Format != "stand-logistics-update-v1" || p.Product != "Stand Logistics" || p.Version == "" || len(p.Files) == 0 {
		return p, errors.New("pacote .slupdate inválido")
	}
	seen := make(map[string]bool)
	for _, f := range p.Files {
		if _, e = safeRel(f.Path); e != nil {
			return p, e
		}
		key := strings.ToLower(strings.ReplaceAll(f.Path, "\\", "/"))
		if seen[key] {
			return p, errors.New("caminho duplicado: " + f.Path)
		}
		seen[key] = true
		d, e := base64.StdEncoding.Strict().DecodeString(f.DataBase64)
		if e != nil {
			return p, e
		}
		if base64.StdEncoding.EncodeToString(d) != f.DataBase64 {
			return p, fmt.Errorf("conteúdo inválido: %s", f.Path)
		}
		if int64(len(d)) != f.Size {
			return p, fmt.Errorf("tamanho inválido: %s", f.Path)
		}
		if !strings.EqualFold(sha(d), f.SHA256) {
			return p, fmt.Errorf("SHA-256 inválido: %s", f.Path)
		}
	}
	for _, r := range p.Remove {
		if _, e = safeRel(r); e != nil {
			return p, e
		}
	}
	return p, nil
}
func applyPackage(root string, p UpdatePackage) error {
	for _, r := range p.Remove {
		rel, _ := safeRel(r)
		target := filepath.Join(root, rel)
		if !inside(root, target) {
			return errors.New("remoção fora da aplicação")
		}
		if err := os.RemoveAll(target); err != nil {
			return fmt.Errorf("não foi possível remover %s: %w", rel, err)
		}
	}
	for _, f := range p.Files {
		rel, _ := safeRel(f.Path)
		target := filepath.Join(root, rel)
		if !inside(root, target) {
			return errors.New("ficheiro fora da aplicação")
		}
		d, _ := base64.StdEncoding.DecodeString(f.DataBase64)
		if err := os.MkdirAll(filepath.Dir(target), 0755); err != nil {
			return err
		}
		tmp := target + ".slupdate.tmp"
		if err := os.WriteFile(tmp, d, 0644); err != nil {
			return err
		}
		if err := os.Remove(target); err != nil && !os.IsNotExist(err) {
			_ = os.Remove(tmp)
			return err
		}
		if err := os.Rename(tmp, target); err != nil {
			return err
		}
	}
	return nil
}
func historyFile() string { return filepath.Join(dataDir(), "update-history.json") }
func loadHistory() []HistoryEntry {
	var h []HistoryEntry
	b, e := os.ReadFile(historyFile())
	if e == nil {
		_ = json.Unmarshal(b, &h)
	}
	return h
}
func appendHistory(x HistoryEntry) {
	h := loadHistory()
	h = append([]HistoryEntry{x}, h...)
	if len(h) > 30 {
		h = h[:30]
	}
	_ = os.MkdirAll(dataDir(), 0755)
	b, _ := json.MarshalIndent(h, "", "  ")
	if err := os.WriteFile(historyFile(), b, 0644); err != nil {
		fmt.Fprintln(os.Stderr, "Não foi possível gravar o histórico:", err)
	}
}
func writeResult(ok bool, version, msg string) {
	_ = os.MkdirAll(dataDir(), 0755)
	b, _ := json.MarshalIndent(map[string]any{"ok": ok, "status": func() string {
		if ok {
			return "success"
		}
		return "failed"
	}(), "version": version, "to": version, "message": msg, "at": time.Now().UTC().Format(time.RFC3339)}, "", "  ")
	if err := os.WriteFile(filepath.Join(dataDir(), "update-result.json"), b, 0644); err != nil {
		fmt.Fprintln(os.Stderr, "Não foi possível gravar o resultado:", err)
	}
}
func windowsEnvironment() []string {
	var env []string
	for _, entry := range os.Environ() {
		key := strings.SplitN(entry, "=", 2)[0]
		if !strings.EqualFold(key, "ELECTRON_RUN_AS_NODE") && !strings.EqualFold(key, "PSModulePath") {
			env = append(env, entry)
		}
	}
	return append(env, "PSModulePath="+filepath.Join(os.Getenv("SystemRoot"), "System32", "WindowsPowerShell", "v1.0", "Modules"))
}
func stopExecutable() {
	if runtime.GOOS != "windows" {
		return
	}
	exe := os.Getenv("STAND_DESKTOP_EXE")
	if exe == "" {
		return
	}
	quote := strings.ReplaceAll(exe, "'", "''")
	cmd := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '"+quote+"' } | ForEach-Object {Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue}")
	cmd.Env = windowsEnvironment()
	if e := cmd.Run(); e != nil {
		fmt.Fprintln(os.Stderr, "Não foi possível parar o executável:", e)
	}
	time.Sleep(800 * time.Millisecond)
}
func stopDesktop(noRestart bool) {
	if noRestart {
		return
	}
	pid, _ := strconv.Atoi(os.Getenv("STAND_ELECTRON_PID"))
	if pid > 0 {
		if runtime.GOOS == "windows" {
			_ = exec.Command("taskkill.exe", "/F", "/PID", strconv.Itoa(pid), "/T").Run()
			exe := strings.ReplaceAll(os.Getenv("STAND_DESKTOP_EXE"), "'", "''")
			cmd := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", "Get-CimInstance Win32_Process -Filter \"ProcessId="+strconv.Itoa(pid)+"\" | Where-Object { $_.ExecutablePath -eq '"+exe+"' } | ForEach-Object {Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue}")
			cmd.Env = windowsEnvironment()
			if e := cmd.Run(); e != nil {
				fmt.Fprintln(os.Stderr, "Não foi possível parar a instância anterior:", e)
			}
		} else {
			if p, e := os.FindProcess(pid); e == nil {
				_ = p.Kill()
			}
		}
	}
	stopExecutable()
	time.Sleep(900 * time.Millisecond)
}
func startDesktop() error {
	exe := os.Getenv("STAND_DESKTOP_EXE")
	if exe == "" {
		return errors.New("STAND_DESKTOP_EXE em falta")
	}
	cmd := exec.Command(exe)
	cmd.Dir = filepath.Dir(exe)
	if runtime.GOOS == "windows" {
		quote := func(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }
		script := "$p=Start-Process -FilePath " + quote(exe) + " -WorkingDirectory " + quote(filepath.Dir(exe)) + " -WindowStyle Hidden -PassThru; if(-not $p){exit 1}"
		cmd = exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script)
		cmd.Dir = os.TempDir()
	}
	for _, value := range os.Environ() {
		key := strings.SplitN(value, "=", 2)[0]
		if !strings.EqualFold(key, "ELECTRON_RUN_AS_NODE") && !(runtime.GOOS == "windows" && strings.EqualFold(key, "PSModulePath")) {
			cmd.Env = append(cmd.Env, value)
		}
	}
	if runtime.GOOS == "windows" {
		cmd.Env = append(cmd.Env, "PSModulePath="+filepath.Join(os.Getenv("SystemRoot"), "System32", "WindowsPowerShell", "v1.0", "Modules"))
		output, err := cmd.CombinedOutput()
		if err != nil {
			return fmt.Errorf("não foi possível iniciar Electron: %w: %s", err, string(output))
		}
		return nil
	}
	return cmd.Start()
}
func waitReady(version string, started time.Time) bool {
	file := os.Getenv("STAND_DESKTOP_READY_FILE")
	if file == "" {
		return true
	}
	timeout := 90 * time.Second
	if ms, e := strconv.Atoi(os.Getenv("STAND_UPDATER_READY_TIMEOUT_MS")); e == nil && ms >= 1000 && ms <= 180000 {
		timeout = time.Duration(ms) * time.Millisecond
	}
	launchTime := time.Now()
	retriedStart := false
	until := launchTime.Add(timeout)
	for time.Now().Before(until) {
		b, e := os.ReadFile(file)
		if e == nil {
			var r Ready
			if json.Unmarshal(b, &r) == nil && r.OK && r.Version == version {
				if tm, e := time.Parse(time.RFC3339, r.At); e == nil && tm.After(started.Add(-2*time.Second)) {
					return true
				}
			}
		}
		if !retriedStart && timeout >= 30*time.Second && time.Since(launchTime) >= 15*time.Second {
			retriedStart = true
			_ = startDesktop()
		}
		time.Sleep(500 * time.Millisecond)
	}
	return false
}
func stagedCleanup(pkgFile, root string) {
	upd := updateDir(root)
	_ = os.Remove(filepath.Join(upd, "staged-update.json"))
	if pkgFile != "" && inside(upd, pkgFile) {
		_ = os.Remove(pkgFile)
	}
}
func restoreSnapshot(root, snapshot string) error {
	if !inside(updateDir(root), snapshot) {
		return errors.New("snapshot fora da pasta de updates")
	}
	tmp := root + ".restore.tmp"
	_ = os.RemoveAll(tmp)
	if err := copyDir(snapshot, tmp); err != nil {
		return err
	}
	old := root + ".failed.tmp"
	_ = os.RemoveAll(old)
	if err := os.Rename(root, old); err != nil {
		return err
	}
	if err := os.Rename(tmp, root); err != nil {
		_ = os.Rename(old, root)
		return err
	}
	_ = os.RemoveAll(old)
	return nil
}

type Transaction struct {
	Root       string `json:"root"`
	Snapshot   string `json:"snapshot"`
	Stage      string `json:"stage"`
	Previous   string `json:"previous"`
	From       string `json:"from"`
	To         string `json:"to"`
	Phase      string `json:"phase"`
	HelperPID  int    `json:"helperPid"`
	HelperPath string `json:"helperPath"`
	At         string `json:"at"`
}

func journalFile(root string) string {
	return filepath.Join(updateDir(root), "update-transaction.jsonl")
}
func saveTransaction(root string, t *Transaction, phase string) error {
	t.Phase = phase
	t.At = time.Now().UTC().Format(time.RFC3339Nano)
	t.HelperPID = os.Getpid()
	t.HelperPath, _ = os.Executable()
	b, e := json.Marshal(t)
	if e != nil {
		return e
	}
	f, e := os.OpenFile(journalFile(root), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if e != nil {
		return e
	}
	defer f.Close()
	if _, e = f.Write(append(b, '\n')); e != nil {
		return e
	}
	return f.Sync()
}
func readTransaction(root string) (Transaction, error) {
	var t Transaction
	f, e := os.Open(journalFile(root))
	if e != nil {
		return t, e
	}
	defer f.Close()
	scan := bufio.NewScanner(f)
	scan.Buffer(make([]byte, 4096), 1024*1024)
	found := false
	for scan.Scan() {
		var row Transaction
		if json.Unmarshal(scan.Bytes(), &row) == nil && row.Root != "" {
			t = row
			found = true
		}
	}
	if e = scan.Err(); e != nil {
		return t, e
	}
	if !found {
		return t, errors.New("diário de atualização ilegível; recuperação manual necessária")
	}
	return t, nil
}
func transactionAlive(t Transaction) bool {
	if t.HelperPID <= 0 || t.HelperPID == os.Getpid() {
		return false
	}
	if runtime.GOOS == "windows" {
		quote := func(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }
		script := fmt.Sprintf("$p=Get-Process -Id %d -ErrorAction SilentlyContinue;if($p -and $p.Path -eq %s){exit 0};exit 1", t.HelperPID, quote(t.HelperPath))
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, "powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script)
		cmd.Env = windowsEnvironment()
		return cmd.Run() == nil
	}
	return exec.Command("kill", "-0", strconv.Itoa(t.HelperPID)).Run() == nil
}
func validateTransaction(root string, t Transaction) error {
	if !strings.EqualFold(filepath.Clean(t.Root), filepath.Clean(root)) {
		return errors.New("diário pertence a outra instalação")
	}
	if t.Stage != root+".update.tmp" || t.Previous != root+".update.previous" || !inside(updateDir(root), t.Snapshot) {
		return errors.New("caminhos inválidos no diário")
	}
	return nil
}
func finishTransaction(root string, t Transaction) error {
	for _, file := range []string{t.Stage, t.Previous} {
		if e := os.RemoveAll(file); e != nil {
			return e
		}
	}
	if e := os.Remove(journalFile(root)); e != nil && !os.IsNotExist(e) {
		return e
	}
	clearMarker()
	return nil
}
func recoverInterrupted(root string) (bool, error) {
	t, e := readTransaction(root)
	if os.IsNotExist(e) {
		clearMarker()
		return false, nil
	}
	if e != nil {
		return false, e
	}
	if e = validateTransaction(root, t); e != nil {
		return false, e
	}
	if transactionAlive(t) {
		return false, nil
	}
	if t.Phase != "preparing" && t.Phase != "prepared" && t.Phase != "complete" {
		if _, e = os.Stat(root); os.IsNotExist(e) {
			if e = renameRetry(t.Previous, root); e != nil {
				if e = copyDir(t.Snapshot, root); e != nil {
					return false, e
				}
			}
		} else if e = restoreSnapshot(root, t.Snapshot); e != nil {
			return false, e
		}
	}
	if e = finishTransaction(root, t); e != nil {
		return false, e
	}
	if t.Phase == "complete" {
		writeResult(true, readVersion(root), "Operação já concluída recuperada; versão instalada preservada.")
	} else {
		writeResult(false, readVersion(root), "Atualização interrompida recuperada; programa anterior preservado.")
	}
	return true, nil
}
func rollbackFailedUpdate(root string, t Transaction, before string, schema int, cause error) error {
	stopDesktop(false)
	stopExecutable()
	time.Sleep(800 * time.Millisecond)
	if e := restoreSnapshot(root, t.Snapshot); e != nil {
		return fmt.Errorf("%v; reposição falhou: %w", cause, e)
	}
	appendHistory(HistoryEntry{ID: fmt.Sprintf("autorb-%d", time.Now().UnixNano()), Type: "auto-rollback", From: t.To, To: before, SchemaBefore: schema, SchemaAfter: schema, UpdatedAt: time.Now().UTC().Format(time.RFC3339), Desktop: true, Success: true, Message: cause.Error()})
	if e := saveTransaction(root, &t, "complete"); e != nil {
		return e
	}
	if e := finishTransaction(root, t); e != nil {
		return e
	}
	started := time.Now().UTC()
	_ = os.Remove(os.Getenv("STAND_DESKTOP_READY_FILE"))
	if e := startDesktop(); e != nil {
		return fmt.Errorf("programa anterior reposto; reinício falhou: %w", e)
	}
	if !waitReady(before, started) {
		return errors.New("programa anterior reposto; arranque não ficou saudável")
	}
	writeResult(false, before, "Atualização revertida automaticamente; programa anterior saudável: "+cause.Error())
	return nil
}
func main() {
	mode := flag.String("mode", "", "apply|rollback|recover")
	root := flag.String("root", "", "pasta resources/app")
	pkgFile := flag.String("package", "", "pacote .slupdate")
	rollback := flag.String("rollback", "", "snapshot")
	noRestart := flag.Bool("no-restart", false, "não fecha/reinicia Electron")
	flag.Parse()
	if *root == "" {
		fatal(errors.New("--root em falta"))
	}
	absRoot, e := filepath.Abs(*root)
	if e != nil {
		fatal(e)
	}
	*root = absRoot
	if e = os.Chdir(os.TempDir()); e != nil {
		fatal(e)
	}
	for _, dir := range []string{updateDir(*root), dataDir()} {
		if e = os.MkdirAll(dir, 0755); e != nil {
			fatal(e)
		}
	}
	if *mode == "recover" {
		recovered, e := recoverInterrupted(*root)
		if e != nil {
			fatal(e)
		}
		if recovered && !*noRestart {
			if e = startDesktop(); e != nil {
				fatal(e)
			}
		}
		return
	}
	if _, e = os.Stat(journalFile(*root)); e == nil {
		_, e = recoverInterrupted(*root)
		if e != nil {
			fatal(e)
		}
		if _, e = os.Stat(journalFile(*root)); e == nil {
			fmt.Fprintln(os.Stderr, "outra atualização está em curso")
			os.Exit(1)
		}
	}
	started := time.Now().UTC()
	before := readVersion(*root)
	schemaBefore := readSchema()
	switch *mode {
	case "apply":
		if inside(*root, updateDir(*root)) {
			fatal(errors.New("a pasta de updates tem de estar fora da aplicação"))
		}
		p, e := loadPackage(*pkgFile)
		if e != nil {
			fatal(e)
		}
		snap := filepath.Join(updateDir(*root), "rollback", time.Now().Format("20060102-150405.000000000")+"-v"+strings.ReplaceAll(before, "/", "_"))
		t := Transaction{Root: *root, Snapshot: snap, Stage: *root + ".update.tmp", Previous: *root + ".update.previous", From: before, To: p.Version}
		for _, file := range []string{t.Stage, t.Previous} {
			if _, e = os.Stat(file); e == nil {
				fatal(errors.New("pasta de atualização residual sem diário: " + file))
			}
		}
		if e = saveTransaction(*root, &t, "preparing"); e != nil {
			fatal(e)
		}
		if e = copyDir(*root, snap); e != nil {
			_ = finishTransaction(*root, t)
			fatal(e)
		}
		if e = copyDir(*root, t.Stage); e != nil {
			_ = finishTransaction(*root, t)
			fatal(e)
		}
		if e = applyPackage(t.Stage, p); e != nil {
			_ = finishTransaction(*root, t)
			fatal(e)
		}
		if readVersion(t.Stage) != p.Version {
			_ = finishTransaction(*root, t)
			fatal(errors.New("versão do payload não corresponde ao pacote"))
		}
		if e = saveTransaction(*root, &t, "prepared"); e != nil {
			fatal(e)
		}
		stopDesktop(*noRestart)
		if e = saveTransaction(*root, &t, "swapping"); e != nil {
			fatal(e)
		}
		if e = renameRetry(*root, t.Previous); e != nil {
			_ = finishTransaction(*root, t)
			fatal(e)
		}
		if e = renameRetry(t.Stage, *root); e != nil {
			restoreErr := renameRetry(t.Previous, *root)
			if restoreErr != nil {
				fatal(fmt.Errorf("%v; reposição falhou: %w", e, restoreErr))
			}
			_ = finishTransaction(*root, t)
			fatal(e)
		}
		if e = saveTransaction(*root, &t, "applied"); e != nil {
			fatal(e)
		}
		entry := HistoryEntry{ID: fmt.Sprintf("upd-%d", time.Now().UnixNano()), Type: "update", From: before, To: p.Version, SchemaBefore: schemaBefore, SchemaAfter: p.SchemaVersion, UpdatedAt: time.Now().UTC().Format(time.RFC3339), Desktop: true, Success: true}
		if p.RollbackSafe == nil || *p.RollbackSafe {
			entry.Rollback = snap
		}
		appendHistory(entry)
		if *noRestart {
			if e = saveTransaction(*root, &t, "complete"); e != nil {
				fatal(e)
			}
			if e = finishTransaction(*root, t); e != nil {
				fatal(e)
			}
			stagedCleanup(*pkgFile, *root)
			writeResult(true, p.Version, "Atualização aplicada sem reinício.")
			return
		}
		_ = os.Remove(os.Getenv("STAND_DESKTOP_READY_FILE"))
		e = startDesktop()
		if e == nil && !waitReady(p.Version, started) {
			e = errors.New("novo arranque não ficou saudável")
		}
		if e != nil {
			if e = rollbackFailedUpdate(*root, t, before, schemaBefore, e); e != nil {
				fatal(e)
			}
			return
		}
		if e = saveTransaction(*root, &t, "complete"); e != nil {
			fatal(e)
		}
		if e = finishTransaction(*root, t); e != nil {
			fatal(e)
		}
		stagedCleanup(*pkgFile, *root)
		writeResult(true, p.Version, "Atualização concluída e aplicação saudável.")
	case "rollback":
		if *rollback == "" || !inside(updateDir(*root), *rollback) {
			fatal(errors.New("snapshot de rollback inválido"))
		}
		target := readVersion(*rollback)
		if target == "0.0.0" {
			fatal(errors.New("snapshot sem versão válida"))
		}
		snap := filepath.Join(updateDir(*root), "rollback", time.Now().Format("20060102-150405.000000000")+"-pre-rollback")
		t := Transaction{Root: *root, Snapshot: snap, Stage: *root + ".update.tmp", Previous: *root + ".update.previous", From: before, To: target}
		for _, file := range []string{t.Stage, t.Previous} {
			if _, e = os.Stat(file); e == nil {
				fatal(errors.New("pasta de atualização residual sem diário: " + file))
			}
		}
		if e = saveTransaction(*root, &t, "preparing"); e != nil {
			fatal(e)
		}
		if e = copyDir(*root, snap); e != nil {
			_ = finishTransaction(*root, t)
			fatal(e)
		}
		if e = copyDir(*rollback, t.Stage); e != nil {
			_ = finishTransaction(*root, t)
			fatal(e)
		}
		if e = saveTransaction(*root, &t, "prepared"); e != nil {
			fatal(e)
		}
		stopDesktop(*noRestart)
		if e = saveTransaction(*root, &t, "swapping"); e != nil {
			fatal(e)
		}
		if e = renameRetry(*root, t.Previous); e != nil {
			_ = finishTransaction(*root, t)
			fatal(e)
		}
		if e = renameRetry(t.Stage, *root); e != nil {
			_ = renameRetry(t.Previous, *root)
			fatal(e)
		}
		if e = saveTransaction(*root, &t, "applied"); e != nil {
			fatal(e)
		}
		if !*noRestart {
			_ = os.Remove(os.Getenv("STAND_DESKTOP_READY_FILE"))
			e = startDesktop()
			if e == nil && !waitReady(target, started) {
				e = errors.New("arranque do rollback não ficou saudável")
			}
			if e != nil {
				if e = rollbackFailedUpdate(*root, t, before, schemaBefore, e); e != nil {
					fatal(e)
				}
				return
			}
		}
		if e = saveTransaction(*root, &t, "complete"); e != nil {
			fatal(e)
		}
		if e = finishTransaction(*root, t); e != nil {
			fatal(e)
		}
		appendHistory(HistoryEntry{ID: fmt.Sprintf("rb-%d", time.Now().UnixNano()), Type: "rollback", From: before, To: target, SchemaBefore: schemaBefore, SchemaAfter: schemaBefore, UpdatedAt: time.Now().UTC().Format(time.RFC3339), Desktop: true, Success: true})
		writeResult(true, target, "Rollback aplicado e aplicação saudável.")

	default:
		fatal(errors.New("--mode inválido"))
	}
}

// Antivírus, indexador ou o Explorador podem segurar a pasta por instantes (Win32 5 ou 32).
// Como o instalador, tenta de novo durante 15 s antes de desistir; outros erros falham logo.
func renameRetry(source, target string) error {
	deadline := time.Now().Add(15 * time.Second)
	for {
		err := os.Rename(source, target)
		if err == nil {
			return nil
		}
		var code syscall.Errno
		if runtime.GOOS != "windows" || !errors.As(err, &code) || (code != 5 && code != 32) || time.Now().After(deadline) {
			return err
		}
		time.Sleep(500 * time.Millisecond)
	}
}
