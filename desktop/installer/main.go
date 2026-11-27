package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"syscall"
	"time"
)

const appVersion = "0.42.0"
const electronVersion = "37.2.6"
const electronZip = "electron-v37.2.6-win32-x64.zip"

// SHA-256 oficial de electronZip (SHASUMS256.txt do GitHub electron/electron v37.2.6).
// Fixo no código: um mirror comprometido não consegue servir zip e SHASUMS falsos ao mesmo tempo.
const electronSHA256 = "f7732d90dc70b9c7415a06f97f47f1ad45af8d6d89f557f6b00cee613f9a508e"
const product = "Stand Logistics"

//go:embed payload.zip
var payloadFS embed.FS

func msg(title, text string) {
	if os.Getenv("STAND_INSTALLER_SILENT") == "1" {
		logf("%s: %s", title, text)
		return
	}
	if runtime.GOOS != "windows" {
		fmt.Printf("%s: %s\n", title, text)
		return
	}
	safe := strings.ReplaceAll(strings.ReplaceAll(text, "'", "''"), "\n", "`n")
	safeTitle := strings.ReplaceAll(title, "'", "''")
	_ = exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", fmt.Sprintf("Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('%s','%s') | Out-Null", safe, safeTitle)).Run()
}
func localAppData() string {
	if v := os.Getenv("LOCALAPPDATA"); v != "" {
		return v
	}
	home, _ := os.UserHomeDir()
	return filepath.Join(home, "AppData", "Local")
}
func programFilesX86() string {
	for _, k := range []string{"ProgramFiles(x86)", "PROGRAMFILES(X86)", "ProgramFiles", "PROGRAMFILES"} {
		if v := os.Getenv(k); v != "" {
			return v
		}
	}
	return `C:\Program Files (x86)`
}
func installDir() string {
	if v := os.Getenv("STAND_INSTALL_DIR"); v != "" {
		return v
	}
	return filepath.Join(programFilesX86(), product)
}
func dataRoot() string {
	if v := os.Getenv("STAND_DESKTOP_DATA_ROOT"); v != "" {
		return v
	}
	return filepath.Join(localAppData(), product)
}
func startMenuDir() string {
	if v := os.Getenv("APPDATA"); v != "" {
		return filepath.Join(v, "Microsoft", "Windows", "Start Menu", "Programs", product)
	}
	return filepath.Join(dataRoot(), "Start Menu")
}
func desktopDir() string {
	if v := os.Getenv("USERPROFILE"); v != "" {
		return filepath.Join(v, "Desktop")
	}
	return filepath.Join(dataRoot(), "Desktop")
}
func canWriteDir(dir string) bool {
	if e := os.MkdirAll(dir, 0755); e != nil {
		return false
	}
	f, e := os.CreateTemp(dir, ".sl-perm-*")
	if e != nil {
		return false
	}
	name := f.Name()
	_ = f.Close()
	_ = os.Remove(name)
	return true
}
func applyElevatedUserArgs() {
	for _, a := range os.Args[1:] {
		if strings.HasPrefix(a, "--user-localappdata=") && os.Getenv("STAND_DESKTOP_DATA_ROOT") == "" {
			os.Setenv("LOCALAPPDATA", strings.TrimPrefix(a, "--user-localappdata="))
		} else if strings.HasPrefix(a, "--user-profile=") {
			os.Setenv("USERPROFILE", strings.TrimPrefix(a, "--user-profile="))
		} else if strings.HasPrefix(a, "--user-appdata=") {
			os.Setenv("APPDATA", strings.TrimPrefix(a, "--user-appdata="))
		}
	}
}

// SID de quem corre o Setup (antes da elevação UAC passa como --user-sid). Vazio se não for possível saber.
func installingUserSID() string {
	for _, a := range os.Args[1:] {
		if strings.HasPrefix(a, "--user-sid=") {
			return validSID(strings.TrimPrefix(a, "--user-sid="))
		}
	}
	if runtime.GOOS != "windows" {
		return ""
	}
	out, e := exec.Command(filepath.Join(os.Getenv("SystemRoot"), "System32", "whoami.exe"), "/user", "/fo", "csv", "/nh").Output()
	if e != nil {
		return ""
	}
	fields := strings.Split(strings.TrimSpace(string(out)), ",")
	return validSID(strings.Trim(fields[len(fields)-1], "\" \r\n"))
}
func validSID(v string) string {
	if regexp.MustCompile(`^S-1-5-21(-\d+){3,5}$`).MatchString(v) {
		return v
	}
	return ""
}

