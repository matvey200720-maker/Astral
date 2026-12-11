package update

// Занятые файлы при замене и откате (10.12.2026, журнал игрока: «remove stale app.old: …
// app.asar: The process cannot access the file because it is being used by another process»).
//
// Папку с запущенным exe Windows переименовать даёт, если рабочая папка процесса снаружи;
// так недобитый процесс Astral (второй экземпляр, фоновый агент, осиротевший дочерний
// процесс) уезжает при замене вместе с app в app.old и держит её файлы до следующего
// обновления. Стереть или переименовать папку, в которой файл открыт без права на
// удаление, Windows не даёт совсем.
//
// Поэтому: (1) кто держит — узнаём через Restart Manager и пишем в журнал; (2) свой процесс
// из папки установки снимаем и повторяем; (3) чужого (антивирус) ждём дольше; (4) остаток
// прошлой замены, который так и не освободился, оставляем на месте, просим Windows стереть
// его при перезагрузке, а прежняя версия едет в запасное место app.old-N, записанное в
// update\aside.json — его знают RecoverLayout и откат.

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/matvey200720-maker/GTA-PROJECT/launcher_app/apps/beta-installer/internal/layout"
	"github.com/matvey200720-maker/GTA-PROJECT/launcher_app/apps/beta-installer/internal/pack"
	"github.com/matvey200720-maker/GTA-PROJECT/launcher_app/apps/beta-installer/internal/sysapi"
)

const (
	// codeFileInUse — файл держит процесс, которого установщик не может снять.
	codeFileInUse = "FILE_IN_USE"
	// asideSlots — сколько запасных мест app.old-N пробовать.
	asideSlots = 9
	// rebootListCap — сколько путей остатка просить стереть при перезагрузке.
	rebootListCap = 512
)

// holderLabel — имя держателя для человека: имя приложения и, если оно другое, имя exe.
func holderLabel(h sysapi.Holder) string {
	exe := ""
	if h.Exe != "" {
		exe = filepath.Base(h.Exe)
	}
	switch {
	case h.Name == "":
		return exe
	case exe == "" || strings.EqualFold(h.Name, exe) || strings.EqualFold(h.Name+".exe", exe):
		return h.Name
	}
	return h.Name + " (" + exe + ")"
}

// ours: держатель — наш процесс из папки установки, его можно снять. Не наши: службы,
// процессы без известного пути, сам установщик (любой AstralBetaSetup.exe), лаунчер --pid
// и всё, что запущено из защищённых папок (новая версия после подтверждения запуска).
func (r *Runner) ours(h sysapi.Holder, protected []string) bool {
	switch {
	case h.PID <= 0 || h.Service != "" || h.Exe == "":
		return false
	case h.PID == os.Getpid() || h.PID == r.cfg.PID:
		return false
	case strings.EqualFold(filepath.Base(h.Exe), layout.SetupExeName):
		return false
	case !insideRoot(r.cfg.Root, h.Exe):
		return false
	}
	return !slices.ContainsFunc(protected, func(dir string) bool { return insideRoot(dir, h.Exe) })
}

// patience — поведение с занятыми файлами в этом корне; protected — папки, процессы из
// которых трогать нельзя.
func (r *Runner) patience(protected func() []string) *pack.Patience {
	return &pack.Patience{
		Wait: r.cfg.HoldWait,
		Log:  r.log.Printf,
		Find: func(files []string, under string) []pack.Holder {
			found, err := r.sys.Holders(files, under)
			if err != nil {
				r.log.Printf("could not ask Windows who holds the files: %v", err)
			}
			keep := protected()
			out := make([]pack.Holder, 0, len(found))
			for _, h := range found {
				out = append(out, pack.Holder{PID: h.PID, Name: holderLabel(h), Exe: h.Exe, Ours: r.ours(h, keep)})
			}
			return out
		},
		Stop: func(h pack.Holder) error {
			if err := r.sys.Kill(h.PID); err != nil {
				return err
			}
			if exited, err := r.sys.WaitExit(h.PID, killWait); err != nil || !exited {
				return fmt.Errorf("pid %d did not exit within %s (%v)", h.PID, killWait, err)
			}
			return nil
		},
	}
}

// settledPatience — то же после подтверждённого запуска: новая версия уже работает, окно
// не держим — чужого держателя остатка ждём недолго, остаток уберёт следующий запуск.
func (r *Runner) settledPatience(protected func() []string) *pack.Patience {
	p := r.patience(protected)
	p.Wait = min(p.Wait, settledHoldWait)
	return p
}

// busyRefusal — код и имя держателя для отказа «не удалось заменить»: держатель известен или
// файл открыт без права на удаление — FILE_IN_USE; свой процесс из корня (снять не вышло) —
// APP_RUNNING; иначе настоящий отказ в доступе.
func (r *Runner) busyRefusal(err error) (code, holder string) {
	if !errors.Is(err, pack.ErrBusy) {
		return codeDenied, ""
	}
	if holders := pack.HoldersOf(err); len(holders) > 0 {
		pick := holders[0]
		if at := slices.IndexFunc(holders, func(h pack.Holder) bool { return !h.Ours }); at >= 0 {
			pick = holders[at]
		}
		return codeFileInUse, pick.Name
	}
	if pack.IsSharingViolation(err) {
		return codeFileInUse, ""
	}
	if running, _ := r.sys.RunningFrom(r.cfg.Root); running {
		return codeAppRunning, ""
	}
	return codeDenied, ""
}

// ---- запасное место для прежней app ----

// asideRecord — update\aside.json: куда уехала прежняя app, если app.old занят.
type asideRecord struct {
	App string `json:"app"`
}

