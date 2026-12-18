package install

import (
	"context"
	"strings"
	"time"

	"github.com/matvey200720-maker/GTA-PROJECT/launcher_app/apps/beta-installer/internal/betaapi"
)

// Открытый режим (19.11.2026): человек не вводит код. Код приходит сам — в имени файла установщика
// (AstralSetup-release-k<16 знаков>.exe, Config.AutoCode). Есть код в имени — он и используется, что бы ни ответил сервер
// (после отката на закрытый режим выпущенные коды сайта ещё принимаются), и сети для решения не нужно: первый экран
// не ждёт. Кода в имени нет — спрашиваем сервер (GET /api/v1/public/beta): открыт — окно предлагает
// «Войти через Discord» (старт без кода: вход на сайте и одно нажатие, ничего вводить не нужно), закрыт — прежний экран
// кода (аварийный режим), не ответил — «нет связи с сервером» и «Повторить» (следующий init спросит снова). Код не
// покидает хост: ни страница, ни журнал его не видят.

// openProbeWait — сколько первый экран ждёт ответа сервера о доступе, когда кода в имени нет.
const openProbeWait = 1500 * time.Millisecond

// accessProber — необязательная возможность клиента: открытый ответ сервера о доступе.
// У поддельных клиентов тестов её нет, и тогда считается «закрыто» (прежний экран кода).
type accessProber interface {
	PublicBeta(ctx context.Context) (*betaapi.PublicStatus, error)
}

// openAnswer — итог проверки: открыт ли режим без кода, есть ли в имени код, не удалось ли связаться с сервером и
// окончательный ли ответ (его запоминают на сеанс).
type openAnswer struct{ open, withCode, unreachable, settled bool }

func (r *Runner) decideOpen(ctx context.Context) openAnswer {
	if r.cfg.AutoCode != "" {
		return openAnswer{open: true, withCode: true, settled: true}
	}
	prober, ok := r.api.(accessProber)
	if !ok {
		return openAnswer{settled: true}
	}
	bounded, release := context.WithTimeout(ctx, openProbeWait)
	got, err := prober.PublicBeta(bounded)
	release()
	if err != nil {
		r.log.Printf("public access probe failed: %v", err)
		return openAnswer{unreachable: true}
	}
	return openAnswer{open: got.Open(), settled: true}
}

// refreshOpen: решение для текущего init; окончательный ответ запоминается на сеанс, «нет связи» — нет.
func (r *Runner) refreshOpen(ctx context.Context) openAnswer {
	if r.openSure.Load() {
		return openAnswer{open: r.openMode.Load(), withCode: r.openCode.Load(), settled: true}
	}
	got := r.decideOpen(ctx)
	r.openMode.Store(got.open)
	r.openCode.Store(got.withCode)
	r.openSure.Store(got.settled)
	return got
}

// startCode: код для install/start. В открытом режиме пустой ввод означает «код из имени файла». Кода в имени нет или
// окно просит «Войти через Discord» (discord, код из имени отказан: срок вышел, погашен) — старт без кода (17.12.2026):
// сервер ждёт, пока человек привяжет установку на сайте (identity/beta_device.go), пустая строка уходит как есть.
// В закрытом режиме ввод проверяется как раньше.
func (r *Runner) startCode(input string, discord bool) (string, error) {
	if r.openMode.Load() && strings.TrimSpace(input) == "" {
		if discord || r.cfg.AutoCode == "" {
			return "", nil
		}
		return r.cfg.AutoCode, nil
	}
	return NormalizeCode(input)
}