// Permissões (auditoria C4): só quem instala pode alterar o programa (o atualizador corre como esse utilizador);
// antes era o grupo Users inteiro. A pasta de dados fica só com as permissões herdadas do perfil.
// Instalações antigas: retira as concessões ao grupo Users (S-1-5-32-545) que versões anteriores davam.
func applyProgramACL(dir, data string) {
	users := "*S-1-5-32-545"
	if sid := installingUserSID(); sid != "" {
		if out, e := exec.Command("icacls.exe", dir, "/grant", "*"+sid+":(OI)(CI)M", "/T", "/C", "/Q").CombinedOutput(); e != nil {
			logf("Permissões do programa falharam: %v %s", e, out)
		} else {
			_ = exec.Command("icacls.exe", dir, "/remove:g", users, "/T", "/C", "/Q").Run()
		}
	} else {
		// Sem SID não há como dar acesso só a este utilizador: mantém o comportamento antigo para o
		// atualizador continuar a funcionar, e fica registado.
		logf("SID do utilizador desconhecido; acesso de escrita ao programa mantido para o grupo Users")
		_ = exec.Command("icacls.exe", dir, "/grant", users+":(OI)(CI)M", "/T", "/C", "/Q").Run()
	}
	_ = exec.Command("icacls.exe", data, "/remove:g", users, "/T", "/C", "/Q").Run()
}
func ensureElevatedFor(targetDir string) (bool, error) {
	if runtime.GOOS != "windows" || os.Getenv("STAND_INSTALLER_TEST") == "1" || os.Getenv("STAND_INSTALLER_SILENT") == "1" {
		return false, nil
	}
	for _, a := range os.Args[1:] {
		if a == "--elevated" {
			return false, nil
		}
	}
	if canWriteDir(filepath.Dir(targetDir)) {
		return false, nil
	}
	exe, e := os.Executable()
	if e != nil {
		return false, e
	}
	quote := func(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }
	var quotedArgs []string
	for _, a := range os.Args[1:] {
		quotedArgs = append(quotedArgs, quote(a))
	}
	quotedArgs = append(quotedArgs,
		"'--elevated'",
		quote("--user-localappdata="+localAppData()),
		quote("--user-profile="+os.Getenv("USERPROFILE")),
		quote("--user-appdata="+os.Getenv("APPDATA")),
		quote("--user-sid="+installingUserSID()),
	)
	argList := "@(" + strings.Join(quotedArgs, ",") + ")"
	script := fmt.Sprintf("$p = Start-Process -FilePath %s -ArgumentList %s -Verb RunAs -Wait -PassThru -ErrorAction Stop; if ($p.ExitCode -ne 0) { throw ('Código de saída ' + $p.ExitCode) }", quote(exe), argList)
	if e := powershell(script); e != nil {
		return true, fmt.Errorf("permissão de Administrador necessária para instalar/atualizar em %s: %w", targetDir, e)
	}
	return true, nil
}
func logf(format string, args ...any) {
	_ = os.MkdirAll(filepath.Join(dataRoot(), "logs"), 0755)
	f, _ := os.OpenFile(filepath.Join(dataRoot(), "logs", "installer.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0644)
	if f != nil {
		defer f.Close()
		fmt.Fprintf(f, "[%s] %s\n", time.Now().Format(time.RFC3339), fmt.Sprintf(format, args...))
	}
}
func fetch(url string) ([]byte, error) {
	if strings.HasPrefix(url, "file://") {
		return os.ReadFile(strings.TrimPrefix(url, "file://"))
	}
	client := &http.Client{Timeout: 20 * time.Minute}
	r, e := client.Get(url)
	if e != nil {
		return nil, e
	}
	defer r.Body.Close()
	if r.StatusCode < 200 || r.StatusCode >= 300 {
		return nil, fmt.Errorf("HTTP %d", r.StatusCode)
	}
	return io.ReadAll(r.Body)
}
func checksumFrom(text, name string) (string, error) {
	for _, line := range strings.Split(text, "\n") {
		f := strings.Fields(line)
		if len(f) >= 2 && strings.TrimPrefix(f[len(f)-1], "*") == name && len(f[0]) == 64 {
			return strings.ToLower(f[0]), nil
		}
	}
	return "", errors.New("checksum não encontrado")
}
func electronBases() []string {
	if v := os.Getenv("STAND_ELECTRON_BASE_URL"); v != "" {
		return []string{strings.TrimRight(v, "/")}
	}
	var bases []string
	if exe, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exe)
		for _, candidate := range []string{
			exeDir,
			filepath.Join(exeDir, "runtime"),
			filepath.Join(filepath.Dir(exeDir), "work", "runtime"),
		} {
			if _, e := os.Stat(filepath.Join(candidate, electronZip)); e == nil {
				bases = append(bases, "file://"+candidate)
			}
		}
	}
	return append(bases,
		"https://github.com/electron/electron/releases/download/v"+electronVersion,
		"https://mirrors.huaweicloud.com/repository/toolkit/electron/"+electronVersion,
		"https://npmmirror.com/mirrors/electron/v"+electronVersion,
	)
}
func downloadElectron(dest string) error {
	var errs []string
	for _, base := range electronBases() {
		logf("A tentar runtime Electron em %s", base)
		sums, e := fetch(base + "/SHASUMS256.txt")
		if e != nil {
			errs = append(errs, base+": "+e.Error())
			continue
		}
		expected, e := checksumFrom(string(sums), electronZip)
		if e != nil {
			errs = append(errs, base+": "+e.Error())
			continue
		}
		if os.Getenv("STAND_INSTALLER_TEST") != "1" && !strings.EqualFold(expected, electronSHA256) {
			errs = append(errs, base+": SHASUMS256.txt não coincide com o SHA-256 oficial fixo")
			continue
		}
		data, e := fetch(base + "/" + electronZip)
		if e != nil {
			errs = append(errs, base+": "+e.Error())
			continue
		}
		h := sha256.Sum256(data)
		actual := hex.EncodeToString(h[:])
		if actual != expected {
			errs = append(errs, base+": SHA-256 não coincide")
			continue
		}
		if os.Getenv("STAND_INSTALLER_TEST") != "1" && len(data) < 80*1024*1024 {
			errs = append(errs, base+": runtime demasiado pequeno")
			continue
		}
		if e = os.WriteFile(dest, data, 0644); e != nil {
			return e
		}
		logf("Electron descarregado e verificado: %d bytes", len(data))
		return nil
	}
	return errors.New("não foi possível transferir o runtime Electron: " + strings.Join(errs, " | "))
}
// Compress-Archive (Windows PowerShell 5.1) writes directory entries as "a\b\"
// without the directory attribute, so a trailing backslash must count as a directory.
func zipEntryIsDir(f *zip.File) bool {
	return f.FileInfo().IsDir() || strings.HasSuffix(f.Name, "/") || strings.HasSuffix(f.Name, "\\")
}
func unzipFile(file, dest string) error {
	r, e := zip.OpenReader(file)
	if e != nil {
		return e
	}
	defer r.Close()
	for _, f := range r.File {
		name := filepath.Clean(filepath.FromSlash(f.Name))
		if name == "." || filepath.IsAbs(name) || name == ".." || strings.HasPrefix(name, ".."+string(os.PathSeparator)) {
			return errors.New("ZIP inseguro")
		}
		target := filepath.Join(dest, name)
		if zipEntryIsDir(f) {
			if e = os.MkdirAll(target, 0755); e != nil {
				return e
			}
			continue
		}
		if e = os.MkdirAll(filepath.Dir(target), 0755); e != nil {
			return e
		}
		rc, e := f.Open()
		if e != nil {
			return e
		}
		out, e := os.Create(target)
		if e != nil {
			rc.Close()
			return e
		}
		_, ce := io.Copy(out, rc)
		rc.Close()
		oe := out.Close()
		if ce != nil {
			return ce
		}
		if oe != nil {
			return oe
		}
	}
	return nil
}
func unzipBytes(data []byte, dest string) error {
	r, e := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if e != nil {
		return e
	}
	for _, f := range r.File {
		name := filepath.Clean(filepath.FromSlash(f.Name))
		if name == "." || filepath.IsAbs(name) || name == ".." || strings.HasPrefix(name, ".."+string(os.PathSeparator)) {
			return errors.New("payload inseguro")
		}
		target := filepath.Join(dest, name)
		if zipEntryIsDir(f) {
			if e = os.MkdirAll(target, 0755); e != nil {
				return e
			}
			continue
		}
		if e = os.MkdirAll(filepath.Dir(target), 0755); e != nil {
			return e
		}
		rc, e := f.Open()
		if e != nil {
			return e
		}
		out, e := os.Create(target)
		if e != nil {
			rc.Close()
			return e
		}
		_, ce := io.Copy(out, rc)
		rc.Close()
		oe := out.Close()
		if ce != nil {
			return ce
		}
		if oe != nil {
			return oe
		}
	}
	return nil
}
func powershell(script string) error {
	if runtime.GOOS != "windows" {
		return nil
	}
	cmd := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-ExecutionPolicy", "Bypass", "-Command", script)
	for _, entry := range os.Environ() {
		key := strings.SplitN(entry, "=", 2)[0]
		if !strings.EqualFold(key, "ELECTRON_RUN_AS_NODE") && !strings.EqualFold(key, "PSModulePath") {
			cmd.Env = append(cmd.Env, entry)
		}
	}
	cmd.Env = append(cmd.Env, "PSModulePath="+filepath.Join(os.Getenv("SystemRoot"), "System32", "WindowsPowerShell", "v1.0", "Modules"))
	out, e := cmd.CombinedOutput()
	if e != nil {
		return fmt.Errorf("PowerShell: %w: %s", e, out)
	}
	return nil
}
func createShortcuts(dir string) error {
	exe := filepath.Join(dir, "Uninstall Stand Logistics.exe")
	ico := filepath.Join(dir, "resources", "app", "assets", "StandLogistics.ico")
	sm := startMenuDir()
	if e := os.MkdirAll(sm, 0755); e != nil {
		return e
	}
	quote := func(s string) string { return strings.ReplaceAll(s, "'", "''") }
	script := fmt.Sprintf(`$w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut('%s'); $s.TargetPath='%s'; $s.Arguments='/start'; $s.WorkingDirectory='%s'; $s.IconLocation='%s,0'; $s.Save(); $s2=$w.CreateShortcut('%s'); $s2.TargetPath='%s'; $s2.Arguments='/start'; $s2.WorkingDirectory='%s'; $s2.IconLocation='%s,0'; $s2.Save()`, quote(filepath.Join(desktopDir(), product+".lnk")), quote(exe), quote(dir), quote(ico), quote(filepath.Join(sm, product+".lnk")), quote(exe), quote(dir), quote(ico))
	return powershell(script)
}
func registerUninstall(dir string) error {
	if runtime.GOOS != "windows" {
		return nil
	}
	key := `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\StandLogistics`
	un := `"` + filepath.Join(dir, "Uninstall Stand Logistics.exe") + `" /uninstall`
	vals := [][]string{{"/v", "DisplayName", "/t", "REG_SZ", "/d", product, "/f"}, {"/v", "DisplayVersion", "/t", "REG_SZ", "/d", appVersion, "/f"}, {"/v", "Publisher", "/t", "REG_SZ", "/d", "Stand Logistics", "/f"}, {"/v", "InstallLocation", "/t", "REG_SZ", "/d", dir, "/f"}, {"/v", "UninstallString", "/t", "REG_SZ", "/d", un, "/f"}, {"/v", "NoModify", "/t", "REG_DWORD", "/d", "1", "/f"}, {"/v", "NoRepair", "/t", "REG_DWORD", "/d", "1", "/f"}}
	for _, v := range vals {
		args := append([]string{"ADD", key}, v...)
		if out, e := exec.Command("reg.exe", args...).CombinedOutput(); e != nil {
			return fmt.Errorf("registo Windows: %w: %s", e, out)
		}
	}
	return nil
}
func unregister() error {
	if runtime.GOOS == "windows" {
		if out, e := exec.Command("reg.exe", "DELETE", `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\StandLogistics`, "/f").CombinedOutput(); e != nil {
			return fmt.Errorf("remoção do registo: %w: %s", e, out)
		}
	}
	for _, file := range []string{filepath.Join(desktopDir(), product+".lnk"), filepath.Join(startMenuDir(), product+".lnk")} {
		if e := os.Remove(file); e != nil && !os.IsNotExist(e) {
			return e
		}
	}
	if e := os.Remove(startMenuDir()); e != nil && !os.IsNotExist(e) {
		logf("Pasta de atalhos preservada: %v", e)
	}
	return nil
}
func copySelf(dest string) error {
	src, e := os.Executable()
	if e != nil {
		return e
	}
	in, e := os.Open(src)
	if e != nil {
		return e
	}
	defer in.Close()
	out, e := os.Create(dest)
	if e != nil {
		return e
	}
	_, ce := io.Copy(out, in)
	oe := out.Close()
	if ce != nil {
		return ce
	}
	return oe
}
func stopLegacyBackend() {
	file := filepath.Join(dataRoot(), "data", "server-control.json")
	b, e := os.ReadFile(file)
	if e != nil {
		return
	}
	var c struct {
		PID          int    `json:"pid"`
		Port         int    `json:"port"`
		ControlToken string `json:"controlToken"`
	}
	if json.Unmarshal(b, &c) != nil {
		return
	}
	if c.Port > 0 && c.ControlToken != "" {
		body := strings.NewReader(fmt.Sprintf(`{"controlToken":"%s"}`, strings.ReplaceAll(c.ControlToken, `"`, `\"`)))
		req, _ := http.NewRequest("POST", fmt.Sprintf("http://127.0.0.1:%d/api/system/shutdown", c.Port), body)
		req.Header.Set("Content-Type", "application/json")
		cl := &http.Client{Timeout: 2 * time.Second}
		if r, e := cl.Do(req); e == nil {
			r.Body.Close()
			time.Sleep(600 * time.Millisecond)
			return
		}
	}
	// The exact installation executable is stopped by stopApp; stale PIDs are never killed.
}
func safeInstallTarget(dir, data string) error {
	d, e := filepath.Abs(dir)
	if e != nil {
		return e
	}
	u, e := filepath.Abs(data)
	if e != nil {
		return e
	}
	volume := filepath.VolumeName(d) + string(os.PathSeparator)
	for _, blocked := range []string{volume, os.Getenv("SystemRoot"), os.Getenv("USERPROFILE"), os.Getenv("LOCALAPPDATA"), os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)")} {
		if blocked != "" && strings.EqualFold(filepath.Clean(d), filepath.Clean(blocked)) {
			return errors.New("pasta de instalação insegura")
		}
	}
	if info, err := os.Stat(d); err == nil && info.IsDir() {
		entries, e := os.ReadDir(d)
		if e != nil {
			return e
		}
		if len(entries) > 0 {
			if _, e = os.Stat(filepath.Join(d, "installation.json")); e != nil {
				if _, e = os.Stat(filepath.Join(d, "resources", "app", "desktop", "main.cjs")); e != nil {
					return errors.New("a pasta existente não é uma instalação reconhecida")
				}
			}
		}
	}
	rel, e := filepath.Rel(d, u)
	if e == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
		return errors.New("os dados não podem ficar dentro da instalação")
	}
	rel, e = filepath.Rel(u, d)
	if e == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
		return errors.New("a instalação não pode ficar dentro dos dados")
	}
	return nil
}
func writeInstallConfig(stage, dir, data string) error {
	b, e := json.Marshal(map[string]string{"product": product, "installDir": dir, "dataRoot": data})
	if e != nil {
		return e
	}
	return os.WriteFile(filepath.Join(stage, "installation.json"), b, 0600)
}
func loadInstalledConfig() error {
	exe, e := os.Executable()
	if e != nil {
		return e
	}
	file := filepath.Join(filepath.Dir(exe), "installation.json")
	b, e := os.ReadFile(file)
	if os.IsNotExist(e) {
		return nil
	}
	if e != nil {
		return e
	}
	var c map[string]string
	if e = json.Unmarshal(b, &c); e != nil {
		return e
	}
	if c["product"] != product || !strings.EqualFold(filepath.Clean(c["installDir"]), filepath.Dir(exe)) {
		return errors.New("configuração de instalação inválida")
	}
	if e = safeInstallTarget(c["installDir"], c["dataRoot"]); e != nil {
		return e
	}
	os.Setenv("STAND_INSTALL_DIR", c["installDir"])
	os.Setenv("STAND_DESKTOP_DATA_ROOT", c["dataRoot"])
	return nil
}
func stopAppScript(exe string) string {
	quote := func(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }
	// An already exited child is tolerated above; it must not leave PowerShell's exit status at 1.
	// Failed waits still throw before the explicit success status.
	return "$ErrorActionPreference='Stop';$targets=@(Get-Process | Where-Object { $_.Path -eq " + quote(exe) + " });foreach($p in $targets){Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; if(-not $p.WaitForExit(10000)){throw 'O processo anterior não terminou.'}};exit 0"
}
func stopApp(dir string) error {
	if runtime.GOOS != "windows" {
		return nil
	}
	script := stopAppScript(filepath.Join(dir, "Stand Logistics.exe"))
	if e := powershell(script); e != nil {
		return e
	}
	time.Sleep(700 * time.Millisecond)
	return nil
}
func renameBlockCode(err error) uint32 {
	if runtime.GOOS != "windows" {
		return 0
	}
	var code syscall.Errno
	if errors.As(err, &code) && (code == 5 || code == 32) {
		return uint32(code)
	}
	return 0
}

