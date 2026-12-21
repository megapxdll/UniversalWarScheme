# Каркас истории (сезоны и серии): план реализации

> **Для исполнителей-агентов:** ОБЯЗАТЕЛЬНЫЙ НАВЫК: superpowers:subagent-driven-development (рекомендуется) или superpowers:executing-plans. Шаги размечены чекбоксами (`- [ ]`).

**Цель:** в vault появляются заметки сезонов и серий. Режим писателя показывает их деревом «по рассказу». На сайте есть раздел «История», который виден только в dev, пока автор не включит его флагом.

**Архитектура:** вся логика порядка, связей и видимости живёт в одном чистом модуле `web/src/lib/story.ts` без Astro и без файловой системы, поэтому её можно покрыть тестами. `lore.ts` добавляет два новых типа и применяет видимость. Страницы сайта, режим писателя и `lore.json` берут готовое оглавление из `getStoryOutline()`.

**Стек:** Astro 7, TypeScript, Tailwind v4, gray-matter, zod. Тесты на Vitest, это новая dev-зависимость.

**Спецификация:** `docs/superpowers/specs/2026-12-01-story-structure-design.md`. Читать вместе с планом.

**Где код:** рабочая копия у автора на Windows, `C:\Users\m.kuanyshbek\Desktop\Madi\projects\project-6-UniversalWarStoryWeb`. `node_modules` там собраны под Windows. Если команды запускаются в Linux, делай свежий `npm ci` в копии `web/` или запускай их на ПК автора. Пути в плане указаны от корня репозитория.

## Глобальные ограничения

- Канон не выдумывать. В шаблонах, коде, тестовых фикстурах и пустых состояниях нет содержательных примеров сюжета. В фикстурах тестов используй нейтральные имена: «Сезон 1 — Тест», «Серия А».
- Обязательные поля каждой заметки: `type`, `status`, `tags`.
- Новые типы: `season` (коллекция `seasons`, подпись «Сезон», «Сезоны») и `episode` (коллекция `episodes`, подпись «Серия», «Серии»).
- Поля сезона: `номер`, `название`, `герой`, `эпохи`, `логлайн`. Поля серии: `сезон`, `номер`, `эпоха`, `участники`, `события`, `место`.
- Порядок задаёт поле `номер`, дробные значения разрешены (2.5). Имя файла на порядок не влияет. Файлы при перестановке не переименовываются, slug и URL не меняются.
- Имена файлов: `Сезон <N> — <Название>.md` и `С<N> Серия <NN> — <Название>.md`. Номер серии двузначный, дробная часть сохраняется: `С1 Серия 02.5 — …`.
- Видимость: в dev история видна всегда. В продакшн-сборке она видна только при `PUBLIC_SHOW_STORY=1`. В `.github/workflows/pages.yml` эту переменную не добавлять.
- Когда история скрыта, в сборке нет: `/seasons/`, `/episodes/`, пункта «История», блоков «В рассказе», записей `season`/`episode` и массива `story` в `lore.json`, узлов в графе и поиске. Ссылки на скрытые заметки рендерятся простым текстом.
- Не трогать `.obsidian/workspace.json`, `.obsidian/graph.json` и кэш `getLore()` (2 с в dev).
- Стиль «Звёздный кодекс»: классы `codex-panel`, `codex-row`, `rune-label`, `world-chip`, `flourish`, `wax-seal`. КАПС-ярлыков нет.
- Коммиты на английском, коротко. Не делать `push`. В рабочей копии лежит незакоммиченный редизайн и правки эпох: в `git add` включай только файлы своей задачи.

## На что смотреть при ревью

1. **У серии пустое `сезон:`, и лежит она не в папке сезона, а в корне `08_Seasons`.** Серия попадает в группу «Без сезона», её страница открывается без ссылки на сезон. Тест в задаче 1.
2. **`номер` записан как `02`, `2,5` или словом («первая»).** `02` → 2, `2,5` → 2.5, слово → `null`. Такая серия встаёт в конец без падения. Тест в задаче 1.
3. **`сезон:` записан с подписью или алиасом: `"[[Сезон 1 — Тест|первый]]"`.** Связь находится так же, как без подписи. Тест в задаче 1.
4. **Продакшн-сборка со скрытой историей, а на сезон ссылается карточка персонажа.** Ссылка выводится текстом, а не ведёт на 404. Сбор `lore.ts` проверяется в задаче 6, логика в тесте задачи 1 (`applyStoryVisibility`).
5. **Сезонов ещё нет.** В dev `/seasons/` показывает «История ещё пишется», в режиме писателя дерево «По рассказу» показывает пустое состояние с кнопкой «+ Сезон». Проверка в задачах 4 и 5.

