import { useEffect, useState, type FormEvent } from 'react';
import { Check, Power } from 'lucide-react';
import type {
  DesktopSettings,
  DesktopSettingsUpdateResult,
  DesktopStatusSnapshot,
  UpdateStatusSnapshot,
} from '../types/desktop';
import { DesktopUpdateSection } from './DesktopUpdateSection';

const DEFAULT_SHORTCUT_ACCELERATOR = 'CommandOrControl+Shift+Space';

interface DesktopSettingsSectionProps {
  desktopState: DesktopStatusSnapshot;
  modalOpen: boolean;
  onUpdateDesktopSettings: (
    patch: Partial<DesktopSettings>
  ) => Promise<DesktopSettingsUpdateResult | null>;
  onQuitDesktopApp: () => void;
  updateStatus?: UpdateStatusSnapshot | null;
  onCheckForUpdates?: () => void;
  onDownloadUpdate?: () => void;
  onInstallUpdate?: () => void;
  onDismissUpdate?: () => void;
}

interface ToggleRowProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

function ToggleRow({
  id,
  title,
  description,
  checked,
  disabled = false,
  onToggle,
}: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p id={id} className="text-[13.5px] font-medium text-[var(--audio-ink)]">
          {title}
        </p>
        <p className="text-[12px] text-[var(--audio-ink-muted)]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        disabled={disabled}
        aria-checked={checked}
        aria-labelledby={id}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border audio-panel-transition disabled:opacity-45 disabled:cursor-not-allowed ${
          checked
            ? 'bg-[var(--audio-ink)] border-[var(--audio-ink)]'
            : 'bg-[var(--audio-surface-subtle)] border-[var(--audio-border-strong)]/70'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
            checked
              ? 'translate-x-[22px] bg-[var(--audio-surface)]'
              : 'translate-x-[3px] bg-[var(--audio-ink-muted)]'
          }`}
        />
      </button>
    </div>
  );
}

export function DesktopSettingsSection({
  desktopState,
  modalOpen,
  onUpdateDesktopSettings,
  onQuitDesktopApp,
  updateStatus,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onDismissUpdate,
}: DesktopSettingsSectionProps) {
  const { settings, shortcutStatus, credentialStorageMode, notificationsSupported, startupSupported } =
    desktopState;
  const resolvedUpdateStatus = updateStatus ?? desktopState.updateStatus;
  const [shortcutInput, setShortcutInput] = useState(shortcutStatus.displayLabel);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    setShortcutInput(shortcutStatus.displayLabel);
  }, [shortcutStatus.displayLabel, modalOpen]);

  useEffect(() => {
    if (!modalOpen) {
      setFeedback(null);
      setBusy(false);
    }
  }, [modalOpen]);

  async function applyShortcut(rawValue: string) {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setFeedback({
        kind: 'error',
        message: 'Enter a shortcut such as Ctrl + Shift + Space.',
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const result = await onUpdateDesktopSettings({ globalShortcut: trimmed });
      if (!result) {
        return;
      }
      if (!result.ok) {
        setFeedback({
          kind: 'error',
          message: result.error ?? 'Could not register that global shortcut.',
        });
        return;
      }
      setShortcutInput(result.shortcutStatus.displayLabel);
      setFeedback({
        kind: 'success',
        message: `Global shortcut updated to ${result.shortcutStatus.displayLabel}.`,
      });
    } finally {
      setBusy(false);
    }
  }

  function handleShortcutSubmit(event: FormEvent) {
    event.preventDefault();
    void applyShortcut(shortcutInput);
  }

  return (
    <section className="space-y-4">
      <h3 className="text-[12px] font-medium text-[var(--audio-ink-muted)] pb-2 border-b border-[var(--audio-border)]/70">
        Windows desktop
      </h3>

      <form onSubmit={handleShortcutSubmit} className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <label
              htmlFor="audio-desktop-shortcut"
              className="text-[13.5px] font-medium text-[var(--audio-ink)] block"
            >
              Global shortcut
            </label>
            <p className="text-[12px] text-[var(--audio-ink-muted)]">
              Show or hide AUDIO from any app and focus the question box.
            </p>
          </div>
          <span
            className={`text-[11.5px] whitespace-nowrap ${
              shortcutStatus.registered
                ? 'text-[var(--audio-accent)] font-medium'
                : 'text-[var(--audio-ink-muted)]'
            }`}
          >
            {shortcutStatus.registered ? 'Active' : 'Unavailable'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="audio-desktop-shortcut"
            type="text"
            value={shortcutInput}
            onChange={(event) => setShortcutInput(event.target.value)}
            placeholder="Ctrl + Shift + Space"
            className="audio-mono flex-1 min-w-0 px-3 py-2 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] focus:border-[var(--audio-border-strong)] focus:outline-none text-[12.5px] text-[var(--audio-ink)]"
          />
          <button
            type="submit"
            disabled={busy || !shortcutInput.trim()}
            className="px-4 py-2 rounded-md bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[12.5px] font-medium hover:opacity-85 disabled:opacity-45 disabled:cursor-not-allowed audio-panel-transition whitespace-nowrap shrink-0"
          >
            {busy ? 'Applying…' : 'Apply'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void applyShortcut(DEFAULT_SHORTCUT_ACCELERATOR)}
            className="px-3 py-2 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] text-[12px] text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:border-[var(--audio-border-strong)] disabled:opacity-45 audio-panel-transition whitespace-nowrap shrink-0"
          >
            Default
          </button>
        </div>

        {(feedback || shortcutStatus.error) && (
          <div
            role="status"
            className={`flex items-start gap-2 text-[12px] leading-relaxed ${
              feedback?.kind === 'success'
                ? 'text-[var(--audio-accent)]'
                : 'text-[var(--audio-ink)]'
            }`}
          >
            {feedback?.kind === 'success' && (
              <Check size={14} strokeWidth={1.8} className="shrink-0 mt-0.5" />
            )}
            <span>{feedback?.message ?? shortcutStatus.error}</span>
          </div>
        )}
      </form>

      <ToggleRow
        id="audio-desktop-always-on-top"
        title="Always on top"
        description="Keep the floating AUDIO window above other desktop windows."
        checked={settings.alwaysOnTop}
        onToggle={() => void onUpdateDesktopSettings({ alwaysOnTop: !settings.alwaysOnTop })}
      />

      <ToggleRow
        id="audio-desktop-tray-close"
        title="Minimize to system tray on close"
        description="Keep AUDIO running quietly in the background when you close the window."
        checked={settings.minimizeToTrayOnClose}
        onToggle={() =>
          void onUpdateDesktopSettings({
            minimizeToTrayOnClose: !settings.minimizeToTrayOnClose,
          })
        }
      />

      <ToggleRow
        id="audio-desktop-taskbar"
        title="Show in taskbar while compact"
        description="Turn off to keep the compact floating window solely in the system tray."
        checked={settings.showInTaskbarWhenCompact}
        onToggle={() =>
          void onUpdateDesktopSettings({
            showInTaskbarWhenCompact: !settings.showInTaskbarWhenCompact,
          })
        }
      />

      <ToggleRow
        id="audio-desktop-startup"
        title="Launch on Windows startup"
        description={
          startupSupported
            ? 'Start AUDIO quietly in the system tray when you sign in. Off by default.'
            : 'Startup registration is only active on Windows and macOS.'
        }
        checked={settings.launchOnStartup}
        disabled={!startupSupported}
        onToggle={() =>
          void onUpdateDesktopSettings({ launchOnStartup: !settings.launchOnStartup })
        }
      />

      <ToggleRow
        id="audio-desktop-notifications"
        title="Background notifications"
        description={
          notificationsSupported
            ? 'Notify when an AI response completes while AUDIO is hidden or unfocused.'
            : 'Native notifications are unavailable on this system.'
        }
        checked={settings.notificationsEnabled}
        disabled={!notificationsSupported}
        onToggle={() =>
          void onUpdateDesktopSettings({
            notificationsEnabled: !settings.notificationsEnabled,
          })
        }
      />

      {resolvedUpdateStatus &&
        onCheckForUpdates &&
        onDownloadUpdate &&
        onInstallUpdate &&
        onDismissUpdate && (
          <DesktopUpdateSection
            updateStatus={resolvedUpdateStatus}
            onCheckForUpdates={onCheckForUpdates}
            onDownloadUpdate={onDownloadUpdate}
            onInstallUpdate={onInstallUpdate}
            onDismissUpdate={onDismissUpdate}
          />
        )}

      <div className="pt-2 border-t border-[var(--audio-border)]/70 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11.5px] text-[var(--audio-ink-muted)] leading-relaxed">
          Credential storage:{' '}
          <span className="text-[var(--audio-ink-secondary)] font-medium">
            {credentialStorageMode === 'os-encrypted'
              ? 'OS-encrypted local vault (never in renderer storage)'
              : 'Server session memory (OS encryption unavailable)'}
          </span>
        </p>

        <button
          type="button"
          onClick={onQuitDesktopApp}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] text-[12px] font-medium text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:border-[var(--audio-border-strong)] audio-panel-transition whitespace-nowrap shrink-0"
        >
          <Power size={13} strokeWidth={1.6} />
          <span>Quit AUDIO</span>
        </button>
      </div>
    </section>
  );
}