// Only a failed operation with a Windows lock/access code permits another attempt.
// The marker, staged program and original installation remain owned by install().
func renameWithRetry(source, target string, budget, interval time.Duration, blocked func(int, uint32, error)) error {
	deadline := time.Now().Add(budget)
	for attempt := 1; ; attempt++ {
		err := os.Rename(source, target)
		if err == nil {
			return nil
		}
		code := renameBlockCode(err)
		if code == 0 {
			return err
		}
		if blocked != nil {
			blocked(attempt, code, err)
		}
		remaining := time.Until(deadline)
		if remaining <= 0 || interval <= 0 {
			return fmt.Errorf("substituição bloqueada após %s (%d tentativas, Win32 %d); instalação anterior preservada: %w", budget, attempt, code, err)
		}
		delay := interval
		if remaining < delay {
			delay = remaining
		}
		time.Sleep(delay)
		if !time.Now().Before(deadline) {
			return fmt.Errorf("substituição bloqueada após %s (%d tentativas, Win32 %d); instalação anterior preservada: %w", budget, attempt, code, err)
		}
	}
}

func replaceInstalledDirectory(source, target string) error {
	started := time.Now()
	attempts := 1
	err := renameWithRetry(source, target, 5*time.Second, 100*time.Millisecond, func(attempt int, code uint32, err error) {
		attempts = attempt + 1
		logf("Substituição bloqueada: tentativa=%d Win32=%d helperPid=%d origem=%s destino=%s erro=%v", attempt, code, os.Getpid(), source, target, err)
	})
	if err == nil && attempts > 1 {
		logf("Substituição recuperada: tentativas=%d duração=%s origem=%s destino=%s", attempts, time.Since(started), source, target)
	}
	return err
}

