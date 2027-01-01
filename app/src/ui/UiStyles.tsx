// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Matthew Kissinger

import { uiTokenVariables } from './tokens';

const CSS = `
/* Letters Piazzolla's base file lacks, each behind a unicode-range: a browser
   fetches a face only when the page draws a character inside its range, so an
   English interface requests neither. Here rather than in the document head with
   the base face (spec/11) because the static shell is always English. */
@font-face { font-family: 'Piazzolla'; src: url('/fonts/piazzolla-ui-latin1.woff2') format('woff2-variations'), url('/fonts/piazzolla-ui-latin1.woff2') format('woff2'); font-weight: 400 700; font-style: normal; font-display: swap; unicode-range: U+A1-B6, U+B8-FF, U+152-153, U+178, U+201A, U+201E; }
@font-face { font-family: 'Piazzolla'; src: url('/fonts/piazzolla-ui-cyrillic.woff2') format('woff2-variations'), url('/fonts/piazzolla-ui-cyrillic.woff2') format('woff2'); font-weight: 400 700; font-style: normal; font-display: swap; unicode-range: U+401, U+410-44F, U+451, U+2116; }
:root { ${uiTokenVariables()} }
* { box-sizing: border-box; }
html, body, #root { margin: 0; width: 100%; height: 100%; overflow: hidden; }
body { background: var(--herd-paper-solid); color: var(--herd-ink); font-family: var(--herd-font); word-spacing: var(--herd-word-space); }
/* Wide tracking is a treatment for Latin capitals; Hangul, kana and Han characters
   are already set wide and lose their rhythm under it. Korean breaks at spaces,
   as its readers expect, and the others keep their line-start rules. No CJK face
   ships: the browser picks the system's own for the page's lang (spec/15). */
:lang(ko), :lang(ja), :lang(zh) { --herd-track: .02em; --herd-track-wide: .06em; overflow-wrap: anywhere; }
:lang(ko) { word-break: keep-all; }
:lang(ja), :lang(zh) { line-break: strict; }
button, select, input { font: inherit; color: inherit; }
canvas { display: block; touch-action: none; }
.herd-app { position: relative; width: 100%; height: 100%; isolation: isolate; }
.herd-gate-cue { --gate-angle: 0rad; --gate-range: 0; position: absolute; left: 0; top: 0; width: 44px; height: 44px; pointer-events: none; }
.herd-gate-cue svg { display: block; width: 44px; height: 44px; filter: var(--herd-field-lift); }
.herd-gate-cue[hidden] { display: none; }
.herd-title-links { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 0 20px; margin-top: 16px; font-size: var(--herd-small); text-shadow: var(--herd-halo); }
/* Full ink, not soft. Measured over the field these links actually sit on,
   --herd-ink-soft runs 4.19:1 on light grass down to 2.73:1 in a cloud
   shadow, so it failed AA everywhere and failed the 3:1 large-text floor in
   shade; --herd-ink holds 5.61:1 at its worst. */
/* 24 px of target around small text. A mis-tap here leaves a game that was slow to load. */
.herd-title-links a { display: inline-flex; align-items: center; min-height: 24px; color: var(--herd-ink); text-underline-offset: 3px; }
.herd-title-links a:focus-visible { outline: 2px solid currentColor; outline-offset: 4px; }
/* The shared Instrukt Labs button, the same in every game. Only its place is set here. */

/* Keep both title links together when the layout moves them on small screens. */
.il-links { position: fixed; z-index: var(--il-z, 50); top: calc(var(--il-top, 16px) + env(safe-area-inset-top, 0px)); right: calc(var(--il-right, 16px) + env(safe-area-inset-right, 0px)); bottom: auto; left: auto; display: flex; gap: 8px; }
.il-links .il-more { position: static; transform: none; }
.il-links .il-discord { padding-inline: 14px; }
@media (max-width: 370px), (max-height: 450px) {
  .il-links { gap: 5px; }
  .il-links .il-more { padding-inline: 9px; gap: 6px; font-size: 13px; }
}
.il-more { display: flex; align-items: center; gap: 10px; box-sizing: border-box; width: auto; min-width: 0; height: 44px; margin: 0; padding: 0 14px 0 11px; border: 1px solid #ffffff38; border-radius: 10px; background: #15191d; color: #fff; font: 600 15px/1 "Segoe UI", system-ui, sans-serif; letter-spacing: normal; text-transform: none; text-decoration: none; text-shadow: none; white-space: nowrap; opacity: 1; cursor: pointer; pointer-events: auto; user-select: none; -webkit-tap-highlight-color: transparent; }
.il-more:hover { border-color: #ffffff8c; background: #20262b; color: #fff; }
.il-more:focus-visible { outline: 2px solid #ff7a1a; outline-offset: 3px; }
.il-more img { display: block; width: 22px; height: 22px; margin: 0; }
.il-more svg { display: block; width: 11px; height: 11px; opacity: .7; }
/* Matched to this game's own buttons (games/button/themes.mjs). */
.il-more { padding: 0 18px 0 9px; border-color: rgba(92,72,47,.42); border-radius: 999px; background: rgba(244,234,215,.92); color: #30281f; font: 400 16px/1 Piazzolla, Georgia, serif; letter-spacing: .06em; }
.il-more:hover { border-color: #745a3a; background: #f4ead7; color: #30281f; }
.il-more img { box-sizing: content-box; width: 20px; height: 20px; padding: 4px; border-radius: 8px; background: #15191d; }
.herd-boot .il-links { --il-top: 24px; --il-right: 24px; }
/* No transform transition. The cue is now written every frame, and a 150ms
   interpolation retargeted each frame never lands - it trails the camera and
   rubber-bands. Opacity still eases, because that changes only on state. */
/* Opacity is driven per frame now and already eases in the law, so a CSS
   transition on top of it would fight the ramp. It is kept only for the one
   step that is not ramped: a ridge cutting in front of the opening. */
.herd-gate-cue { transition: opacity var(--herd-quick) linear; }
.herd-app[data-reduced-motion=true] .herd-gate-cue { transition: none; }
/* Sheerer than the thumb controls, on purpose: those park at the edge of the
   field and this one travels across it. See paperDrift in tokens.ts. */
.herd-gate-cue__dial { fill: var(--herd-paper-drift); stroke: var(--herd-line-strong); stroke-width: 1; }
.herd-gate-cue__marks { fill: none; stroke: var(--herd-line-strong); stroke-width: .95; stroke-linecap: round; }
/* pathLength="1" on the rim, so the dash IS the closeness and the stylesheet
   never has to restate a circumference that the radius already decides. */
.herd-gate-cue__range { fill: none; stroke: var(--herd-ink); stroke-width: 1.4; stroke-linecap: round; opacity: .7; stroke-dasharray: var(--gate-range) 1; }
/* view-box, not fill-box: the origin must be the dial's centre, not the
   needle's own bounding box, or the needle orbits instead of turning. */
.herd-gate-cue__needle { fill: var(--herd-ink); stroke: var(--herd-ink); stroke-width: .9; stroke-linejoin: round; transform: rotate(var(--gate-angle)); transform-origin: 22px 22px; transform-box: view-box; }
.herd-gate-cue__pin { fill: var(--herd-paper); stroke: var(--herd-line-strong); stroke-width: .9; }
.herd-gate-cue__hub { fill: var(--herd-ink); }
.herd-button, .herd-icon-button, .herd-size, .herd-select {
  min-height: var(--herd-target); border: 1px solid var(--herd-line); color: var(--herd-ink);
  background: var(--herd-paper-glass); transition: transform var(--herd-quick) var(--herd-ease),
  background var(--herd-normal) var(--herd-ease), border-color var(--herd-normal) var(--herd-ease),
  opacity var(--herd-normal) var(--herd-ease); -webkit-tap-highlight-color: transparent;
}
.herd-button { min-width: 168px; padding: 13px 28px; border-radius: var(--herd-round); letter-spacing: var(--herd-track); cursor: pointer; }
.herd-button--primary { background: rgba(244,234,215,.94); border-color: var(--herd-line-strong); font-size: 20px; }
.herd-button--quiet { min-width: 0; padding: 10px 18px; background: var(--herd-paper-quiet); }
.herd-icon-button { width: var(--herd-target); min-width: var(--herd-target); padding: 0; border-radius: var(--herd-round); cursor: pointer; }
.herd-button:hover, .herd-icon-button:hover, .herd-size:hover, .herd-select:hover { background: var(--herd-paper); border-color: var(--herd-line-strong); }
.herd-button:active, .herd-icon-button:active, .herd-size:active { transform: translateY(1px) scale(.98); }
.herd-button:focus-visible, .herd-icon-button:focus-visible, .herd-size:focus-visible, .herd-select:focus-visible, .herd-toggle input:focus-visible + span {
  outline: 3px solid rgba(47,105,183,.55); outline-offset: 3px;
}
.herd-button:disabled, .herd-size:disabled { opacity: .46; cursor: default; transform: none; }
.herd-boot { position: fixed; inset: 0; z-index: var(--herd-z-boot); display: grid; place-items: center; padding: max(var(--herd-s5), env(safe-area-inset-top)) max(var(--herd-s5), env(safe-area-inset-right)) max(var(--herd-s5), env(safe-area-inset-bottom)) max(var(--herd-s5), env(safe-area-inset-left)); pointer-events: none; }
.herd-boot__wash { position: absolute; inset: 0; background: var(--herd-paper-solid); opacity: 1; transition: opacity var(--herd-slow) var(--herd-ease); }
.herd-boot[data-ready=true] .herd-boot__wash { opacity: 0; }
.herd-loading-card { position: relative; z-index: 1; grid-area: 1 / 1; width: min(88vw, 440px); display: grid; gap: var(--herd-s5); padding: clamp(24px, 5vw, 38px); border: 1px solid rgba(78,65,46,.2); border-radius: var(--herd-panel); background: rgba(244,234,215,.72); box-shadow: 0 18px 70px rgba(65,51,34,.12); color: var(--herd-ink); text-align: center; }
.herd-loading-card__lockup { display: grid; gap: var(--herd-s2); }
.herd-loading-card__lockup h1 { margin: 0; font-family: var(--herd-display-font); font-size: clamp(38px, 7vw, 56px); font-weight: 400; line-height: 1; letter-spacing: .035em; }
.herd-loading-card__lockup p { margin: 0; color: var(--herd-ink-soft); font-size: var(--herd-small); letter-spacing: var(--herd-track-wide); text-transform: uppercase; }
.herd-loading-track { height: 9px; overflow: hidden; border: 1px solid rgba(78,65,46,.24); border-radius: var(--herd-round); background: rgba(116,90,58,.12); }
.herd-loading-track span { display: block; width: 0; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #718b5b, #9aa968); transition: width 120ms linear; }
.herd-loading-status { display: flex; align-items: center; justify-content: space-between; gap: var(--herd-s4); min-height: 22px; margin: 0; color: var(--herd-ink-soft); font-size: var(--herd-small); font-variant-numeric: tabular-nums lining-nums; letter-spacing: .04em; text-align: left; }
.herd-title-card { position: relative; grid-area: 1 / 1; display: flex; flex-direction: column; align-items: center; gap: var(--herd-s6); max-width: min(92vw, 660px); opacity: 0; transform: translateY(10px); pointer-events: none; text-align: center; text-shadow: 0 2px 18px rgba(244,234,215,.78); transition: opacity var(--herd-slow) var(--herd-ease), transform var(--herd-slow) var(--herd-ease); }
/* At any size, a card too tall for the screen scrolls, with Play near the top of it,
   rather than being cut off. Where it fits this moves nothing: the card is centred and
   the padding is the same on both sides. The side padding keeps the title's halo from
   being clipped by the scroller, and is added back to the width. */
.herd-boot .herd-title-card { --herd-title-room: calc(max(var(--herd-s5), env(safe-area-inset-top)) + max(var(--herd-s5), env(safe-area-inset-bottom))); max-width: min(92vw, 708px); max-height: calc(100vh - var(--herd-title-room)); max-height: calc(100dvh - var(--herd-title-room)); overflow-y: auto; padding: var(--herd-s1) 24px; }
.herd-title-card > * { flex-shrink: 0; }
.herd-boot[data-ready=true] .herd-title-card { opacity: 1; transform: none; pointer-events: auto; }
.herd-boot[data-leaving=true] .herd-title-card { opacity: 0; transform: translateY(-8px); pointer-events: none; }
.herd-title-lockup { display: grid; justify-items: center; gap: var(--herd-s3); }
.herd-title { margin: 0; font-family: var(--herd-display-font); font-size: clamp(44px, 8.5vw, 88px); font-weight: 400; line-height: 1; letter-spacing: .035em; white-space: nowrap; }
.herd-kicker { margin: 0; padding: 5px 10px; border-radius: var(--herd-round); color: var(--herd-ink); background: rgba(244,234,215,.38); font-size: var(--herd-small); letter-spacing: var(--herd-track-wide); text-shadow: 0 1px 10px rgba(244,234,215,.92); text-transform: uppercase; }
.herd-size-row { display: flex; gap: var(--herd-s3); padding: var(--herd-s2); border-radius: var(--herd-round); background: rgba(244,234,215,.28); }
.herd-size { min-width: 68px; padding: 8px 15px; border-radius: var(--herd-round); cursor: pointer; font-variant-numeric: tabular-nums lining-nums; }
.herd-size[aria-pressed=true] { background: rgba(116,90,58,.2); border-color: var(--herd-line-strong); }
.herd-title-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--herd-s3); }
.herd-title-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--herd-s3); }
/* The language list draws in the system face. A browser measures every option of a
   select, so naming Piazzolla here would fetch both on-demand files for every player,
   measured, just to draw "Español" and "Русский" in a closed list. */
.herd-language-select { font-family: system-ui, sans-serif; }
/* The language picker sits with the title's tools and looks like them, with a drawn
   globe, because a player who cannot read the current language still has to find it.
   The label shows the current language in the interface face, and the select lies
   over it, invisible, so a tap anywhere opens the phone's own native list. */
.herd-language-picker { position: relative; display: inline-flex; align-items: center; gap: var(--herd-s2); min-height: var(--herd-target); padding: 8px 18px 8px 13px; border: 1px solid var(--herd-line); border-radius: var(--herd-round); color: var(--herd-ink); background: var(--herd-paper-quiet); letter-spacing: var(--herd-track); }
.herd-language-picker:hover { background: var(--herd-paper); border-color: var(--herd-line-strong); }
.herd-language-picker:focus-within { outline: 3px solid rgba(47,105,183,.55); outline-offset: 3px; }
.herd-language-picker svg { flex: 0 0 auto; width: 16px; height: 16px; }
.herd-language-failed { flex-basis: 100%; margin: 0; color: var(--herd-ink-soft); font-size: var(--herd-small); text-align: center; }
.herd-language-picker select { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; border: 0; opacity: 0; cursor: pointer; }
/* In the card's flow and below Play, so it can never sit over the start action. */
.herd-language-offer { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 2px var(--herd-s2); padding: 0 var(--herd-s3); border-radius: var(--herd-control); background: rgba(244,234,215,.38); color: var(--herd-ink); font-size: var(--herd-small); text-shadow: var(--herd-halo); }
/* An 18px halo is too diffuse to lift small text off moving grass. These two
   rows are the only text on the title that sits on the field with no paper
   under it, so they carry a tight halo of their own. */
.herd-identity { min-height: 26px; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--herd-s2); color: var(--herd-ink); font-size: var(--herd-small); text-shadow: var(--herd-halo); }
/* One ink, one weight, and the underline on Edit is the only marking left.
   The line used to carry three treatments in thirteen pixels - soft grey
   label, 600 name, full-ink underlined control - and Piazzolla's 600 is a
   heavier step off 400 than the system serif this replaced, so it read as a
   slab dropped into a sentence.
   Emphasis by lightening the label is not available here. Over the field,
   the lightest ink that still clears 4.5:1 against grass in a cloud shadow
   is #40372c, which is 68 percent of the way to --herd-ink and indis-
   tinguishable from it; anything softer fails. So this line is legible
   first, and the strong element stays for the screen reader, not the eye. */
.herd-identity strong { color: inherit; font-weight: inherit; }
/* The whole line is one button, with a pencil and a plain instruction, so the name reads
   as something a player can change. */
.herd-button.herd-identity-change { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 2px var(--herd-s3); max-width: min(92vw, 560px); min-width: 0; padding: 10px 20px; font-size: 16px; letter-spacing: normal; }
.herd-identity-change__action { display: inline-flex; align-items: center; gap: 6px; text-decoration: underline; text-underline-offset: 3px; }
.herd-identity-change svg { width: 15px; height: 15px; flex: none; }
/* The halo is set here rather than inherited: the user-agent stylesheet
   resets text-shadow on <button>, so this was the one word on the identity
   row standing on bare grass while everything beside it had a ground. */
.herd-text-button { min-width: var(--herd-target); min-height: var(--herd-target); border: 0; padding: 6px 8px; color: var(--herd-ink); background: transparent; text-shadow: var(--herd-halo); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.herd-text-button:focus-visible, .herd-name-input:focus-visible { outline: 3px solid rgba(47,105,183,.55); outline-offset: 2px; }
.herd-bark-button:focus-visible, .herd-camera-button:focus-visible, .herd-sprint-button:focus-visible { outline: 3px solid rgba(47,105,183,.55); outline-offset: 3px; }
.herd-text-button:disabled { opacity: .5; cursor: default; }
.herd-identity-editor { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--herd-s2); max-width: min(92vw, 560px); color: var(--herd-ink); text-shadow: var(--herd-halo); }
.herd-identity-editor label { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 2px var(--herd-s2); }
.herd-identity-editor .herd-button { min-width: 0; padding: 10px 20px; }
.herd-name-input { width: min(220px, 54vw); min-height: var(--herd-target); border: 1px solid var(--herd-line); border-radius: var(--herd-round); padding: 9px 14px; background: var(--herd-paper-glass); }
.herd-identity-message { flex-basis: 100%; color: var(--herd-ink-soft); font-size: var(--herd-small); }
.herd-visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.herd-hud { position: fixed; inset: 0; z-index: var(--herd-z-hud); pointer-events: none; }
.herd-desktop-controls { position: absolute; left: max(var(--herd-s5), env(safe-area-inset-left)); bottom: max(var(--herd-s5), env(safe-area-inset-bottom)); display: flex; flex-wrap: wrap; gap: var(--herd-s2) var(--herd-s5); max-width: calc(100% - 2 * var(--herd-s5)); padding: var(--herd-s2) var(--herd-s3); border: 1px solid var(--herd-line); border-radius: var(--herd-control); background: var(--herd-paper-glass); color: var(--herd-ink-soft); font-size: var(--herd-small); line-height: 1.3; }
.herd-desktop-controls span { display: inline-flex; align-items: center; gap: var(--herd-s2); white-space: nowrap; }
.herd-desktop-controls kbd { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; min-height: 24px; padding: 2px 6px; border: 1px solid var(--herd-line-strong); border-bottom-width: 2px; border-radius: var(--herd-key-radius); background: var(--herd-paper-solid); color: var(--herd-ink); font: 600 var(--herd-key-size)/1.2 var(--herd-key-font); letter-spacing: .02em; }
@media (pointer: coarse) { .herd-desktop-controls { display: none; } }
.herd-progress { --herd-progress-angle: 0deg; position: absolute; top: max(var(--herd-s5), env(safe-area-inset-top)); left: max(var(--herd-s5), env(safe-area-inset-left)); width: 74px; height: 74px; display: grid; place-items: center; border-radius: 50%; background: conic-gradient(var(--herd-gold) var(--herd-progress-angle), rgba(244,234,215,.34) 0); filter: drop-shadow(0 3px 12px var(--herd-shadow)); }
.herd-progress::before { content: ''; position: absolute; inset: 5px; border-radius: 50%; background: var(--herd-paper-glass); border: 1px solid var(--herd-line); }
.herd-progress__content { position: relative; display: grid; justify-items: center; line-height: 1; }
.herd-progress__icon { width: 25px; height: 20px; color: var(--herd-ink-soft); }
.herd-progress__count { margin-top: 2px; min-width: 48px; font-size: 13px; font-variant-numeric: tabular-nums lining-nums; letter-spacing: .04em; text-align: center; }
.herd-progress[data-flock-size="200"] .herd-progress__count { font-size: 11px; letter-spacing: .01em; }
/* Under its own button in the top right, not loose under the sheep counter.
   Bare type on grass was the problem: the counter sits on a conic-gradient
   disc and the gate cue on a sheer dial, so the clock was the one thing on the
   field with nothing behind it. It takes the same paperSheer fill and full
   lineStrong border as the two buttons above it - furniture parked at the
   edge, per the token's own note - so the three read as one cluster, and keeps
   the halo so the digits do not depend on the fill. */
.herd-timer { position: absolute; top: calc(max(var(--herd-s5), env(safe-area-inset-top)) + var(--herd-target) + var(--herd-s3)); right: max(var(--herd-s5), env(safe-area-inset-right)); min-width: 102px; padding: 4px var(--herd-s3); border: 1px solid var(--herd-line-strong); border-radius: var(--herd-round); background: var(--herd-paper-sheer); font-size: 15px; font-variant-numeric: tabular-nums lining-nums; letter-spacing: var(--herd-track); text-align: center; text-shadow: var(--herd-halo); }
.herd-stamina { position: absolute; top: max(var(--herd-s5), env(safe-area-inset-top)); left: 50%; width: clamp(112px, 16vw, 156px); display: grid; gap: 4px; transform: translateX(-50%); filter: drop-shadow(0 2px 8px rgba(65,51,34,.18)); }
.herd-stamina__label { color: rgba(44,56,40,.76); font-size: 10px; line-height: 1; letter-spacing: .14em; text-align: center; text-transform: uppercase; text-shadow: 0 1px 5px var(--herd-paper); }
.herd-stamina__track { height: 7px; overflow: hidden; border: 1px solid rgba(78,65,46,.42); border-radius: var(--herd-round); background: rgba(244,234,215,.58); }
.herd-stamina__fill { display: block; width: 100%; height: 100%; border-radius: inherit; background: #718b5b; transition: background var(--herd-normal) var(--herd-ease); }
.herd-stamina[data-sprinting=true] .herd-stamina__fill { background: #9a7a47; }
.herd-stamina[data-low=true] .herd-stamina__fill { background: #9f5e45; }
.herd-pause-button { position: absolute; top: max(var(--herd-s5), env(safe-area-inset-top)); right: max(var(--herd-s5), env(safe-area-inset-right)); display: grid; place-items: center; border-color: var(--herd-line-strong); background: var(--herd-paper-sheer); color: var(--herd-ink); pointer-events: auto; }
.herd-pause-button svg { display: block; width: 15px; height: 15px; }
/* Inboard of Pause by exactly one target and one gap, so the pair reads as a
   set and Pause keeps the corner it has always had. The gate cue sweeps against
   both rectangles in tests/gate-guidance.spec.ts. */
.herd-timer-button { position: absolute; top: max(var(--herd-s5), env(safe-area-inset-top)); right: calc(max(var(--herd-s5), env(safe-area-inset-right)) + var(--herd-target) + var(--herd-s3)); display: grid; place-items: center; border-color: var(--herd-line-strong); background: var(--herd-paper-sheer); color: var(--herd-ink); pointer-events: auto; }
.herd-timer-button svg { display: block; width: 15px; height: 15px; }
/* Off is the resting state - spec/06 keeps the clock off by default - so the
   button is quiet until the clock is actually on the field. */
.herd-timer-button[aria-pressed=false] { color: var(--herd-ink-soft); }
.herd-modal { position: fixed; inset: 0; z-index: var(--herd-z-modal); display: grid; place-items: center; padding: max(var(--herd-s5), env(safe-area-inset-top)) max(var(--herd-s5), env(safe-area-inset-right)) max(var(--herd-s5), env(safe-area-inset-bottom)) max(var(--herd-s5), env(safe-area-inset-left)); background: rgba(64,48,31,.14); backdrop-filter: blur(5px); pointer-events: auto; }
.herd-panel { width: min(92vw, 430px); max-height: min(88vh, 720px); overflow: auto; padding: var(--herd-s7); border: 1px solid var(--herd-line); border-radius: var(--herd-panel); background: var(--herd-paper-glass); box-shadow: 0 18px 70px var(--herd-shadow); }
.herd-panel--completion { text-align: center; max-height: min(88dvh, 720px); }
.herd-panel__header { display: flex; align-items: center; justify-content: space-between; gap: var(--herd-s4); margin-bottom: var(--herd-s6); }
.herd-panel__title { margin: 0; font-family: var(--herd-display-font); font-size: 28px; font-weight: 400; letter-spacing: var(--herd-track); }
.herd-panel__kicker { margin: 0 0 var(--herd-s3); color: var(--herd-ink-soft); font-size: var(--herd-small); letter-spacing: var(--herd-track-wide); text-transform: uppercase; }
.herd-completion-time { margin: 0 0 var(--herd-s4); font-size: var(--herd-display); font-weight: 400; line-height: 1; font-variant-numeric: tabular-nums lining-nums; }
.herd-best { min-height: 24px; margin: 0 0 var(--herd-s6); color: var(--herd-ink-soft); font-variant-numeric: tabular-nums lining-nums; }
.herd-online-times { margin: calc(var(--herd-s4) * -1) 0 var(--herd-s5); color: var(--herd-ink-soft); font-size: var(--herd-small); }
.herd-online-times p { margin: 0 0 var(--herd-s3); }
.herd-online-times ol { width: 100%; display: grid; gap: var(--herd-s1); margin: 0; padding: var(--herd-s3) 0 0; border-top: 1px solid var(--herd-line); list-style: none; }
.herd-online-times li { display: flex; justify-content: space-between; gap: var(--herd-s4); font-variant-numeric: tabular-nums lining-nums; text-align: left; }
.herd-board-panel { width: min(92vw, 520px); }
.herd-board-tabs { display: flex; justify-content: center; gap: var(--herd-s3); margin-bottom: var(--herd-s4); }
.herd-board-caption { margin: 0 0 var(--herd-s4); color: var(--herd-ink-soft); text-align: center; }
.herd-board-message { min-height: 120px; display: grid; place-items: center; margin: 0; color: var(--herd-ink-soft); text-align: center; }
.herd-board-list { display: grid; gap: var(--herd-s2); margin: 0; padding: var(--herd-s4) 0 0; border-top: 1px solid var(--herd-line); list-style: none; }
.herd-board-list li { min-height: 34px; display: flex; align-items: center; justify-content: space-between; gap: var(--herd-s4); font-variant-numeric: tabular-nums lining-nums; }
.herd-board-rank { color: var(--herd-ink-soft); }
.herd-board-list + .herd-mine-more, .herd-board-message + .herd-mine-more { margin-top: var(--herd-s3); }
/* The "My times" tab. One section per flock size, because the flat list this
   replaced put a 200-sheep run directly above a 25-sheep one and invited a
   comparison that means nothing. spec/12-my-times.md records the contract. */
.herd-mine { display: grid; gap: var(--herd-s6); }
.herd-mine__summary { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--herd-s2) var(--herd-s5); margin: 0; padding: 0 0 var(--herd-s5); border-bottom: 1px solid var(--herd-line); color: var(--herd-ink-soft); font-size: var(--herd-small); text-align: center; }
.herd-mine__summary b { color: var(--herd-ink); font-weight: 400; font-variant-numeric: tabular-nums lining-nums; }
.herd-mine-group { display: grid; gap: var(--herd-s3); }
.herd-mine-group__head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--herd-s3); }
.herd-mine-group__size { margin: 0; font-family: var(--herd-display-font); font-size: 19px; font-weight: 400; letter-spacing: var(--herd-track); font-variant-numeric: lining-nums; }
.herd-mine-group__count { margin: 0; color: var(--herd-ink-soft); font-size: var(--herd-small); font-variant-numeric: tabular-nums lining-nums; }
.herd-mine-best { display: flex; align-items: center; justify-content: space-between; gap: var(--herd-s3); margin: 0; padding: var(--herd-s3) var(--herd-s4); border: 1px solid var(--herd-line-strong); border-radius: var(--herd-control); background: rgba(198,155,88,.16); }
.herd-mine-best__label { color: var(--herd-ink-soft); font-size: var(--herd-small); letter-spacing: var(--herd-track-wide); text-transform: uppercase; }
.herd-mine-best__time { display: grid; justify-items: end; gap: 3px; font-family: var(--herd-display-font); font-size: 26px; line-height: 1; font-variant-numeric: tabular-nums lining-nums; }
.herd-mine-best__standing { font-family: var(--herd-font); font-size: var(--herd-small); color: var(--herd-ink-soft); }
.herd-mine-runs { display: grid; gap: var(--herd-s1); margin: 0; padding: 0; list-style: none; }
/* Four columns: position, bar, time, and a stack of the gap to the player's
   own best over where the run sits on the public board. */
.herd-mine-runs li { min-height: 34px; display: grid; align-items: center; gap: var(--herd-s3); grid-template-columns: 2.2ch minmax(40px, 1fr) auto 7.5ch auto; font-variant-numeric: tabular-nums lining-nums; }
.herd-run__share { justify-self: end; min-height: 32px; padding: 4px 10px; border: 1px solid var(--herd-line); border-radius: var(--herd-control); background: transparent; color: var(--herd-ink-soft); font: inherit; font-size: 12px; cursor: pointer; }
.herd-run__share[data-copied=true] { border-color: transparent; cursor: default; }
.herd-share-copied { margin: 0; min-height: var(--herd-target); display: grid; place-items: center; color: var(--herd-ink-soft); font-size: var(--herd-small); }
.herd-completion-ranks { display: grid; gap: 2px; margin: 0; text-align: center; color: var(--herd-ink-soft); }
.herd-completion-ranks p { margin: 0; }
.herd-mine-runs li + li { border-top: 1px solid rgba(92,72,47,.16); }
.herd-mine-runs--single .herd-run__bar { visibility: hidden; }
.herd-run__rank { color: var(--herd-ink-soft); font-size: var(--herd-small); text-align: right; }
.herd-run__bar { position: relative; height: 6px; border-radius: var(--herd-round); background: rgba(92,72,47,.14); }
.herd-run__bar i { position: absolute; inset: 0 auto 0 0; width: calc(var(--fill) * 100%); min-width: 6px; border-radius: var(--herd-round); background: var(--herd-sage); }
.herd-mine-runs li[data-best=true] .herd-run__bar i { background: var(--herd-line-strong); }
.herd-run__time { font-variant-numeric: tabular-nums lining-nums; }
.herd-run__meta { display: grid; gap: 1px; justify-items: end; color: var(--herd-ink-soft); font-size: var(--herd-small); line-height: 1.15; text-align: right; }
.herd-run__meta b { font-weight: 400; }
.herd-run__meta em { font-style: normal; font-size: 11px; letter-spacing: .04em; opacity: .82; }
.herd-run__meta[data-best=true] b { color: var(--herd-line-strong); letter-spacing: var(--herd-track); text-transform: uppercase; font-size: 11px; }
.herd-mine-empty { margin: 0; padding: var(--herd-s4); border: 1px dashed var(--herd-line); border-radius: var(--herd-control); color: var(--herd-ink-soft); font-size: var(--herd-small); text-align: center; }
.herd-mine-more { width: 100%; min-height: var(--herd-target); border: 1px solid var(--herd-line); border-radius: var(--herd-control); color: var(--herd-ink-soft); background: var(--herd-paper-quiet); font: inherit; font-size: var(--herd-small); cursor: pointer; transition: background var(--herd-normal) var(--herd-ease), border-color var(--herd-normal) var(--herd-ease), color var(--herd-normal) var(--herd-ease); -webkit-tap-highlight-color: transparent; }
.herd-mine-more:hover { color: var(--herd-ink); background: var(--herd-paper); border-color: var(--herd-line-strong); }
.herd-mine-more:focus-visible { outline: 3px solid rgba(47,105,183,.55); outline-offset: 3px; }
.herd-panel-actions { display: flex; flex-direction: column; align-items: stretch; gap: var(--herd-s3); margin-top: var(--herd-s5); }
.herd-settings-list { display: grid; gap: var(--herd-s5); }
.herd-setting { display: grid; gap: var(--herd-s2); }
.herd-setting__label { color: var(--herd-ink-soft); font-size: var(--herd-small); letter-spacing: .05em; }
.herd-select { width: 100%; padding: 10px 40px 10px 13px; border-radius: var(--herd-control); background-color: rgba(244,234,215,.76); }
.herd-toggle { min-height: var(--herd-target); display: flex; align-items: center; justify-content: space-between; gap: var(--herd-s4); cursor: pointer; }
.herd-toggle input { position: absolute; opacity: 0; pointer-events: none; }
.herd-toggle__track { width: 48px; height: 28px; padding: 3px; flex: 0 0 auto; border: 1px solid var(--herd-line); border-radius: var(--herd-round); background: rgba(98,87,72,.18); transition: background var(--herd-normal) var(--herd-ease); }
.herd-toggle__knob { display: block; width: 20px; height: 20px; border-radius: 50%; background: var(--herd-paper); box-shadow: 0 1px 5px var(--herd-shadow); transition: transform var(--herd-normal) var(--herd-ease); }
.herd-toggle input:checked + .herd-toggle__track { background: var(--herd-sage); }
.herd-toggle input:checked + .herd-toggle__track .herd-toggle__knob { transform: translateX(20px); }
.herd-bindings { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: var(--herd-s3); }
.herd-binding { display: grid; gap: var(--herd-s1); }
.herd-binding .herd-select { min-width: 0; padding-inline: 12px 26px; }
.herd-audio-levels { display: grid; gap: var(--herd-s2); }
.herd-audio-level { min-height: var(--herd-target); display: grid; grid-template-columns: 92px 1fr; align-items: center; gap: var(--herd-s3); color: var(--herd-ink-soft); font-size: var(--herd-small); }
.herd-audio-level input { width: 100%; min-height: var(--herd-target); accent-color: var(--herd-sage); }
.herd-legal { display: grid; gap: var(--herd-s2); padding-top: var(--herd-s4); border-top: 1px solid var(--herd-line); color: var(--herd-ink-soft); font-size: var(--herd-small); line-height: 1.45; }
.herd-legal a { color: var(--herd-ink); text-underline-offset: 3px; }
.herd-setting__label a { color: var(--herd-ink); text-underline-offset: 3px; }
.herd-legal a:focus-visible { outline: 3px solid rgba(47,105,183,.55); outline-offset: 3px; }
.herd-touch-zone { position: fixed; inset: 0 50% 0 0; z-index: var(--herd-z-controls); touch-action: none; }
.herd-touch-ring { position: fixed; width: calc(var(--herd-stick-radius) * 2); height: calc(var(--herd-stick-radius) * 2); margin: calc(var(--herd-stick-radius) * -1) 0 0 calc(var(--herd-stick-radius) * -1); border: 1px solid var(--herd-line); border-radius: 50%; background: rgba(244,234,215,.18); opacity: 0; pointer-events: none; transition: opacity var(--herd-quick) var(--herd-ease), border-color var(--herd-quick) var(--herd-ease); }
.herd-touch-knob { position: absolute; left: 50%; top: 50%; width: var(--herd-target); height: var(--herd-target); margin: calc(var(--herd-target) / -2); border: 1px solid var(--herd-line); border-radius: 50%; background: var(--herd-paper-quiet); }
.herd-touch-rest { position: fixed; left: max(var(--herd-s6), env(safe-area-inset-left)); bottom: max(var(--herd-s7), env(safe-area-inset-bottom)); z-index: var(--herd-z-controls); width: 96px; height: 96px; display: grid; place-items: center; border: 1px solid var(--herd-line-strong); border-radius: 50%; background: rgba(244,234,215,.2); opacity: .6; pointer-events: none; transition: opacity var(--herd-quick) var(--herd-ease), background var(--herd-normal) var(--herd-ease); }
.herd-touch-rest[data-teaching=true] { opacity: .88; background: rgba(244,234,215,.28); }
.herd-touch-rest[data-holding=true] { opacity: 0; }
.herd-touch-rest__knob { width: var(--herd-target); height: var(--herd-target); border: 1px solid var(--herd-line-strong); border-radius: 50%; background: var(--herd-paper-quiet); }
.herd-bark-button { position: fixed; right: max(var(--herd-s6), env(safe-area-inset-right)); bottom: max(var(--herd-s7), env(safe-area-inset-bottom)); z-index: var(--herd-z-controls); width: 92px; height: 92px; border-radius: 50%; border: 1px solid var(--herd-line-strong); background: var(--herd-paper-sheer); color: var(--herd-ink); text-shadow: var(--herd-halo); font-size: 17px; font-weight: 500; letter-spacing: var(--herd-track); touch-action: none; }
.herd-bark-button[data-long=true] { padding: 0; font-size: 15px; letter-spacing: .01em; }
.herd-sprint-button { position: fixed; right: max(126px, calc(env(safe-area-inset-right) + 126px)); bottom: max(40px, calc(env(safe-area-inset-bottom) + 40px)); z-index: var(--herd-z-controls); width: 76px; height: 76px; border-radius: 50%; border: 1px solid var(--herd-line-strong); background: var(--herd-paper-sheer); color: var(--herd-ink); text-shadow: var(--herd-halo); font-size: 15px; font-weight: 500; letter-spacing: .03em; touch-action: none; -webkit-tap-highlight-color: transparent; }
.herd-sprint-button[data-active=true] { border-color: var(--herd-line-strong); background: rgba(218,199,158,.9); text-shadow: none; transform: scale(.97); }
.herd-camera-button { position: fixed; right: max(var(--herd-s7), calc(env(safe-area-inset-right) + var(--herd-s1))); bottom: max(142px, calc(env(safe-area-inset-bottom) + 142px)); z-index: var(--herd-z-controls); width: 72px; height: 72px; border-radius: 50%; border: 1px solid var(--herd-line-strong); background: var(--herd-paper-sheer); color: var(--herd-ink); text-shadow: var(--herd-halo); font-size: 15px; font-weight: 500; letter-spacing: .03em; touch-action: none; }
.herd-customize-dock { box-sizing: border-box; position: fixed; left: 0; top: 0; bottom: 0; width: min(440px, 92vw); max-width: 440px; z-index: var(--herd-z-modal); display: flex; flex-direction: column; padding: max(var(--herd-s5), env(safe-area-inset-top)) max(var(--herd-s4), env(safe-area-inset-left)) max(var(--herd-s5), env(safe-area-inset-bottom)); background: rgba(246,238,222,.94); backdrop-filter: blur(16px); border-right: 1px solid var(--herd-line-strong); box-shadow: 6px 0 28px rgba(0,0,0,.15); overflow-y: auto; overflow-x: hidden; pointer-events: auto; }
.herd-customize-dock * { box-sizing: border-box; }
.herd-customize-drag-zone { position: fixed; left: 440px; right: 0; top: 0; bottom: 0; z-index: calc(var(--herd-z-modal) - 1); touch-action: none; cursor: grab; user-select: none; }
.herd-customize-drag-zone--active { cursor: grabbing; }
.herd-customize-hud { position: fixed; top: max(var(--herd-s4), env(safe-area-inset-top)); right: max(var(--herd-s5), env(safe-area-inset-right)); z-index: var(--herd-z-modal); display: flex; align-items: center; gap: var(--herd-s2); pointer-events: auto; }
.herd-customize-pill { display: flex; align-items: center; gap: var(--herd-s2); padding: 7px 14px; border: 1px solid var(--herd-line-strong); border-radius: var(--herd-round); background: var(--herd-paper-glass); font-size: var(--herd-small); color: var(--herd-ink); box-shadow: 0 2px 10px var(--herd-shadow); font-weight: 500; }
.herd-orbit-controls { display: flex; gap: 4px; }
.herd-orbit-btn { width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--herd-line); background: var(--herd-paper-glass); display: grid; place-items: center; font-size: 14px; cursor: pointer; color: var(--herd-ink); transition: background var(--herd-quick) var(--herd-ease); }
.herd-orbit-btn:hover { background: var(--herd-paper); }
.herd-angle-controls { display: flex; gap: 4px; background: var(--herd-paper-glass); padding: 3px; border: 1px solid var(--herd-line-strong); border-radius: var(--herd-round); }
.herd-angle-btn { padding: 4px 10px; border-radius: var(--herd-round); border: 1px solid transparent; background: transparent; font-size: 12px; font-weight: 500; cursor: pointer; color: var(--herd-ink-soft); transition: all var(--herd-quick) var(--herd-ease); white-space: nowrap; }
.herd-angle-btn:hover { color: var(--herd-ink); background: rgba(255,255,255,.5); }
.herd-angle-btn--active { background: rgba(116,90,58,.18); border-color: var(--herd-line-strong); color: var(--herd-ink); font-weight: 600; }
@media (max-width: 760px) {
  .herd-customize-dock { left: 0; right: 0; top: auto; bottom: 0; width: 100%; max-width: 100%; max-height: 58vh; border-right: none; border-top: 1px solid var(--herd-line-strong); border-radius: 20px 20px 0 0; }
  .herd-customize-drag-zone { left: 0; right: 0; top: 0; bottom: 58vh; }
}
.herd-tabs { display: flex; gap: var(--herd-s2); margin-bottom: var(--herd-s5); border-bottom: 1px solid var(--herd-line); padding-bottom: var(--herd-s3); width: 100%; }
.herd-tab { min-height: 38px; padding: 6px 16px; border: 1px solid var(--herd-line); border-radius: var(--herd-round); background: var(--herd-paper-glass); color: var(--herd-ink-soft); font-size: var(--herd-small); cursor: pointer; transition: all var(--herd-quick) var(--herd-ease); }
.herd-tab:hover { background: var(--herd-paper); color: var(--herd-ink); }
.herd-tab--active { background: rgba(116,90,58,.2); border-color: var(--herd-line-strong); color: var(--herd-ink); font-weight: 600; }
.herd-tab-content { display: grid; gap: var(--herd-s4); width: 100%; }
.herd-customize-desc { margin: 0; color: var(--herd-ink-soft); font-size: var(--herd-small); line-height: 1.4; }
.herd-studio .herd-customize-dock { left: 0; right: auto; top: 0; bottom: var(--studio-keyboard); width: var(--studio-panel); max-width: none; max-height: none; border-radius: 0; padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); overflow: hidden; }
.herd-studio .herd-customize-drag-zone { left: var(--studio-left); top: 64px; bottom: var(--studio-bottom); }
.herd-studio .herd-customize-hud { left: max(calc(var(--studio-left) + 8px), env(safe-area-inset-left)); right: max(8px, env(safe-area-inset-right)); top: max(8px, env(safe-area-inset-top)); height: 44px; min-width: 0; }
.herd-studio .herd-customize-pill { flex: 1; min-width: 0; box-shadow: none; padding: 8px; }
.herd-customize-pill span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.herd-studio .herd-orbit-btn { width: 44px; height: 44px; flex-shrink: 0; }
.herd-angle-select { display: none; min-width: 0; max-width: 132px; height: 44px; padding: 4px 8px; border: 1px solid var(--herd-line); border-radius: var(--herd-control); color: var(--herd-ink); background: var(--herd-paper-glass); font: inherit; }
.herd-studio-body { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 2px 2px 12px; }
.herd-studio .herd-panel__header { flex-shrink: 0; margin-bottom: 8px; }
.herd-studio .herd-tabs { flex-shrink: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin-bottom: 8px; padding-bottom: 8px; }
.herd-studio .herd-tab { min-width: 0; min-height: 44px; padding: 4px; font-size: 12px; }
.herd-studio .herd-tab-content { min-width: 0; gap: 8px; }
.herd-studio .herd-preset-details { min-width: 0; overflow-wrap: anywhere; }
.herd-studio input, .herd-studio select { font-size: 16px; }
.herd-studio .herd-rename-input, .herd-studio .herd-action-btn, .herd-studio .herd-scope-btn, .herd-studio .herd-stepper-btn { min-height: 44px; }
.herd-studio .herd-stepper-btn { min-width: 44px; }
.herd-studio .herd-sheep-hero-header, .herd-studio .herd-filter-bar, .herd-studio .herd-flock-scope { flex-wrap: wrap; }
.herd-studio .herd-search-field { flex: 1 1 100%; min-width: 100px; }
.herd-studio .herd-sheep-editor, .herd-studio .herd-sheep-hero-card { min-width: 0; }
.herd-studio .herd-flock-scope { display: grid; grid-template-columns: auto repeat(3, minmax(0, 1fr)); }
.herd-studio .herd-sheep-hero-card { padding: 8px; }
.herd-studio .herd-tab-content, .herd-studio .herd-sheep-editor, .herd-studio .herd-sheep-hero-card { grid-template-columns: minmax(0, 1fr); }
.herd-studio .herd-rename-row, .herd-studio .herd-preset-list { min-width: 0; }
.herd-studio .herd-registry-status, .herd-studio .herd-status-actions { flex-wrap: wrap; }
.herd-studio .herd-page-btn, .herd-studio .herd-link-btn, .herd-studio .herd-sheep-chip { min-height: 44px; }
.herd-studio .herd-breed-dropdown { flex: 1 1 100%; }
.herd-studio[data-bottom=true] .herd-customize-dock { left: 0; right: 0; top: auto; bottom: 0; width: 100%; height: var(--studio-panel); border-radius: 16px 16px 0 0; border-right: 0; border-top: 1px solid var(--herd-line); padding-bottom: max(8px, env(safe-area-inset-bottom)); }
.herd-studio[data-bottom=true] .herd-customize-dock { bottom: var(--studio-keyboard); max-height: calc(100dvh - var(--studio-keyboard) - 16px); }
@media (max-width: 1199px) {
  .herd-studio .herd-angle-controls { display: none; }
  .herd-angle-select { display: block; }
  .herd-studio .herd-panel__title { font-size: 22px; }
  .herd-studio .herd-customize-desc { display: none; }
  .herd-studio .herd-preset-list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .herd-studio .herd-preset-card { min-height: 52px; padding: 6px; gap: 6px; }
  .herd-studio .herd-preset-name { font-size: 13px; }
  .herd-studio .herd-preset-info { display: none; }
  .herd-studio .herd-swatch-circle { width: 24px; height: 24px; }
}
.herd-preset-list { display: grid; gap: var(--herd-s2); width: 100%; }
.herd-preset-card { display: flex; align-items: center; gap: var(--herd-s4); padding: var(--herd-s3) var(--herd-s4); border: 1px solid var(--herd-line); border-radius: var(--herd-control); background: rgba(244,234,215,.5); text-align: left; cursor: pointer; transition: all var(--herd-quick) var(--herd-ease); width: 100%; }
.herd-preset-card:hover { background: var(--herd-paper); border-color: var(--herd-line-strong); }
.herd-preset-card--selected { background: rgba(228,214,188,.9); border-color: var(--herd-line-strong); box-shadow: inset 0 0 0 1px var(--herd-line-strong); }
.herd-swatch-circle { width: 36px; height: 36px; border-radius: 50%; border: 2px solid var(--herd-paper); box-shadow: 0 1px 4px var(--herd-shadow); flex-shrink: 0; }
.herd-preset-details { display: grid; gap: 2px; }
.herd-preset-name { font-weight: 600; font-size: 15px; color: var(--herd-ink); }
.herd-preset-info { font-size: var(--herd-small); color: var(--herd-ink-soft); }
.herd-flock-scope { display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 4px; border-radius: var(--herd-round); background: rgba(218,199,158,.3); border: 1px solid var(--herd-line); width: 100%; }
.herd-scope-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--herd-ink-soft); margin-left: 6px; }
.herd-scope-btn { padding: 4px 10px; border-radius: var(--herd-round); border: 1px solid transparent; background: transparent; font-size: 12px; font-weight: 600; color: var(--herd-ink-soft); cursor: pointer; transition: all var(--herd-quick) var(--herd-ease); }
.herd-scope-btn:hover { color: var(--herd-ink); }
.herd-scope-btn--active { background: var(--herd-paper); border-color: var(--herd-line-strong); color: var(--herd-ink); box-shadow: 0 1px 3px var(--herd-shadow); }
.herd-sheep-editor { display: grid; gap: var(--herd-s3); width: 100%; }
.herd-sheep-hero-card { display: grid; gap: var(--herd-s3); padding: var(--herd-s3) var(--herd-s4); border-radius: var(--herd-control); background: rgba(244,234,215,.45); border: 1px solid var(--herd-line); width: 100%; }
.herd-sheep-hero-header { display: flex; align-items: center; justify-content: space-between; gap: var(--herd-s2); width: 100%; }
.herd-sheep-stepper { display: flex; align-items: center; gap: 6px; }
.herd-stepper-btn { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--herd-line); background: var(--herd-paper-glass); font-size: 15px; font-weight: 600; line-height: 1; cursor: pointer; color: var(--herd-ink); transition: background var(--herd-quick) var(--herd-ease); }
.herd-stepper-btn:hover { background: var(--herd-paper); border-color: var(--herd-line-strong); }
.herd-sheep-num { font-weight: 700; font-size: 15px; color: var(--herd-ink); font-variant-numeric: tabular-nums lining-nums; }
.herd-breed-badge { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: var(--herd-round); background: rgba(244,234,215,.7); border: 1px solid var(--herd-line); font-size: 12px; color: var(--herd-ink); font-weight: 500; }
.herd-mini-swatch { width: 12px; height: 12px; border-radius: 50%; border: 1px solid rgba(78,65,46,.3); display: inline-block; flex-shrink: 0; }
.herd-rename-row { display: flex; gap: 6px; align-items: center; width: 100%; }
.herd-rename-input { flex: 1; min-width: 0; min-height: 34px; border: 1px solid var(--herd-line); border-radius: var(--herd-round); padding: 4px 10px; background: var(--herd-paper-glass); font-size: 14px; color: var(--herd-ink); }
.herd-rename-input:focus-visible { outline: 2px solid rgba(47,105,183,.55); outline-offset: 1px; }
.herd-action-btn { min-height: 34px; padding: 4px 12px; border-radius: var(--herd-round); border: 1px solid var(--herd-line); background: var(--herd-paper-glass); font-size: 12px; font-weight: 600; cursor: pointer; color: var(--herd-ink); white-space: nowrap; flex-shrink: 0; transition: all var(--herd-quick) var(--herd-ease); }
.herd-action-btn:hover { background: var(--herd-paper); border-color: var(--herd-line-strong); }
.herd-action-btn--reset { color: var(--herd-ink-soft); font-weight: 500; }
.herd-breed-subtext { font-size: 11px; color: var(--herd-ink-soft); line-height: 1.35; }
.herd-dot-sep { color: var(--herd-line-strong); margin: 0 4px; }
.herd-filter-bar { display: flex; gap: 6px; align-items: center; width: 100%; }
.herd-search-field { flex: 1; min-width: 0; min-height: 32px; border: 1px solid var(--herd-line); border-radius: var(--herd-round); padding: 4px 10px; background: var(--herd-paper-glass); font-size: 12px; color: var(--herd-ink); }
.herd-search-field:focus-visible { outline: 2px solid rgba(47,105,183,.55); outline-offset: 1px; }
.herd-breed-dropdown { width: 142px; min-width: 0; min-height: 32px; border: 1px solid var(--herd-line); border-radius: var(--herd-round); padding: 4px 6px; background: var(--herd-paper-glass); font-size: 12px; color: var(--herd-ink); cursor: pointer; flex-shrink: 0; text-overflow: ellipsis; }
.herd-batch-pages { display: flex; gap: 4px; overflow-x: auto; padding: 2px 0; scrollbar-width: none; width: 100%; }
.herd-page-btn { padding: 2px 7px; border-radius: var(--herd-round); border: 1px solid var(--herd-line); background: var(--herd-paper-glass); font-size: 10px; cursor: pointer; font-variant-numeric: tabular-nums lining-nums; color: var(--herd-ink-soft); }
.herd-page-btn:hover { background: var(--herd-paper); color: var(--herd-ink); }
.herd-page-btn--active { background: var(--herd-paper); border-color: var(--herd-line-strong); color: var(--herd-ink); font-weight: 700; }
.herd-registry-status { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--herd-ink-soft); width: 100%; }
.herd-status-count { font-variant-numeric: tabular-nums lining-nums; font-weight: 500; }
.herd-status-actions { display: flex; gap: 8px; align-items: center; }
.herd-link-btn { background: transparent; border: none; padding: 2px 4px; font-size: 11px; color: var(--herd-ink); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.herd-link-btn:hover { color: var(--herd-line-strong); }
.herd-link-btn--reset { color: var(--herd-ink-soft); }
.herd-empty-hint { font-size: var(--herd-small); color: var(--herd-ink-soft); text-align: center; padding: var(--herd-s3); width: 100%; margin: 0; }
.herd-sheep-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(42px, 1fr)); gap: 6px; max-height: 200px; overflow-y: auto; padding: 6px; border: 1px solid var(--herd-line); border-radius: var(--herd-control); background: rgba(244,234,215,.2); width: 100%; }
.herd-sheep-chip { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 30px; padding: 2px 4px; border-radius: var(--herd-round); border: 1px solid var(--herd-line); background: var(--herd-paper-glass); cursor: pointer; font-size: 11px; font-variant-numeric: tabular-nums lining-nums; color: var(--herd-ink); transition: all var(--herd-quick) var(--herd-ease); }
.herd-sheep-chip:hover { background: var(--herd-paper); }
.herd-sheep-chip--active { background: rgba(116,90,58,.25); border-color: var(--herd-line-strong); font-weight: 700; box-shadow: inset 0 0 0 1px var(--herd-line-strong); }
.herd-sheep-chip--custom { box-shadow: inset 0 0 0 1px var(--herd-gold); font-weight: 600; }
.herd-nameplate-anchor {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  z-index: var(--herd-z-hud);
  will-change: transform, opacity;
  transform-origin: bottom center;
}
.herd-nameplate-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 16px 7px;
  border-radius: 7px;
  background: linear-gradient(180deg, #fdfbf7 0%, #f4ece0 60%, #eae0ce 100%);
  border: 2px solid #282016;
  box-shadow: 
    inset 0 0 0 1px rgba(198,162,86,.85),
    inset 0 1px 2px rgba(255,255,255,.6),
    0 4px 14px rgba(18,14,10,.38),
    0 1px 3px rgba(18,14,10,.25);
  color: #221b14;
  font-family: var(--herd-font);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.04em;
  line-height: 1;
  text-shadow: 0 1px 0 rgba(255,255,255,.5);
  white-space: nowrap;
  user-select: none;
}
.herd-nameplate-badge::after {
  content: '';
  position: absolute;
  bottom: -5px;
  left: 50%;
  transform: translateX(-50%) rotate(45deg);
  width: 8px;
  height: 8px;
  background: #eae0ce;
  border-right: 2px solid #282016;
  border-bottom: 2px solid #282016;
  box-shadow: 2px 2px 4px rgba(18,14,10,.25);
}
.herd-nameplate-rosette {
  color: #c6a256;
  font-size: 10px;
  line-height: 1;
  text-shadow: 0 0 2px rgba(198,162,86,.4);
  transform: translateY(-0.5px);
}
.herd-nameplate-title {
  display: inline-block;
}
.herd-nameplate-gleam {
  position: absolute;
  top: -20%;
  bottom: -20%;
  width: 32px;
  background: linear-gradient(105deg, transparent 0%, rgba(255,255,255,.65) 50%, transparent 100%);
  transform: skewX(-20deg);
  pointer-events: none;
  animation: herd-plaque-gleam 850ms cubic-bezier(.2,.8,.3,1) forwards;
}
@keyframes herd-plaque-gleam {
  0% { left: -50px; opacity: 0; }
  20% { opacity: 1; }
  100% { left: 160%; opacity: 0; }
}
[data-reduced-motion=true] *, [data-reduced-motion=true] *::before, [data-reduced-motion=true] *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; scroll-behavior: auto !important; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; } }
@media (max-width: 560px) {
  .herd-boot .il-links { --il-top: 16px; --il-right: 16px; }
  /* The question on one line and both answers on the next, never three rows. */
  .herd-language-offer span { flex-basis: 100%; }
  .herd-nameplate-badge { font-size: 14px; padding: 5px 14px 6px; }
  .herd-title-card { gap: var(--herd-s5); width: 100%; }
  .herd-boot .herd-title-card { padding-inline: 0; }
  .herd-title-actions { flex-direction: column; width: 100%; }
  .herd-title-actions .herd-button { width: min(100%, 260px); }
  .herd-title-tools { width: 100%; gap: var(--herd-s2); }
  .herd-title-tools .herd-button { padding-inline: 14px; }
  .herd-title { font-size: clamp(36px, 11vw, 46px); white-space: nowrap; }
  .herd-title-lockup { gap: var(--herd-s2); }
  .herd-panel { padding: var(--herd-s5); border-radius: 24px; }
  .herd-mine-runs li { grid-template-columns: 2.2ch auto 7.5ch auto; }
  .herd-run__bar { display: none; }
  .herd-run__time { text-align: right; }
  .herd-board-tabs { flex-wrap: wrap; }
  .herd-board-tabs .herd-size { min-width: 0; padding: 8px 13px; white-space: nowrap; }
  .herd-bindings { grid-template-columns: 1fr; }
  .herd-progress { width: 66px; height: 66px; }
  .herd-progress[data-flock-size="200"] .herd-progress__count { font-size: 10px; }
  .herd-timer { top: max(91px, calc(env(safe-area-inset-top) + 89px)); }
}
/* "Close" just fits its circle in English, and its translations do not. The title gives
   way first by wrapping, and Close takes its own row only when a single word leaves no
   room for it. */
html:not(:lang(en)) .herd-panel__header { flex-wrap: wrap; }
html:not(:lang(en)) .herd-panel__header > :first-child { flex: 1 1 0; min-width: min-content; }
html:not(:lang(en)) .herd-panel__header .herd-icon-button { flex: none; width: auto; margin-inline-start: auto; padding-inline: var(--herd-s3); }
/* A phone's browser bar takes about 80 px, so a 360 by 640 phone has about 560 px.
   Tighter spacing pays for the language picker's row and the links, and a phone's
   column of controls needs it sooner than a wide screen's row. */
@media (max-height: 640px), (max-height: 700px) and (max-width: 560px) {
  .herd-boot .herd-title-card { gap: var(--herd-s3); }
  .herd-title-card .herd-title-lockup { gap: var(--herd-s1); }
  .herd-title-card .herd-title-links { margin-top: 0; }
}
/* Short screens keep both play choices and the information links in one view. */
@media (max-height: 500px) {
  .herd-boot .herd-title-card { gap: var(--herd-s1); }
  .herd-title-card .herd-title { font-size: 36px; }
  .herd-title-card .herd-title-lockup { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 var(--herd-s3); }
  .herd-title-card .herd-size-row { padding-block: 0; }
  .herd-title-card .herd-title-links { margin-top: 0; }
}
/* Keep the menu above the community links. Let longer translations wrap and scroll. */
@media (max-height: 380px) and (min-width: 460px) and (max-width: 800px) {
  .herd-boot { padding-block: max(4px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-bottom)); }
  .herd-boot .herd-title-card {
    --herd-title-room: calc(max(4px, env(safe-area-inset-top)) + max(12px, env(safe-area-inset-bottom)));
    gap: 2px;
    padding: 0;
  }
  .herd-title-lockup .herd-kicker { display: none; }
  .herd-title-card .herd-title { font-size: 30px; }
  .herd-title-card .herd-title-actions { flex-direction: row; }
  .herd-title-actions .herd-button { width: auto; padding: 8px 16px; min-height: 44px; }
  .herd-title-card .herd-title-tools { gap: var(--herd-s2); }
  .herd-title-tools .herd-button { font-size: 15px; padding-inline: 12px; }
}
/* A landscape phone has the width and not the height: the result on the left and its
   actions on the right, where no list of times can push them out of view. */
@media (max-height: 500px) and (min-width: 561px) {
  .herd-panel--completion { width: min(92vw, 680px); display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 220px); column-gap: var(--herd-s6); padding-block: var(--herd-s5); }
  .herd-panel--completion > * { grid-column: 1; }
  .herd-panel--completion > .herd-panel-actions { grid-column: 2; grid-row: 1 / span 4; align-self: start; position: sticky; top: var(--herd-s5); margin-top: 0; }
}
/* The More games button: a short wide screen has room beside the menu at the bottom. Where the
   menu fills the whole screen the button gets a strip of its own under it. */
@media (max-height: 500px) and (min-width: 701px) {
  .herd-boot .il-links { top: auto; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); }
}
@media (max-height: 700px) and (max-width: 560px), (max-height: 500px) and (max-width: 700px), (max-height: 380px) and (max-width: 800px) {
  .herd-boot .il-links { top: auto; right: 50%; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); transform: translateX(50%); }
  .herd-boot .herd-title-card { max-height: calc(100vh - var(--herd-title-room) - 46px); max-height: calc(100dvh - var(--herd-title-room) - 46px); margin-bottom: 46px; }
}
/* A folding phone's cover screen is 280 wide, 4 px short of the sizes at their usual width. */
@media (max-width: 300px) {
  .herd-title-card .herd-size-row { width: 100%; }
  .herd-title-card .herd-size { flex: 1; min-width: 0; padding-inline: var(--herd-s2); }
}
`;

export function UiStyles() {
  return <style>{CSS}</style>;
}
