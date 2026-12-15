import { useInsertionEffect } from 'react';

/** Settings panel look (approved mockup settings-v2). Injected once per document, like the floor CSS. */
export const SETTINGS_CSS = `
.dk-s-dim { position: fixed; inset: 0; z-index: 50; background: #1d223055; backdrop-filter: blur(2px); display: grid; place-items: center; padding: 20px; }
.dk-s-sheet { width: 780px; max-width: 100%; height: 540px; max-height: 100%; background: #fff; border-radius: 18px; box-shadow: 0 30px 80px #0005;
  display: flex; overflow: hidden; color: #1d2230; font-family: "Ubuntu Sans", Ubuntu, system-ui, sans-serif; outline: none; }
.dk-s-sheet *, .dk-s-sheet *::before, .dk-s-sheet *::after { box-sizing: border-box; }
.dk-s-sheet button, .dk-s-sheet input, .dk-s-sheet select, .dk-s-sheet textarea { font-family: inherit; color: inherit; }
.dk-s-sheet :focus-visible { outline: 2px solid #e8743b; outline-offset: 2px; }

/* nav */
.dk-s-nav { width: 200px; flex: none; background: #f7f8fa; border-right: 1px solid #eceef2; padding: 18px 12px; display: flex; flex-direction: column; gap: 3px; }
.dk-s-nav h2 { font-size: 15px; margin: 0 8px 12px; }
.dk-s-nav button { display: flex; align-items: center; gap: 9px; padding: 8px 10px; border-radius: 9px; font-size: 13.5px; color: #4a5160;
  background: none; border: 0; cursor: pointer; text-align: left; }
.dk-s-nav button:hover { background: #eef0f3; }
.dk-s-nav button[aria-current=page] { background: #fff; color: #1d2230; font-weight: 600; box-shadow: 0 1px 3px #0000000f; }
.dk-s-bad { width: 7px; height: 7px; border-radius: 50%; background: #e5484d; margin-left: auto; }
.dk-s-ver { margin-top: auto; font-size: 11px; color: #a0a6b1; padding: 0 10px; }

/* main column */
.dk-s-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.dk-s-head { display: flex; align-items: center; justify-content: space-between; padding: 18px 22px 6px; }
.dk-s-head h3 { font-size: 17px; margin: 0; }
.dk-s-x { width: 30px; height: 30px; border-radius: 9px; background: #f4f5f7; border: 0; display: grid; place-items: center; color: #666; cursor: pointer; padding: 0; }
.dk-s-x:hover { background: #eef0f3; }
.dk-s-body { flex: 1; overflow: auto; padding: 6px 22px 16px; }
.dk-s-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 22px; border-top: 1px solid #eceef2; }
.dk-s-btn { border: 0; border-radius: 10px; padding: 8px 16px; font-weight: 600; font-size: 13px; cursor: pointer; }
.dk-s-ghost { background: #f4f5f7; color: #4a5160; }
.dk-s-ghost:hover { background: #eef0f3; }
.dk-s-dark { background: #1d2230; color: #fff !important; }
.dk-s-dark:hover:not(:disabled) { background: #e8743b; }
.dk-s-btn:disabled { opacity: .45; cursor: default; }

/* fields */
.dk-s-card { border: 1px solid #eceef2; border-radius: 14px; padding: 14px; margin-top: 12px; }
.dk-s-lbl { font-size: 12px; color: #8a909c; margin-bottom: 6px; display: block; }
.dk-s-hint { font-size: 12px; color: #8a909c; margin-top: 6px; display: block; }
.dk-s-err { color: #c0262b; }
.dk-s-sheet input:not([type]), .dk-s-sheet input[type=text], .dk-s-sheet select, .dk-s-sheet textarea { font-size: 13.5px;
  border: 1px solid #e1e4e9; border-radius: 10px; padding: 8px 11px; background: #fff; width: 100%; }
.dk-s-sheet input:focus, .dk-s-sheet select:focus, .dk-s-sheet textarea:focus { border-color: #e8743b; box-shadow: 0 0 0 3px #e8743b26; outline: none; }
.dk-s-sheet textarea { resize: vertical; }

/* profile */
.dk-s-me { display: flex; gap: 16px; align-items: center; }
.dk-s-stage { width: 120px; height: 120px; border-radius: 14px; position: relative; overflow: hidden; flex: none; }
.dk-s-stage .dk-s-sky { position: absolute; inset: 0; }
.dk-s-stage svg { position: absolute; left: 0; right: 0; bottom: 18px; height: 34px; width: 100%; opacity: .55; }
.dk-s-stage::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 18px; background: linear-gradient(180deg, #d9c3a5, #c8ad8a); }
.dk-s-stage .dk-s-fig { position: absolute; left: 0; bottom: 6px; width: 120px; height: 120px; z-index: 1; }
.dk-s-picks { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
.dk-s-pk { width: 40px; height: 40px; border-radius: 50%; overflow: hidden; padding: 0; border: 0; cursor: pointer; background: #e9eef7;
  box-shadow: 0 0 0 2px #fff, 0 0 0 3px #e1e4e9; }
.dk-s-pk:hover { box-shadow: 0 0 0 2px #fff, 0 0 0 3px #e8743b; }
.dk-s-pk[aria-pressed=true] { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #1d2230; }
.dk-s-pk img { width: 100%; height: 100%; display: block; object-fit: cover; object-position: top; }
.dk-s-more { font-size: 12.5px; font-weight: 600; margin-top: 8px; display: inline-block; background: none; border: 0; padding: 0; cursor: pointer; }
.dk-s-more:hover { color: #e8743b; }
.dk-s-stat { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.dk-s-stat button { border: 1px solid #e6e8ec; border-radius: 12px; padding: 10px; font-size: 13px; display: flex; align-items: center; gap: 7px;
  cursor: pointer; background: #fff; text-align: left; }
.dk-s-stat button::before { content: ""; flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--c); }
.dk-s-stat button:hover { border-color: #c9ced6; }
.dk-s-stat button[aria-checked=true] { border-color: #1d2230; box-shadow: 0 0 0 1px #1d2230; }
.dk-s-until { display: flex; gap: 8px; margin-top: 10px; align-items: center; font-size: 12.5px; color: #8a909c; }
.dk-s-until select { width: auto !important; }
.dk-s-until select:disabled { opacity: .5; }

/* switches */
.dk-s-tog { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid #f0f1f4; font-size: 13.5px; }
.dk-s-tog:last-child { border: 0; }
.dk-s-tog small { display: block; color: #8a909c; font-size: 12px; }
.dk-s-sw { width: 38px; height: 22px; border-radius: 999px; background: #dfe2e7; position: relative; flex: none; border: 0; padding: 0; cursor: pointer; transition: background .15s; }
.dk-s-sw::after { content: ""; position: absolute; left: 3px; top: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left .15s; }
.dk-s-sw[aria-checked=true] { background: #1d2230; }
.dk-s-sw[aria-checked=true]::after { left: 19px; }
.dk-s-relay { font-size: 12px; display: block; }

/* messages */
.dk-s-pin { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #8a909c; padding: 6px 4px; }
.dk-s-pin b { color: #1d2230; }
.dk-s-msg { border: 1px solid #eceef2; border-radius: 14px; padding: 10px; margin-top: 10px; display: flex; gap: 8px; align-items: flex-start; }
.dk-s-ord { display: flex; flex-direction: column; gap: 2px; }
.dk-s-icon { width: 24px; height: 24px; border: 0; border-radius: 7px; background: none; color: #a0a6b1; cursor: pointer; padding: 0; font-size: 12px; }
.dk-s-icon:hover:not(:disabled) { background: #f4f5f7; color: #1d2230; }
.dk-s-icon:disabled { opacity: .35; cursor: default; }
.dk-s-m { flex: 1; min-width: 0; position: relative; }
.dk-s-top { display: flex; gap: 8px; }
.dk-s-top input { flex: 1; min-width: 0; }
.dk-s-emoji { position: absolute; left: 0; right: 0; top: 36px; z-index: 5; background: #fff; border: 1px solid #e6e8ec; border-radius: 10px; padding: 6px 8px; box-shadow: 0 6px 20px #0002; }
.dk-s-emoji .dk-emoji-wrap { margin-top: 0; }
.dk-s-emoji .dk-emoji-row { display: flex; flex-wrap: wrap; gap: 2px; }
.dk-s-emoji .dk-emoji { font-size: 16px; line-height: 1; width: 24px; height: 26px; padding: 0; border: 0; background: transparent; cursor: pointer; }
.dk-s-emoji .dk-emoji:hover { background: #f4f5f7; }
.dk-s-emoji .dk-emoji-grid { margin-top: 6px; border-top: 1px solid #e6e8ec; padding-top: 4px; }
.dk-s-emoji h2 { font-size: 10.5px; font-weight: 600; color: #8a909c; margin: 6px 0 2px; }
.dk-s-top select { width: 130px !important; flex: none; }
.dk-s-reps { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.dk-s-chip { font-size: 12.5px; padding: 2px 4px 2px 4px; border-radius: 999px; background: #f4f5f7; border: 1px solid #e6e8ec; display: flex; gap: 2px; align-items: center; }
.dk-s-chip input { border: 0 !important; background: transparent !important; padding: 3px 4px 3px 7px !important; font-size: 12.5px !important;
  min-width: 4ch; max-width: 22ch; box-shadow: none !important; border-radius: 999px !important; }
.dk-s-chip:focus-within { border-color: #e8743b; box-shadow: 0 0 0 3px #e8743b26; }
.dk-s-chip button { border: 0; background: none; color: #a0a6b1; font-size: 11px; cursor: pointer; padding: 2px 6px; border-radius: 999px; }
.dk-s-chip button:hover:not(:disabled) { color: #c0262b; }
.dk-s-chip button:disabled { opacity: .35; cursor: default; }
.dk-s-addrep { font-size: 12.5px; padding: 5px 11px; border-radius: 999px; background: #fff; border: 1px dashed #d6d9df; color: #8a909c; cursor: pointer; }
.dk-s-addrep:hover:not(:disabled) { border-color: #e8743b; color: #e8743b; }
.dk-s-addrep:disabled { opacity: .45; cursor: default; }
.dk-s-addmsg { margin-top: 10px; width: 100%; border: 1.5px dashed #d6d9df; border-radius: 14px; padding: 10px; text-align: center; color: #8a909c;
  font-size: 13px; background: none; cursor: pointer; }
.dk-s-addmsg:hover:not(:disabled) { border-color: #e8743b; color: #e8743b; }
.dk-s-addmsg:disabled { opacity: .45; cursor: default; }

@media (prefers-reduced-motion: reduce) {
  .dk-s-sheet *, .dk-s-sheet *::before, .dk-s-sheet *::after { animation: none !important; transition: none !important; }
}
`;

function inject(): void {
  if (document.head.querySelector('style[data-dk-settings]')) return;
  const el = document.createElement('style');
  el.setAttribute('data-dk-settings', '');
  el.textContent = SETTINGS_CSS;
  document.head.appendChild(el);
}

/** Adds the settings panel's shared <style> on first use. */
export function useSettingsCss(): void {
  useInsertionEffect(inject, []);
}