func removePrevious(previous, data string) error {
	if _, e := os.Stat(previous); os.IsNotExist(e) {
		return nil
	}
	if e := safeInstallTarget(previous, data); e != nil {
		return e
	}
	if e := stopApp(previous); e != nil {
		return e
	}
	// Keep proof of ownership until every executable and directory has been removed.
	config := filepath.Join(previous, "installation.json")
	if _, e := os.Stat(config); os.IsNotExist(e) {
		if e = writeInstallConfig(previous, strings.TrimSuffix(previous, ".previous"), data); e != nil {
			return e
		}
	}
	var last error
	for attempt := 0; attempt < 20; attempt++ {
		entries, e := os.ReadDir(previous)
		if e != nil {
			return e
		}
		last = nil
		for _, entry := range entries {
			if entry.Name() == "installation.json" {
				continue
			}
			if e = os.RemoveAll(filepath.Join(previous, entry.Name())); e != nil {
				last = e
			}
		}
		if last == nil {
			if e = os.Remove(config); e != nil && !os.IsNotExist(e) {
				return e
			}
			return os.Remove(previous)
		}
		time.Sleep(250 * time.Millisecond)
	}
	return last
}
func recoverBeforeStart(dir, data string) error {
	journal := filepath.Join(data, "updates", "update-transaction.jsonl")
	if _, e := os.Stat(journal); os.IsNotExist(e) {
		return nil
	}
	helper := filepath.Join(data, "updates", "recovery-helper.exe")
	cmd := exec.Command(helper, "--mode", "recover", "--root", filepath.Join(dir, "resources", "app"), "--no-restart")
	cmd.Dir = os.TempDir()
	cmd.Env = append(os.Environ(), "STAND_DATA_DIR="+filepath.Join(data, "data"), "STAND_UPDATE_DIR="+filepath.Join(data, "updates"), "STAND_DESKTOP_UPDATE_MARKER="+filepath.Join(data, "desktop-update-in-progress.json"))
	out, e := cmd.CombinedOutput()
	if e != nil {
		return fmt.Errorf("recuperação falhou: %w: %s", e, out)
	}
	return nil
}
func startInstalled(dir, data string) error {
	expected := appVersion
	if bytes, e := os.ReadFile(filepath.Join(dir, "resources", "app", "package.json")); e == nil {
		var pkg struct {
			Version string `json:"version"`
		}
		if json.Unmarshal(bytes, &pkg) == nil && pkg.Version != "" {
			expected = pkg.Version
		}
	}
	if e := recoverBeforeStart(dir, data); e != nil {
		return e
	}
	exe := filepath.Join(dir, "Stand Logistics.exe")
	started := time.Now().UTC()
	ready := filepath.Join(data, "desktop-ready.json")
	_ = os.Remove(ready)
	// Arranque direto (sem PowerShell): o programa é uma aplicação de janelas, por isso não abre consola.
	cmd := exec.Command(exe)
	cmd.Dir = dir
	for _, entry := range os.Environ() {
		if !strings.EqualFold(strings.SplitN(entry, "=", 2)[0], "ELECTRON_RUN_AS_NODE") {
			cmd.Env = append(cmd.Env, entry)
		}
	}
	if e := cmd.Start(); e != nil {
		return e
	}
	_ = cmd.Process.Release()
	until := time.Now().Add(45 * time.Second)
	for time.Now().Before(until) {
		b, e := os.ReadFile(ready)
		if e == nil {
			var row struct {
				OK      bool   `json:"ok"`
				Version string `json:"version"`
				At      string `json:"at"`
			}
			if json.Unmarshal(b, &row) == nil && row.OK && row.Version == expected {
				at, e := time.Parse(time.RFC3339, row.At)
				if e == nil && at.After(started.Add(-time.Second)) {
					return nil
				}
			}
		}
		time.Sleep(250 * time.Millisecond)
	}
	return errors.New("programa não confirmou um arranque saudável em 45 segundos")
}

