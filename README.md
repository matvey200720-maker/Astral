# Astral — исходный код приложения

Astral — приложение для Windows, которое ставит моды в GTA V в один клик и возвращает игру обратно одним нажатием.
Официальный сайт: **https://astral-mods.online/**

[English below](#astral--source-code-english) · Как проверить Astral по шагам: https://astral-mods.online/is-astral-mods-safe

Здесь опубликован исходный код приложения. Мы открыли его, чтобы каждый мог сам посмотреть, как устроен Astral и что он делает на компьютере, — и убедиться, что в нём нет ничего вредоносного.

**Текущая версия кода: Astral 1.0.47** (сборка 183).

## Как устроен репозиторий

Версии Astral лежат здесь отдельными записями (коммитами) с отметками версий. Открыв запись, можно увидеть, что именно изменилось в коде между версиями — строка за строкой.

| Папка | Что внутри |
|---|---|
| `apps/desktop` | Основная часть приложения: установка и снятие модов, работа с файлами игры, обновления, вход |
| `apps/web` | Интерфейс: каталог, мастерская, библиотека, настройки |
| `apps/api` | Локальная служба приложения — работает только на вашем компьютере |
| `apps/beta-installer` | Установщик Astral |
| `packages` | Общие библиотеки: движок установки, форматы файлов игры, редакторы мастерской |
| `native` | Движок на Rust и вспомогательная программа на .NET для работы с архивами игры |
| `tools/rpf-helper` | Помощник для чтения и записи архивов RPF |

## Чего здесь нет

- **Серверной части и сайта.** В репозитории только то, что работает на вашем компьютере.
- **Картинок, моделей, звуков и других двоичных файлов.** Только текст исходного кода.
- **Тестов, служебных стендов и внутренних инструментов команды.**
- **Кода нескольких разделов приложения.** Их команда пока не публикует.
- **Сторонних библиотек.** Они берутся из собственных репозиториев их авторов: RageLib и RageLib.GTA5 (Neodymium), CodeWalker.Core, DirectXTex (Microsoft), go-webview2. Файлы игры, её ключи и архивы в Astral не входят.
- **Паролей, ключей и любых личных данных.**

Собрать приложение только из этого репозитория нельзя: для сборки нужны ресурсы и сторонние библиотеки. Репозиторий предназначен для чтения и проверки.

## Как убедиться, что вы скачали настоящий Astral

Скачивайте Astral только с официального сайта. SHA-256 установщика и файлов каждого выпуска — в [CHECKSUMS.md](CHECKSUMS.md).

Проверить файл в Windows: откройте PowerShell и выполните `Get-FileHash путь\к\файлу.exe -Algorithm SHA256`, затем сравните с таблицей.

Обновления приложения подписаны: Astral не установит обновление, подпись которого не совпала.

## Нашли ошибку или уязвимость

Напишите в Discord-сервер Astral, канал поддержки: «Сообщить о баге». Об уязвимостях — см. [SECURITY.md](SECURITY.md).

## Права

Код принадлежит команде Astral. Его можно читать и проверять. Подробности — в [LICENSE.md](LICENSE.md).

---

# Astral — source code (English)

Astral (Astral Mods) is a Windows mod launcher for GTA V (GTA 5): it installs mods in one click and puts the game back with one press. Official site: **https://astral-mods.online/en**

This repository contains the source code of the desktop application, published so that anyone can inspect what it does on a computer. It is source-available: free to read, download and review, all rights reserved — see [LICENSE.md](LICENSE.md).

- **What is here:** the desktop app (`apps/desktop`), the interface (`apps/web`), the local service (`apps/api`), the installer (`apps/beta-installer`), shared libraries (`packages`), the Rust engine and the .NET helper (`native`, `tools/rpf-helper`).
- **What is not here:** the server and the website, pictures, models and sounds, tests and internal tools, third-party libraries, the code of a few sections of the app, passwords, keys and personal data. The app cannot be built from this repository alone.
- **Versions:** stored as separate commits with tags, so the changes between them can be read line by line.
- **Is the download genuine?** Get the installer only from the official site and compare its SHA-256 with [CHECKSUMS.md](CHECKSUMS.md): `Get-FileHash path\to\file.exe -Algorithm SHA256`.
- **Updates are signed:** Astral does not install an update whose signature does not match.
- **Passwords:** sign-in is through Discord; the app does not ask for Steam, Epic Games or Rockstar passwords.
- **Servers:** Astral does not bypass server protection.

How to check Astral step by step: https://astral-mods.online/en/is-astral-mods-safe
