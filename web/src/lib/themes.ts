/** The colors of each are in themes.css, light and dark. */
export const PALETTES = {
    pitjob: 'pitjob',
    mono: 'Mono',
    terminal: 'Terminal',
    gruvbox: 'Gruvbox',
    solarized: 'Solarized',
    nord: 'Nord',
    catppuccin: 'Catppuccin',
    tokyo: 'Tokyo Night',
    rosepine: 'Rosé Pine',
    dracula: 'Dracula',
    everforest: 'Everforest',
    contrast: 'High contrast'
};

export type Palette = keyof typeof PALETTES;

export const MODES = ['light', 'dark', 'system'] as const;

export type Mode = typeof MODES[number];