func install() error {
	dir := installDir()
	data := dataRoot()
	_ = os.MkdirAll(data, 0755)
	_ = os.MkdirAll(filepath.Join(data, "data"), 0755)
	_ = os.MkdirAll(filepath.Join(data, "backups"), 0755)
	_ = os.MkdirAll(filepath.Join(data, "updates"), 0755)
	msg(product+" Setup", "Vai ser instalado o Stand Logistics Desktop v"+appVersion+" em:\n"+dir+"\n\nOs teus dados existentes são preservados em:\n"+data+"\n\nA instalação pode demorar alguns instantes.")
	tmp, e := os.MkdirTemp("", "StandLogistics-Setup-*")
	if e != nil {
		return e
	}
	defer os.RemoveAll(tmp)
	runtimeZip := filepath.Join(tmp, electronZip)
	if e = downloadElectron(runtimeZip); e != nil {
		return e
	}
	if e = os.MkdirAll(filepath.Dir(dir), 0755); e != nil {
		return e
	}
	stage, e := os.MkdirTemp(filepath.Dir(dir), ".StandLogistics-stage-")
	if e != nil {
		return e
	}
	defer os.RemoveAll(stage)
	if e = unzipFile(runtimeZip, stage); e != nil {
		return e
	}
	oldExe := filepath.Join(stage, "electron.exe")
	newExe := filepath.Join(stage, "Stand Logistics.exe")
	if e = os.Rename(oldExe, newExe); e != nil {
		return e
	}
	_ = os.Remove(filepath.Join(stage, "resources", "default_app.asar"))
	payload, e := payloadFS.ReadFile("payload.zip")
	if e != nil {
		return e
	}
	if e = unzipBytes(payload, stage); e != nil {
		return e
	}
	if _, e = os.Stat(filepath.Join(stage, "resources", "app", "desktop", "main.cjs")); e != nil {
		return errors.New("payload Desktop incompleto")
	}
	if e = copySelf(filepath.Join(stage, "Uninstall Stand Logistics.exe")); e != nil {
		return e
	}
	if e = writeInstallConfig(stage, dir, data); e != nil {
		return e
	}
	marker := filepath.Join(data, "desktop-update-in-progress.json")
	if e = os.WriteFile(marker, []byte(fmt.Sprintf(`{"mode":"setup","helperPid":%d,"at":"%s"}`, os.Getpid(), time.Now().UTC().Format(time.RFC3339))), 0600); e != nil {
		return e
	}
	defer os.Remove(marker)
	stopLegacyBackend()
	legacyDir := filepath.Join(localAppData(), "Programs", product)
	hasLegacyDir := os.Getenv("STAND_INSTALL_DIR") == "" && !strings.EqualFold(filepath.Clean(legacyDir), filepath.Clean(dir))
	if os.Getenv("STAND_INSTALLER_TEST") != "1" {
		if e = stopApp(dir); e != nil {
			return e
		}
		if hasLegacyDir {
			_ = stopApp(legacyDir)
		}
	}
	previous := dir + ".previous"
	if _, err := os.Stat(previous); err == nil {
		if e = safeInstallTarget(previous, data); e != nil {
			return fmt.Errorf("pasta anterior insegura: %w", e)
		}
	}
	if e = removePrevious(previous, data); e != nil {
		return e
	}
	if _, e = os.Stat(dir); e == nil {
		if e = replaceInstalledDirectory(dir, previous); e != nil {
			return e
		}
	}
	if e = os.MkdirAll(filepath.Dir(dir), 0755); e != nil {
		return e
	}
	if e = os.Rename(stage, dir); e != nil {
		_ = os.Rename(previous, dir)
		return e
	}
	if runtime.GOOS == "windows" && os.Getenv("STAND_INSTALLER_TEST") != "1" {
		applyProgramACL(dir, data)
	}
	if os.Getenv("STAND_INSTALLER_TEST") != "1" {
		if e = createShortcuts(dir); e != nil {
			return fmt.Errorf("programa instalado; atalhos falharam: %w", e)
		}
		if e = registerUninstall(dir); e != nil {
			return e
		}
	}
	logf("Instalado v%s em %s", appVersion, dir)
	if runtime.GOOS == "windows" && os.Getenv("STAND_INSTALLER_NO_START") != "1" {
		if e = startInstalled(dir, data); e != nil {
			if _, oldErr := os.Stat(previous); oldErr == nil {
				_ = stopApp(dir)
				if removeErr := os.RemoveAll(dir); removeErr != nil {
					return fmt.Errorf("%v; remoção da instalação falhada: %w", e, removeErr)
				}
				if restoreErr := os.Rename(previous, dir); restoreErr != nil {
					return fmt.Errorf("%v; reposição falhou: %w", e, restoreErr)
				}
				if restartErr := startInstalled(dir, data); restartErr != nil {
					return fmt.Errorf("%v; programa anterior reposto, mas reinício falhou: %w", e, restartErr)
				}
			}
			return fmt.Errorf("arranque final do Setup falhou: %w", e)
		}
	}
	if e = removePrevious(previous, data); e != nil {
		logf("Instalação saudável; pasta anterior não removida: %v", e)
	}
	if hasLegacyDir {
		if _, err := os.Stat(legacyDir); err == nil {
			_ = removePrevious(legacyDir, data)
		}
	}
	msg(product+" Setup", "Instalação concluída em:\n"+dir+"\n\nOs teus dados ficaram preservados em:\n"+data)
	return nil
}
func cleanUninstall(dir, data string) error {
	if e := safeInstallTarget(dir, data); e != nil {
		return e
	}
	b, e := os.ReadFile(filepath.Join(dir, "installation.json"))
	if e != nil {
		return e
	}
	var c map[string]string
	if e = json.Unmarshal(b, &c); e != nil {
		return e
	}
	if c["product"] != product || !strings.EqualFold(filepath.Clean(c["installDir"]), filepath.Clean(dir)) || !strings.EqualFold(filepath.Clean(c["dataRoot"]), filepath.Clean(data)) {
		return errors.New("a pasta não é uma instalação reconhecida")
	}
	if _, e = os.Stat(filepath.Join(dir, "Stand Logistics.exe")); e != nil {
		return e
	}
	if e = stopApp(dir); e != nil {
		return e
	}
	if e = unregister(); e != nil {
		return e
	}
	if e = os.RemoveAll(dir); e != nil {
		return e
	}
	logf("Programa removido; dados preservados em %s", data)
	return nil
}
func uninstall() error {
	dir := installDir()
	data := dataRoot()
	if e := safeInstallTarget(dir, data); e != nil {
		return e
	}
	stopLegacyBackend()
	if e := stopApp(dir); e != nil {
		return e
	}
	taskDir, e := os.MkdirTemp("", "StandLogistics-Uninstall-")
	if e != nil {
		return e
	}
	taskExe := filepath.Join(taskDir, "cleanup.exe")
	if e = copySelf(taskExe); e != nil {
		return e
	}
	// This process exits before the copied native helper deletes the validated installation.
	cmd := exec.Command(taskExe, "--uninstall-clean", dir, data)
	cmd.Dir = taskDir
	if e = cmd.Start(); e != nil {
		return e
	}
	logf("Desinstalação iniciada; helper %d; dados preservados", cmd.Process.Pid)
	return nil
}