---

### Task 1: Модуль `story.ts` и тестовая обвязка

**Файлы:**
- Изменить: `web/package.json`: devDependency `vitest`, скрипт `"test": "vitest run"`.
- Создать: `web/vitest.config.ts` через `getViteConfig` из `astro/config`, чтобы работали `import.meta.env` и алиасы Astro.
- Создать: `web/src/lib/story.ts`
- Тест: `web/tests/story.test.ts`

**Интерфейсы, которые задача отдаёт:**
```ts
export type StoryNode = {             // минимальный срез LoreEntity
  id: string; type: string; title: string; slug: string;
  sourcePath: string; href: string; status: "draft" | "published";
  extra: Record<string, string | undefined>;
};
export type StoryWarning = { kind: "dup-number" | "missing-season"; message: string; sourcePath: string };
export type StoryEpisode = { node: StoryNode; number: number | null; label: string; season: StorySeason | null };
export type StorySeason  = { node: StoryNode; number: number | null; label: string; episodes: StoryEpisode[] };
export type StoryOutline = { seasons: StorySeason[]; orphans: StoryEpisode[]; warnings: StoryWarning[] };

export function parseStoryNumber(value: string | undefined): number | null;
export function storyVisible(env: { dev: boolean; showStory?: string }): boolean;
export function buildStoryOutline(nodes: StoryNode[], resolve: (name: string) => StoryNode | undefined): StoryOutline;
export function episodeNeighbors(outline: StoryOutline, episodeId: string): { prev?: StoryEpisode; next?: StoryEpisode };
export function nextEpisodeNumber(season: StorySeason): number;
export function seasonFileName(number: number, title: string): string;
export function episodeFileName(seasonNumber: number, episodeNumber: number, title: string): string;
export function applyStoryVisibility<T extends { id: string; type: string }>(
  entities: T[], edges: { source: string; target: string }[], visible: boolean,
): { entities: T[]; edges: { source: string; target: string }[] };
```
`label` — это готовая подпись: «Сезон 1», «С1 Серия 3», «С1 Серия 2.5»; без номера «Сезон ?». Поля `extra`, которые читает модуль: `number`, `season` (ссылка вида `[[…]]`).

- [ ] **Шаг 1: Добавить vitest и конфиг.** Выполни `cd web && npm i -D vitest`, добавь скрипт `test` и `vitest.config.ts`.

- [ ] **Шаг 2: Написать падающие тесты** в `web/tests/story.test.ts`:
```ts
test("parseStoryNumber", () => {
  expect(parseStoryNumber("1")).toBe(1);
  expect(parseStoryNumber("02")).toBe(2);
  expect(parseStoryNumber("2.5")).toBe(2.5);
  expect(parseStoryNumber("2,5")).toBe(2.5);
  expect(parseStoryNumber("первая")).toBeNull();
  expect(parseStoryNumber(undefined)).toBeNull();
});
test("storyVisible", () => {
  expect(storyVisible({ dev: true })).toBe(true);
  expect(storyVisible({ dev: false })).toBe(false);
  expect(storyVisible({ dev: false, showStory: "1" })).toBe(true);
  expect(storyVisible({ dev: false, showStory: "true" })).toBe(true);
  expect(storyVisible({ dev: false, showStory: "0" })).toBe(false);
});
// фикстуры: helper node(type, title, sourcePath, extra)
test("seasons sorted by number, null last, ties by file name", ...);       // [2, null, 1, 1(«Б»), 1(«А»)] → 1А,1Б,2,null
test("episodes attach by сезон link incl. alias/label", ...);              // extra.season = "[[Сезон 1 — Тест|первый]]"
test("episode without сезон falls back to season in same folder", ...);    // 08_Seasons/Сезон 1 — Тест/С1 Серия 01 — А.md
test("episode in 08_Seasons root without сезон goes to orphans", ...);
test("missing-season warning when link does not resolve to a season", ...); // и серия тоже в orphans
test("dup-number warning for two episodes with same number in a season", ...);
test("fractional episode sorts between neighbours", ...);                  // 2, 2.5, 3
test("labels", ...);                                                       // «Сезон 1», «С1 Серия 2.5»
test("episodeNeighbors crosses season boundary", ...);                     // последняя серия С1 → next = первая серия С2
test("nextEpisodeNumber", ...);                                            // [] → 1; [1, 2.5] → 3
test("file names", () => {
  expect(seasonFileName(1, "Тест")).toBe("Сезон 1 — Тест");
  expect(episodeFileName(1, 2, "А")).toBe("С1 Серия 02 — А");
  expect(episodeFileName(1, 2.5, "А")).toBe("С1 Серия 02.5 — А");
  expect(episodeFileName(1, 12, "А")).toBe("С1 Серия 12 — А");
});
test("applyStoryVisibility hides season/episode and their edges", ...);   // visible=false → нет узлов season/episode и рёбер к ним; visible=true → без изменений
```

