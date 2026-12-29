import React, { useState, useEffect } from 'react';
import { Game } from '../core/Game';
import { getGameDesignResolution } from '../core/Resolution';
import { getPromptScreenY } from '../core/Input';
import type { CommandCompletionCandidate } from '../mechanics/CommandCompletion';
import { useEditorStore } from '../store/editorStore';
import { ConsoleOverlay } from './ConsoleOverlay';
import { InventoryEntityCanvas } from './inventory/InventoryEntityCanvas';

type FileBrowserComponent = typeof import('./FileBrowser').FileBrowser;
type FileBrowserProps = React.ComponentProps<FileBrowserComponent>;

interface UIOverlayProps {
  game: Game | null;
}

interface CommandCompletionPanelProps {
  game: Game;
  inputRef: React.RefObject<HTMLInputElement | null>;
  revision: number;
  direction: 'forward' | 'reverse' | null;
}

const completionGap = 8;
const emptyCompletionCandidates: CommandCompletionCandidate[] = [];

const CommandCompletionPanel: React.FC<CommandCompletionPanelProps> = ({
  game,
  inputRef,
  revision,
  direction,
}) => {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const previousRows = React.useRef<HTMLButtonElement[]>([]);
  const previousFooter = React.useRef(false);
  const [layout, setLayout] = useState<{ visible: boolean; width: number; fontSize: number }>({
    visible: false,
    width: 0,
    fontSize: 0,
  });
  const [, setClickRevision] = useState(0);
  const [liveRefreshRevision, setLiveRefreshRevision] = useState(0);
  const completions = game.commandAutocompletionEnabled ? game.getCommandCompletions() : null;
  const candidates = completions?.candidates ?? emptyCompletionCandidates;
  const candidateSignature = candidates
    .map((candidate) => `${candidate.kind}:${candidate.text}`)
    .join('\n');
  const count = candidates.length;
  const footer = completions?.footer === true;
  const rows = [...candidates].reverse();
  const activeRow = count - (footer ? 2 : 1);

  React.useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const { width, height } = getGameDesignResolution();
    const style = window.getComputedStyle(inputRef.current!);
    const viewportHeight =
      Number.parseFloat(style.getPropertyValue('--game-viewport-height')) ||
      (height * layout.fontSize) / 7;
    const viewportTop = Number.parseFloat(style.getPropertyValue('--game-viewport-top')) || 0;
    const lineHeight = (viewportHeight * 10) / height;
    panel.style.lineHeight = `${lineHeight}px`;
    let frame = 0;
    let previousMargin = Number.NaN;
    const align = () => {
      const crt = game.settings.screenProfile.crt;
      const naturalY = getPromptScreenY(game, 5 / width, 1 - 7 / height);
      const spaceBelow = window.innerHeight - viewportTop - naturalY * viewportHeight;
      game.commandPromptInset =
        !crt.crtEmulation && footer && spaceBelow < lineHeight * 1.5 ? 10 : 0;
      const y = game.commandPromptInset
        ? getPromptScreenY(game, 5 / width, 1 - (7 + game.commandPromptInset) / height)
        : naturalY;
      const margin = (1 - y) * viewportHeight - lineHeight / 2;
      if (margin !== previousMargin) {
        const offset = margin < 0 ? `- ${-margin}px` : `+ ${margin}px`;
        panel.style.bottom = `calc(100vh - var(--game-viewport-top, 0px) - var(--game-viewport-height, 0px) ${offset})`;
        previousMargin = margin;
      }
      if (crt.crtEmulation && crt.breathing > 0 && game.virtualScreen) {
        frame = window.requestAnimationFrame(align);
      }
    };
    align();
    return () => {
      window.cancelAnimationFrame(frame);
      game.commandPromptInset = 0;
    };
  }, [game, inputRef, layout, liveRefreshRevision, candidateSignature, footer]);

  React.useLayoutEffect(() => {
    const panel = panelRef.current;
    const previous = previousRows.current;
    const hadFooter = previousFooter.current;
    previousFooter.current = footer;
    const buttons = panel
      ? Array.from(panel.querySelectorAll<HTMLButtonElement>('.command-completion-candidate'))
      : [];
    previousRows.current = buttons;
    if (
      !panel ||
      !direction ||
      buttons.length < 2 ||
      previous.length !== buttons.length ||
      previous.some((button) => !buttons.includes(button)) ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const reverse = direction === 'reverse';
    const outgoing = previous[reverse ? 0 : previous.length - 1];
    const height = buttons[0].getBoundingClientRect().height;
    const rowOffset = Number(hadFooter) - Number(footer);
    const animations: Animation[] = [];
    const animate = (element: HTMLElement, frames: Keyframe[]) => {
      if (element.animate)
        animations.push(element.animate(frames, { duration: 160, easing: 'ease-out' }));
    };
    const clip = document.createElement('div');
    if (!hadFooter || reverse) {
      clip.setAttribute('aria-hidden', 'true');
      Object.assign(clip.style, {
        position: 'absolute',
        left: '0',
        right: `-${completionGap}px`,
        top: `${height * ((reverse ? 0 : count - 1) + rowOffset)}px`,
        overflow: 'hidden',
        pointerEvents: 'none',
      });
      const ghost = outgoing.cloneNode(true) as HTMLButtonElement;
      ghost.tabIndex = -1;
      ghost.className = 'command-completion-outgoing';
      ghost.style.color = reverse ? '#888' : '#bbb';
      clip.appendChild(ghost);
      panel.appendChild(clip);
      animate(ghost, [
        { transform: 'translateX(0)' },
        { transform: 'translateX(100%)', offset: 0.55 },
        { transform: 'translateX(100%)' },
      ]);
    }
    for (const [index, button] of buttons.entries()) {
      if (button === outgoing) {
        animate(button, [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }]);
      } else {
        const distance = (previous.indexOf(button) - index + rowOffset) * height;
        animate(button, [
          { transform: `translateY(${distance}px)` },
          { transform: 'translateY(0)' },
        ]);
      }
    }
    const removeGhost = () => clip.remove();
    if (animations.length) animations[0].onfinish = removeGhost;
    else removeGhost();
    return () => {
      animations.forEach((animation) => animation.cancel());
      removeGhost();
    };
  }, [revision, direction, candidateSignature, layout.visible, footer, count]);

  useEffect(() => {
    const measure = () => {
      const input = inputRef.current;
      if (!input || input.ownerDocument.activeElement !== input || count === 0) {
        setLayout((current) => (current.visible ? { ...current, visible: false } : current));
        return;
      }

      const style = window.getComputedStyle(input);
      const viewportLeft = Number.parseFloat(style.getPropertyValue('--game-viewport-left')) || 0;
      const viewportWidth = Number.parseFloat(style.getPropertyValue('--game-viewport-width')) || 0;
      const designWidth = getGameDesignResolution().width;
      const designScale = viewportWidth > 0 ? viewportWidth / designWidth : 1;
      const freeWidth = viewportLeft - completionGap;
      const fontSize = Math.max(7, 7 * designScale);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (context) context.font = `${fontSize}px monospace`;
      const minimumContentWidth = context?.measureText('LOOK').width ?? fontSize * 2.5;
      const longest = candidates.reduce((max, candidate) => {
        const width =
          context?.measureText(candidate.text).width ?? candidate.text.length * fontSize * 0.62;
        return Math.max(max, width);
      }, 0);
      const desiredWidth = Math.min(
        280 * designScale,
        Math.max(minimumContentWidth + 16, longest + 16)
      );
      const visible = freeWidth >= minimumContentWidth + 8;
      const next = { visible, width: Math.max(0, Math.min(desiredWidth, freeWidth)), fontSize };
      setLayout((current) =>
        current.visible === next.visible &&
        current.width === next.width &&
        current.fontSize === next.fontSize
          ? current
          : next
      );
    };

    measure();
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    const input = inputRef.current;
    if (input?.parentElement?.parentElement) observer?.observe(input.parentElement.parentElement);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [candidates, candidateSignature, inputRef, revision, count]);

  // Scene scripts can change visibility without producing input or console events.
  // Recheck only while an active completion panel has candidates; this updates this
  // small component without rerendering UIOverlay or the application tree.
  useEffect(() => {
    const input = inputRef.current;
    if (!layout.visible || !input || input.ownerDocument.activeElement !== input || count === 0)
      return;
    const timer = window.setInterval(() => {
      setLiveRefreshRevision((current) => current + 1);
    }, 500);
    return () => window.clearInterval(timer);
  }, [candidateSignature, inputRef, layout.visible, count]);

  if (!layout.visible || candidates.length === 0) return null;

  const applyCandidate = (candidate: CommandCompletionCandidate) => {
    const applied = game.applyCommandCompletionCandidate(candidate);
    if (applied) game.focusCommandInput();
    setClickRevision((current) => current + 1);
  };

  return (
    <div
      className="command-completion-panel"
      ref={panelRef}
      data-testid="command-completion-panel"
      data-refresh-revision={liveRefreshRevision}
      aria-label="Command completions"
      style={{
        position: 'fixed',
        right: `calc(100vw - var(--game-viewport-left, 0px) + ${completionGap}px)`,
        width: `${layout.width}px`,
        translate: footer ? '0 1lh' : undefined,
        boxSizing: 'border-box',
        padding: 0,
        background: 'rgba(0, 0, 0, 0.82)',
        color: '#888',
        fontFamily: 'monospace',
        fontSize: `${layout.fontSize}px`,
        pointerEvents: 'auto',
        zIndex: 1100,
      }}
    >
      {rows.map((candidate, index) => (
        <button
          key={`${candidate.kind}:${candidate.text}`}
          type="button"
          className="command-completion-candidate"
          data-completion-kind={candidate.kind}
          aria-current={index === activeRow ? 'true' : undefined}
          data-completion-footer={footer && index === count - 1 ? 'true' : undefined}
          title={candidate.text}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => applyCandidate(candidate)}
          style={{
            display: 'block',
            width: '100%',
            border: 0,
            padding: '0 5px',
            textAlign: 'left',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: index === activeRow ? '#bbb' : 'inherit',
            background: 'transparent',
            font: 'inherit',
            cursor: 'pointer',
          }}
        >
          {candidate.text}
        </button>
      ))}
    </div>
  );
};

