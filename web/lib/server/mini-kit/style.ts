// L'allure des mini-apps faites par un Pok : la même famille que le catalogue (github.com/open-pokko/mini-apps), clair et sombre.
// Le modèle n'écrit jamais de CSS : il nomme des morceaux (kit.ts), et c'est ici qu'ils deviennent beaux.
// La couleur de l'app (--accent) va derrière du texte sombre, jamais sur du texte.
export const STYLE = String.raw`
:root { --page: #FFFFFF; --card: #F4F4F5; --line: #E4E4E7; --ink: #0A0A0A; --soft: #5F5F68; --accent: #F97316; --dark: #0B0B0D; --bad: #C81E1E; }
@media (prefers-color-scheme: dark) { :root { --page: #1A1A1C; --card: #26262A; --line: #3A3A40; --ink: #F4F4F5; --soft: #A1A1AA; --bad: #FF8A8A; } }
* { box-sizing: border-box; margin: 0; }
html { background: var(--page); }
body { min-height: 100vh; background: var(--page); color: var(--ink); font: 16px/1.45 Geist, system-ui, sans-serif; -webkit-tap-highlight-color: transparent; overflow-wrap: anywhere; }
button, input, textarea, select { font: inherit; color: inherit; }
button { border: 0; background: none; cursor: pointer; touch-action: manipulation; }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
[hidden] { display: none !important; }
.i { flex: none; width: 1.25em; height: 1.25em; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

#root { display: grid; gap: 12px; max-width: 600px; margin: 0 auto; padding: 24px 16px 48px; }
#root.tabbed { padding-bottom: 112px; }
#root > *, .stack > * { min-width: 0; }
.stack { display: grid; gap: 12px; }
.top { margin-bottom: 8px; }
h1 { font-size: 32px; font-weight: 700; line-height: 1.08; letter-spacing: -0.04em; text-wrap: balance; }
h2 { margin-top: 16px; font-size: 15px; font-weight: 600; color: var(--soft); }
.under { margin-top: 6px; color: var(--soft); }
.card { padding: 18px; border-radius: 22px; background: var(--card); }
.card > h3, .head { margin-bottom: 12px; font-size: 15px; font-weight: 600; }
.card .card { padding: 0; border-radius: 0; background: none; }
.text { color: var(--soft); white-space: pre-line; }
.text.big { color: var(--ink); font-size: 24px; font-weight: 650; line-height: 1.25; letter-spacing: -0.02em; text-wrap: balance; }
.fresh > * { animation: rise .35s cubic-bezier(.2,.8,.2,1) both; }
.fresh > :nth-child(2) { animation-delay: .04s; } .fresh > :nth-child(3) { animation-delay: .08s; } .fresh > :nth-child(n+4) { animation-delay: .12s; }
@keyframes rise { from { opacity: 0; transform: translateY(10px); } }

.hero { position: relative; display: flex; align-items: center; gap: 16px; min-height: 148px; padding: 22px; border-radius: 28px; background: var(--accent); color: var(--dark); }
.hero > .says { flex: 1; min-width: 0; container-type: inline-size; }
.hero .label { font-size: 15px; font-weight: 600; }
.hero .value { margin: 6px 0; font-size: clamp(22px, calc(100cqi / (var(--n) * .6)), 56px); white-space: nowrap; font-weight: 700; line-height: 1; letter-spacing: -0.05em; font-variant-numeric: tabular-nums; }
 .hero .value.words { font-size: 27px; white-space: normal; line-height: 1.12; letter-spacing: -0.03em; text-wrap: balance; }
.hero .note { font-size: 15px; }
.hero > .i { width: 64px; height: 64px; stroke-width: 1.5; }
.ring { position: relative; flex: none; width: 96px; height: 96px; }
.ring svg.track { display: block; width: 100%; height: 100%; transform: rotate(-90deg); }
.ring circle { fill: none; stroke-width: 11; stroke: rgb(11 11 13 / .16); }
.ring .fill { stroke: var(--dark); stroke-linecap: round; transition: stroke-dashoffset .7s cubic-bezier(.2,.8,.2,1); }
.ring > span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 19px; font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }

.stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.stats:not(.three) .stat:last-child:nth-child(odd) { grid-column: 1 / -1; }
.stats.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.stats.three .stat { padding: 14px 12px; }
.stats.three b { font-size: 22px; }
.stat { padding: 16px; border-radius: 20px; background: var(--card); }
.stat .i { display: block; margin-bottom: 10px; color: var(--soft); }
.stat b { display: block; font-size: 25px; font-weight: 700; line-height: 1.1; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
.stat span { display: block; margin-top: 4px; font-size: 14px; line-height: 1.3; color: var(--soft); }

.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 10px 20px; border-radius: 16px; font-weight: 600; line-height: 1.2; background: var(--card); transition: transform .15s, opacity .15s; }
.btn.main { width: 100%; min-height: 56px; border-radius: 18px; font-size: 17px; background: var(--ink); color: var(--page); }
.btn.wide { width: 100%; }
.btn.danger { color: var(--bad); }
.btn:active, .tile:active, .chip:active { transform: scale(.97); }
.btn:disabled { opacity: .4; cursor: default; }
.card .btn:not(.main), dialog .btn:not(.main) { background: var(--page); }
.row-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
.row-buttons > .btn { flex: 1 1 auto; width: auto; min-width: 96px; }

.list { display: grid; gap: 8px; padding: 0; list-style: none; }
.item { display: flex; align-items: center; min-height: 64px; border-radius: 18px; background: var(--card); overflow: hidden; }
.card .item { min-height: 56px; border-radius: 0; background: none; border-top: 1px solid var(--line); }
.card .item:first-child { border-top: 0; } .card .list { gap: 0; } .card .item .open { padding-inline: 4px; }
.item .open { flex: 1; display: flex; align-items: center; gap: 14px; min-width: 0; min-height: 64px; padding: 10px 16px; text-align: left; }
.item .tick + .open { padding-left: 4px; }
.item .badge { flex: none; display: grid; place-items: center; width: 42px; height: 42px; border-radius: 13px; font-weight: 700; font-size: 17px; color: var(--dark); background: var(--tone, var(--accent)); }
.item .words { flex: 1; min-width: 0; }
.item b { display: block; font-weight: 600; line-height: 1.3; }
.item small { display: block; margin-top: 1px; font-size: 14px; line-height: 1.35; color: var(--soft); }
.item .value { flex: none; max-width: 45%; font-weight: 650; text-align: right; font-variant-numeric: tabular-nums; }
.item .act { flex: none; display: grid; place-items: center; width: 48px; height: 48px; margin-right: 6px; border-radius: 14px; color: var(--soft); }
.item .act:hover { color: var(--ink); }
.item.done b { color: var(--soft); text-decoration: line-through; } .item.done .badge { opacity: .5; }
.tick { flex: none; display: grid; place-items: center; width: 54px; height: 56px; }
.tick i { display: grid; place-items: center; width: 28px; height: 28px; border: 2px solid var(--soft); border-radius: 50%; color: transparent; transition: background .2s, border-color .2s; }
.tick[aria-checked=true] i { background: var(--accent); border-color: var(--accent); color: var(--dark); animation: pop .3s; }
.tick .i { width: 16px; height: 16px; stroke-width: 3.5; }
@keyframes pop { 40% { transform: scale(1.2); } }
.group { margin: 12px 0 6px; font-size: 14px; font-weight: 600; color: var(--soft); } .group:first-child { margin-top: 0; }
.empty { display: grid; justify-items: center; gap: 14px; padding: 36px 24px; border-radius: 22px; background: var(--card); text-align: center; color: var(--soft); text-wrap: balance; }
.card .empty { padding: 12px 0; }
.empty .mark { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 22px; background: var(--accent); color: var(--dark); font-size: 24px; }

form { display: grid; gap: 16px; }
form.quick { display: flex; gap: 8px; } form.quick .field { flex: 1; min-width: 0; } form.quick .field > span { position: absolute; clip-path: inset(50%); } form.quick .btn { min-height: 52px; background: var(--ink); color: var(--page); }
.field { display: grid; gap: 7px; min-width: 0; border: 0; padding: 0; position: relative; }
.field > span, .field > legend { padding: 0; font-size: 14px; font-weight: 600; }
.field > legend { margin-bottom: 7px; }
.field > span small { font-size: 14px; font-weight: 400; color: var(--soft); }
.input { width: 100%; min-width: 0; min-height: 52px; padding: 12px 16px; border: 1.5px solid var(--line); border-radius: 16px; background: var(--page); appearance: none; }
textarea.input { min-height: 104px; resize: vertical; } .input:focus { outline: none; border-color: var(--ink); } .input::placeholder { color: var(--soft); opacity: 1; }
.unit { position: relative; display: block; }
.unit .input { padding-right: 56px; font-weight: 600; font-variant-numeric: tabular-nums; }
.unit i { position: absolute; right: 16px; top: 0; bottom: 0; display: grid; place-items: center; font-style: normal; color: var(--soft); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { position: relative; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 16px; border: 1.5px solid var(--line); border-radius: 99px; background: var(--page); font-size: 15px; font-weight: 550; cursor: pointer; transition: transform .15s; }
.chip input { position: absolute; inset: 0; opacity: 0; cursor: pointer; margin: 0; width: 100%; height: 100%; }
.chip:has(input:checked), .chip[aria-pressed=true] { background: var(--ink); border-color: var(--ink); color: var(--page); }
.chip:has(:focus-visible) { outline: 2px solid var(--ink); outline-offset: 2px; }
.chip .dot { width: 12px; height: 12px; border-radius: 50%; background: var(--tone); }
.seg { display: flex; padding: 4px; gap: 2px; border-radius: 16px; background: var(--card); } .card .seg, dialog .seg { background: var(--page); }
.seg button { flex: 1; min-width: 0; min-height: 42px; padding: 6px 8px; border-radius: 12px; font-size: 15px; font-weight: 600; color: var(--soft); } .seg button[aria-pressed=true] { background: var(--ink); color: var(--page); }
.switch { display: flex; align-items: center; gap: 12px; min-height: 48px; font-weight: 550; cursor: pointer; } .switch span { flex: 1; }
.switch input { appearance: none; flex: none; width: 52px; height: 32px; margin: 0; border-radius: 99px; background: var(--soft); cursor: pointer; transition: background .2s; }
.switch input::after { content: ""; display: block; width: 26px; height: 26px; margin: 3px; border-radius: 50%; background: var(--page); transition: transform .2s; }
.switch input:checked { background: var(--accent); }
.switch input:checked::after { transform: translateX(20px); background: var(--dark); }
.slide { display: flex; align-items: center; gap: 14px; }
.slide output { min-width: 56px; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
input[type=range] { flex: 1; min-width: 0; height: 32px; accent-color: var(--accent); }
.stars { display: flex; gap: 2px; margin-left: -8px; } .stars button { display: grid; place-items: center; width: 44px; height: 44px; font-size: 22px; color: var(--soft); } .stars .on .i { fill: var(--accent); stroke: var(--accent); }

.count { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.count .mid { flex: 1; min-width: 0; text-align: center; }
.count b { display: block; font-size: 40px; font-weight: 700; line-height: 1.05; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
.count .mid span { font-size: 14px; color: var(--soft); }
.count button { flex: none; display: grid; place-items: center; width: 56px; height: 56px; border-radius: 20px; background: var(--page); font-size: 20px; }
.count button.more { background: var(--accent); color: var(--dark); }
.count button:active { transform: scale(.94); }
.count button:disabled { opacity: .4; }
.prog .line { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 8px; font-weight: 600; }
.prog .line span:last-child { flex: none; max-width: 60%; font-weight: 500; color: var(--soft); text-align: right; font-variant-numeric: tabular-nums; }
.prog .track { height: 12px; border-radius: 99px; background: var(--line); overflow: hidden; }
.prog .track i { display: block; height: 100%; min-width: 12px; border-radius: 99px; background: var(--tone, var(--accent)); transition: width .6s cubic-bezier(.2,.8,.2,1); }
.prog .track i.none { min-width: 0; }
.progs { display: grid; gap: 18px; }

.said { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.said h3 { font-size: 15px; font-weight: 600; }
.said output { flex: none; max-width: 60%; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
.said output small { font-size: 14px; font-weight: 500; color: var(--soft); }
.bars { display: flex; align-items: stretch; gap: 6px; height: 168px; }
.bars button { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; padding: 0; }
.bars .tube { flex: 1; display: flex; align-items: flex-end; width: 100%; max-width: 52px; margin: 0 auto; border-radius: 10px; background: var(--line); overflow: hidden; }
.bars .tube i { width: 100%; border-radius: 10px; background: var(--tone, var(--accent)); opacity: .55; transition: height .6s cubic-bezier(.2,.8,.2,1), opacity .2s; }
.bars [aria-pressed=true] .tube i { opacity: 1; }
.bars span { width: 100%; font-size: 12px; line-height: 1.3; text-align: center; color: var(--soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bars [aria-pressed=true] span { color: var(--ink); font-weight: 650; }
.bars.many { gap: 3px; }
.bars.many .tube { border-radius: 5px; }
.bars.many .tube i { border-radius: 5px; }
.plot { position: relative; height: 150px; }
.plot svg { display: block; width: 100%; height: 100%; overflow: visible; }
.plot .area { fill: var(--accent); opacity: .16; }
.plot .curve { fill: none; stroke: var(--accent); stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.plot .base { stroke: var(--line); vector-effect: non-scaling-stroke; }
.plot .point { position: absolute; width: 16px; height: 16px; margin: -8px; border: 3px solid var(--card); border-radius: 50%; background: var(--accent); pointer-events: none; }
.plot input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.plot:has(:focus-visible) { outline: 2px solid var(--ink); outline-offset: 6px; border-radius: 8px; }
.ends { display: flex; justify-content: space-between; margin-top: 10px; font-size: 12px; color: var(--soft); }
.donut { display: flex; align-items: center; gap: 22px; }
.donut .wheel { position: relative; flex: none; width: 128px; height: 128px; }
.donut svg.pie { width: 100%; height: 100%; transform: rotate(-90deg); }
.donut circle { fill: none; stroke-width: 17; }
.donut .wheel > span { position: absolute; inset: 22px; display: grid; place-items: center; font-size: 17px; font-weight: 700; letter-spacing: -0.03em; text-align: center; line-height: 1.1; }
.legend { flex: 1; min-width: 0; display: grid; gap: 9px; padding: 0; list-style: none; font-size: 15px; }
.legend li { display: flex; align-items: center; gap: 8px; }
.legend i { flex: none; width: 10px; height: 10px; border-radius: 4px; background: var(--tone); }
.legend span { flex: 1; min-width: 0; }
.legend b { font-weight: 650; font-variant-numeric: tabular-nums; }
@media (max-width: 359px) { .donut { flex-direction: column; align-items: stretch; } .donut .wheel { margin: 0 auto; } }

.days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; }
.days > span { font-size: 12px; text-align: center; color: var(--soft); }
.day { position: relative; display: grid; place-items: center; aspect-ratio: 1; min-width: 0; padding: 0; border-radius: 12px; background: var(--page); font-size: 14px; font-weight: 550; font-variant-numeric: tabular-nums; isolation: isolate; }
.day i { position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: var(--accent); opacity: var(--full, 0); }
.day.on { color: var(--dark); }
.day.today { box-shadow: inset 0 0 0 2px var(--ink); }
.day:disabled { cursor: default; opacity: 1; }
.day.later { background: none; color: var(--soft); }
.month { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; font-weight: 600; }
.month button { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; }
.month button:disabled { opacity: .3; }
.week { display: flex; gap: 6px; }
.week > * { flex: 1; min-width: 0; display: grid; justify-items: center; gap: 6px; padding: 0; font-size: 12px; color: var(--soft); }
.week i { display: grid; place-items: center; width: 100%; max-width: 42px; aspect-ratio: 1; border-radius: 13px; background: var(--page); color: transparent; }
.week .on i { background: var(--accent); color: var(--dark); }
.week .now { color: var(--ink); font-weight: 700; }
.week .now:not(.on) i { box-shadow: inset 0 0 0 2px var(--ink); }

.clock { display: grid; justify-items: center; gap: 18px; }
.clock .face { position: relative; width: min(240px, 100%); aspect-ratio: 1; }
.clock svg.track { width: 100%; height: 100%; transform: rotate(-90deg); }
.clock circle { fill: none; stroke: var(--line); stroke-width: 7; }
.clock .fill { stroke: var(--accent); stroke-linecap: round; }
.clock .face > div { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
.clock b { font-size: 52px; font-weight: 700; line-height: 1; letter-spacing: -0.05em; font-variant-numeric: tabular-nums; }
.clock .face span { margin-top: 6px; color: var(--soft); }
.clock .keys { display: flex; gap: 8px; width: 100%; } .clock .keys .btn { flex: 1 1 0; width: auto; min-height: 56px; padding-inline: 10px; }

.answers { display: grid; gap: 8px; }
.answer { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 60px; padding: 12px 18px; border-radius: 18px; background: var(--card); font-size: 17px; font-weight: 600; line-height: 1.25; text-align: left; transition: transform .15s, background .2s; }
.answer span { flex: 1; min-width: 0; }
.answer:active:not(:disabled) { transform: scale(.98); }
.answer:disabled { cursor: default; color: var(--soft); }
.answer.right { background: #4ADE80; color: var(--dark); animation: pop .3s; }
.answer.wrong { background: #F87171; color: var(--dark); }
.asked { padding: 12px 0 8px; }
.asked .text.big { font-size: 28px; }
.board { display: grid; gap: 6px; width: 100%; max-width: 480px; margin: 0 auto; touch-action: manipulation; }
.board.swipe, canvas.swipe { touch-action: none; }
.cell { display: grid; place-items: center; aspect-ratio: 1; min-width: 0; padding: 0; border-radius: var(--round, 16px); background: var(--tone, var(--card)); font-size: var(--size, 24px); font-weight: 700; letter-spacing: -0.02em; line-height: 1; transition: transform .12s, background .2s; overflow: hidden; }
.cell.toned { color: var(--dark); }
.cell:active:not(:disabled) { transform: scale(.94); }
.cell:disabled { cursor: default; }
.cell.flip { animation: flip .3s; }
.cell.faded { opacity: .45; }
.cell.gone { visibility: hidden; }
@keyframes flip { from { transform: rotateY(90deg); } }
canvas.game { display: block; width: 100%; max-width: 480px; margin: 0 auto; border-radius: 22px; background: var(--card); }
.pad { display: grid; grid-template-columns: repeat(3, 60px); justify-content: center; gap: 6px; }
.pad button { display: grid; place-items: center; height: 56px; border-radius: 18px; background: var(--card); font-size: 20px; }
.pad button:active { background: var(--accent); color: var(--dark); }
.pad [data-go=up] { grid-column: 2; }
.pad [data-go=left] { grid-column: 1; }
@media (hover: hover) { .pad { display: none; } }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .row > * { flex: 1 1 120px; min-width: 0; }

.tabs { position: fixed; z-index: 5; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; gap: 2px; width: max-content; max-width: calc(100vw - 24px); padding: 6px; border-radius: 26px; background: var(--ink); color: var(--page); box-shadow: 0 12px 32px rgb(0 0 0 / .24); }
.tabs button { display: grid; justify-items: center; align-content: center; gap: 3px; flex: 0 1 auto; min-width: 64px; min-height: 54px; padding: 6px 14px; border-radius: 20px; font-size: 12px; font-weight: 600; line-height: 1.15; }
.tabs button[aria-current=page] { background: var(--accent); color: var(--dark); }
.tabs .i { font-size: 17px; }
@media (max-width: 359px) { .tabs button { min-width: 0; padding-inline: 8px; font-size: 11px; letter-spacing: -0.02em; } }
.tabs button span { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tabs :focus-visible { outline-color: var(--page); outline-offset: -4px; }
dialog { width: min(560px, 100%); max-width: 100%; max-height: 92vh; margin: auto auto 0; padding: 20px 18px 24px; border: 0; border-radius: 28px 28px 0 0; background: var(--card); color: var(--ink); overflow-y: auto; overscroll-behavior: contain; }
dialog[open] { animation: sheet .28s cubic-bezier(.2,.8,.2,1); }
dialog::backdrop { background: rgb(0 0 0 / .5); }
@keyframes sheet { from { transform: translateY(40px); opacity: 0; } }
@media (min-width: 620px) { dialog { margin: auto; border-radius: 28px; } }
dialog .head { display: flex; align-items: center; gap: 12px; margin: 0 0 16px; }
dialog .head h2 { flex: 1; min-width: 0; margin: 0; font-size: 22px; font-weight: 700; line-height: 1.15; letter-spacing: -0.03em; color: var(--ink); }
dialog .head button { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; background: var(--page); }
dialog .item { background: var(--page); }
.toast { position: fixed; z-index: 9; left: 50%; bottom: 100px; transform: translateX(-50%); display: flex; align-items: center; gap: 14px; width: max-content; max-width: calc(100vw - 32px); padding: 8px 10px 8px 18px; min-height: 48px; border: 0; border-radius: 18px; margin: 0; background: var(--ink); color: var(--page); font-weight: 550; box-shadow: 0 12px 32px rgb(0 0 0 / .24); animation: toast .25s; inset-inline-end: auto; top: auto; overflow: visible; }
.toast button { min-height: 36px; padding: 4px 12px; border-radius: 12px; background: var(--accent); color: var(--dark); font-weight: 650; }
.toast span { padding-right: 8px; }
@keyframes toast { from { opacity: 0; transform: translate(-50%, 12px); } }
.confetti { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; border: 0; padding: 0; margin: 0; background: none; max-width: none; max-height: none; }
@media (prefers-reduced-motion: reduce) { *, *::after { animation: none !important; transition: none !important; } }
`.trim();
