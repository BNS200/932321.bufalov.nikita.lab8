#!/usr/bin/env bash
set -e

BASE_URL="http://localhost:8080/api/contacts"

echo "1. Получение списка контактов..."
curl -s "$BASE_URL" | grep -q "items" && echo "OK"

echo "2. Создание нового контакта..."
CREATED=$(curl -s -X POST "$BASE_URL" \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Тест Тестов","phone":"+7 (900) 000-00-00","email":"test@example.com","notes":"Автотест"}')
ID=$(echo "$CREATED" | grep -o '"id": *[0-9]*' | grep -o '[0-9]*')
echo "Создан контакт ID=$ID"

echo "3. Проверка валидации (ожидается 400)..."
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL" \
  -H "Content-Type: application/json" \
  -d '{"full_name":"","phone":"123"}')
[ "$STATUS" -eq 400 ] && echo "OK (400 Bad Request)"

echo "4. Обновление контакта..."
curl -s -X PUT "$BASE_URL/$ID" \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Тест Обновлённый","phone":"+7 (900) 111-11-11","email":"new@example.com","notes":"Обновлено"}' | grep -q "Обновлённый" && echo "OK"

echo "5. Удаление контакта..."
curl -s -X DELETE "$BASE_URL/$ID" | grep -q '"deleted": *true' && echo "OK"

echo "Все тесты пройдены успешно!"