- [ ] **Шаг 3: Запустить тесты и убедиться, что они падают.** `cd web && npm test`. Ожидаемо: FAIL, модуль не найден.

- [ ] **Шаг 4: Реализовать `web/src/lib/story.ts`.** Ссылку в `сезон` чистить так: убрать `[[`, `]]` и всё после `|` и `#`, затем передать в `resolve`. Сезон засчитывается, только если найденный узел имеет `type === "season"`. Если поле пустое, взять сезон, чей `sourcePath` лежит в той же папке, что и серия. Равные номера сортировать по имени файла через `localeCompare(…, "ru")`.

- [ ] **Шаг 5: Запустить тесты, ожидаемо PASS.** `npm test`

- [ ] **Шаг 6: Коммит.**
```bash
git add web/package.json web/package-lock.json web/vitest.config.ts web/src/lib/story.ts web/tests/story.test.ts
git commit -m "Add story outline module with season/episode ordering"
```

---

### Task 2: Типы `season`/`episode` в парсере и видимость

**Файлы:**
- Изменить: `web/src/lib/lore.ts`: `ENTITY_TYPES`, `COLLECTIONS`, `TYPE_LABELS`, `extra`, мета-рёбра, финальная фильтрация и `resolve`.
- Создать: `web/src/lib/story-index.ts`
- Изменить: `web/astro.config.mjs`: добавить `/src/lib/story-index` в список модулей, которые сбрасываются при правке vault (рядом с `/src/lib/lore`).
- Изменить: `web/src/lib/admin/write-note.ts:7`: `TYPE_FOLDERS` получает `season: "08_Seasons"`, `episode: "08_Seasons"`, иначе не соберётся `Record<EntityType,…>`.
- Изменить: `web/src/pages/[collection]/index.astro`, `web/src/pages/[collection]/[slug].astro`: в `getStaticPaths` пропускать `seasons`/`episodes`. Их страницы делает задача 5.

**Интерфейсы:**
- Использует: из задачи 1 `storyVisible`, `applyStoryVisibility`, `buildStoryOutline`.
- Отдаёт:
  - `export function isStoryVisible(): boolean` в `lore.ts`. Реализация: `storyVisible({ dev: import.meta.env.DEV, showStory: process.env.PUBLIC_SHOW_STORY })`.
  - `export function getStoryOutline(): StoryOutline` в `story-index.ts`. Собирает оглавление из `getLore().entities` с `getLore().resolve`. Когда история скрыта, отдаёт пустое оглавление.
  - Новые ключи `extra`: `number` (`номер`), `season` (`сезон`), `hero` (`герой`), `epochs` (`эпохи`), `logline` (`логлайн`), `events` (`события`). Ключи `epoch`, `participants`, `eventPlace` (`место`) уже есть.
  - `resolve()` теперь возвращает только видимые сущности.

