# Commands & Actions

У нас в игре есть командная строка, куда пользователь вводит команды. Команды бывают стандартные, то есть применимые почти везде и почти к любым объектам, такие как LOOK, EXAMIE, TAKE, PUT, GO, OPEN, CLOSE. Их логика это часть движка. Но поскольку у нас Adventure, то должны быть ещё и кастомные команды, применимые только в определённых ситуациях с определёнными комбинациями предметов. Иная уникальная команда может понадобится за всю игру лишь один раз, например "hack the server using a buffer overflow". А иногда надо в определённых ситуациях вмешаться в стандартные команды, переопределив LOOK чтобы в тёмной комнате ничего нельзя было рассмотреть.  Понято, что их логику надо как-то описывать, отсюда и прозошёл формат Authored commands.
НО поскольку старший каскад парсера это LLM, это даёт возможность не ограничиваться готовыми командами, а позволить LLM быть гейм-мастером, импровизируя и придумывая что-то новое там, где дизайнеры не предусмотрели. Это может сделать игру интересней и непредсказуемой. Да, приходится полагаться на промпт, но у LLM нет мотивации жульничать, если ей сказано, что нужно придерживаться реалистичности и стараться сделать игру интересней, она обычно этого и придерживается. Иногда может галлюционировать, но для этого там предусмотрены специальные механизмы проверки. Так появились Direct actions.

Также у нас есть NPC, которые в общем-то тоже Actor как и игрок, и по концепции должны обладать такими же (почти) возможностями. Ими тоже управляет LLM, пытаясь заставить достичь своих целей. И вот тут уже она может иногда жульничать, чтобы помочь NPC, или просто галлюционировать. Потому мы не дали им Direсt Actions, но дали все те разрешённые команды, которые предусмотрены для игрока. Во-первых, так безопансей, во-вторых, NPC всё равно не смогут оценить креативные выдумки гейм-мастера, который пытается сделать игру интересней (но заодно и менее предсказуемой).

Но мне кажется, что помимо команд, у NPC есть кое-какие прямые возможности, например они могут ходить в заданную точку, и использовать порталы (телепорты).

```mermaid
flowchart TD
    A["Parser / LLM"] --> C["Direct actions"]
    A --> D["Command ID"]
    B["NPC"] --> D

    C --> E["Собственные примитивы"]
    D --> F["ActorCommandExecutor"]

    E --> G["Game World"]
    F --> G

    style E fill:#302419,stroke:#bd804c,stroke-width:2px,color:#ffffff
```

В Scanline Engine существуют два способа описания нестандартного взаимодействия с игровым миром. Они представляют собой два разных подхода к игровому дизайну: заранее спроектированное поведение и динамическую интерпретацию намерений игрока.

|                      | Authored Command     | Direct World Action            |
| -------------------- | -------------------- | ------------------------------ |
| Кто составляет план  | Геймдизайнер         | LLM                            |
| Когда создаётся план | При разработке игры  | Во время игры                  |
| Где хранится         | Command Asset, JSON  | Runtime envelope               |
| Кто исполняет        | ActorCommandExecutor | Parser Core                    |
| Необходимость AI     | Нет                  | Да, для динамической генерации |
| Предсказуемость      | Высокая              | Зависит от решения LLM         |
| Доступность для NPC  | Да                   | Не напрямую через этот DSL     |

## **1. Authored Command**

Это фактически небольшой декларативный язык программирования игровых взаимодействий, позволяющий геймдизайнеру создавать механики без написания TypeScript.

Каждая команда может содержать:

- ID команды;
- варианты текстового вызова;
- аргументы и правила их разрешения;
- ограничения по сценам;
- последовательность исполнительных операций;
- сообщения об успехе и различных причинах отказа.

### **Пример: включение телевизора**