var asideName = regexp.MustCompile(`^app\.old-[1-9]$`)

func asideFile(lay layout.Layout) string { return filepath.Join(lay.UpdateDir(), "aside.json") }

func asideSlot(lay layout.Layout, n int) string { return lay.AppOld() + "-" + strconv.Itoa(n) }

// readAside — полный путь записанного запасного места или "" (записи нет, она битая или
// называет чужое имя).
func readAside(lay layout.Layout) string {
	raw, err := os.ReadFile(asideFile(lay))
	if err != nil {
		return ""
	}
	var rec asideRecord
	if json.Unmarshal(raw, &rec) != nil || !asideName.MatchString(rec.App) {
		return ""
	}
	return filepath.Join(lay.Root, rec.App)
}

func writeAside(lay layout.Layout, dir string) error {
	data, err := json.Marshal(asideRecord{App: filepath.Base(dir)})
	if err == nil {
		err = pack.WriteFileAtomic(asideFile(lay), append(data, '\n'), 0o644)
	}
	return err
}

func dropAside(lay layout.Layout) { _ = os.Remove(asideFile(lay)) }

// leftoverPaths — что осталось в path: файлы, затем папки от глубоких к верхним (порядок,
// в котором их можно стереть при перезагрузке).
func leftoverPaths(path string) []string {
	var files, dirs []string
	_ = filepath.WalkDir(path, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			dirs = append(dirs, p)
		} else {
			files = append(files, p)
		}
		if len(files)+len(dirs) >= rebootListCap {
			return filepath.SkipAll
		}
		return nil
	})
	slices.Reverse(dirs)
	return append(files, dirs...)
}

// askRebootDelete просит Windows стереть остаток при следующей загрузке; отказ (нет прав
// администратора) только пишется: остаток уберёт следующее обновление или лаунчер.
func (r *Runner) askRebootDelete(path string) {
	left := leftoverPaths(path)
	if len(left) == 0 {
		return
	}
	if err := r.sys.DeleteOnReboot(left...); err != nil {
		r.log.Printf("could not schedule %s for removal at the next restart of Windows: %v", path, err)
		return
	}
	r.log.Printf("%s (%d entries) will be removed at the next restart of Windows", path, len(left))
}

// backupSlot освобождает место, куда уедет прежняя app. Остаток прошлой замены в app.old
// стирается (держателей — по Patience). Не вышло — он остаётся, а прежняя версия едет в
// первое свободное app.old-N, записанное в update\aside.json. Ошибка — только если и
// записать запасное место нельзя: тогда это отказ с держателем остатка.
func (j *job) backupSlot() (string, error) {
	stale := pack.RemoveAllRetry(j.lay.AppOld())
	if stale == nil {
		return j.lay.AppOld(), nil
	}
	j.r.log.Printf("the leftover app.old of an earlier update cannot be removed now: %v", stale)
	j.r.askRebootDelete(j.lay.AppOld())
	for n := 1; n <= asideSlots; n++ {
		slot := asideSlot(j.lay, n)
		if pack.RemoveAllOnce(slot) != nil {
			continue
		}
		if err := writeAside(j.lay, slot); err != nil {
			j.r.log.Printf("could not record the spare place %s: %v", filepath.Base(slot), err)
			return "", stale
		}
		j.r.log.Printf("the previous version goes to %s instead of app.old", filepath.Base(slot))
		j.aside = slot
		return slot, nil
	}
	return "", stale
}

// forgetAside снимает запись о запасном месте, когда его больше нет на диске.
func (j *job) forgetAside() {
	if j.aside != "" && !pack.Exists(j.aside) {
		dropAside(j.lay)
		j.aside = ""
	}
}

// settleAside — после подтверждённого запуска, если прежняя версия в запасном месте. Если
// остаток app.old освободился, прежняя версия переезжает в app.old и дальше всё как обычно
// (finish). Иначе запасное место стирается сразу: держать прежнюю версию до «стабильности»
// негде, --rollback-old знает только app.old.
func (j *job) settleAside(finish func()) {
	if pack.RemoveAllOnce(j.lay.AppOld()) == nil && pack.RenameRetry(j.aside, j.lay.AppOld()) == nil {
		j.r.log.Printf("the leftover app.old is gone: the previous version moved from %s to app.old", filepath.Base(j.aside))
		dropAside(j.lay)
		j.aside = ""
		finish()
		return
	}
	j.r.log.Printf("app.old is still held: the previous version in %s is removed now and is not kept for a rollback", filepath.Base(j.aside))
	logIfError(j.r.log, pack.RemoveAllRetry(j.aside), "could not remove the spare place: %v")
	j.forgetAside()
	j.dropBetaOld()
	j.finishCleanup()
}

// asideRepairs — шаги RecoverLayout для запасного места: вернуть прежнюю app из него, если
// app нет; иначе это остаток, который стирается без повторов (не вышло — не беда).
func asideRepairs(lay layout.Layout) []repair {
	spare := func() string { return readAside(lay) }
	return []repair{
		{
			needed: func() bool { s := spare(); return s != "" && !pack.Exists(lay.App()) && pack.Exists(s) },
			note:   "recovery: app is missing, restoring the previous version from its spare place",
			apply: func() error {
				if err := pack.RenameRetry(spare(), lay.App()); err != nil {
					return err
				}
				dropAside(lay)
				return nil
			},
		},
		{
			needed: func() bool { s := spare(); return s != "" && pack.Exists(lay.App()) },
			note:   "recovery: removing the spare place of an earlier update",
			apply: func() error {
				if s := spare(); pack.RemoveAllOnce(s) == nil || !pack.Exists(s) {
					dropAside(lay)
				}
				return nil
			},
		},
	}
}
