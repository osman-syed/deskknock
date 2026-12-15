import { useInsertionEffect } from 'react';

/** Office floor look (approved mockup office-v2). Injected once per document, like CastFigure's CSS. */
export const FLOOR_CSS = `
.dk-app { height: 100vh; display: flex; flex-direction: column; background: #f4f5f7; color: #1d2230;
  font-family: "Ubuntu Sans", Ubuntu, system-ui, sans-serif; }
.dk-app button { font-family: inherit; }
.dk-app :focus-visible { outline: 2px solid #e8743b; outline-offset: 2px; }

/* top bar */
.dk-bar { display: flex; align-items: center; gap: 12px; padding: 12px 18px; background: #fff; border-bottom: 1px solid #e6e8ec; flex: none;
  min-width: 0; }
/* The bar must fit down to the 680 px minimum window with ⚙ visible: the name, status, search and pills shrink. */
.dk-ell { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dk-brand { font-weight: 700; font-size: 16px; display: flex; align-items: center; gap: 9px; white-space: nowrap; flex: none; }
.dk-logo { width: 26px; height: 26px; border-radius: 8px; background: linear-gradient(135deg, #2b3245, #11151f); color: #fff;
  display: grid; place-items: center; font-size: 13px; box-shadow: 0 2px 6px #11151f40; }
.dk-mewrap { position: relative; margin-left: 14px; min-width: 56px; flex: 0 1 auto; display: flex; }
.dk-me { display: flex; align-items: center; gap: 8px; padding: 4px 10px 4px 4px; border-radius: 999px; background: #f4f5f7;
  border: 1px solid #e6e8ec; cursor: pointer; color: inherit; text-align: left; min-width: 0; max-width: 100%; }
.dk-me > span { min-width: 0; }
.dk-me:hover { background: #eef0f3; }
.dk-me img { flex: none; width: 28px; height: 28px; border-radius: 50%; object-fit: cover; object-position: top; background: #e9eef7; }
.dk-me b { display: block; font-size: 13px; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dk-me-s { font-size: 11.5px; display: flex; align-items: center; gap: 4px; white-space: nowrap; min-width: 0; }
.dk-me-s::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--c); }
.dk-sp { flex: 1 1 0; }
.dk-search { flex: 0 4 220px; width: 220px; min-width: 64px; border: 1px solid #e1e4e9; border-radius: 10px; padding: 7px 11px 7px 30px;
  font: inherit; font-size: 13px; color: inherit; outline: none;
  background: #f4f5f7 radial-gradient(circle at 13px 50%, transparent 4px, #9aa1ad 4.5px, #9aa1ad 5.5px, transparent 6px) no-repeat; }
.dk-search:focus { border-color: #e8743b; background-color: #fff; box-shadow: 0 0 0 3px #e8743b26; }
.dk-seg { display: flex; background: #eef0f3; border-radius: 10px; padding: 3px; font-size: 12px; flex: none; }
.dk-seg button { border: 0; background: none; padding: 5px 10px; border-radius: 8px; cursor: pointer; color: #555c69; font-size: 12px; white-space: nowrap; }
.dk-seg button[aria-pressed=true] { background: #fff; box-shadow: 0 1px 2px #0001; font-weight: 600; color: #1d2230; }
.dk-pill { font-size: 12px; padding: 5px 10px; border-radius: 999px; display: flex; gap: 6px; align-items: center; white-space: nowrap;
  flex: none; }
.dk-relay { background: #e9f7ef; color: #1f7a45; }
.dk-relay::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: #22b35e; box-shadow: 0 0 0 3px #22b35e33; animation: dk-live 2s infinite; }
.dk-relay-down { background: #fde2e1; color: #8a1c14; }
.dk-update { background: #fff4cc; color: #7a5b00; font-weight: 600; }
@keyframes dk-live { 50% { box-shadow: 0 0 0 6px #22b35e00; } }
.dk-ico { width: 34px; height: 34px; border-radius: 10px; background: #f4f5f7; border: 1px solid #e6e8ec; display: grid;
  place-items: center; cursor: pointer; color: #4a5160; font-size: 16px; padding: 0; flex: none; }
.dk-ico:hover:not(:disabled) { background: #eef0f3; }
.dk-ico:disabled { opacity: .45; cursor: default; }
@media (max-width: 860px) {
  .dk-bar { gap: 8px; padding: 10px 12px; }
  .dk-brand-t { display: none; }
  .dk-mewrap { margin-left: 4px; }
  .dk-seg button { padding: 5px 8px; }
}
.dk-error { background: #fde2e1; color: #8a1c14; padding: 10px 20px; border-bottom: 1px solid #f3b7b3; flex: none; }

/* menus (status menu, knock menu) */
.dk-menu { position: absolute; top: 100%; margin-top: 6px; z-index: 20; min-width: 180px; display: flex; flex-direction: column;
  background: #fff; border: 1px solid #e6e8ec; border-radius: 12px; box-shadow: 0 10px 30px #1d223024; padding: 6px; }
.dk-menu-r { right: 0; }
.dk-menu-l { left: 0; }
.dk-menu button { text-align: left; background: none; border: 0; border-radius: 8px; padding: 8px 12px; cursor: pointer;
  font-size: 13px; color: #1d2230; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 260px; }
.dk-menu button { display: flex; }
.dk-menu .dk-mt { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.dk-menu .dk-nu { flex: none; white-space: pre; color: #8a909c; }
.dk-menu button:hover, .dk-menu button:focus-visible { background: #fff1e8; }
.dk-menu hr { border: 0; border-top: 1px solid #eef0f3; margin: 4px 0; }
.dk-menu-h { font-size: 11px; color: #8a909c; padding: 4px 12px 2px; }
.dk-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 7px; vertical-align: 1px; }

/* floor */
.dk-floor { flex: 1; min-height: 0; overflow: auto; padding: 16px 18px 22px; display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 16px; grid-auto-rows: max-content; align-content: start; }
.dk-sec { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; font-size: 11px; font-weight: 400; letter-spacing: 1.3px;
  text-transform: uppercase; color: #8a909c; margin: 4px 0 -4px; }
.dk-sec::after { content: ""; flex: 1; height: 1px; background: #e3e6ea; }
.dk-empty { grid-column: 1 / -1; color: #8a909c; padding: 24px 4px; margin: 0; }

/* card */
.dk-room { display: flex; flex-direction: column; background: #fff; border: 1px solid #e6e8ec; border-radius: 16px;
  transition: box-shadow .25s, transform .25s; position: relative; min-width: 0; }
.dk-room:hover, .dk-room:focus-within { box-shadow: 0 14px 30px #1d22301f; transform: translateY(-3px); z-index: 5; }
.dk-view { height: 150px; position: relative; border-radius: 15px 15px 0 0; overflow: hidden; border-bottom: 1px solid #eef0f3; }
.dk-sky { position: absolute; inset: 0; }
.dk-city { position: absolute; left: 0; right: 0; bottom: 34px; height: 46px; width: 100%; opacity: .55; }
.dk-frame { position: absolute; inset: 0;
  background: linear-gradient(90deg, transparent 0 49.6%, #ffffffb0 49.6% 50.4%, transparent 50.4%),
    linear-gradient(180deg, transparent 0 44%, #ffffff90 44% 45%, transparent 45%); }
.dk-desk { position: absolute; left: 0; right: 0; bottom: 0; height: 30px; background: linear-gradient(180deg, #d9c3a5, #c8ad8a); box-shadow: 0 -2px 0 #e6d3b8; }
.dk-plant { position: absolute; right: 10px; bottom: 22px; font-size: 26px; filter: saturate(.8); }
.dk-mug { position: absolute; left: 12px; bottom: 24px; font-size: 16px; }
.dk-fig { position: absolute; left: 50%; bottom: 14px; width: 132px; height: 132px; margin-left: -66px; z-index: 2; }
.dk-tag { position: absolute; top: 9px; left: 9px; z-index: 5; max-width: calc(100% - 18px); font-size: 11px; font-weight: 600;
  padding: 4px 9px; border-radius: 999px; background: #fffffff0; box-shadow: 0 1px 4px #0000001a; display: flex; align-items: center; gap: 5px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dk-tag::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--c); }
.dk-bub { position: absolute; z-index: 6; top: 44px; left: -10px; max-width: 120px; background: #1d2230; color: #fff; font-size: 12px;
  padding: 7px 10px; border-radius: 12px 12px 12px 4px; box-shadow: 0 6px 16px #0003; animation: dk-pop .5s cubic-bezier(.34, 1.56, .64, 1) both;
  overflow-wrap: anywhere; }
.dk-bub small { display: block; color: #9ea6b8; font-size: 10px; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dk-bub-t { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
@keyframes dk-pop { from { transform: scale(.6); opacity: 0; } }
.dk-info { display: flex; align-items: center; padding: 10px 10px 11px 12px; gap: 6px; }
.dk-nm { margin-right: auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; min-height: 32px; }
.dk-nm b { display: block; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dk-nm span { font-size: 11px; color: #8a909c; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 1em; }
.dk-face { width: 28px; height: 28px; border-radius: 50%; overflow: hidden; filter: grayscale(1); opacity: .7; margin-right: 2px; flex: none; background: #eef0f3; }
.dk-face img { width: 100%; height: 100%; display: block; object-fit: cover; object-position: top; }

/* knock button */
.dk-kb { display: flex; position: relative; flex: none; }
.dk-kbtn { white-space: nowrap; border: 0; border-radius: 9px 0 0 9px; padding: 7px 13px; font-weight: 600; font-size: 12.5px;
  background: #1d2230; color: #fff; cursor: pointer; transition: background .2s; }
.dk-kbtn:hover:not(:disabled) { background: #e8743b; }
.dk-more { border: 0; border-left: 1px solid #ffffff30; border-radius: 0 9px 9px 0; padding: 7px 8px; background: #1d2230; color: #fff;
  cursor: pointer; font-size: 10px; transition: background .2s; }
.dk-more:hover:not(:disabled) { background: #e8743b; }
.dk-kbtn:disabled, .dk-more:disabled { background: #eef0f3; color: #a6abb5; cursor: default; }
.dk-kbtn.dk-cancel { background: #fff1e8; color: #c25a22; border-radius: 9px; }
.dk-kbtn.dk-cancel:hover { background: #ffe2cf; }
.dk-kbtn.dk-coming { background: #e9f7ef; color: #1f7a45; }
.dk-kbtn.dk-coming:hover:not(:disabled) { background: #e8743b; color: #fff; }

/* states */
.dk-room.knocking { border-color: #f3b48f; }
.dk-room.knocking .dk-view::after { content: ""; position: absolute; inset: 0; z-index: 7; border-radius: 15px 15px 0 0; pointer-events: none;
  box-shadow: inset 0 0 0 3px #e8743b; animation: dk-knock 1.2s ease-out infinite; }
@keyframes dk-knock { 0% { box-shadow: inset 0 0 0 3px #e8743bcc; } 100% { box-shadow: inset 0 0 0 18px #e8743b00; } }
.dk-room.off .dk-view { background: #eceef1; }
.dk-blinds { position: absolute; inset: 0; z-index: 3; box-shadow: inset 0 -6px 10px #0000000d;
  background: repeating-linear-gradient(180deg, #e2e5e9 0 7px, #d3d7dd 7px 8px, #eceef1 8px 13px); }
.dk-cord { position: absolute; right: 16px; top: 0; width: 2px; height: 96px; background: #c4c9d0; z-index: 4; }
.dk-cord::after { content: ""; position: absolute; bottom: -6px; left: -3px; width: 8px; height: 8px; border-radius: 50%; background: #c4c9d0; }
.dk-room.off .dk-nm b { color: #6b7280; }

@media (prefers-reduced-motion: reduce) {
  .dk-app *, .dk-app *::before, .dk-app *::after { animation: none !important; transition: none !important; }
  .dk-room:hover, .dk-room:focus-within { transform: none; }
}
`;

function inject(): void {
  if (document.head.querySelector('style[data-dk-floor]')) return;
  const el = document.createElement('style');
  el.setAttribute('data-dk-floor', '');
  el.textContent = FLOOR_CSS;
  document.head.appendChild(el);
}

/** Adds the floor's shared <style> on first use. */
export function useFloorCss(): void {
  useInsertionEffect(inject, []);
}