- [ ] **Шаг 1: Добавить типы, коллекции и подписи по глобальным ограничениям.** Новые поля положить в `extra` через существующий `pickFm`. Для массивов (`эпохи`, `события`) использовать ту же форму, что у `participants`.

- [ ] **Шаг 2: Добавить в список `metaNames` значения `season`, `hero`, `epochs`, `events`, `epoch`.** Так серия получает рёбра графа к сезону, герою, эпохам и событиям.

- [ ] **Шаг 3: Применить видимость в `buildIndex`.** После фильтра черновиков вызвать `applyStoryVisibility(entities, edges, isStoryVisible())`. Затем перестроить `resolve`, чтобы он искал только среди видимых id: скрытая цель → `undefined` → `WikiBody` выводит ссылку текстом. Из `incoming` скрытые сущности тоже убрать.

- [ ] **Шаг 4: Создать `story-index.ts` и поправить `getStaticPaths` двух страниц `[collection]`.**

- [ ] **Шаг 5: Проверить типы и сборку.** `cd web && npx tsc --noEmit -p . && npm run build`. Ожидаемо: ошибок типов нет, сборка проходит, в `dist/` нет папок `seasons/` и `episodes/` (заметок ещё нет, история скрыта).

- [ ] **Шаг 6: Коммит.** `git add web/src/lib/lore.ts web/src/lib/story-index.ts web/astro.config.mjs web/src/lib/admin/write-note.ts "web/src/pages/[collection]/index.astro" "web/src/pages/[collection]/[slug].astro"`; `git commit -m "Parse season and episode notes and hide story outside dev"`

---

### Task 3: Шаблоны, старые наброски и создание заметок

**Файлы:**
- Создать: `Universe War History/99_Templates/Season Template.md`, `Universe War History/99_Templates/Episode Template.md`. Содержимое брать дословно из спецификации, раздел 5.2: frontmatter и заголовки тела. Подписи без примеров.
- Перенести: все 22 `.md` из `Universe War History/08_Seasons/` (включая `Untitled.md`) в `Universe War History/08_Seasons/_Старые наброски/`, имена не менять. Перед переносом grep по vault: ссылок `[[<имя>` на эти файлы быть не должно. Если ссылка есть, остановись и сообщи.
- Изменить: `web/src/lib/admin/write-note.ts`: `resolveNotePath` и `renderNote` получают ветки `season` и `episode`.
- Тест: `web/tests/write-note.test.ts`

**Интерфейсы:**
- Использует: `seasonFileName`, `episodeFileName` (задача 1), `getLore().resolve` (задача 2).
- Отдаёт: `CreatePayload` для `season` с `fields: { number, title }` и для `episode` с `fields: { season: string /* имя файла сезона */, number, title }`. Имя заметки строится внутри, `payload.title` для этих типов игнорируется. Путь сезона: `08_Seasons/<seasonFileName>/<seasonFileName>.md`. Путь серии: папка её сезона, а если сезон не найден, то `08_Seasons/`.

- [ ] **Шаг 1: Написать падающие тесты.**
  - `renderNote({type:"season", fields:{number:1,title:"Тест"}})` содержит `type: season`, `status: draft`, `tags: [season]`, `номер: 1`, заголовки `## О сезоне`, `## Чем заканчивается`, `## Серии`.
  - `renderNote({type:"episode", fields:{season:"Сезон 1 — Тест", number:2.5, title:"А"}})` содержит `type: episode`, `сезон: "[[Сезон 1 — Тест]]"`, `номер: 2.5`, `участники: []`, `события: []`, заголовки `## Кратко`, `## Сцены`, `## Заметки автора`.
  - `resolveNotePath` для сезона заканчивается на `08_Seasons/Сезон 1 — Тест/Сезон 1 — Тест.md`.
- [ ] **Шаг 2: Запустить `npm test`, ожидаемо FAIL.**
- [ ] **Шаг 3: Реализовать ветки в `write-note.ts`, создать шаблоны, перенести старые файлы.** Перенос делай через `git mv`, если файлы отслеживаются, иначе через `mv`.
- [ ] **Шаг 4: Запустить `npm test` (PASS) и `npm run build` (PASS).** Старые наброски без `type` не появляются нигде.
- [ ] **Шаг 5: Коммит** шаблонов, переноса, `write-note.ts` и теста: `git commit -m "Add season and episode templates and archive old season drafts"`