export const UIOverlay: React.FC<UIOverlayProps> = ({ game }) => {
  const [message, setMessage] = useState<{ id: number; text: string } | null>(null);
  const [FileBrowser, setFileBrowserComponent] = useState<FileBrowserComponent | null>(null);
  const [fileBrowserProps, setFileBrowserProps] = useState<FileBrowserProps | null>(null);
  const [choiceDialog, setChoiceDialog] = useState<{
    title: string;
    message: string;
    options: Array<{ id: string; label: string; variant?: 'primary' | 'danger' | 'neutral' }>;
    onResolve: (choiceId: string | null) => void;
  } | null>(null);

  // Console History State
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const suppressCommandFocusUntilRef = React.useRef(0);

  // Editor Store State
  const editorEnabled = useEditorStore((state) => state.enabled || state.spriteEditorEnabled);

  // Console State for Input Unlocking
  const [isConsoleOpen, setIsConsoleOpen] = useState(false);
  const [isConsoleModal, setIsConsoleModal] = useState(false);
  const parserInputRef = React.useRef<HTMLInputElement | null>(null);
  const [completionRevision, setCompletionRevision] = useState(0);
  const [completionDirection, setCompletionDirection] = useState<'forward' | 'reverse' | null>(
    null
  );

  const refreshCompletions = React.useCallback(() => {
    setCompletionDirection(null);
    setCompletionRevision((revision) => revision + 1);
  }, []);

  useEffect(() => {
    if (game) {
      // Bind Game callbacks to React state
      game.onMessage = (text) => setMessage({ id: Date.now(), text });

      game.onRequestChoiceDialog = (title, dialogMessage, options, onResolve) => {
        setChoiceDialog({ title, message: dialogMessage, options, onResolve });
      };
    }
  }, [game]);

  useEffect(() => {
    if (!game) return;
    let activeDialog: FileBrowserProps | null = null;
    game.onRequestFileBrowser = (mode, directory, onConfirm, extension, title, onCancel) => {
      // Replacing a pending Save As dialog would leave its caller waiting forever.
      if (activeDialog) {
        onCancel?.();
        return;
      }
      activeDialog = {
        mode,
        directory,
        extension,
        title,
        onConfirm(filename) {
          activeDialog = null;
          setFileBrowserProps(null);
          onConfirm(filename);
        },
        onCancel() {
          activeDialog = null;
          setFileBrowserProps(null);
          onCancel?.();
        },
      };
      setFileBrowserProps(activeDialog);
    };
    return () => {
      game.onRequestFileBrowser = null;
      activeDialog?.onCancel();
    };
  }, [game]);

  useEffect(() => {
    if (!fileBrowserProps || FileBrowser) return;
    let cancelled = false;
    import('./FileBrowser').then(
      (module) => {
        if (!cancelled) setFileBrowserComponent(() => module.FileBrowser);
      },
      (error) => {
        if (cancelled) return;
        console.error('Could not load file browser:', error);
        fileBrowserProps.onCancel();
        game?.showNotification('Could not open the file browser. Please try again.');
      }
    );
    return () => {
      cancelled = true;
    };
  }, [fileBrowserProps, FileBrowser, game]);

  useEffect(() => {
    if (!game) return;
    game.setCommandInput(parserInputRef.current);
    return () => game.setCommandInput(null);
  }, [game]);

  useEffect(() => {
    if (!game) return;
    const previous = game.onSceneChange;
    const handleSceneChange = (sceneName: string) => {
      previous?.(sceneName);
      game.invalidateCommandCompletionSession();
      refreshCompletions();
    };
    game.onSceneChange = handleSceneChange;
    return () => {
      if (game.onSceneChange === handleSceneChange) game.onSceneChange = previous;
    };
  }, [game, refreshCompletions]);

  // Separate effect for console subscription to handle cleanup properly
  useEffect(() => {
    if (game && game.console) {
      const unsubscribe = game.console.subscribe(() => {
        setIsConsoleOpen(game.console.isOpen);
        setIsConsoleModal(game.console.isClosedModal);
        if (game.console.isClosedModal) game.invalidateCommandCompletionSession();
        refreshCompletions();
      });
      return unsubscribe;
    }
  }, [game, refreshCompletions]);

  useEffect(() => {
    if (game && (fileBrowserProps || choiceDialog || isConsoleModal || editorEnabled)) {
      game.invalidateCommandCompletionSession();
    }
  }, [game, fileBrowserProps, choiceDialog, isConsoleModal, editorEnabled]);

  const subscribeInventory = React.useCallback(
    (onChange: () => void) => game?.subscribeInventoryUi(onChange) ?? (() => {}),
    [game]
  );
  const previewEntity = React.useSyncExternalStore(
    subscribeInventory,
    () => game?.getInventoryPreviewEntity() ?? null
  );

  useEffect(() => {
    if (!game) return;
    if (editorEnabled || isConsoleOpen || isConsoleModal) return;

    const timer = window.setTimeout(() => {
      const input = parserInputRef.current;
      if (!input || input.disabled) return;
      input.focus();
      const len = input.value.length;
      input.setSelectionRange(len, len);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [game, editorEnabled, isConsoleOpen, isConsoleModal, previewEntity?.name]);

  useEffect(() => {
    if (!game) return;
    const input = parserInputRef.current;
    if (!input) return;

    const shouldLockCommandFocus = () => {
      return (
        !input.disabled &&
        !fileBrowserProps &&
        !choiceDialog &&
        !isConsoleModal &&
        (!editorEnabled || isConsoleOpen)
      );
    };

    const isConsoleLogSelectionTarget = (target: EventTarget | null) => {
      return target instanceof Element && !!target.closest('.console-scroll');
    };

    const restoreCommandFocus = () => {
      if (Date.now() < suppressCommandFocusUntilRef.current) return;
      if (!shouldLockCommandFocus()) return;
      const alreadyFocused = document.activeElement === input;
      const selectionStart = input.selectionStart ?? input.value.length;
      const selectionEnd = input.selectionEnd ?? selectionStart;
      input.focus({ preventScroll: true });
      input.setSelectionRange(selectionStart, alreadyFocused ? selectionEnd : selectionStart);
    };

    const scheduleRestoreCommandFocus = (event?: Event) => {
      if (isConsoleLogSelectionTarget(event?.target || null)) {
        suppressCommandFocusUntilRef.current = Date.now() + 1000;
        return;
      }
      window.setTimeout(restoreCommandFocus, 0);
    };

    window.addEventListener('pointerdown', scheduleRestoreCommandFocus, true);
    window.addEventListener('focusin', scheduleRestoreCommandFocus, true);
    input.addEventListener('blur', scheduleRestoreCommandFocus);

    restoreCommandFocus();

    return () => {
      window.removeEventListener('pointerdown', scheduleRestoreCommandFocus, true);
      window.removeEventListener('focusin', scheduleRestoreCommandFocus, true);
      input.removeEventListener('blur', scheduleRestoreCommandFocus);
    };
  }, [game, editorEnabled, isConsoleOpen, isConsoleModal, fileBrowserProps, choiceDialog]);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => {
        setMessage(null);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const handleChoiceResolve = React.useCallback((choiceId: string | null) => {
    setChoiceDialog((currentDialog) => {
      if (currentDialog) {
        currentDialog.onResolve(choiceId);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!choiceDialog) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleChoiceResolve(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [choiceDialog, handleChoiceResolve]);

  const continueConsoleModalFirst = React.useCallback(() => {
    return game?.console.continueClosedModal() || false;
  }, [game]);

  const moveCommandInputCaret = React.useCallback(
    (input: HTMLInputElement, delta: -1 | 1) => {
      const caret = input.selectionStart ?? input.value.length;
      const nextCaret = Math.max(0, Math.min(input.value.length, caret + delta));
      input.setSelectionRange(nextCaret, nextCaret);
      game?.revealCommandCursor();
      setHistoryIndex(-1);
    },
    [game]
  );

  const keepCommandInputFocused = React.useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      game?.focusCommandInput();
    },
    [game]
  );

  return (
    <>
      <div id="ui-layer" style={{ pointerEvents: 'none' }}>
        <div id="command-line" style={{ border: 'none', background: 'transparent' }}>
          <input
            type="text"
            id="parser-input"
            ref={parserInputRef}
            autoComplete="off"
            autoFocus={!isConsoleModal && (!editorEnabled || isConsoleOpen)}
            disabled={isConsoleModal || (editorEnabled && !isConsoleOpen)}
            onKeyDown={(e) => {
              if (game && !game.commandAutocompletionEnabled) {
                game.invalidateCommandCompletionSession();
              }
              const completionInputActive =
                game?.commandAutocompletionEnabled &&
                !fileBrowserProps &&
                !choiceDialog &&
                !isConsoleModal &&
                (!editorEnabled || isConsoleOpen) &&
                document.activeElement === e.currentTarget;

              if (e.code === 'Backquote') game?.invalidateCommandCompletionSession();

              if (e.code === 'Backquote' && game?.console.isClosedModal) {
                e.preventDefault();
                game.invalidateCommandCompletionSession();
                game.console.toggle();
                return;
              }

              if (game?.console.continueClosedModal()) {
                e.preventDefault();
                return;
              }

              if (
                e.key === 'Escape' &&
                completionInputActive &&
                game?.restoreCommandCompletionSession()
              ) {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                setHistoryIndex(-1);
                refreshCompletions();
                return;
              }

              if (
                e.key === 'Tab' &&
                completionInputActive &&
                !e.ctrlKey &&
                !e.metaKey &&
                !e.altKey
              ) {
                if (game?.cycleCommandCompletion(e.shiftKey)) {
                  e.preventDefault();
                  e.stopPropagation();
                  e.nativeEvent.stopImmediatePropagation();
                  setHistoryIndex(-1);
                  setCompletionDirection(e.shiftKey ? 'reverse' : 'forward');
                  setCompletionRevision((revision) => revision + 1);
                  return;
                }
              } else if (game && !completionInputActive) {
                game.invalidateCommandCompletionSession();
              }

              if (
                e.key === 'Enter' ||
                e.key === 'Home' ||
                e.key === 'End' ||
                e.key === 'ArrowLeft' ||
                e.key === 'ArrowRight' ||
                e.key === 'ArrowUp' ||
                e.key === 'ArrowDown' ||
                e.key === 'Backspace' ||
                e.key === 'Delete' ||
                ((e.ctrlKey || e.metaKey) &&
                  (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y'))
              ) {
                game?.invalidateCommandCompletionSession();
              }

              // Layer 2: React Event Fallback (fires if Global Capture misses or bubbles up)

              // Enter: Parse Command
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                const val = e.currentTarget.value.trim(); // Keep case for now, parser handles upper?
                // GDD: "Input command... displayed in buffer... then sent to parser"

                if (val && game) {
                  const firstWord = val.split(/\s+/)[0] || '';

                  if (firstWord.startsWith('#')) {
                    game.console.processCommand(val);
                  } else {
                    void game.submitGameplayInput(val);
                  }

                  e.currentTarget.value = '';
                  setHistoryIndex(-1); // Reset history index on submit
                }
              }

              if (!(e.ctrlKey || e.metaKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
                e.preventDefault();
                return;
              }

              if (e.key === 'Home' || e.key === 'End') {
                game?.revealCommandCursor();
              }

              if (!e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault();
              }

              // History Navigation: Ctrl + Up/Down
              if (game && (e.ctrlKey || e.metaKey)) {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  moveCommandInputCaret(e.currentTarget, e.key === 'ArrowLeft' ? -1 : 1);
                  return;
                }

                if (e.key === 'ArrowUp') {
                  const history = game.console.history;
                  if (history.length === 0) return;
                  e.preventDefault();
                  // Go back/older
                  // If we are at -1 (new/empty), go to last item (length-1)
                  // If we are at 0 (oldest), stay there? or cycle?
                  // Let's standard terminal behavior: Up = Older

                  let newIndex = historyIndex;
                  if (newIndex === -1) {
                    newIndex = history.length - 1;
                  } else {
                    newIndex = Math.max(0, newIndex - 1);
                  }
                  setHistoryIndex(newIndex);
                  e.currentTarget.value = history[newIndex];
                  e.currentTarget.setSelectionRange(
                    history[newIndex].length,
                    history[newIndex].length
                  );
                  game.revealCommandCursor();
                }

                if (e.key === 'ArrowDown') {
                  const history = game.console.history;
                  if (history.length === 0) return;
                  e.preventDefault();
                  // Go forward/newer
                  // If we are at length-1 (newest), go to -1 (empty)

                  let newIndex = historyIndex;
                  if (newIndex === -1) {
                    // Already at new line, do nothing
                  } else {
                    if (newIndex === history.length - 1) {
                      newIndex = -1;
                      e.currentTarget.value = '';
                      e.currentTarget.setSelectionRange(0, 0);
                    } else {
                      newIndex = Math.min(history.length - 1, newIndex + 1);
                      e.currentTarget.value = history[newIndex];
                      e.currentTarget.setSelectionRange(
                        history[newIndex].length,
                        history[newIndex].length
                      );
                    }
                    game.revealCommandCursor();
                  }
                  setHistoryIndex(newIndex);
                }
              }

              // Ctrl + Backspace: Clear Input
              if ((e.ctrlKey || e.metaKey) && e.key === 'Backspace') {
                e.preventDefault();
                e.currentTarget.value = '';
                setHistoryIndex(-1);
              }
            }}
            onInput={() => {
              game?.invalidateCommandCompletionSession();
              setHistoryIndex(-1);
              refreshCompletions();
            }}
            onSelect={() => {
              if (game?.getCommandCompletionSelection() == null) refreshCompletions();
            }}
            style={{
              opacity: 0,
              position: 'absolute',
              bottom: 0,
              left: 0,
              width: '1px',
              height: '1px',
              pointerEvents: 'none',
              zIndex: 9999,
            }}
          />
        </div>
      </div>

      {game && !editorEnabled && !isConsoleModal && !fileBrowserProps && !choiceDialog && (
        <CommandCompletionPanel
          game={game}
          inputRef={parserInputRef}
          revision={completionRevision}
          direction={completionDirection}
        />
      )}

      {/* Notification Toast - Keeping for non-game/system messages if any */}
      {message && (
        <div key={message.id} className="notification-toast">
          {message.text}
        </div>
      )}

      {choiceDialog && (
        <div className="editor-choice-dialog-backdrop" style={{ pointerEvents: 'auto' }}>
          <div className="editor-choice-dialog">
            <div className="editor-choice-dialog-title">{choiceDialog.title}</div>
            <div className="editor-choice-dialog-message">{choiceDialog.message}</div>
            <div className="editor-choice-dialog-actions">
              {choiceDialog.options.map((option) => (
                <button
                  key={option.id}
                  className={`e-btn editor-choice-btn editor-choice-btn-${option.variant || 'neutral'}`}
                  onClick={() => handleChoiceResolve(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Virtual Console Overlay (High Res, Open State) */}
      {game && <ConsoleOverlay game={game} />}

      {game && !editorEnabled && previewEntity && (
        <div
          className="inventory-preview-overlay"
          style={{ pointerEvents: 'auto' }}
          onMouseDown={keepCommandInputFocused}
          onClick={() => {
            if (continueConsoleModalFirst()) return;
            game.closeInventoryPreview();
          }}
        >
          <div
            className="inventory-preview-card"
            onMouseDown={keepCommandInputFocused}
            onClick={(e) => {
              e.stopPropagation();
              continueConsoleModalFirst();
            }}
          >
            <InventoryEntityCanvas entity={previewEntity} size={320} />
          </div>
        </div>
      )}

      {/* File Browser Modal */}
      {fileBrowserProps && (
        <div
          style={{
            pointerEvents: 'auto',
            zIndex: 5000,
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
          }}
        >
          {FileBrowser ? (
            <FileBrowser {...fileBrowserProps} />
          ) : (
            <div className="file-browser-modal" aria-hidden="true" />
          )}
        </div>
      )}

      {/* NEW REACT EDITOR UI */}
      {/* Sprite Editor is now part of App layout */}

      {editorEnabled && <div className="editor-overlay">{/* Panels are now in App.tsx */}</div>}
    </>
  );
};
