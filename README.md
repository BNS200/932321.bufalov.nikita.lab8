# Адресная книга (PWA + Docker Compose)

Веб-приложение и PWA для управления контактами. Два микросервиса: `frontend` (Nginx) и `backend` (Flask + SQLite).

## Возможности

- CRUD контактов (создание, просмотр, редактирование, удаление).
- Поиск по имени, телефону, email, заметкам.
- Алфавитная навигация и группировка по первой букве.
- Валидация на клиенте и сервере.
- Установка на устройство и офлайн-режим (Service Worker).
- Тёмная тема, демо-данные при первом запуске.

## Архитектура

- **`frontend`** (`Dockerfile.frontend`, `nginx.conf`) — Nginx на порту `8080`. Отдаёт статику, `manifest.json` и `service_worker.js` сам, а `/` и `/api/*` проксирует на `backend:5000`. Единый origin — нет CORS, SW кэширует и страницу, и API.
- **`backend`** (`Dockerfile.backend`, `server.py`, `schema.sql`) — Flask REST API. Параметризованные SQL-запросы, серверная валидация. БД SQLite в томе `sqlite_data` (путь через `DB_PATH`, по умолчанию `/data/contacts.db`).
- **PWA** (`static/manifest.json`, `static/service_worker.js`, `static/images/`) — установка (иконки 192×192 и 512×512) и офлайн: навигация и API по *Network-First*, статика по *Cache-First*.

## Структура

```
├── docker-compose.yml
├── Dockerfile.backend / Dockerfile.frontend
├── nginx.conf
├── requirements.txt
├── server.py / schema.sql
├── test.sh
├── templates/index.html
└── static/{style.css, contacts.js, manifest.json, service_worker.js, images/}
```

## API

Базовый URL: `http://localhost:8080/api/contacts`

| Метод | Путь | Описание |
|---|---|---|
| `GET` | `/api/contacts?q=&letter=` | Список с поиском и фильтром по букве |
| `GET` | `/api/contacts/<id>` | Один контакт |
| `POST` | `/api/contacts` | Создать (201 / 400) |
| `PUT` | `/api/contacts/<id>` | Обновить (200 / 400 / 404) |
| `DELETE` | `/api/contacts/<id>` | Удалить (200 / 404) |

Пример:

```bash
curl -X POST http://localhost:8080/api/contacts \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Тест Тестов","phone":"+7 (900) 000-00-00","email":"test@example.com","notes":"Автотест"}'
```

## Запуск

```bash
docker compose up --build -d
```

Приложение: **http://localhost:8080**.

Остановка:

```bash
docker compose down      # том sqlite_data сохраняется
docker compose down -v   # удалить и том с БД
```

`--build` нужен при первом запуске и после правок `nginx.conf`, `Dockerfile.*`, `static/`, `templates/`.

## Тесты

```bash
chmod +x test.sh
./test.sh
```

Скрипт через Nginx проверяет: список → создание → валидацию (400) → обновление → удаление.

## Проверка PWA

1. Открыть `http://localhost:8080` в Chrome/Edge.
2. DevTools → Application: манифест без ошибок, SW `activated`, кэши `address-book-static-v5` / `address-book-api-v5`.
3. Network → Offline → перезагрузка: интерфейс и ранее загруженный список доступны, бейдж — «Офлайн-режим».

Если видите старое поведение — SW отдаёт кэш: Unregister SW + очистить Cache Storage + hard reload, либо поднять версию кэша в `service_worker.js`.

## Конфигурация

| Параметр | Значение |
|---|---|
| Порт frontend | `8080` (внутри `80`) |
| Порт backend | `5000` (наружу не опубликован) |
| `DB_PATH` | `/data/contacts.db` |
| Том | `sqlite_data` → `/data` |

## Безопасность

- Параметризованные SQL-запросы — защита от инъекций.
- Серверная валидация + CHECK-ограничения в `schema.sql`.
- Flask недоступен снаружи (только через Nginx).
- SW не кэширует мутации (не-GET) — в офлайне изменения недоступны.

## Устранение неполадок

| Симптом | Что сделать |
|---|---|
| «Welcome to nginx!» | `docker compose exec frontend cat /etc/nginx/conf.d/default.conf`, пересобрать `--build` |
| 404 на `/static/...` | `docker compose exec frontend ls -la /usr/share/nginx/html/static` |
| Браузер показывает старое | Unregister SW + очистить Cache Storage + hard reload |
| `502 Bad Gateway` | `docker compose logs backend` |
| Контакты пропали после `down` | Использован `down -v` (удалён том) |

Диагностика:

```bash
docker compose exec frontend nginx -T
curl -i http://localhost:8080/api/contacts
```

## Технологии

Python 3.12, Flask 3.0.3, SQLite, Vanilla JS, Nginx (alpine), Docker Compose.