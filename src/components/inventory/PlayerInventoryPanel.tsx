import React from 'react';
import type { Game } from '../../core/Game';
import { COMMAND_KNOWLEDGE_INVENTORY_SCOPE } from '../../mechanics/CommandKnowledge';
import { InventoryEntityCanvas } from './InventoryEntityCanvas';

type PlayerInventoryPanelProps = {
  game: Game;
};

const readSlots = (game: Game) => {
  const preview = game.getInventoryPreviewEntity();
  return game.inventory
    .filter((entity) => !entity.disabled)
    .map((item) => {
      const resolvedTitle = game.textAssets.getResolvedObjectField(item, 'title')?.trim() || null;
      return {
        item,
        name: item.name,
        isActive: preview === item,
        resolvedTitle,
        title: resolvedTitle || item.name,
        description:
          game.textAssets.getResolvedObjectField(item, 'description') ||
          (typeof item.description === 'string' ? item.description : null),
      };
    });
};

type Slots = ReturnType<typeof readSlots>;

export const PlayerInventoryPanel: React.FC<PlayerInventoryPanelProps> = ({ game }) => {
  const [slots, setSlots] = React.useState(() => readSlots(game));
  const lastSlots = React.useRef(slots);
  const [arrivingItems, setArrivingItems] = React.useState<Record<string, number>>({});
  const arrivalTokenRef = React.useRef(0);
  const arrivalTimeoutsRef = React.useRef<number[]>([]);

  const syncInventoryArrivals = React.useCallback((previous: Slots, next: Slots) => {
    const known = new Set(previous.map((slot) => slot.name));
    const newItems = next.map((slot) => slot.name).filter((name) => !known.has(name));

    if (newItems.length === 0) return;

    const nextTokens = newItems.reduce<Record<string, number>>((tokens, name) => {
      arrivalTokenRef.current += 1;
      tokens[name] = arrivalTokenRef.current;
      return tokens;
    }, {});

    setArrivingItems((items) => ({ ...items, ...nextTokens }));

    Object.entries(nextTokens).forEach(([name, token]) => {
      const timeoutId = window.setTimeout(() => {
        setArrivingItems((items) => {
          if (items[name] !== token) return items;
          const { [name]: _removed, ...remainingItems } = items;
          return remainingItems;
        });
      }, 640);
      arrivalTimeoutsRef.current.push(timeoutId);
    });
  }, []);

  React.useEffect(() => {
    const refresh = () => {
      const previous = lastSlots.current;
      const next = readSlots(game);
      if (
        previous.length === next.length &&
        next.every(
          (slot, i) =>
            slot.item === previous[i].item &&
            slot.name === previous[i].name &&
            slot.isActive === previous[i].isActive &&
            slot.resolvedTitle === previous[i].resolvedTitle &&
            slot.title === previous[i].title &&
            slot.description === previous[i].description
        )
      ) {
        return;
      }
      lastSlots.current = next;
      setSlots(next);
      syncInventoryArrivals(previous, next);
    };
    const unsubscribe = game.subscribeInventoryUi(refresh);
    refresh();

    // Silent mutations must reach the preview overlay too. Avoid resolving text on idle ticks.
    const intervalId = window.setInterval(() => {
      const previous = lastSlots.current;
      const preview = game.getInventoryPreviewEntity();
      const items = game.inventory.filter((item) => !item.disabled);
      if (
        items.length !== previous.length ||
        items.some(
          (item, i) =>
            item !== previous[i].item ||
            item.name !== previous[i].name ||
            (item === preview) !== previous[i].isActive
        )
      ) {
        game.inventoryManager.notifyInventoryUiChange();
      }
    }, 500);

    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
    };
  }, [game, syncInventoryArrivals]);

  React.useEffect(() => {
    for (const { item, resolvedTitle } of slots) {
      if (resolvedTitle) {
        game.commandKnowledge.registerDisclosedObject(
          COMMAND_KNOWLEDGE_INVENTORY_SCOPE,
          item.name,
          resolvedTitle
        );
      }
    }
  }, [game, slots]);

  React.useEffect(() => {
    return () => {
      arrivalTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
      arrivalTimeoutsRef.current = [];
    };
  }, []);

  if (slots.length === 0) return null;

  return (
    <aside className="player-inventory-panel">
      <div className="player-inventory-grid">
        {slots.map(({ item, name, title, description, resolvedTitle, isActive }) => {
          const isArriving = arrivingItems[name] !== undefined;
          return (
            <button
              key={name}
              type="button"
              className={`player-inventory-slot${isActive ? ' is-active' : ''}${
                isArriving ? ' is-arriving' : ''
              }`}
              onClick={(event) => {
                if (event.button === 0 && event.ctrlKey && game.commandAutocompletionEnabled) {
                  if (resolvedTitle) {
                    game.insertCommandTitleFromClick(
                      resolvedTitle,
                      item.name,
                      COMMAND_KNOWLEDGE_INVENTORY_SCOPE
                    );
                  }
                  return;
                }
                game.openInventoryPreview(item, null);
                if (description && description.trim()) {
                  game.log(description);
                }
              }}
              title={title}
            >
              <InventoryEntityCanvas entity={item} size={60} />
            </button>
          );
        })}
      </div>
    </aside>
  );
};