Это реально существующая команда [turn_tv_on.json](https://github.com/z-hunter/Quest/blob/main/public/text/system/commands/turn_tv_on.json?utm_source=chatgpt.com).

Игрок вводит:

`TURN ON TV`

Последовательность исполнения authored command

[Old fashioned television set with an aerial on top](https://images.openai.com/static-rsc-4/HyoDOoiv_1qRtlBWsnTBhyoW2_Ql8dB7Jc5mBxvkbWkX_7QfsP1ZC8k_Sj-ZwMFsIbl2An5CHXL5fR17tdBYqygwYhx4vZEX673dbtvN8XLnWL-mFtX76V3NnfsJV0hx9KwpdS5tsTQc5_cBz-bbnXNXQPw3nFfpyRkf3aCVWCM6Ge35zgoRSsFsO4MyDfl2?purpose=inline)

**Проверить наличие телевизора**

requireEntityAvailable

[Practical 1980s Rediffusion TV remote control | Electro Props Hire](https://images.openai.com/static-rsc-4/lXJiIhu87BDBHW9n2a3o7yWZ2eYO7qxEadMzlLykSLsh0ks4cX6XY0x-de5wIp8FqYSVQfRhV4AG7RKSdJdztzi4nWNuqe5LYB6X5YaLf7U-8O9zW-gjkYR6G7v9kQ3NNXVY1MfCv6k6OJyrc7T71UpmtTmlgNxRQzVTCaaib5Y?purpose=inline)

**Проверить доступность пульта**

requireEntityAvailable

[Piles/Batteries AAA](https://images.openai.com/static-rsc-4/dn1H9kWhFwlxFgOS4tcZep-NI-tcs9WccjEz-MpVso5JWZLs3fpvaq6a4iQ-6edTshkXW3o--B2wtXY0yHkbQtqwt7eU13xucM_KwoZ8Qheeda7EEh9o_vgnLUkEIQI-XtX6ci4job_lCw4O-Qk4lLo0yIIYR_fGXgNETJByte8?purpose=inline)

**Проверить наличие батареек в пульте**

requireContainedGroupEntity

**Проверить заряд батареек**

requireNumericState: charge_percent > 0

[Step Back in Time with a Vintage 1980s Television Set | Nostalgic Living Room Setup](https://images.openai.com/static-rsc-4/9z4xTppSWa1f1oDp71Zipsg-ZPlwiDg6aJUHfr2cbrRrnRb3DXJy-mMYRMDYKMj13koxzyANNcrxghhG9Z5Axpe6JmwwQsMm-c0_0sxM_HwXic4yf4iPpjbocqAm9x0_mQ39Msz_X-4ob-A6DKymITmMHZu1mvL-u8VDGMW3zcM?purpose=inline)

**Включить телевизор**

setEntityState: power = on

*The TV clicks on.*

Если любая проверка не проходит, выполнение плана прекращается и игрок получает соответствующее сообщение.

Например, при разряженных батарейках:

> The TV does not respond to the remote. It looks like the batteries are dead.

Важно, что все эти правила определены в JSON, а не в коде телевизора или Parser.

### **Все доступные операции Authored Command**

В текущем `ParserCommandActionSpec` определено 17 типов операций.

| Операция                      | Назначение                                       |
| ----------------------------- | ------------------------------------------------ |
| `resolveArgumentEntity`       | Разрешить аргумент команды в конкретный объект   |
| `ensureHeldEntity`            | Проверить наличие предмета у Actor или взять его |
| `removeInventoryEntity`       | Удалить предмет из инвентаря                     |
| `actorUseOn`                  | Использовать один предмет на другом              |
| `requireEntityAvailable`      | Проверить доступность объекта                    |
| `requireAnyEntityAvailable`   | Проверить доступность хотя бы одного из объектов |
| `requireContainedGroupEntity` | Найти объект заданной группы внутри контейнера   |
| `requireNumericState`         | Проверить числовое состояние объекта             |
| `requireState`                | Проверить состояние объекта                      |
| `requireSceneState`           | Проверить состояние сцены                        |
| `setEntityState`              | Изменить состояние объекта                       |
| `setSceneState`               | Изменить состояние сцены                         |
| `setGroupDisabled`            | Включить или отключить группу объектов           |
| `goToSceneById`               | Переместить Actor в другую сцену                 |
| `runScript`                   | Запустить скрипт                                 |
| `stopScript`                  | Остановить скрипт                                |
| `runStandardAction`           | Выполнить стандартное действие движка            |
| `showText`                    | Сформировать текстовое сообщение                 |

Всего 18 операций, включая `showText`.

Источник: [parserTypes.ts](https://github.com/z-hunter/Quest/blob/main/src/mechanics/parserTypes.ts?utm_source=chatgpt.com).

### **Переменные внутри плана**

DSL поддерживает простые локальные переменные. Например:

```
{
  "type": "requireEntityAvailable",
  "entityId": "tv_rc",
  "scopes": ["held", "reachable"],
  "saveAs": "remote"
}
```

Найденный объект сохраняется как `remote`. Следующая операция может использовать его:

```
{
  "type": "requireContainedGroupEntity",
  "containerRef": "remote",
  "groupId": "#aaa",
  "saveAs": "batteries"
}
```

Это позволяет строить достаточно универсальные цепочки действий.

### **Переопределение стандартной механики**

Особенно интересная возможность Authored Commands — `override`.

В проекте уже существует [команда осмотра стола](https://github.com/z-hunter/Quest/blob/main/public/text/system/commands/test_room_examine_Desk_all.json?utm_source=chatgpt.com), которая переопределяет стандартный EXAMINE.

```
{
  "override": {
    "action": "examine",
    "targetId": "Desk",
    "allRelations": true
  },
  "plan": [
    {
      "type": "requireSceneState",
      "stateId": "Light",
      "operator": "eq",
      "value": true,
      "missingMessageId": "dark"
    },
    {
      "type": "runStandardAction"
    }
  ]
}
```

Получается:

Таким образом, можно не только создавать новые команды, но и модифицировать поведение стандартных действий без вмешательства в ядро движка.

## **2. Direct World Action**

Это механизм, позволяющий LLM выступать в роли Game Master, самостоятельно составляя план взаимодействия с миром, даже если соответствующая команда не была заранее создана геймдизайнером.

LLM получает контекст, содержащий объекты, их состояния, пространственные отношения, доступные действия и authored commands.

Затем она возвращает JSON-план, который проходит валидацию и исполняется Parser Core.

### **Доступные прямые операции**

В [LlmCascade.ts](https://github.com/z-hunter/Quest/blob/main/src/mechanics/LlmCascade.ts?utm_source=chatgpt.com) явно выделены шесть Direct World Actions:

| Операция                    | Назначение                                          |
| --------------------------- | --------------------------------------------------- |
| `requireEntityAvailable`    | Проверить доступность объекта                       |
| `requireAnyEntityAvailable` | Проверить доступность одного из нескольких объектов |
| `setEntityState`            | Изменить State объекта                              |
| `setGroupDisabled`          | Изменить доступность группы объектов                |
| `runScript`                 | Запустить зарегистрированный скрипт                 |
| `stopScript`                | Остановить скрипт                                   |

Кроме этого, LLM доступны ещё 16 операций Parser:

| Категория         | Операции                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------- |
| Наблюдение        | `lookScene`, `lookTarget`, `lookRelationTarget`, `examineTarget`, `examineRelationTarget` |
| Манипуляция       | `takeTarget`, `giveTarget`, `putTarget`, `openTarget`, `closeTarget`                      |
| Перемещение       | `goToTarget`                                                                              |
| Инвентарь         | `showInventory`                                                                           |
| Память            | `setSceneParserNote`, `setEntityParserNote`                                               |
| Нарратив          | `showText`                                                                                |
| Авторские команды | `runCustomCommand`                                                                        |

Всего LLM может использовать 22 типа операций.

### **Пример: управление устройством**

Предположим, что в квартире Майлза есть настольная лампа с компонентом State `power`, но отдельной команды для её включения геймдизайнер не предусмотрел.

Игрок вводит:

`SWITCH ON THE DESK LAMP`

LLM может сформировать такой план:

```
{
  "kind": "plan",
  "actions": [
    {
      "type": "requireEntityAvailable",
      "entityId": "desk_lamp",
      "scopes": ["reachable"]
    },
    {
      "type": "setEntityState",
      "entityId": "desk_lamp",
      "stateId": "power",
      "value": "on"
    },
    {
      "type": "showText",
      "message": "The desk lamp flickers to life."
    }
  ]
}
```

Это гипотетический пример на базе существующего API.

Если на изменение `power` подписан скрипт через `state:power`, то `StateEventSystem` автоматически запустит его. LLM даже не обязательно знать, как реализовано освещение.

### **Пример: составное действие**

Игрок вводит:

`TURN OFF THE TV AND PUT THE REMOTE ON THE TABLE`

LLM может скомбинировать authored command и стандартную операцию:

```
{
  "kind": "plan",
  "actions": [
    {
      "type": "runCustomCommand",
      "commandId": "turn_tv_off"
    },
    {
      "type": "putTarget",
      "item": "remote control",
      "target": "table",
      "relation": "on"
    }
  ]
}
```

Именно возможность комбинирования существующих команд и примитивов делает эту систему особенно интересной.

## **3. Возможные сценарии использования**

| Игровая ситуация                                    | Предпочтительный механизм |
| --------------------------------------------------- | ------------------------- |
| Включить телевизор с проверкой батареек             | Authored                  |
| Ввести код на панели сигнализации                   | Authored                  |
| Использовать ключ для конкретного замка             | Authored                  |
| Запустить сюжетное событие                          | Authored                  |
| Запретить осмотр в темноте                          | Authored Override         |
| Включить простое устройство без специальной команды | Direct                    |
| Интерпретировать нестандартную формулировку         | Direct или вызов Authored |
| Выполнить комбинацию нескольких действий            | Direct                    |
| Импровизировать реакцию игрового мира               | Direct                    |
| Разговор или атмосферный комментарий                | `final_response`          |

## **4. Существенная архитектурная проблема**

При изучении этих систем обнаружился риск, который я считаю даже более важным, чем дублирование кода.

Вернёмся к телевизору.

**Authored Command**

Телевизор виден?

Пульт доступен?

Батарейки установлены?

Батарейки заряжены?

setEntityState

**Direct World Action**

Решение LLM

setEntityState

В обоих случаях потенциально получаем TV.power = on

В текущем коде `executeSetEntityState()` проверяет существование объекта, наличие State и соответствие типа значения. Но этот метод самостоятельно не проверяет наличие пульта и батареек.

Более того, `StateEventSystem` также ничего не знает об этих условиях.

Следовательно, LLM потенциально может обойти игровую механику, просто установив нужное значение State.

Системный промпт рекомендует использовать authored commands, когда они подходят, однако промпт — это не гарантированное ограничение runtime.

Это подтверждённая возможность на уровне статического анализа, хотя конкретный сценарий обхода я не воспроизводил в игре.

## **5. Моё мнение о двух системах**

**Преимущества Authored Commands:**

- Детерминированность и тестируемость игровых механик.
- Контроль геймдизайнера над головоломками.
- Возможность использования игроком и NPC без LLM.

**Недостатки:** необходимость предварительного авторинга, ограниченность предусмотренными сценариями и потенциальное разрастание количества Command Assets.

**Преимущества Direct World Actions:**

- Эмерджентность игрового процесса.
- Поддержка непредусмотренных взаимодействий.
- Возможность динамической композиции действий.

**Недостатки:** непредсказуемость, потенциальный обход игровых правил и зависимость от качества контекста LLM.

Я бы однозначно сохранил обе системы. Их сочетание — одна из наиболее интересных особенностей Scanline Engine.

Но я бы рассмотрел следующий принцип:

> Authored Command определяет правила взаимодействия, а Direct World Action позволяет импровизировать в пределах этих правил.

Пока же Authored Command в некоторых случаях определяет правила, которые Direct World Action может проигнорировать.

Поэтому при завершении рефакторинга общего Executor нам стоит решить не только проблему дублирования методов, но и вопрос **границ полномочий Game Master**.

**Уверенность высокая.** Основания: исходники [ActorCommandExecutor](https://github.com/z-hunter/Quest/blob/main/src/mechanics/ActorCommandExecutor.ts?utm_source=chatgpt.com), [Parser](https://github.com/z-hunter/Quest/blob/main/src/mechanics/Parser.ts?utm_source=chatgpt.com), [StateEventSystem](https://github.com/z-hunter/Quest/blob/main/src/systems/StateEventSystem.ts?utm_source=chatgpt.com) и [системный промпт LLM](https://github.com/z-hunter/Quest/blob/main/public/text/system/parser-llm-system.md?utm_source=chatgpt.com).
