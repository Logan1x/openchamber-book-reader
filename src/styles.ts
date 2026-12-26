import literataNormal from '@fontsource-variable/literata/files/literata-latin-wght-normal.woff2';
import literataItalic from '@fontsource-variable/literata/files/literata-latin-wght-italic.woff2';

const FONTS = `
@font-face{font-family:"Literata";src:url(${literataNormal}) format("woff2");font-weight:200 900;font-style:normal;font-display:swap}
@font-face{font-family:"Literata";src:url(${literataItalic}) format("woff2");font-weight:200 900;font-style:italic;font-display:swap}
`;

const CSS = `
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:var(--oc-bg,#fff);color:var(--oc-fg,#1f2328);font-family:var(--oc-font,system-ui,-apple-system,"Segoe UI",sans-serif);font-size:13px;line-height:1.45}
#root{height:100%}
[hidden]{display:none!important}
button{font:inherit}
.br-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.br-panel{display:flex;flex-direction:column;height:100%;min-height:0}

/* ---- shared app-chrome buttons (library) ---- */
.br-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border:1px solid var(--oc-border,currentColor);border-radius:var(--oc-radius,8px);background:var(--oc-elevated,transparent);color:var(--oc-elevated-fg,var(--oc-fg,inherit));font-size:12.5px;font-weight:500;line-height:1;white-space:nowrap;cursor:pointer}
.br-btn:hover:not(:disabled){background:var(--oc-hover,transparent)}
.br-btn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--oc-focus,var(--oc-primary,currentColor))}
.br-btn:disabled{opacity:.5;cursor:default}
.br-btn-primary{border-color:var(--oc-primary,currentColor);background:var(--oc-primary,currentColor);color:var(--oc-primary-fg,#fff)}
.br-btn-primary:hover:not(:disabled){background:var(--oc-primary,currentColor);filter:brightness(.94)}
.br-btn-sm{height:28px;padding:0 10px;font-size:12px}
.br-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border:0;border-radius:8px;background:transparent;color:inherit;cursor:pointer;flex:0 0 auto}
.br-icon-btn:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.br-icon-btn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--rd-accent,var(--oc-focus,currentColor))}
.br-icon-btn svg{display:block}

.br-banner{margin:10px 12px 0;padding:8px 10px;border:1px solid var(--oc-error,currentColor);border-radius:var(--oc-radius,8px);background:color-mix(in srgb,var(--oc-error,#c62828) 9%,transparent);color:var(--oc-error-text,var(--oc-fg,inherit));font-size:12px;overflow-wrap:anywhere}
.br-main{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden}

/* ---- library ---- */
.br-library{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}
.br-lib-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 14px 8px 16px}
.br-lib-title{margin:0;font-size:18px;font-weight:650;letter-spacing:-.015em;line-height:1.2}
.br-books{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:2px;padding:2px 8px 22px}
.br-drop{outline:2px dashed var(--oc-primary,#b45309);outline-offset:-6px;background:color-mix(in srgb,var(--oc-primary,#b45309) 5%,transparent)}
.br-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:30px 8px;color:var(--oc-muted,inherit);font-size:12.5px}
.br-spinner{width:14px;height:14px;border:2px solid color-mix(in srgb,currentColor 25%,transparent);border-top-color:currentColor;border-radius:50%;animation:br-spin .8s linear infinite;flex:0 0 auto}
@keyframes br-spin{to{transform:rotate(360deg)}}
.br-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:42px 18px 22px;color:var(--oc-muted,inherit)}
.br-empty-icon{display:flex;align-items:center;justify-content:center;width:46px;height:46px;border-radius:12px;background:var(--oc-muted-surface,var(--oc-hover,transparent));margin-bottom:4px;color:var(--oc-muted,inherit)}
.br-empty-title{font-size:13.5px;font-weight:600;color:var(--oc-fg,inherit)}
.br-empty-copy{font-size:12px;max-width:250px;line-height:1.5}
.br-empty strong{font-weight:600;color:var(--oc-fg,inherit)}
.br-book-row{display:flex;align-items:flex-start;gap:2px;border-radius:10px}
.br-book{flex:1 1 auto;min-width:0;display:flex;align-items:flex-start;gap:12px;padding:9px 8px;border:0;border-radius:10px;background:transparent;color:inherit;text-align:left;cursor:pointer}
.br-book:hover{background:var(--oc-hover,transparent)}
.br-book:focus-visible{outline:none;box-shadow:0 0 0 2px var(--oc-focus,var(--oc-primary,currentColor))}
.br-book-cover{position:relative;flex:0 0 auto;width:48px;height:70px;border-radius:3px 5px 5px 3px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.32),0 0 0 1px rgba(0,0,0,.1);background:#2a2622}
.br-book-cover::after{content:'';position:absolute;inset:0;box-shadow:inset 2px 0 0 rgba(255,255,255,.16);pointer-events:none;border-radius:inherit}
.br-book-cover img{display:block;width:100%;height:100%;object-fit:cover}
.br-cover-fallback{display:flex;align-items:center;justify-content:center;width:100%;height:100%;color:#f3eadb;font-family:Georgia,"Liberation Serif",serif;font-size:21px;font-weight:600;letter-spacing:-.02em;line-height:1}
.br-cover-fallback[data-palette="0"]{background:linear-gradient(155deg,#8a5a35,#5b3820)}
.br-cover-fallback[data-palette="1"]{background:linear-gradient(155deg,#3e6b5c,#203f36)}
.br-cover-fallback[data-palette="2"]{background:linear-gradient(155deg,#44546f,#222d40)}
.br-cover-fallback[data-palette="3"]{background:linear-gradient(155deg,#7a3b3f,#471f22)}
.br-cover-fallback[data-palette="4"]{background:linear-gradient(155deg,#6d5a3a,#3a2f1d)}
.br-cover-fallback[data-palette="5"]{background:linear-gradient(155deg,#5a4a6d,#30263c)}
.br-book-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px;padding-top:2px}
.br-book-title{font-size:13.5px;font-weight:600;line-height:1.32;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.br-book-author{font-size:12px;color:var(--oc-muted,inherit);line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.br-book-progress{display:flex;flex-direction:column;gap:5px;margin-top:7px}
.br-book-meta{font-size:11px;color:var(--oc-muted,inherit);line-height:1.3;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.br-book-bar{display:block;height:2.5px;border-radius:99px;background:color-mix(in srgb,var(--oc-muted,#888) 24%,transparent);overflow:hidden}
.br-book-bar>i{display:block;height:100%;border-radius:inherit;background:var(--oc-primary,#b45309)}
.br-remove{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:28px;margin-top:7px;padding:0 6px;border:0;border-radius:7px;background:transparent;color:var(--oc-muted,inherit);font-size:11px;font-weight:500;white-space:nowrap;cursor:pointer;opacity:.72}
.br-book-row:hover .br-remove,.br-remove:focus-visible{opacity:1}
.br-remove:hover{background:color-mix(in srgb,var(--oc-error,#dc2626) 10%,transparent);color:var(--oc-error-text,var(--oc-error,#dc2626));opacity:1}
.br-remove:focus-visible{outline:none;box-shadow:0 0 0 2px var(--oc-focus,var(--oc-primary,currentColor))}
.br-remove-confirm{padding:0 8px;border:1px solid var(--oc-error,currentColor);color:var(--oc-error-text,var(--oc-error,currentColor));background:color-mix(in srgb,var(--oc-error,#dc2626) 10%,transparent);opacity:1;height:26px;margin-top:8px}
.br-remove svg{display:block}

/* ---- reader surface + themes ---- */
.br-reader{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden;background:var(--rd-bg);color:var(--rd-fg);font-family:var(--oc-font,system-ui,-apple-system,"Segoe UI",sans-serif);font-size:13px;line-height:1.45;--rd-size:17px;--rd-leading:1.68;--rd-font:"Literata",Georgia,serif;--rd-pad:22px}
.br-reader[data-theme="paper"]{--rd-bg:#fdfdfc;--rd-fg:#1f1d1a;--rd-muted:#66625b;--rd-line:rgba(31,29,26,.12);--rd-sheet:#ffffff;--rd-tint:rgba(132,81,31,.10);--rd-accent:#84511f;--rd-shadow:0 16px 40px rgba(31,29,26,.2),0 2px 8px rgba(31,29,26,.09)}
.br-reader[data-theme="sepia"]{--rd-bg:#faf3e4;--rd-fg:#3a2a1c;--rd-muted:#6e5c48;--rd-line:rgba(58,42,28,.14);--rd-sheet:#fffaf0;--rd-tint:rgba(124,74,31,.11);--rd-accent:#7a4a20;--rd-shadow:0 16px 40px rgba(58,42,28,.22),0 2px 8px rgba(58,42,28,.09)}
.br-reader[data-theme="dark"]{--rd-bg:#1a1917;--rd-fg:#d7d0c3;--rd-muted:#a39a8c;--rd-line:rgba(215,208,195,.15);--rd-sheet:#24221f;--rd-tint:rgba(213,161,106,.14);--rd-accent:#d5a16a;--rd-shadow:0 16px 40px rgba(0,0,0,.5),0 2px 8px rgba(0,0,0,.32)}
.br-reader ::selection{background:color-mix(in srgb,var(--rd-accent) 28%,transparent);color:inherit}
.br-reader-progress{position:absolute;top:0;left:0;right:0;height:2px;z-index:5;pointer-events:none}
.br-progress-fill{display:block;height:100%;width:0;background:var(--rd-accent);opacity:.85;transition:width .15s linear}
.br-reader-top{flex:0 0 auto;display:flex;align-items:center;gap:2px;min-height:48px;padding:calc(8px + env(safe-area-inset-top,0px)) 8px 6px}
.br-reader-top .br-icon-btn{color:var(--rd-fg)}
.br-reader-top .br-icon-btn:focus-visible{box-shadow:0 0 0 2px var(--rd-accent)}
.br-aa{width:36px;font-size:14px;font-weight:600;letter-spacing:.01em}
.br-reader-heading{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px;padding:0 6px}
.br-reader-book{font-size:12.5px;font-weight:600;line-height:1.3;letter-spacing:-.005em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--rd-fg)}
.br-reader-chapter{font-size:11px;font-weight:500;line-height:1.3;color:var(--rd-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.br-reader-tools{display:flex;align-items:center;gap:0;flex:0 0 auto}
.br-reader-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scroll-behavior:smooth;padding:6px 0 30px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--rd-fg) 24%,transparent) transparent}
.br-reader-scroll:focus{outline:none}
.br-reader-scroll:focus-visible{outline:2px solid color-mix(in srgb,var(--rd-accent) 55%,transparent);outline-offset:-2px}
.br-reader-scroll::-webkit-scrollbar{width:8px}
.br-reader-scroll::-webkit-scrollbar-track{background:transparent}
.br-reader-scroll::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--rd-fg) 22%,transparent);border-radius:99px;border:2px solid transparent;background-clip:padding-box}
.br-opening{flex:1 1 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;color:var(--rd-muted);font-size:12.5px;text-align:center}
.br-opening-title{font-family:"Literata",Georgia,serif;font-size:17px;font-weight:600;color:var(--rd-fg);line-height:1.35}

/* ---- chapter typography ---- */
.br-chapter{width:100%;max-width:42rem;margin:0 auto;padding:2px var(--rd-pad) 0}
.br-chapter-body{font-family:var(--rd-font);font-size:var(--rd-size);line-height:var(--rd-leading);color:var(--rd-fg);font-kerning:normal;font-optical-sizing:auto;text-rendering:optimizeLegibility;overflow-wrap:break-word;hyphens:auto;-webkit-hyphens:auto}
.br-chapter-body :not(a):not(code):not(pre):not(kbd):not(samp){color:inherit!important}
.br-chapter-body :not(code):not(pre):not(kbd):not(samp):not(svg):not(svg *){font-family:inherit!important}
.br-chapter-body [style]{background-color:transparent!important}
.br-chapter-body a,.br-chapter-body a *{color:var(--rd-accent)!important;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:2.5px;text-decoration-color:color-mix(in srgb,var(--rd-accent) 45%,transparent);cursor:pointer}
.br-chapter-body a:hover{text-decoration-color:var(--rd-accent)}
.br-chapter-body p{margin:0 0 .82em;text-align:left}
.br-chapter-body p:empty{height:.7em;margin-bottom:0}
.br-chapter-body h1,.br-chapter-body h2,.br-chapter-body h3,.br-chapter-body h4,.br-chapter-body h5,.br-chapter-body h6{font-weight:650;line-height:1.25;text-align:left;hyphens:none;-webkit-hyphens:none;margin:1.5em 0 .55em;text-wrap:balance;letter-spacing:-.005em}
.br-chapter-body h1:first-child,.br-chapter-body h2:first-child,.br-chapter-body h3:first-child{margin-top:.4em}
.br-chapter-body h1{font-size:1.55em}
.br-chapter-body h2{font-size:1.32em}
.br-chapter-body h3{font-size:1.13em}
.br-chapter-body h4,.br-chapter-body h5,.br-chapter-body h6{font-size:1em}
.br-chapter-body blockquote{margin:1.2em 0;padding:0 0 0 1em;border-left:2px solid var(--rd-line);color:var(--rd-muted)}
.br-chapter-body hr{height:1px;width:36%;margin:1.7em auto;border:0;background:var(--rd-line)}
.br-chapter-body img{display:block;max-width:100%;height:auto;margin:1.1em auto;border-radius:2px}
.br-chapter-body svg{max-width:100%;height:auto}
.br-chapter-body figure{margin:1.1em 0}
.br-chapter-body figcaption{margin-top:.5em;font-size:.82em;line-height:1.4;text-align:center;color:var(--rd-muted);hyphens:none}
.br-chapter-body blockquote *{color:inherit!important}
.br-chapter-body code,.br-chapter-body kbd,.br-chapter-body samp{font-family:"JetBrains Mono","DejaVu Sans Mono",ui-monospace,monospace;font-size:.84em;padding:.12em .34em;border-radius:4px;background:color-mix(in srgb,var(--rd-fg) 8%,transparent)}
.br-chapter-body pre{margin:1.2em 0;padding:.9em 1em;border-radius:8px;background:color-mix(in srgb,var(--rd-fg) 7%,transparent);font-family:"JetBrains Mono","DejaVu Sans Mono",ui-monospace,monospace;font-size:.8em;line-height:1.55;white-space:pre-wrap;word-break:break-word;text-align:left;hyphens:none;overflow-x:auto}
.br-chapter-body pre code{padding:0;background:transparent;font-size:inherit}
.br-chapter-body table{width:100%;margin:1.2em 0;border-collapse:collapse;font-size:.88em;line-height:1.45;text-align:left;hyphens:none}
.br-chapter-body th,.br-chapter-body td{padding:.45em .6em;border-bottom:1px solid var(--rd-line);vertical-align:top}
.br-chapter-body th{font-weight:650;border-bottom-color:color-mix(in srgb,var(--rd-fg) 26%,transparent)}
.br-chapter-body sup{font-size:.68em;line-height:0;position:relative;top:-.42em;vertical-align:baseline}
.br-chapter-body ul,.br-chapter-body ol{margin:.7em 0 1em;padding-left:1.5em}
.br-chapter-body li{margin-bottom:.35em}
.br-chapter-body small{font-size:.85em}

/* ---- reader footer ---- */
.br-reader-foot{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:2px;min-height:48px;padding:6px 8px calc(8px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--rd-line);background:var(--rd-bg)}
.br-page-btn{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:42px;height:36px;border:0;border-radius:9px;background:transparent;color:var(--rd-fg);cursor:pointer}
.br-page-btn:hover:not(:disabled){background:color-mix(in srgb,var(--rd-fg) 8%,transparent)}
.br-page-btn:active:not(:disabled){background:color-mix(in srgb,var(--rd-fg) 13%,transparent)}
.br-page-btn:disabled{opacity:.26;cursor:default}
.br-page-btn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--rd-accent)}
.br-page-btn svg{display:block}
.br-reader-status{flex:1 1 auto;min-width:0;padding:0 4px;text-align:center;font-size:11px;font-weight:500;color:var(--rd-muted);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* ---- floating return after a footnote/link jump ---- */
.br-return{position:absolute;left:50%;bottom:62px;transform:translateX(-50%);z-index:6;display:inline-flex;align-items:center;gap:6px;max-width:calc(100% - 32px);height:34px;padding:0 14px 0 11px;border:0;border-radius:10px;background:var(--rd-fg);color:var(--rd-bg);font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.28);animation:br-rise .22s cubic-bezier(.16,1,.3,1)}
.br-return:hover{filter:brightness(1.06)}
.br-return:focus-visible{outline:2px solid var(--rd-accent);outline-offset:2px}
.br-return svg{display:block;flex:0 0 auto}
@keyframes br-rise{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translate(-50%,0)}}

/* ---- sheets (contents drawer + Aa bottom sheet) ---- */
.br-scrim{position:absolute;inset:0;z-index:10;background:rgba(15,13,10,.42);animation:br-fade .2s ease-out}
@keyframes br-fade{from{opacity:0}to{opacity:1}}
.br-toc-sheet{position:absolute;top:0;bottom:0;left:0;z-index:11;display:flex;flex-direction:column;width:min(88%,320px);background:var(--rd-sheet);color:var(--rd-fg);border-radius:0 16px 16px 0;box-shadow:var(--rd-shadow),0 0 0 1px var(--rd-line);animation:br-drawer .24s cubic-bezier(.16,1,.3,1);overflow:hidden}
@keyframes br-drawer{from{opacity:.4;transform:translateX(-22px)}to{opacity:1;transform:translateX(0)}}
.br-sheet-head{flex:0 0 auto;display:flex;align-items:flex-start;gap:8px;padding:16px 8px 10px 18px}
.br-toc-sheet .br-sheet-head{padding-top:calc(16px + env(safe-area-inset-top,0px))}
.br-sheet-heading{flex:1 1 auto;min-width:0}
.br-sheet-title{margin:0;font-size:17px;font-weight:650;letter-spacing:-.015em;line-height:1.25}
.br-sheet-sub{margin:3px 0 0;font-size:11.5px;line-height:1.35;color:var(--rd-muted);font-variant-numeric:tabular-nums}
.br-toc-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:2px 8px 18px;display:flex;flex-direction:column;gap:1px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--rd-fg) 22%,transparent) transparent}
.br-toc-item{display:block;width:100%;padding:9px 10px;border:0;border-radius:8px;background:transparent;color:var(--rd-fg);font-size:13.5px;font-weight:450;line-height:1.35;text-align:left;cursor:pointer;overflow-wrap:anywhere}
.br-toc-item:hover{background:color-mix(in srgb,var(--rd-fg) 7%,transparent)}
.br-toc-item:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--rd-accent)}
.br-toc-item[aria-current="true"]{background:var(--rd-tint);color:var(--rd-accent);font-weight:650}
.br-type-sheet{position:absolute;left:0;right:0;bottom:0;z-index:11;display:flex;flex-direction:column;max-height:calc(100% - 56px);background:var(--rd-sheet);color:var(--rd-fg);border-radius:18px 18px 0 0;box-shadow:var(--rd-shadow),0 0 0 1px var(--rd-line);animation:br-sheet-up .26s cubic-bezier(.16,1,.3,1);overflow:hidden}
@keyframes br-sheet-up{from{opacity:.4;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
.br-type-sheet .br-sheet-head{align-items:center;justify-content:space-between;padding:14px 8px 4px 18px}
.br-type-body{min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:15px;padding:8px 18px calc(16px + env(safe-area-inset-bottom,0px));scrollbar-width:thin}
.br-type-label{display:block;margin:0 0 7px;font-size:10.5px;font-weight:650;letter-spacing:.07em;text-transform:uppercase;color:var(--rd-muted)}
.br-theme-row{display:flex;gap:8px}
.br-theme-btn{flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:6px;padding:9px 4px 7px;border:1px solid var(--rd-line);border-radius:10px;background:transparent;color:var(--rd-fg);font-size:11.5px;font-weight:500;line-height:1.2;cursor:pointer}
.br-theme-btn:hover{background:color-mix(in srgb,var(--rd-fg) 5%,transparent)}
.br-theme-btn:focus-visible,.br-font-btn:focus-visible,.br-seg-btn:focus-visible,.br-size-btn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--rd-accent)}
.br-theme-btn.is-selected,.br-font-btn.is-selected{border-color:var(--rd-accent);background:var(--rd-tint);box-shadow:inset 0 0 0 1px var(--rd-accent)}
.br-swatch{display:block;width:26px;height:26px;border-radius:50%;border:1px solid rgba(0,0,0,.16);box-shadow:inset 0 1px 2px rgba(255,255,255,.25)}
.br-swatch[data-swatch="paper"]{background:#fdfdfc}
.br-swatch[data-swatch="sepia"]{background:#faf3e4}
.br-swatch[data-swatch="dark"]{background:#1a1917;border-color:rgba(255,255,255,.28)}
.br-font-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.br-font-btn{padding:9px 11px;border:1px solid var(--rd-line);border-radius:10px;background:transparent;color:var(--rd-fg);font-size:15px;line-height:1.25;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.br-font-btn:hover{background:color-mix(in srgb,var(--rd-fg) 5%,transparent)}
.br-size-row{display:flex;align-items:center;gap:10px}
.br-size-btn{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border:1px solid var(--rd-line);border-radius:50%;background:transparent;color:var(--rd-fg);font-family:"Literata",Georgia,serif;font-size:13px;font-weight:600;line-height:1;cursor:pointer}
.br-size-btn:hover:not(:disabled){background:color-mix(in srgb,var(--rd-fg) 6%,transparent)}
.br-size-btn:disabled{opacity:.32;cursor:default}
.br-size-slider{flex:1 1 auto;min-width:0;height:24px;margin:0;padding:0;background:transparent;cursor:pointer;-webkit-appearance:none;appearance:none;accent-color:var(--rd-accent)}
.br-size-slider:focus{outline:none}
.br-size-slider::-webkit-slider-runnable-track{height:3px;border-radius:99px;background:color-mix(in srgb,var(--rd-fg) 24%,transparent)}
.br-size-slider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:18px;height:18px;margin-top:-7.5px;border-radius:50%;background:var(--rd-sheet);border:2px solid var(--rd-accent);box-shadow:0 1px 3px rgba(0,0,0,.22)}
.br-size-slider:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px color-mix(in srgb,var(--rd-accent) 38%,transparent)}
.br-size-slider::-moz-range-track{height:3px;border-radius:99px;background:color-mix(in srgb,var(--rd-fg) 24%,transparent)}
.br-size-slider::-moz-range-thumb{width:15px;height:15px;border-radius:50%;background:var(--rd-sheet);border:2px solid var(--rd-accent);box-shadow:0 1px 3px rgba(0,0,0,.22)}
.br-seg{display:flex;gap:2px;padding:3px;border-radius:10px;background:color-mix(in srgb,var(--rd-fg) 7%,transparent)}
.br-seg-btn{flex:1 1 0;min-width:0;height:30px;padding:0 6px;border:0;border-radius:7px;background:transparent;color:var(--rd-muted);font-size:12px;font-weight:500;white-space:nowrap;cursor:pointer}
.br-seg-btn:hover{color:var(--rd-fg)}
.br-seg-btn.is-selected{background:var(--rd-sheet);color:var(--rd-fg);font-weight:650;box-shadow:0 1px 3px rgba(0,0,0,.14)}
.br-type-foot{border-top:1px solid var(--rd-line);padding-top:11px;margin-top:-1px}
.br-type-reset{padding:3px 0;border:0;background:transparent;color:var(--rd-muted);font-size:12px;font-weight:500;text-decoration:underline;text-underline-offset:2.5px;cursor:pointer}
.br-type-reset:hover{color:var(--rd-fg)}
.br-type-reset:focus-visible{outline:none;box-shadow:0 0 0 2px var(--rd-accent);border-radius:4px}

@media (prefers-reduced-motion:reduce){
  .br-spinner{animation:none}
  .br-reader-scroll{scroll-behavior:auto}
  .br-return,.br-scrim,.br-toc-sheet,.br-type-sheet{animation:none}
  .br-progress-fill{transition:none}
}
`;

export const injectStyles = (): void => {
  if (document.getElementById('br-style')) return;
  const style = document.createElement('style');
  style.id = 'br-style';
  style.textContent = FONTS + CSS;
  document.head.append(style);
};