func main() {
	applyElevatedUserArgs()
	if e := loadInstalledConfig(); e != nil {
		msg(product+" — Erro", e.Error())
		os.Exit(1)
	}
	if len(os.Args) > 1 && os.Args[1] == "--uninstall-clean" {
		if len(os.Args) != 4 {
			os.Exit(1)
		}
		if e := cleanUninstall(os.Args[2], os.Args[3]); e != nil {
			logf("Desinstalação falhou: %v", e)
			os.Exit(1)
		}
		return
	}
	if len(os.Args) > 1 && os.Args[1] == "/start" {
		if e := recoverBeforeStart(installDir(), dataRoot()); e != nil {
			msg(product+" — Recuperação", e.Error())
			os.Exit(1)
		}
		if e := startInstalled(installDir(), dataRoot()); e != nil {
			msg(product+" — Arranque", e.Error())
			os.Exit(1)
		}
		return
	}
	for _, a := range os.Args[1:] {
		if strings.EqualFold(a, "/uninstall") || strings.EqualFold(a, "--uninstall") {
			if relaunched, e := ensureElevatedFor(installDir()); relaunched {
				if e != nil {
					msg(product+" — Erro", e.Error())
					os.Exit(1)
				}
				return
			}
			if e := uninstall(); e != nil {
				msg(product+" — Erro", e.Error())
				os.Exit(1)
			}
			return
		}
	}
	if relaunched, e := ensureElevatedFor(installDir()); relaunched {
		if e != nil {
			logf("ERRO: %v", e)
			msg(product+" — Erro de instalação", e.Error()+"\n\nConsulta o log em:\n"+filepath.Join(dataRoot(), "logs", "installer.log"))
			os.Exit(1)
		}
		return
	}
	if e := install(); e != nil {
		logf("ERRO: %v", e)
		msg(product+" — Erro de instalação", e.Error()+"\n\nConsulta o log em:\n"+filepath.Join(dataRoot(), "logs", "installer.log"))
		os.Exit(1)
	}
}
