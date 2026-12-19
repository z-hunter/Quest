# Наследование свойств от папки к детям

## Суть
Папка может задавать значения свойств (blur, opacity, layer, scale, и т.д.), которые распространяются на детей. Это editor-only механизм — влияет только на работу в редакторе, в рантайм значения уже "запечены" в объектах.

## Модель данных

### Folder
```ts
defaults: Record<string, any>  // { blur: 5, opacity: 0.8, ... }
```
- Хранит только те свойства, которые пользователь явно задал на папке
- Сериализуется в JSON сцены
- При отсутствии — пустой объект `{}`

### SceneObject (каждый ребёнок)
```ts
inheritedProps: Set<string>  // Set { "blur", "opacity" }
```
- Содержит имена свойств, значения которых были применены из папки
- Сериализуется как массив строк: `"inheritedProps": ["blur", "opacity"]`
- При отсутствии — пустой Set

## Поведение

### Изменение свойства на папке
1. Папка задаёт/меняет `defaults.blur = 5`
2. Находим всех детей (по `folder === folderId`)
3. Для каждого ребёнка:
   - Если `blur` уже в `inheritedProps` — обновляем значение
   - Если `blur` нет в `inheritedProps` — тоже применяем и добавляем в `inheritedProps`
4. Исключение: если ребёнок ранее руками переопределил это свойство (blur убран из `inheritedProps`) — не трогаем

### Ручное изменение свойства на ребёнке
1. Пользователь меняет `blur` на конкретном объекте через PropertiesPanel
2. `blur` удаляется из `inheritedProps` этого объекта
3. Дальнейшие изменения `blur` на папке этот объект не затрагивают

### Перетаскивание объекта в папку
- Ничего не меняется — все текущие значения объекта считаются "своими"
- `inheritedProps` не пополняется
- Defaults папки не применяются автоматически

### Вытаскивание объекта из папки
- `inheritedProps` очищается полностью
- Значения остаются как есть (то что было применено — остаётся)

### Удаление default с папки
1. Папка убирает `blur` из `defaults`
2. Дети у которых `blur` в `inheritedProps` — сбрасываются к дефолтному значению Entity (например `blur: 0`)
3. `blur` удаляется из `inheritedProps` этих детей

## UI

### PropertiesPanel — папка выбрана
- Отображаются все свойства Entity (blur, opacity, scale, layer, color, visible, disabled, blendMode, и т.д.)
- Заголовок секции: "Default Properties" или "Children Defaults"
- Незаданные свойства отображаются как пустые/placeholder
- При изменении — значение записывается в `Folder.defaults` и применяется к детям

### PropertiesPanel — ребёнок выбран
- Свойства с наследованным значением (есть в `inheritedProps`) визуально отличаются:
  - Другой цвет текста/фона (например, приглушённый или с оттенком)
  - Кнопка "reset" (×) для сброса к значению папки (возвращает в `inheritedProps`)
- При ручном изменении — свойство становится "своим", визуальное отличие убирается

## Сериализация

### Folder в JSON
```json
{
  "name": "Background Objects",
  "type": "Folder",
  "folderId": "f_abc123",
  "defaults": {
    "blur": 5,
    "opacity": 0.8
  }
}
```

### SceneObject в JSON
```json
{
  "name": "Tree",
  "type": "Static",
  "blur": 5,
  "opacity": 0.8,
  "inheritedProps": ["blur", "opacity"]
}
```

## Затронутые файлы

| Файл | Изменения |
|------|-----------|
| `src/entities/Folder.ts` | Добавить `defaults: Record<string, any>`, сериализация |
| `src/entities/SceneObject.ts` | Добавить `inheritedProps: Set<string>`, сериализация (как массив строк) |
| `src/components/editor/PropertiesPanel.tsx` | UI defaults на папке, индикация inherited на детях, кнопка reset, снятие inherited при ручном редактировании |
| `src/components/editor/HierarchyPanel.tsx` | Очистка `inheritedProps` при вытаскивании из папки |
| `src/editor.css` | Стили для inherited-свойств (цвет, кнопка reset) |

## Порядок реализации

1. Модель данных: `Folder.defaults`, `SceneObject.inheritedProps`, сериализация
2. Логика распространения: функция `applyFolderDefaults(folder, scene)` — вызывается при изменении defaults
3. Логика снятия: в PropertiesPanel при onChange — удалять из `inheritedProps`
4. UI папки: секция "Children Defaults" с полными свойствами Entity
5. UI ребёнка: визуальная индикация + кнопка reset
6. Очистка при drag-out

## Открытые вопросы

- Нужна ли кнопка "Apply defaults to all children" (принудительно, даже к переопределённым)?
- Нужна ли кнопка "Reset child to folder defaults" (сбросить все переопределения)?
- Как быть с вложенными папками (если будут поддержаны в будущем) — каскадное наследование?
