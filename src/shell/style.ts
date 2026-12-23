export const CSS = `
#ui [hidden] { display: none; }
/* Everything flat is drawn on the glass (glass.ts). What is here is only where the mouse can touch it, and what a screen reader reads. */
#ui .bbw-menu { position: absolute; inset: 0; pointer-events: auto; user-select: none; -webkit-user-select: none; cursor: default; }
#ui .bbw-menu[hidden] { display: none; }
#ui .bbw-row { position: absolute; cursor: pointer; touch-action: none; }
`;
