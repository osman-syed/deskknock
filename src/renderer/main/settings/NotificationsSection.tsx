import type { Draft, SetDraft } from './draft';

function Switch(props: { label: string; hint: string; on: boolean; onToggle(): void }): JSX.Element {
  return (
    <div className="dk-s-tog">
      <div>{props.label}<small>{props.hint}</small></div>
      <button
        className="dk-s-sw" role="switch" aria-checked={props.on} aria-label={props.label} title={props.hint}
        onClick={props.onToggle}
      />
    </div>
  );
}

/** Chime (= !muted), Pause knocks, and Start with my computer (only when the system autostart entry exists). */
export function NotificationsSection(props: { draft: Draft; set: SetDraft; autostartAvailable: boolean }): JSX.Element {
  const { draft, set } = props;
  return (
    <div className="dk-s-card" style={{ padding: '4px 14px' }}>
      <Switch label="Chime when someone knocks" hint="A short sound with each knock" on={draft.chime} onToggle={() => set({ chime: !draft.chime })} />
      <Switch label="Pause knocks" hint={'Teammates see "Paused" and can\'t knock'} on={draft.paused} onToggle={() => set({ paused: !draft.paused })} />
      {props.autostartAvailable && (
        <Switch label="Start with my computer" hint="DeskKnock waits in the tray" on={draft.autostart} onToggle={() => set({ autostart: !draft.autostart })} />
      )}
    </div>
  );
}
