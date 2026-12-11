//go:build windows

package winsys

import (
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"unsafe"

	"golang.org/x/sys/windows"

	"github.com/matvey200720-maker/GTA-PROJECT/launcher_app/apps/beta-installer/internal/layout"
	"github.com/matvey200720-maker/GTA-PROJECT/launcher_app/apps/beta-installer/internal/sysapi"
)

// Restart Manager (rstrtmgr.dll): кто держит файлы. Он видит и открытые дескрипторы,
// и exe/dll, загруженные в процесс, — то, что мешает стереть или переименовать файл.
var (
	modRstrtmgr             = windows.NewLazySystemDLL("rstrtmgr.dll")
	procRmStartSession      = modRstrtmgr.NewProc("RmStartSession")
	procRmRegisterResources = modRstrtmgr.NewProc("RmRegisterResources")
	procRmGetList           = modRstrtmgr.NewProc("RmGetList")
	procRmEndSession        = modRstrtmgr.NewProc("RmEndSession")
)

const (
	rmSessionKeyLen = 32  // CCH_RM_SESSION_KEY
	rmMaxAppName    = 255 // CCH_RM_MAX_APP_NAME
	rmMaxSvcName    = 63  // CCH_RM_MAX_SVC_NAME
	rmErrorMoreData = 234 // ERROR_MORE_DATA
	rmFilesPerCall  = 256 // файлов за один RmRegisterResources
	rmFilesCap      = 4096
	rmListTries     = 4 // список мог вырасти между двумя RmGetList
)

// rmProcessInfo — RM_PROCESS_INFO (668 байт, выравнивание 4).
type rmProcessInfo struct {
	PID              uint32
	StartTime        windows.Filetime
	AppName          [rmMaxAppName + 1]uint16
	ServiceShortName [rmMaxSvcName + 1]uint16
	ApplicationType  uint32
	AppStatus        uint32
	TSSessionID      uint32
	Restartable      int32
}

// rmCall зовёт функцию Restart Manager; код возврата — ошибка Win32.
func rmCall(proc *windows.LazyProc, args ...uintptr) error {
	code, _, _ := proc.Call(args...)
	if code != 0 {
		return windows.Errno(code)
	}
	return nil
}

// rmSession — открытый сеанс Restart Manager.
type rmSession uint32

func rmStart() (rmSession, error) {
	if err := procRmStartSession.Find(); err != nil {
		return 0, err
	}
	var handle uint32
	var key [rmSessionKeyLen + 1]uint16
	err := rmCall(procRmStartSession, uintptr(unsafe.Pointer(&handle)), 0, uintptr(unsafe.Pointer(&key[0])))
	return rmSession(handle), err
}

func (s rmSession) end() { _ = rmCall(procRmEndSession, uintptr(s)) }

// register добавляет файлы порциями; путь с NUL пропускается.
func (s rmSession) register(files []string) error {
	for start := 0; start < len(files); start += rmFilesPerCall {
		chunk := files[start:min(start+rmFilesPerCall, len(files))]
		names := make([]*uint16, 0, len(chunk))
		for _, file := range chunk {
			if p, err := windows.UTF16PtrFromString(file); err == nil {
				names = append(names, p)
			}
		}
		if len(names) == 0 {
			continue
		}
		if err := rmCall(procRmRegisterResources, uintptr(s), uintptr(len(names)), uintptr(unsafe.Pointer(&names[0])), 0, 0, 0, 0); err != nil {
			return err
		}
	}
	return nil
}

// list — RmGetList с повтором, если список вырос между вызовами.
func (s rmSession) list() ([]rmProcessInfo, error) {
	var reasons uint32
	room := uint32(8)
	for range rmListTries {
		rows := make([]rmProcessInfo, room)
		var needed uint32
		have := room
		err := rmCall(procRmGetList, uintptr(s), uintptr(unsafe.Pointer(&needed)), uintptr(unsafe.Pointer(&have)),
			uintptr(unsafe.Pointer(&rows[0])), uintptr(unsafe.Pointer(&reasons)))
		if err == nil {
			return rows[:have], nil
		}
		if !errors.Is(err, windows.Errno(rmErrorMoreData)) {
			return nil, err
		}
		room = needed + 4
	}
	return nil, windows.Errno(rmErrorMoreData)
}

// fileHolders — кто держит files, по Restart Manager.
func fileHolders(files []string) ([]sysapi.Holder, error) {
	if len(files) == 0 {
		return nil, nil
	}
	session, err := rmStart()
	if err != nil {
		return nil, err
	}
	defer session.end()
	if err := session.register(files[:min(len(files), rmFilesCap)]); err != nil {
		return nil, err
	}
	rows, err := session.list()
	if err != nil {
		return nil, err
	}
	found := make([]sysapi.Holder, 0, len(rows))
	for _, row := range rows {
		h := sysapi.Holder{
			PID:     int(row.PID),
			Name:    windows.UTF16ToString(row.AppName[:]),
			Service: windows.UTF16ToString(row.ServiceShortName[:]),
		}
		h.Exe, _ = imagePath(row.PID)
		found = append(found, h)
	}
	return found, nil
}

// runningUnder — процессы, чей exe лежит в папке dir или глубже.
func runningUnder(dir string) ([]sysapi.Holder, error) {
	// формы имён сводятся к длинной: процесс, запущенный коротким путём 8.3, иначе не узнаётся
	prefix := bare(layout.LongPath(dir)) + `\`
	var found []sysapi.Holder
	err := scanProcesses(func(pid uint32) bool {
		if pid == 0 {
			return false
		}
		if image, ok := imagePath(pid); ok && strings.HasPrefix(strings.ToLower(layout.LongPath(image)), prefix) {
			found = append(found, sysapi.Holder{PID: int(pid), Name: filepath.Base(image), Exe: image})
		}
		return false
	})
	return found, err
}

// Holders — см. sysapi.System. Один процесс называется один раз; себя установщик не называет.
func (*System) Holders(files []string, under string) ([]sysapi.Holder, error) {
	byFile, fileErr := fileHolders(files)
	var byDir []sysapi.Holder
	var dirErr error
	if under != "" {
		byDir, dirErr = runningUnder(under)
	}
	if fileErr != nil && (under == "" || dirErr != nil) {
		return nil, errors.Join(fileErr, dirErr)
	}
	self := os.Getpid()
	all := make([]sysapi.Holder, 0, len(byFile)+len(byDir))
	for _, h := range append(byFile, byDir...) {
		if h.PID == self || slices.ContainsFunc(all, func(seen sysapi.Holder) bool { return seen.PID == h.PID }) {
			continue
		}
		if h.Name == "" && h.Exe != "" {
			h.Name = filepath.Base(h.Exe)
		}
		all = append(all, h)
	}
	return all, nil
}

// DeleteOnReboot — MoveFileEx(path, NULL, MOVEFILE_DELAY_UNTIL_REBOOT) для каждого пути;
// папки — после файлов внутри них (Windows стирает по порядку записи). Первая ошибка
// возвращается, остальные пути всё равно просятся.
func (*System) DeleteOnReboot(paths ...string) error {
	var first error
	for _, path := range paths {
		err := withUTF16(path, func(p *uint16) error {
			return windows.MoveFileEx(p, nil, windows.MOVEFILE_DELAY_UNTIL_REBOOT)
		})
		if first == nil {
			first = err
		}
	}
	return first
}