---

### Task 4: Режим писателя «По рассказу»

**Файлы:**
- Изменить: `web/src/lib/admin/writer.ts`: `WriterChapter.kind` получает `"season" | "episode"`, `WriterIssue.kind` получает `"story"`. Добавить `writerStoryOutline()`.
- Изменить: `web/src/lib/admin/http.ts`: `GET /api/admin/writer?view=story` отдаёт `writerStoryOutline()`. `POST /api/admin/create` уже принимает любые `ENTITY_TYPES`, проверь, что `season` и `episode` проходят.
- Изменить: `web/src/pages/admin/writer.astro`: переключатель, кнопки, пустое состояние.
- Тест: `web/tests/writer-story.test.ts`

**Интерфейсы:**
- Использует: `getStoryOutline`, `nextEpisodeNumber`, `CreatePayload` для `season`/`episode` (задача 3).
- Отдаёт: `export function storyChapters(outline: StoryOutline): WriterChapter[]`. Это чистая функция: сезон → глава `kind:"season"`, `subtitle` = эпохи сезона. Серии → `children` с `kind:"episode"`, `title` = `${label} · ${title}`, `subtitle` = эпоха. Если есть `orphans`, в конце добавляется глава `id:"__no_season__"` с заголовком «Без сезона». `writerStoryOutline()` возвращает `{ chapters, issues, totals }` в той же форме, что `writerOutline()`. `issues` строится из `outline.warnings` (`kind:"story"`).

- [ ] **Шаг 1: Написать падающий тест `storyChapters`** на фикстуре из задачи 1: порядок глав, подписи `С1 Серия 2.5 · А`, глава «Без сезона» есть только при наличии сирот.
- [ ] **Шаг 2: Запустить `npm test`, ожидаемо FAIL.**
- [ ] **Шаг 3: Реализовать `storyChapters`, `writerStoryOutline` и ветку `view=story` в `http.ts`.**
- [ ] **Шаг 4: Запустить `npm test`, ожидаемо PASS.**
- [ ] **Шаг 5: Обновить UI `writer.astro`.**
  - Над деревом переключатель «По рассказу / По хронологии». По умолчанию «По хронологии», выбор запоминается в `localStorage` с try/catch.
  - В режиме «По рассказу» кнопка «+ Сезон» вверху. Она спрашивает название через поле ввода в панели, а не через `prompt()`, берёт номер = максимум + 1 (целое), шлёт `POST /api/admin/create` и открывает созданную заметку.
  - У каждого сезона кнопка «+ Серия» с номером из `nextEpisodeNumber`.
  - Предупреждения `story` показываются в существующем блоке проблем с подписью «Порядок рассказа».
  - Пустое состояние: «Сезонов пока нет» и кнопка «+ Сезон».
- [ ] **Шаг 6: Ручная проверка в `npm run dev`.** На `/admin/writer` переключись на «По рассказу», создай «Сезон 1 — Тест» и в нём две серии. Убедись, что файлы появились в `08_Seasons/Сезон 1 — Тест/` и что дерево обновилось. **Потом удали эти тестовые файлы**: это не канон.
- [ ] **Шаг 7: Коммит** (`writer.ts`, `http.ts`, `writer.astro`, тест): `git commit -m "Add story view with season and episode creation to writer mode"`

---

### Task 5: Раздел «История» на сайте

**Файлы:**
- Создать: `web/src/pages/seasons/index.astro`, `web/src/pages/seasons/[slug].astro`, `web/src/pages/episodes/[slug].astro`
- Создать: `web/src/components/StoryPlacement.astro`, блок «В рассказе».
- Изменить: `web/src/pages/[collection]/[slug].astro`: для `period` и `event` вставить `<StoryPlacement entity={entity} />`.
- Изменить: `web/src/components/Layout.astro:13-22`: пункт `{ href: sitePath("/seasons"), label: "История" }` после «Хронология», только если `isStoryVisible()`.

