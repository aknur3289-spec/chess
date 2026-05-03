# ♟ ChessKZ

Казахстанская шахматная веб-платформа: игра против AI, упражнения, рейтинг, мультиплеер по ссылке и магазин скинов. Авторизация и облачное хранение прогресса — через Firebase.

---

## Возможности

- **Игра против AI** — собственный движок (полный набор правил: рокировка, en passant, превращение пешки, шах/мат/пат), AI на minimax с alpha-beta отсечениями (глубина 2).
- **Игра вдвоём** на одном устройстве (режим «Друг»).
- **Блиц** с укороченным контролем времени (3 минуты на сторону).
- **Упражнения** по категориям: дебют, миттельшпиль, эндшпиль, тактика, мат — с подсказками и автоматической проверкой решений. Прогресс сохраняется.
- **AI Coach** — короткие комментарии по каждому ходу + оценка точности.
- **Глобальный рейтинг** по городам Казахстана и миру.
- **Мультиплеер** через одноразовые комнаты-ссылки (UI готов, требует доработки бэкенда).
- **Магазин скинов** за внутреннюю валюту (KZT-коины).
- **Авторизация** через email/password (Firebase Auth) + гостевой режим.
- **Облачная синхронизация** профиля и решённых упражнений (Firestore), с фолбэком на `localStorage`, если облако недоступно.

---

## Стек

- **Фронтенд:** vanilla JavaScript + HTML/CSS, без сборщиков.
- **Шрифты:** Playfair Display + JetBrains Mono с Google Fonts.
- **Бэкенд:** Firebase (Hosting + Auth + Firestore) — подключается через compat SDK с CDN.

Никаких npm-зависимостей для рантайма не нужно — всё работает прямо из браузера.

---

## Структура проекта

```
chesskz/
├── .firebaserc              # привязка к Firebase-проекту
├── .gitignore
├── firebase.json            # конфиг хостинга и Firestore
├── firestore.rules          # правила безопасности БД
├── firestore.indexes.json   # индексы Firestore (пока пустые)
├── package.json
├── README.md
└── public/                  # всё, что раздаётся хостингом
    ├── 404.html
    ├── index.html           # вёрстка + стили
    └── script.js            # шахматный движок + UI + интеграция Firebase
```

---

## Запуск локально

Самый простой путь — Firebase CLI:

```bash
npm install -g firebase-tools
firebase login
cd chesskz
firebase serve --only hosting
```

Откроется на `http://localhost:5000`.

Альтернатива — любой статический сервер из папки `public/`:

```bash
cd public
python3 -m http.server 8000
```

Открывать **через `http://`**, не через `file://` — иначе Firebase Auth откажется работать.

---

## Настройка Firebase

В коде уже прописан конфиг рабочего проекта `chessgame-51b1f`. Если хочешь развернуть на своём проекте:

1. Создай проект на <https://console.firebase.google.com>.
2. Добавь Web App, скопируй конфиг.
3. Замени значения в `FIREBASE_CONFIG` в `public/script.js` (около строки ~1090).
4. Обнови `default` в `.firebaserc` на свой projectId.

В Firebase Console включи:

- **Authentication → Sign-in method → Email/Password** — *Enabled*.
- **Firestore Database** — создай базу в нужном регионе (по умолчанию в `firebase.json` стоит `eur3`).
- **Authentication → Settings → Authorized domains** — добавь свой домен, если деплоишь не на `*.web.app` / `*.firebaseapp.com`.

---

## Правила безопасности

В `firestore.rules`:

```
match /users/{uid} {
  allow read, write: if request.auth != null
                     && request.auth.uid == uid;
}
```

Каждый авторизованный пользователь читает и пишет **только свой** документ `users/{uid}`. Все остальные коллекции по умолчанию закрыты — когда добавишь новые (партии, лидерборд из реальных юзеров, комнаты), допиши свои `match`-блоки.

---

## Деплой

```bash
firebase deploy
```

Это разом задеплоит:

- статические файлы из `public/` на Firebase Hosting,
- правила из `firestore.rules`,
- индексы из `firestore.indexes.json`.

Можно деплоить выборочно:

```bash
firebase deploy --only hosting
firebase deploy --only firestore:rules
```

---

## Модель данных

Коллекция `users`, документ с id = `auth.uid`:

```js
{
  uid: "abc123...",
  email: "user@example.com",
  username: "AlmatyKing_91",
  coins: 1240,
  rating: 1200,
  solvedExercises: ["ex1", "ex2"],
  gamesPlayed: 0,
  wins: 0,
  createdAt: "2026-05-03T...",
  lastSeen: "2026-05-03T..."
}
```

Гости (кнопка «Продолжить как гость») в Firestore не пишутся — их данные лежат только в `localStorage` под ключом `chesskz_user`.

---

## Известные ограничения

- AI делает ходы простым minimax глубины 2 — крепкий любительский уровень, не более. Для серьёзной игры стоит подключить Stockfish.js.
- Мультиплеер сейчас декоративный: UI комнат и список «идущих игр» есть, но реального realtime-обмена ходами через Firestore/WebSocket нет.
- Магазин скинов — демо, покупки не списывают коины и не меняют рендер фигур.
- Рокировка не проверяет, проходит ли король через атакованные клетки (упрощение).
- При работе через `file://` авторизация Firebase не работает — нужен http(s).

---

## Решение проблем

**`Uncaught ReferenceError: doGuest is not defined`** (или другие функции `doLogin`, `switchTab`...):
Старая версия `script.js` закэширована браузером. Очисти кэш через `Ctrl+Shift+R` (Win/Linux) или `Cmd+Shift+R` (Mac).

**Авторизация падает с `auth/operation-not-allowed`:**
В Firebase Console не включён Email/Password в Authentication → Sign-in method.

**`auth/unauthorized-domain` при логине:**
Текущий домен не добавлен в Authentication → Settings → Authorized domains.

**`Missing or insufficient permissions` при записи в Firestore:**
Скорее всего истекли test-mode правила или uid не совпадает с id документа. Проверь `firestore.rules`.

**Облачный значок «Локально» вместо «Облако ✓»:**
Не подгрузился Firebase SDK (проверь Network в DevTools) либо `firebase.initializeApp` упал — смотри Console на ошибку.

---

## Лицензия

Проект для личного и образовательного использования. Шахматные символы (♔♕♖♗♘♙) — Unicode, без лицензионных ограничений.
