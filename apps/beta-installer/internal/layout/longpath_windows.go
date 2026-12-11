//go:build windows

package layout

import (
	"path/filepath"

	"golang.org/x/sys/windows"
)

// LongPath — длинная форма пути (короткая форма 8.3 → длинная). Одно и то же место Windows
// отдаёт то короткими именами 8.3 (TEMP при кириллице в имени пользователя, путь, которым запущен
// процесс), то длинными (цель ярлыка, путь образа процесса): сравнивать пути без этого нельзя
// (10.12.2026). Пути, которого уже или ещё нет (корень после удаления, выдуманный путь), длинную
// форму даёт ближайшая существующая папка выше, остаток дописывается как есть.
func LongPath(p string) string {
	if p == "" {
		return p
	}
	if long, ok := longExisting(p); ok {
		return long
	}
	// Clean до подъёма: у «…\Astral Beta\» Dir и Base оба дают «Astral Beta», и имя удвоилось бы
	clean := filepath.Clean(p)
	parent := filepath.Dir(clean)
	if parent == clean || parent == "." {
		return p
	}
	return filepath.Join(LongPath(parent), filepath.Base(clean))
}

// longExisting — длинная форма существующего пути; false, если путь не читается.
func longExisting(p string) (string, bool) {
	in, err := windows.UTF16PtrFromString(p)
	if err != nil {
		return "", false
	}
	buf := make([]uint16, windows.MAX_PATH)
	for range 3 { // мал буфер — ответ называет нужный размер; путь мог смениться между вызовами
		n, err := windows.GetLongPathName(in, &buf[0], uint32(len(buf)))
		switch {
		case err != nil || n == 0:
			return "", false
		case int(n) < len(buf):
			return windows.UTF16ToString(buf[:n]), true
		}
		buf = make([]uint16, n+1)
	}
	return "", false
}