**Интерфейсы:**
- Использует: `getStoryOutline`, `episodeNeighbors`, `isStoryVisible`, `WikiBody`, `StoryChip`, `PortraitCarousel` и существующие классы темы.
- `getStaticPaths` новых страниц возвращают `[]`, если `!isStoryVisible()`. Индекс `/seasons/` тоже должен отсутствовать в продакшн-сборке со скрытой историей: в Astro статическая страница без `getStaticPaths` генерируется всегда, поэтому сделай индекс как `src/pages/seasons/[...index].astro` с `getStaticPaths` → `isStoryVisible() ? [{ params: { index: undefined } }] : []`.

- [ ] **Шаг 1: `/seasons/`.** Сезоны по порядку рассказа: подпись `label`, название, герой (ссылкой), логлайн, число серий, эпохи через `world-chip`, печать `wax-seal` для черновиков. Если сезонов нет: «История ещё пишется».
- [ ] **Шаг 2: `/seasons/<slug>/`.** Тело сезона через `WikiBody`, затем список серий: `label`, название, эпоха, первые строки «Кратко» (`excerpt`).
- [ ] **Шаг 3: `/episodes/<slug>/`.** Ссылка на сезон (или «Без сезона»), поля серии, тело через `WikiBody` (сцены уже идут заголовками `###`), участники с портретами, связанные события, навигация «← предыдущая / следующая →» из `episodeNeighbors`.
- [ ] **Шаг 4: `StoryPlacement`.** Находит серии, у которых `epoch` или `events` ссылаются на эту сущность, и выводит «В рассказе: С1 Серия 3 · Название» ссылками. Если история скрыта или совпадений нет, ничего не рендерит.
- [ ] **Шаг 5: Пункт навигации.**
- [ ] **Шаг 6: Ручная проверка.** В `npm run dev` с временным тестовым сезоном и двумя сериями (потом удалить) открой `/seasons/`, страницу сезона, обе серии и страницу эпохи, на которую ссылается серия. Проверь навигацию между сериями и ширину 375 px без горизонтальной прокрутки. После удаления заметок `/seasons/` показывает «История ещё пишется».
- [ ] **Шаг 7: Коммит:** `git commit -m "Add story section with season and episode pages"`

---

### Task 6: `lore.json`, проверка сборок и CLAUDE.md

**Файлы:**
- Изменить: `web/src/pages/lore.json.ts`: поле `story` верхнего уровня, только если `isStoryVisible()`.
- Изменить: `CLAUDE.md`: структура (`08_Seasons` теперь содержит сезоны и серии, `_Старые наброски`), таблица «Где что хранить», раздел «Сайт» (раздел «История» и флаг `PUBLIC_SHOW_STORY`), команда `npm test`, журнал изменений с датой.

**Интерфейсы:**
- Форма `story` в `lore.json`:
```json
"story": [{ "slug": "...", "title": "...", "number": 1, "label": "Сезон 1",
  "episodes": [{ "slug": "...", "title": "...", "number": 1, "label": "С1 Серия 1", "epoch": "Эпоха VI — …" }] }]
```
Серии без сезона в `story` не попадают, они остаются обычными записями в `entities`.

- [ ] **Шаг 1: Добавить `story` в `lore.json.ts`.**
- [ ] **Шаг 2: Проверить скрытую сборку.** Создай временный тестовый сезон с одной серией, затем: `cd web && npm run build`. Ожидаемо: нет `dist/seasons` и `dist/episodes`; `grep -c '"type": "season"' dist/lore.json` → 0; `grep -c '"story"' dist/lore.json` → 0; в `dist/index.html` нет «История» в навигации.
- [ ] **Шаг 3: Проверить открытую сборку.** `PUBLIC_SHOW_STORY=1 npm run build` (в Windows PowerShell: `$env:PUBLIC_SHOW_STORY=1; npm run build`). Ожидаемо: есть `dist/seasons/index.html`, страница серии, `"story"` в `lore.json`.
- [ ] **Шаг 4: Удалить временные тестовые заметки и пересобрать без флага.** `npm test && npm run build`, ожидаемо PASS.
- [ ] **Шаг 5: Обновить `CLAUDE.md`.**
- [ ] **Шаг 6: Коммит:** `git commit -m "Export story outline in lore.json and document story notes"`
