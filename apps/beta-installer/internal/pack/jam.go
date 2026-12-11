package pack

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"time"
)

// Holder — процесс, который держит файл. Ours — наш процесс из папки установки: его можно снять.
type Holder struct {
	PID  int
	Name string // имя для человека и журнала
	Exe  string // полный путь к exe, если известен
	Ours bool
}

func (h Holder) String() string {
	name := h.Name
	if name == "" {
		name = "?"
	}
	if h.Exe == "" {
		return fmt.Sprintf("%s (pid %d)", name, h.PID)
	}
	return fmt.Sprintf("%s (pid %d, %s)", name, h.PID, h.Exe)
}

// Patience — что делать, когда файл или папку держит процесс: узнать кто, своих снять,
// чужих подождать. Ставится на время работы режима (UsePatience); без неё остаются
// прежние короткие повторы.
type Patience struct {
	// Find называет держателей: files — что не удалось стереть или переместить,
	// under — папка, из которой могут быть запущены процессы (пусто — не искать).
	Find func(files []string, under string) []Holder
	// Stop снимает своего держателя и ждёт его выхода.
	Stop func(Holder) error
	// Wait — сколько ещё ждать после коротких повторов, пока держатель чужой.
	Wait time.Duration
	// Log пишет строку в журнал установщика.
	Log func(format string, args ...any)
}

var (
	patience atomic.Pointer[Patience]
	nowFn    = time.Now
)

const (
	endurePauseFirst = 300 * time.Millisecond
	endurePauseMax   = 2 * time.Second
	endureRounds     = 60 // предел раундов, даже если свой держатель возрождается
	// deniedWait — сколько ждать «отказа в доступе», когда держателя не видно: так выглядит
	// антивирус, который проверяет файл из драйвера; настоящую нехватку прав ждать дольше нет смысла.
	deniedWait  = 5 * time.Second
	heldFileCap = 4096
)

// UsePatience ставит p и отдаёт функцию, которая вернёт прежнюю.
func UsePatience(p *Patience) (restore func()) {
	prev := patience.Swap(p)
	return func() { patience.Store(prev) }
}

// IsSharingViolation: файл открыт другим процессом без права на удаление (коды 32 и 33 Windows).
func IsSharingViolation(err error) bool { return isSharingViolation(err) }

// heldFiles — что осталось в path: сам файл или файлы папки (стёртое уже не мешает).
func heldFiles(path string) (files []string, under string) {
	info, err := os.Lstat(path)
	if err != nil {
		return nil, ""
	}
	if !info.IsDir() {
		return []string{path}, ""
	}
	_ = filepath.WalkDir(path, func(p string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			files = append(files, p)
		}
		if len(files) >= heldFileCap {
			return filepath.SkipAll
		}
		return nil
	})
	return files, path
}

func (p *Patience) log(format string, args ...any) {
	if p.Log != nil {
		p.Log(format, args...)
	}
}

func (p *Patience) find(target string) []Holder {
	if p.Find == nil {
		return nil
	}
	files, under := heldFiles(target)
	return p.Find(files, under)
}

// stopOurs снимает своих держателей; true — хоть один снят.
func (p *Patience) stopOurs(target string, holders []Holder) (stopped bool) {
	for _, h := range holders {
		if !h.Ours || p.Stop == nil {
			continue
		}
		if err := p.Stop(h); err != nil {
			p.log("%s is held by our process %s, which could not be stopped: %v", target, h, err)
			continue
		}
		p.log("stopped our process %s that held %s", h, target)
		stopped = true
	}
	return stopped
}

func describe(holders []Holder) string {
	if len(holders) == 0 {
		return "no process is visible (an antivirus driver or a pending delete)"
	}
	names := make([]string, 0, len(holders))
	for _, h := range holders {
		mark := ""
		if h.Ours {
			mark = " [ours]"
		}
		names = append(names, h.String()+mark)
	}
	return strings.Join(names, ", ")
}

// endure доводит op, которую уже повторяли коротко и которая вернула err, по Patience.
// Не «занято» или терпения нет — err как есть. Не вышло — *BusyError с последними держателями.
func endure(target string, op func() error, err error) error {
	p := patience.Load()
	if err == nil || !isBusy(err) || p == nil {
		return err
	}
	started := nowFn()
	pause := endurePauseFirst
	var holders []Holder
	said := ""
	for round := 0; round < endureRounds; round++ {
		holders = p.find(target)
		if line := describe(holders); line != said {
			said = line
			p.log("%s is busy (%v); held by: %s", target, err, line)
		}
		stopped := p.stopOurs(target, holders)
		if !stopped {
			wait := p.Wait
			if len(holders) == 0 && !isSharingViolation(err) {
				wait = min(wait, deniedWait)
			}
			if nowFn().Sub(started) >= wait {
				break
			}
			sleepFn(pause)
			pause = min(pause*2, endurePauseMax)
		}
		if err = op(); err == nil {
			p.log("%s is free now (after %s)", target, nowFn().Sub(started).Round(time.Millisecond))
			return nil
		}
		if !isBusy(err) {
			return err
		}
	}
	p.log("%s stayed busy for %s: %v", target, nowFn().Sub(started).Round(time.Millisecond), err)
	return &BusyError{Path: target, Err: err, Holders: holders}
}

// HoldersOf достаёт держателей из ошибки «занято» (пусто — не знаем).
func HoldersOf(err error) []Holder {
	var busy *BusyError
	if errors.As(err, &busy) {
		return busy.Holders
	}
	return nil
}
