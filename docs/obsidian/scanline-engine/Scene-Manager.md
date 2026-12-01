---
type: scene-subsystem
---

# SceneManager: lifecycle, loading и transfer

Файл: `src/scene/SceneManager.ts`.

## Жизненный цикл

`SceneManager` регистрирует scenes, `switchTo(sceneId, activator?)` меняет current scene, `update(deltaTime)` и `render(ctx)` делегируют текущей сцене. `instantiateScene()` превращает JSON data в runtime Scene graph; `ensureSceneLoaded()` загружает отсутствующую сцену.

При первой игровой активации SceneManager синхронно выполняет optional `scene.scripts`: у стартовой сцены новой игры сначала однократно `gameStart`, затем `firstEnter`; для других сцен — `firstEnter` при первом входе игрока. Реестр скриптов сообщает успех boolean-результатом. Успешные запуски отмечаются в отдельном gameplay progress. Ошибка `gameStart` не приводит к повторному запуску; неудачный `firstEnter` повторяется при следующем игровом входе игрока в эту сцену. Открытие сцены в редакторе lifecycle не запускает; при переходе из редактора в игру действует обычная логика игровой активации. Эта lifecycle-точка не вызывается preload, NPC или восстановлением из save. Progress живёт отдельно от scene/cache snapshots, чтобы выгрузка и повторная загрузка сцены не запускала first-enter повторно.

## Actor transfer

`transferActorToScene(actor, targetSceneId, options?)` переносит live Actor без cloning, включая owned descendants и inventory relations. Detach/attach обходят destructive `Scene.removeEntity` semantics; target Entry задаёт actor placement, layer/parallax/direction. После activation dispatch’ится scene-load state event.

## Cache

Manager оценивает graph weight и texture bytes, строит device memory profile, pin’ит current scene и evict’ит cached scenes при лимитах. Ключевые методы: `cacheScene`, `touchScene`, `evictScenesIfNeeded`, `getSceneCacheStats`, `estimateSceneGraphWeight`.

## Scene JSON path

`SceneManager` владеет mapping scene id/path и instantiation; отдельного `SceneLoader.ts` в текущем `src/scene` нет. Реальные fixtures лежат в `public/scenes/*.json`.

Связанные: [[Scene-Core]], [[Data-Formats-and-Assets]], [[Data-Flows]].
